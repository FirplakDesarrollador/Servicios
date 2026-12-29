import { NextResponse } from 'next/server';
import { exigirSesion, usuarioDeSesion } from '@/lib/sesionApi';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { puedeVerInventarioTecnicos } from '@/lib/inventarioTecnicos';

const respuesta = (mensaje: string, status: number) =>
  NextResponse.json({ success: false, error: mensaje, message: mensaje }, { status });

/**
 * Exige sesión válida y perfil activo con rol desarrollador (leído en el servidor).
 * Solo para código de servidor.
 */
export async function exigirDesarrollador(request: Request): Promise<NextResponse | null> {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  const usuario = await usuarioDeSesion(request);
  if (!usuario) return respuesta('La sesión no es válida o ya venció. Vuelve a iniciar sesión', 401);

  const { data: perfil, error } = await getSupabaseAdmin()
    .from('Usuarios')
    .select('rol, activo')
    .eq('user_id', usuario.id)
    .maybeSingle();
  if (error) {
    console.error('[Inventario Técnicos] No se pudo leer el perfil:', error.message);
    return respuesta('No se pudo verificar el permiso. Intenta de nuevo', 503);
  }
  if (!puedeVerInventarioTecnicos(perfil)) return respuesta('No tienes permiso para ver Inventario Técnicos', 403);
  return null;
}
