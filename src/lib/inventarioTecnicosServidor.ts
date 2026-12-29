import { NextResponse } from 'next/server';
import { exigirSesion, usuarioDeSesion } from '@/lib/sesionApi';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { puedeVerInventarioTecnicos } from '@/lib/inventarioTecnicos';

const respuesta = (mensaje: string, status: number) =>
  NextResponse.json({ success: false, error: mensaje, message: mensaje }, { status });

export interface Desarrollador {
  /** Usuarios.id de quien llama. */
  id: number;
}

/**
 * Igual que `exigirDesarrollador`, pero además devuelve el perfil de quien llama
 * (para registrar quién asignó o devolvió). Si no tiene permiso, devuelve la respuesta de rechazo.
 */
export async function desarrolladorDeSesion(request: Request): Promise<{ rechazo: NextResponse } | { rechazo: null; perfil: Desarrollador }> {
  const rechazo = await exigirSesion(request);
  if (rechazo) return { rechazo };

  const usuario = await usuarioDeSesion(request);
  if (!usuario) return { rechazo: respuesta('La sesión no es válida o ya venció. Vuelve a iniciar sesión', 401) };

  const { data: perfil, error } = await getSupabaseAdmin()
    .from('Usuarios')
    .select('id, rol, activo')
    .eq('user_id', usuario.id)
    .maybeSingle();
  if (error) {
    console.error('[Inventario Técnicos] No se pudo leer el perfil:', error.message);
    return { rechazo: respuesta('No se pudo verificar el permiso. Intenta de nuevo', 503) };
  }
  if (!puedeVerInventarioTecnicos(perfil)) return { rechazo: respuesta('No tienes permiso para ver Inventario Técnicos', 403) };
  return { rechazo: null, perfil: { id: perfil!.id } };
}

/**
 * Exige sesión válida y perfil activo con rol desarrollador (leído en el servidor).
 * Solo para código de servidor.
 */
export async function exigirDesarrollador(request: Request): Promise<NextResponse | null> {
  return (await desarrolladorDeSesion(request)).rechazo;
}

export interface AsignacionActiva {
  id: number;
  tecnico_id: number;
  item_code: string;
  item_name: string | null;
  unidad: string | null;
  cantidad: number | string;
  created_at: string;
}

/** Asignaciones activas (no devueltas). Filtra por técnico si se indica. */
export async function leerAsignacionesActivas(tecnicoId?: number): Promise<AsignacionActiva[]> {
  const filas: AsignacionActiva[] = [];
  const paso = 1000;
  for (let desde = 0; ; desde += paso) {
    let q = getSupabaseAdmin()
      .from('inventario_tecnicos_asignaciones')
      .select('id, tecnico_id, item_code, item_name, unidad, cantidad, created_at')
      .is('devuelta_en', null)
      .order('id')
      .range(desde, desde + paso - 1);
    if (tecnicoId !== undefined) q = q.eq('tecnico_id', tecnicoId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    filas.push(...((data || []) as AsignacionActiva[]));
    if (!data || data.length < paso) break;
  }
  return filas;
}

/** Cantidad asignada activa por código de artículo. */
export function asignadoPorArticulo(filas: AsignacionActiva[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const f of filas) mapa.set(f.item_code, (mapa.get(f.item_code) || 0) + Number(f.cantidad));
  return mapa;
}
