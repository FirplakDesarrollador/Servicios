import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirModulo } from '@/lib/sesionApi';

const fallo = (error: string, status: number) => NextResponse.json({ error }, { status });

/**
 * Envía el correo para definir una contraseña nueva. Va al correo de la cuenta, que en algunos
 * usuarios es distinto al de "Usuarios": con el del perfil, Supabase no enviaría nada ni avisaría.
 */
export async function POST(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let userId: unknown;
  try {
    userId = (await request.json())?.user_id;
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }
  if (typeof userId !== 'string' || !userId) return fallo('Este usuario no tiene cuenta para iniciar sesión', 400);

  try {
    const { auth } = getSupabaseAdmin();
    const { data, error: errorCuenta } = await auth.admin.getUserById(userId);
    if (errorCuenta && errorCuenta.code !== 'user_not_found') throw errorCuenta;
    const correo = data?.user?.email;
    if (!correo) return fallo('Este usuario no tiene cuenta para iniciar sesión', 404);

    const { error } = await auth.resetPasswordForEmail(correo, {
      redirectTo: `${new URL(request.url).origin}/restablecer-contrasena`,
    });
    if (error?.status === 429) return fallo('Se enviaron varios correos seguidos. Espera unos minutos e intenta de nuevo', 429);
    if (error) throw error;

    return NextResponse.json({ correo });
  } catch (error) {
    console.error('[Usuarios] No se pudo enviar el correo de restablecimiento:', error);
    return fallo('No se pudo enviar el correo. Intenta de nuevo', 500);
  }
}
