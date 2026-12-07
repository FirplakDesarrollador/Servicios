import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/sesionApi';
import { SapRequestError, sapGet } from '@/lib/sapServiceLayer';
import type { OfertaIndicador } from '@/app/indicadores-mac/utils/ofertasMetricas';

// Indicadores de ingreso de ofertas de venta (OQUT): solo lectura.
// Devuelve una fila liviana por oferta; los cálculos se hacen en la hoja Ofertas de Indicadores MAC.

export const dynamic = 'force-dynamic';

const CAMPOS_BASE = [
  'DocEntry', 'DocNum', 'DocDate', 'CreationDate', 'UpdateDate', 'CardCode', 'CardName',
  'DocTotal', 'VatSum', 'DocCurrency', 'DocumentStatus', 'Cancelled', 'UserSign',
];
// El campo de confirmación tiene dos nombres posibles según la base; se prueba en orden.
const CAMPOS_ESTADO = ['U_Estado_Oferta_Venta', 'U_Estado_Oferta', null];
// Bloqueo de despacho de la oferta (campo de usuario); si la base no lo tiene, se omite.
const CAMPO_BLOQUEO = 'U_Bloqueado';
const MAX_OFERTAS = 20000;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function estadoDe(raw: unknown): OfertaIndicador['estado'] {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === '01' || v === '1' || v.includes('conf')) return 'Confirmada';
  if (v === '02' || v === '2' || v.includes('pend') || v === '') return 'Pendiente';
  return 'Otro';
}

async function leerOfertas(desde: string, hasta: string, campoEstado: string | null, conBloqueo: boolean) {
  const select = [...CAMPOS_BASE, ...(campoEstado ? [campoEstado] : []), ...(conBloqueo ? [CAMPO_BLOQUEO] : [])].join(',');
  let path: string | null =
    `Quotations?$select=${select}&$filter=DocDate ge '${desde}' and DocDate le '${hasta}'&$orderby=DocEntry asc`;
  const filas: any[] = [];
  while (path && filas.length < MAX_OFERTAS) {
    const res: any = await sapGet(path, { maxPageSize: 500, timeoutMs: 90000 });
    filas.push(...(res.value || []));
    const siguiente: string | undefined = res['odata.nextLink'] || res['@odata.nextLink'];
    path = siguiente ? siguiente.replace(/^.*\/b1s\/v\d+\//, '').replace(/^\//, '') : null;
  }
  return filas;
}

/** Descripción de cada valor del bloqueo según SAP (p. ej. 01 = No Bloqueado). Vacío si no se puede leer. */
async function valoresBloqueo(): Promise<Record<string, string>> {
  try {
    const res: any = await sapGet(`UserFieldsMD?$filter=TableName eq 'OQUT' and Name eq 'Bloqueado'&$select=ValidValuesMD`);
    const valores: any[] = res.value?.[0]?.ValidValuesMD || [];
    return Object.fromEntries(valores.map((v) => [String(v.Value), String(v.Description || v.Value)]));
  } catch {
    return {};
  }
}

/** Texto y estado del bloqueo: la descripción de SAP si existe; si no, 01/1/vacío es "No bloqueada". */
function bloqueoDe(raw: unknown, descripciones: Record<string, string>): { texto: string; bloqueada: boolean } {
  const v = String(raw ?? '').trim();
  const descripcion = descripciones[v];
  if (descripcion) return { texto: descripcion, bloqueada: !/\bno\b/i.test(descripcion) };
  const libre = v === '' || v === '01' || v === '1' || /^no/i.test(v);
  return { texto: libre ? 'No bloqueada' : 'Bloqueada', bloqueada: !libre };
}

async function nombresDeUsuarios(ids: number[]) {
  const nombres: Record<number, string> = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const u: any = await sapGet(`Users(${id})?$select=UserName,UserCode`);
        nombres[id] = u.UserName || u.UserCode || `Usuario ${id}`;
      } catch {
        nombres[id] = `Usuario ${id}`;
      }
    }),
  );
  return nombres;
}

export async function GET(request: Request) {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  const { searchParams } = new URL(request.url);
  const desde = searchParams.get('desde') || '';
  const hasta = searchParams.get('hasta') || '';
  if (!FECHA.test(desde) || !FECHA.test(hasta)) {
    return NextResponse.json({ success: false, error: 'Parámetros desde y hasta (AAAA-MM-DD) son obligatorios' }, { status: 400 });
  }

  try {
    let filas: any[] = [];
    let campoEstado: string | null = null;
    let conBloqueo = false;
    leer: for (const campo of CAMPOS_ESTADO) {
      for (const bloqueo of [true, false]) {
        try {
          filas = await leerOfertas(desde, hasta, campo, bloqueo);
          campoEstado = campo;
          conBloqueo = bloqueo;
          break leer;
        } catch (e) {
          // Campo de usuario inexistente en esta base: probar la siguiente combinación
          if (!(e instanceof SapRequestError && e.status === 400) || (campo === null && !bloqueo)) throw e;
        }
      }
    }
    const descripcionesBloqueo = conBloqueo ? await valoresBloqueo() : {};

    const ofertas: OfertaIndicador[] = filas.map((d) => {
      const total = Number(d.DocTotal) || 0;
      const iva = Number(d.VatSum) || 0;
      const estadoSap = campoEstado ? String(d[campoEstado] ?? '') : '';
      const bloqueo = conBloqueo ? bloqueoDe(d[CAMPO_BLOQUEO], descripcionesBloqueo) : null;
      return {
        docEntry: d.DocEntry,
        docNum: d.DocNum,
        fecha: String(d.DocDate || '').slice(0, 10),
        creacion: String(d.CreationDate || d.DocDate || '').slice(0, 10),
        modificacion: d.UpdateDate ? String(d.UpdateDate).slice(0, 10) : null,
        cliente: d.CardName || d.CardCode || '',
        totalAntesIva: total - iva,
        iva,
        moneda: d.DocCurrency || '',
        estado: campoEstado ? estadoDe(estadoSap) : 'Otro',
        estadoSap,
        cancelada: d.Cancelled === 'tYES',
        cerrada: d.DocumentStatus === 'bost_Close',
        usuario: typeof d.UserSign === 'number' ? d.UserSign : null,
        bloqueo: bloqueo?.texto ?? null,
        bloqueada: bloqueo?.bloqueada ?? null,
      };
    });

    const ids = [...new Set(ofertas.map((o) => o.usuario).filter((u): u is number => u !== null))];
    const usuarios = await nombresDeUsuarios(ids);

    return NextResponse.json({
      success: true,
      ofertas,
      usuarios,
      campoEstado,
      truncado: filas.length >= MAX_OFERTAS,
    });
  } catch (error: any) {
    console.error('Error leyendo ofertas de venta de SAP:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
