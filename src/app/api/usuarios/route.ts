import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirModulo } from '@/lib/sesionApi';
import { CONTRASENA_MINIMA, ROLES } from '@/lib/roles';

const fallo = (error: string, status: number) => NextResponse.json({ error }, { status });
const texto = (v: unknown): string => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

/** La API de Supabase no busca cuentas por correo: se recorren las páginas. */
async function cuentaPorCorreo(correo: string): Promise<User | null> {
  const porPagina = 1000;
  for (let page = 1; ; page++) {
    const { data, error } = await getSupabaseAdmin().auth.admin.listUsers({ page, perPage: porPagina });
    if (error) throw error;
    const cuenta = data.users.find(u => u.email?.toLowerCase() === correo);
    if (cuenta) return cuenta;
    if (data.users.length < porPagina) return null;
  }
}

/**
 * Crea un usuario: la cuenta para iniciar sesión y su perfil en "Usuarios". Los módulos los asigna
 * la base según el rol. Si ya existía solo una de las dos partes, la completa en vez de duplicarla.
 */
export async function POST(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await request.json()) ?? {};
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }

  const nombres = texto(cuerpo.nombres);
  const apellidos = texto(cuerpo.apellidos);
  const correo = texto(cuerpo.correo).toLowerCase();
  const cedula = texto(cuerpo.cedula).replace(/[\s.]/g, '');
  const rol = texto(cuerpo.rol);
  const contrasena = typeof cuerpo.contrasena === 'string' ? cuerpo.contrasena : '';
  const nombreVisible = texto(cuerpo.display_name) || `${nombres.split(' ')[0]} ${apellidos.split(' ')[0]}`;

  if (!nombres || !apellidos) return fallo('Escribe los nombres y los apellidos', 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return fallo('El correo no es válido', 400);
  if (!ROLES.includes(rol)) return fallo('Escoge un rol', 400);
  if (contrasena.length < CONTRASENA_MINIMA) return fallo(`La contraseña debe tener al menos ${CONTRASENA_MINIMA} caracteres`, 400);

  const db = getSupabaseAdmin();
  try {
    // Hay correos guardados con mayúsculas; en ilike, % y _ son comodines y van escapados
    const { data: perfiles, error: errorPerfil } = await db
      .from('Usuarios')
      .select('id, user_id')
      .ilike('correo', correo.replace(/[\\%_]/g, '\\$&'));
    if (errorPerfil) throw errorPerfil;
    const perfil = perfiles?.[0];
    if (perfiles?.some(p => p.user_id)) return fallo('Ya existe un usuario con ese correo', 409);

    if (cedula) {
      const { data: mismaCedula, error } = await db.from('Usuarios').select('id').eq('cedula', cedula);
      if (error) throw error;
      if (mismaCedula?.some(u => u.id !== perfil?.id)) return fallo('Ya existe un usuario con esa cédula', 409);
    }

    let cuentaId: string;
    let cuentaNueva = true;
    const { data: creada, error: errorCuenta } = await db.auth.admin.createUser({
      email: correo,
      password: contrasena,
      email_confirm: true,
      user_metadata: { full_name: `${nombres} ${apellidos}` },
    });
    if (creada?.user) {
      cuentaId = creada.user.id;
    } else if (errorCuenta?.code === 'email_exists') {
      const cuenta = await cuentaPorCorreo(correo);
      if (!cuenta) throw errorCuenta;
      const { data: ocupada, error } = await db.from('Usuarios').select('id').eq('user_id', cuenta.id);
      if (error) throw error;
      if (ocupada?.length) return fallo('Ese correo ya inicia sesión con otro usuario de la app', 409);
      cuentaId = cuenta.id;
      cuentaNueva = false;
    } else if (errorCuenta?.code === 'weak_password') {
      return fallo('La contraseña es muy débil. Usa una más larga o con números y símbolos', 400);
    } else {
      throw errorCuenta ?? new Error('Supabase no devolvió la cuenta');
    }

    const datos = { user_id: cuentaId, nombres, apellidos, display_name: nombreVisible, rol, ...(cedula && { cedula }) };
    const { error: errorGuardar } = perfil
      ? await db.from('Usuarios').update(datos).eq('id', perfil.id)
      : await db.from('Usuarios').insert({ ...datos, correo });
    if (errorGuardar) {
      // Sin perfil la cuenta no sirve: se quita solo si la acabamos de crear. Un trigger de la base
      // le crea también una fila en CRM_Usuarios, que hay que quitar antes o no deja borrar la cuenta
      if (cuentaNueva) {
        await db.from('CRM_Usuarios').delete().eq('id', cuentaId);
        const { error } = await db.auth.admin.deleteUser(cuentaId);
        if (error) console.error('[Usuarios] Quedó una cuenta sin perfil:', cuentaId, error.message);
      }
      throw errorGuardar;
    }

    return NextResponse.json({ correo, cuentaNueva }, { status: 201 });
  } catch (error) {
    console.error('[Usuarios] No se pudo crear el usuario:', error);
    return fallo('No se pudo crear el usuario. Intenta de nuevo', 500);
  }
}

/** Cambia el rol de un usuario. La base le asigna los módulos por defecto de ese rol. */
export async function PATCH(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await request.json()) ?? {};
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }

  const { id } = cuerpo;
  const rol = texto(cuerpo.rol);
  if (!Number.isSafeInteger(id)) return fallo('Falta el usuario', 400);
  if (!ROLES.includes(rol)) return fallo('Escoge un rol', 400);

  const { data, error } = await getSupabaseAdmin().from('Usuarios').update({ rol }).eq('id', id).select('id, rol');
  if (error) {
    console.error('[Usuarios] No se pudo cambiar el rol:', error.message);
    return fallo('No se pudo cambiar el rol. Intenta de nuevo', 500);
  }
  if (!data.length) return fallo('Ese usuario ya no existe', 404);
  return NextResponse.json(data[0]);
}
