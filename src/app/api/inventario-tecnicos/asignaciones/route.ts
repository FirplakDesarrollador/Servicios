import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { desarrolladorDeSesion, leerAsignacionesActivas } from '@/lib/inventarioTecnicosServidor';
import { obtenerStockArticuloBodega } from '@/lib/sapInventario';
import { BODEGA_TECNICOS, type AsignacionTecnico } from '@/lib/inventarioTecnicos';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const error = (mensaje: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ success: false, error: mensaje, ...extra }, { status });

const numeroPositivo = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 10000) / 10000 : null;
};

const idEntero = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

// Inventario asignado a un técnico, agrupado por referencia. Solo para el rol desarrollador.
export async function GET(request: Request) {
  const acceso = await desarrolladorDeSesion(request);
  if (acceso.rechazo) return acceso.rechazo;

  const tecnicoId = idEntero(new URL(request.url).searchParams.get('tecnico_id'));
  if (!tecnicoId) return error('Falta el técnico', 400);

  try {
    const filas = await leerAsignacionesActivas(tecnicoId);
    const porCodigo = new Map<string, AsignacionTecnico>();
    for (const f of filas) {
      const actual = porCodigo.get(f.item_code);
      if (actual) {
        actual.cantidad += Number(f.cantidad);
        if (f.created_at > actual.ultimaAsignacion) actual.ultimaAsignacion = f.created_at;
      } else {
        porCodigo.set(f.item_code, {
          codigo: f.item_code,
          nombre: f.item_name || '',
          unidad: f.unidad,
          cantidad: Number(f.cantidad),
          ultimaAsignacion: f.created_at,
        });
      }
    }
    const asignaciones = [...porCodigo.values()].sort((a, b) => a.codigo.localeCompare(b.codigo));
    return NextResponse.json({ success: true, tecnico_id: tecnicoId, asignaciones });
  } catch (e) {
    console.error('[Inventario Técnicos] No se pudieron leer las asignaciones:', e);
    return error('No se pudieron consultar las asignaciones del técnico', 500);
  }
}

// Asigna una cantidad de un artículo de MP-07 a un técnico. Solo para el rol desarrollador.
// La existencia se lee en SAP (solo lectura) y la base de datos valida y guarda de forma atómica.
export async function POST(request: Request) {
  const acceso = await desarrolladorDeSesion(request);
  if (acceso.rechazo) return acceso.rechazo;

  const cuerpo = await request.json().catch(() => null);
  const tecnicoId = idEntero(cuerpo?.tecnico_id);
  const codigo = typeof cuerpo?.codigo === 'string' ? cuerpo.codigo.trim() : '';
  const cantidad = numeroPositivo(cuerpo?.cantidad);
  if (!tecnicoId) return error('Falta el técnico', 400);
  if (!codigo) return error('Falta el artículo', 400);
  if (cantidad === null) return error('La cantidad debe ser mayor que cero', 400);

  try {
    const articulo = await obtenerStockArticuloBodega(codigo, BODEGA_TECNICOS);
    if (!articulo) return error('El artículo no existe en SAP', 404);

    const { data, error: errorRpc } = await getSupabaseAdmin().rpc('inventario_tecnicos_asignar', {
      p_tecnico_id: tecnicoId,
      p_item_code: articulo.codigo,
      p_item_name: articulo.nombre,
      p_unidad: articulo.unidad,
      p_cantidad: cantidad,
      p_stock: articulo.enStock,
      p_asignado_por: acceso.perfil.id,
    });
    if (errorRpc) throw new Error(errorRpc.message);

    const resultado = data as { ok: boolean; codigo?: string; mensaje?: string; disponible?: number; stock?: number; asignado?: number };
    if (!resultado?.ok) {
      const status = resultado?.codigo === 'TECNICO_INVALIDO' ? 404 : resultado?.codigo === 'SIN_DISPONIBLE' ? 409 : 400;
      let mensaje = resultado?.mensaje || 'No se pudo asignar';
      if (resultado?.codigo === 'SIN_DISPONIBLE') {
        const disp = Number(resultado.disponible ?? 0);
        mensaje = disp > 0
          ? `Solo hay ${disp.toLocaleString('es-CO', { maximumFractionDigits: 4 })} disponible de ${articulo.codigo} en MP-07`
          : `No queda nada disponible de ${articulo.codigo} en MP-07`;
      }
      return error(mensaje, status, { codigo: resultado?.codigo, disponible: resultado?.disponible, stock: resultado?.stock, asignado: resultado?.asignado });
    }
    return NextResponse.json({ success: true, ...resultado });
  } catch (e) {
    console.error('[Inventario Técnicos] No se pudo asignar:', e);
    return error('No se pudo guardar la asignación. Intenta de nuevo', 500);
  }
}

// Devuelve al inventario disponible lo asignado de un artículo a un técnico (todo o una parte).
// Solo para el rol desarrollador.
export async function DELETE(request: Request) {
  const acceso = await desarrolladorDeSesion(request);
  if (acceso.rechazo) return acceso.rechazo;

  const cuerpo = await request.json().catch(() => null);
  const tecnicoId = idEntero(cuerpo?.tecnico_id);
  const codigo = typeof cuerpo?.codigo === 'string' ? cuerpo.codigo.trim() : '';
  const cantidad = cuerpo?.cantidad === undefined || cuerpo?.cantidad === null || cuerpo?.cantidad === '' ? null : numeroPositivo(cuerpo.cantidad);
  if (!tecnicoId) return error('Falta el técnico', 400);
  if (!codigo) return error('Falta el artículo', 400);
  if (cuerpo?.cantidad !== undefined && cuerpo?.cantidad !== null && cuerpo?.cantidad !== '' && cantidad === null) {
    return error('La cantidad a devolver debe ser mayor que cero', 400);
  }

  try {
    const { data, error: errorRpc } = await getSupabaseAdmin().rpc('inventario_tecnicos_devolver', {
      p_tecnico_id: tecnicoId,
      p_item_code: codigo,
      p_cantidad: cantidad,
      p_devuelta_por: acceso.perfil.id,
    });
    if (errorRpc) throw new Error(errorRpc.message);
    const resultado = data as { ok: boolean; codigo?: string; mensaje?: string };
    if (!resultado?.ok) return error(resultado?.mensaje || 'No se pudo devolver', resultado?.codigo === 'SIN_ASIGNACION' ? 404 : 400, { codigo: resultado?.codigo });
    return NextResponse.json({ success: true, ...resultado });
  } catch (e) {
    console.error('[Inventario Técnicos] No se pudo devolver:', e);
    return error('No se pudo devolver la asignación. Intenta de nuevo', 500);
  }
}
