import { NextResponse } from 'next/server';
import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';

const respuesta = (mensaje: string, status: number) =>
  NextResponse.json({ success: false, error: mensaje, message: mensaje }, { status });

let cliente: SupabaseClient | null = null;

// Verificar un token no requiere privilegios: basta la clave anónima, sin guardar sesión en el servidor.
// Se crea al primer uso y no al importar, para que el build no dependa de las variables.
function getClienteAuth(): SupabaseClient {
  if (!cliente) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY');
    }
    cliente = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return cliente;
}

/**
 * Exige una sesión válida de Supabase en una ruta API. Solo para código de servidor.
 * La sesión del navegador vive en localStorage (no en cookies), así que llega en el encabezado
 * `Authorization: Bearer <token>`: desde el navegador se llama con `fetchConSesion`.
 *
 * Devuelve la respuesta de rechazo, o `null` si la sesión es válida.
 */
export async function exigirSesion(request: Request): Promise<NextResponse | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return respuesta('Debes iniciar sesión para consultar esta información', 401);

  try {
    const { data, error } = await getClienteAuth().auth.getUser(token);
    if (error || !data.user) return respuesta('La sesión no es válida o ya venció. Vuelve a iniciar sesión', 401);
    return null;
  } catch (error) {
    console.error('[Sesión API] No se pudo verificar la sesión:', error);
    return respuesta('No se pudo verificar la sesión. Intenta de nuevo', 503);
  }
}

/** La cuenta de quien llama, o `null` si la sesión no es válida. */
export async function usuarioDeSesion(request: Request): Promise<User | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return null;
  const { data, error } = await getClienteAuth().auth.getUser(token);
  return error ? null : data.user;
}

/**
 * Exige que quien llama tenga el módulo indicado en su perfil (Usuarios.acceso_a_modulos).
 * El permiso se lee en el servidor: lo que diga el navegador no cuenta.
 */
export async function exigirModulo(request: Request, modulo: string): Promise<NextResponse | null> {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  const usuario = await usuarioDeSesion(request);
  if (!usuario) return respuesta('La sesión no es válida o ya venció. Vuelve a iniciar sesión', 401);

  const { data: perfil, error } = await getSupabaseAdmin()
    .from('Usuarios')
    .select('acceso_a_modulos, activo')
    .eq('user_id', usuario.id)
    .maybeSingle();
  if (error) {
    console.error('[Sesión API] No se pudo leer el permiso:', error.message);
    return respuesta('No se pudo verificar el permiso. Intenta de nuevo', 503);
  }
  const modulos: unknown = perfil?.acceso_a_modulos;
  // Un inactivo puede conservar hasta una hora la sesión que ya tenía abierta
  if (!perfil?.activo || !Array.isArray(modulos) || !modulos.includes(modulo)) {
    return respuesta('No tienes permiso para hacer esto', 403);
  }
  return null;
}
