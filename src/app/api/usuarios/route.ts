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

const correoValido = (correo: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);

/** Hay correos guardados con mayúsculas; en ilike, % y _ son comodines y van escapados. */
const perfilesConCorreo = (correo: string) =>
  getSupabaseAdmin().from('Usuarios').select('id, user_id').ilike('correo', correo.replace(/[\\%_]/g, '\\$&'));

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
  if (!correoValido(correo)) return fallo('El correo no es válido', 400);
  if (!ROLES.includes(rol)) return fallo('Escoge un rol', 400);
  if (contrasena.length < CONTRASENA_MINIMA) return fallo(`La contraseña debe tener al menos ${CONTRASENA_MINIMA} caracteres`, 400);

  const db = getSupabaseAdmin();
  try {
    const { data: perfiles, error: errorPerfil } = await perfilesConCorreo(correo);
    if (errorPerfil) throw errorPerfil;
    const perfil = perfiles?.[0];
    if (perfiles?.some(p => p.user_id)) return fallo('Ya existe un usuario con ese correo. Búscalo también en Inactivos', 409);

    if (cedula) {
      const { data: mismaCedula, error } = await db.from('Usuarios').select('id').eq('cedula', cedula);
      if (error) throw error;
      if (mismaCedula?.some(u => u.id !== perfil?.id)) return fallo('Ya existe un usuario con esa cédula. Búscalo también en Inactivos', 409);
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

/**
 * Edita los datos de un perfil. El correo se cambia también en la cuenta, porque varias pantallas
 * buscan el perfil con el correo de la sesión. Si la cuenta no se puede cambiar, el perfil vuelve a como estaba.
 */
export async function PUT(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await request.json()) ?? {};
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }

  const { id } = cuerpo;
  const nombres = texto(cuerpo.nombres);
  const apellidos = texto(cuerpo.apellidos);
  const nombreVisible = texto(cuerpo.display_name);
  const correo = texto(cuerpo.correo).toLowerCase();
  const cedula = texto(cuerpo.cedula).replace(/[\s.]/g, '') || null;
  const contrasena = typeof cuerpo.contrasena === 'string' ? cuerpo.contrasena : '';

  if (!Number.isSafeInteger(id)) return fallo('Falta el usuario', 400);
  if (!nombres || !apellidos) return fallo('Escribe los nombres y los apellidos', 400);
  if (!nombreVisible) return fallo('Escribe el nombre que se muestra', 400);
  if (!correoValido(correo)) return fallo('El correo no es válido', 400);
  if (contrasena && contrasena.length < CONTRASENA_MINIMA) return fallo(`La contraseña debe tener al menos ${CONTRASENA_MINIMA} caracteres`, 400);

  const db = getSupabaseAdmin();
  try {
    const { data: antes, error: errorAntes } = await db
      .from('Usuarios')
      .select('user_id, nombres, apellidos, display_name, correo, cedula')
      .eq('id', id)
      .maybeSingle();
    if (errorAntes) throw errorAntes;
    if (!antes) return fallo('Ese usuario ya no existe', 404);
    if (contrasena && !antes.user_id) return fallo('Este usuario no tiene cuenta para iniciar sesión', 400);

    const cambiaCorreo = correo !== antes.correo.trim().toLowerCase();
    if (cambiaCorreo) {
      const { data, error } = await perfilesConCorreo(correo);
      if (error) throw error;
      if (data.some(p => p.id !== id)) return fallo('Ya existe un usuario con ese correo. Búscalo también en Inactivos', 409);
    }
    if (cedula && cedula !== antes.cedula) {
      const { data, error } = await db.from('Usuarios').select('id').eq('cedula', cedula);
      if (error) throw error;
      if (data.some(p => p.id !== id)) return fallo('Ya existe un usuario con esa cédula. Búscalo también en Inactivos', 409);
    }

    const { error: errorGuardar } = await db
      .from('Usuarios')
      .update({ nombres, apellidos, display_name: nombreVisible, cedula, ...(cambiaCorreo && { correo }) })
      .eq('id', id);
    if (errorGuardar) throw errorGuardar;

    let correoAcceso = correo;
    if (antes.user_id && (cambiaCorreo || contrasena)) {
      const { data, error } = await db.auth.admin.updateUserById(antes.user_id, {
        ...(cambiaCorreo && { email: correo, email_confirm: true }),
        ...(contrasena && { password: contrasena }),
      });
      if (error) {
        const { error: errorDeshacer } = await db.from('Usuarios').update(antes).eq('id', id);
        if (errorDeshacer) console.error('[Usuarios] El perfil quedó distinto a su cuenta:', id, errorDeshacer.message);
        if (error.code === 'email_exists') return fallo('Ese correo ya tiene otra cuenta de FIRPLAK', 409);
        if (error.code === 'weak_password') return fallo('La contraseña es muy débil. Usa una más larga o con números y símbolos', 400);
        throw error;
      }
      // En algunos usuarios el correo de la cuenta no es el del perfil
      correoAcceso = data.user.email || correo;
    }

    return NextResponse.json({ correo: correoAcceso });
  } catch (error) {
    console.error('[Usuarios] No se pudo editar el perfil:', error);
    return fallo('No se pudo guardar el perfil. Intenta de nuevo', 500);
  }
}
