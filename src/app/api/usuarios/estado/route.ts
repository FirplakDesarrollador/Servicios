import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirModulo, usuarioDeSesion } from '@/lib/sesionApi';

const fallo = (error: string, status: number) => NextResponse.json({ error }, { status });

// Supabase no tiene bloqueo indefinido: 100 años
const BLOQUEO = '876000h';

/** Lo que el perfil tiene a cargo hoy, para avisar antes de inactivarlo. */
export async function GET(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return fallo('Falta el usuario', 400);

  const db = getSupabaseAdmin();
  const contar = { count: 'exact', head: true } as const;
  const respuestas = await Promise.all([
    db.from('Servicios').select('id', contar).eq('estado', true).or(`asesor_mac_id.eq.${id},coordinador_id.eq.${id},comercial_id.eq.${id}`),
    db.from('registro_solicitudes').select('id', contar).is('fecha_verificacion', null).or(`asesor_mac_id.eq.${id},vendedor_id.eq.${id}`),
    db.from('Visitas').select('id, Servicios!inner(id)', contar).eq('estado', true).eq('Servicios.estado', true).eq('tecnico_id', id),
    db.from('Zonas').select('id', contar).or(`coordinador_id.eq.${id},admin_id.eq.${id}`),
    db.from('Ubicaciones').select('id', contar).eq('asesor_id', id),
  ]);
  const conError = respuestas.find(r => r.error || r.count === null);
  if (conError) {
    console.error('[Usuarios] No se pudieron contar los pendientes:', conError.error);
    return fallo('No se pudo revisar qué tiene a cargo', 500);
  }
  const [servicios, radicados, visitas, zonas, salas] = respuestas.map(r => r.count);
  return NextResponse.json({ servicios, radicados, visitas, zonas, salas });
}

/**
 * Inactiva o reactiva un perfil. La cuenta se bloquea también, así que no entra a ninguna app
 * de FIRPLAK que use esa cuenta. Si la cuenta no se puede cambiar, el perfil vuelve a como estaba.
 */
export async function PATCH(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let id: unknown;
  let activo: unknown;
  try {
    ({ id, activo } = (await request.json()) ?? {});
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }
  if (!Number.isSafeInteger(id) || typeof activo !== 'boolean') return fallo('Los datos no llegaron completos', 400);

  const db = getSupabaseAdmin();
  try {
    const { data: perfil, error } = await db.from('Usuarios').select('user_id, activo').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!perfil) return fallo('Ese usuario ya no existe', 404);
    if (!activo && perfil.user_id && perfil.user_id === (await usuarioDeSesion(request))?.id) {
      return fallo('No puedes inactivar tu propio perfil', 409);
    }

    const { error: errorPerfil } = await db.from('Usuarios').update({ activo }).eq('id', id);
    if (errorPerfil) throw errorPerfil;

    if (perfil.user_id) {
      const { error: errorCuenta } = await db.auth.admin.updateUserById(perfil.user_id, { ban_duration: activo ? 'none' : BLOQUEO });
      if (errorCuenta) {
        const { error: errorDeshacer } = await db.from('Usuarios').update({ activo: perfil.activo }).eq('id', id);
        if (errorDeshacer) console.error('[Usuarios] El perfil quedó distinto a su cuenta:', id, errorDeshacer.message);
        throw errorCuenta;
      }
    }
    return NextResponse.json({ activo });
  } catch (error) {
    console.error('[Usuarios] No se pudo cambiar el estado:', error);
    return fallo(`No se pudo ${activo ? 'reactivar' : 'inactivar'} el perfil. Intenta de nuevo`, 500);
  }
}
