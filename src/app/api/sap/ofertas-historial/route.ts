import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/sesionApi';
import { getSapBaseUrl, getSapSessionCookie, sapGet, sapQueuedFetch } from '@/lib/sapServiceLayer';

// Historial de una oferta de venta (solo lectura): cada versión guardada por el registro de cambios
// de SAP (tabla AQUT), con su fecha, hora, usuario y estado. Sirve para saber cuándo pasó a Confirmada.
//   ?of=7924   (número de la oferta)   o   ?docEntry=123
// La lectura usa una consulta guardada en SAP (SQLQueries); se crea una sola vez si no existe.

export const dynamic = 'force-dynamic';

const CODIGO = 'MAC_HistEstadoOferta';
const SQL =
  'SELECT T0.DocEntry, T0.DocNum, T0.LogInstanc, T0.UpdateDate, T0.UpdateTS, T0.UserSign2, ' +
  'T0.U_Estado_Oferta_Venta, T0.DocStatus, T0.CANCELED FROM AQUT T0 WHERE T0.DocEntry = :docEntry ORDER BY T0.LogInstanc';

async function sapPedir(path: string, init: RequestInit = {}) {
  const cookie = await getSapSessionCookie();
  const res = await sapQueuedFetch(
    `${getSapBaseUrl()}/${path}`,
    { ...init, headers: { Cookie: cookie, 'Content-Type': 'application/json', Accept: 'application/json' } },
    60000,
  );
  const texto = await res.text();
  let cuerpo: any = texto;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    // respuesta no JSON
  }
  const error = res.ok ? null : cuerpo?.error?.message?.value || String(texto).slice(0, 400);
  return { ok: res.ok, status: res.status, cuerpo, error };
}

// Sondeo sin AQUT: horas de creación/modificación de la oferta y de la orden que salió de ella.
const CODIGO_TIEMPOS = 'MAC_TiemposOfertaPedido';
const SQL_TIEMPOS =
  'SELECT T0.DocEntry, T0.DocNum, T0.CreateDate, T0.DocTime, T0.UpdateDate, T0.UpdateTS, T0.U_Estado_Oferta_Venta, ' +
  'T2.DocEntry AS OrdEntry, T2.DocNum AS OrdNum, T2.CreateDate AS OrdCreateDate, T2.DocTime AS OrdDocTime, T2.CreateTS AS OrdCreateTS ' +
  'FROM OQUT T0 INNER JOIN RDR1 T1 ON T1.BaseType = 23 AND T1.BaseEntry = T0.DocEntry ' +
  'INNER JOIN ORDR T2 ON T2.DocEntry = T1.DocEntry WHERE T0.DocEntry = :docEntry';

async function sondearTiempos(docEntry: number) {
  const ruta = `SQLQueries('${CODIGO_TIEMPOS}')/List?docEntry=${docEntry}`;
  let lectura = await sapPedir(ruta);
  let creacion: { status: number; error: string | null } | null = null;
  if (!lectura.ok && lectura.status === 404) {
    const r = await sapPedir('SQLQueries', {
      method: 'POST',
      body: JSON.stringify({ SqlCode: CODIGO_TIEMPOS, SqlName: CODIGO_TIEMPOS, SqlText: SQL_TIEMPOS }),
    });
    creacion = { status: r.status, error: r.error };
    if (r.ok) lectura = await sapPedir(ruta);
  }
  // Campos con hora que expone la entidad completa de la oferta y de su orden.
  const completa = await sapPedir(`Quotations(${docEntry})`);
  const orden = await sapPedir(
    `Orders?$select=DocEntry&$filter=DocumentLines/any(l: l/BaseType eq 23 and l/BaseEntry eq ${docEntry})&$top=1`,
  );
  const ordEntry = orden.ok ? orden.cuerpo?.value?.[0]?.DocEntry : null;
  const ordenCompleta = ordEntry ? await sapPedir(`Orders(${ordEntry})`) : null;
  const conHora = (o: any) =>
    o && typeof o === 'object'
      ? Object.fromEntries(Object.entries(o).filter(([k, v]) => /time|ts$|date/i.test(k) && v !== null && typeof v !== 'object'))
      : null;
  return {
    sql: { ok: lectura.ok, error: lectura.error, filas: lectura.ok ? lectura.cuerpo?.value || [] : [], creacion },
    oferta: completa.ok ? conHora(completa.cuerpo) : completa.error,
    orden: ordenCompleta ? (ordenCompleta.ok ? conHora(ordenCompleta.cuerpo) : ordenCompleta.error) : orden.error || 'sin orden',
  };
}

/** Lee el historial con la consulta guardada; si la consulta no existe aún, la crea y vuelve a leer. */
async function leerHistorial(docEntry: number) {
  const ruta = `SQLQueries('${CODIGO}')/List?docEntry=${docEntry}`;
  let lectura = await sapPedir(ruta);
  let creacion: { status: number; error: string | null } | null = null;
  if (!lectura.ok && lectura.status === 404) {
    const r = await sapPedir('SQLQueries', {
      method: 'POST',
      body: JSON.stringify({ SqlCode: CODIGO, SqlName: CODIGO, SqlText: SQL }),
    });
    creacion = { status: r.status, error: r.error };
    if (r.ok) lectura = await sapPedir(ruta);
  }
  return { lectura, creacion };
}

export async function GET(request: Request) {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  const { searchParams } = new URL(request.url);
  const of = Number(searchParams.get('of')) || null;
  let docEntry = Number(searchParams.get('docEntry')) || null;
  if (!of && !docEntry) {
    return NextResponse.json({ success: false, error: 'Falta el parámetro of (número de la oferta) o docEntry' }, { status: 400 });
  }

  try {
    const filtro = docEntry ? `DocEntry eq ${docEntry}` : `DocNum eq ${of}`;
    const actual: any = await sapGet(
      `Quotations?$select=DocEntry,DocNum,CreationDate,UpdateDate,U_Estado_Oferta_Venta,DocumentStatus,Cancelled&$filter=${filtro}`,
    );
    const oferta = actual.value?.[0];
    if (!oferta) return NextResponse.json({ success: false, error: 'No se encontró la oferta en SAP' }, { status: 404 });
    docEntry = oferta.DocEntry as number;

    if (searchParams.get('sondeo')) {
      return NextResponse.json({ success: true, docEntry, sondeo: await sondearTiempos(docEntry) });
    }

    const { lectura, creacion } = await leerHistorial(docEntry);
    const versiones: any[] = lectura.ok ? lectura.cuerpo?.value || [] : [];

    return NextResponse.json({
      success: lectura.ok,
      oferta,
      versiones,
      totalVersiones: versiones.length,
      consultaCreada: creacion,
      error: lectura.ok ? null : `SAP ${lectura.status}: ${lectura.error}`,
    });
  } catch (error: any) {
    console.error('Error leyendo el historial de la oferta en SAP:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
