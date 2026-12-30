import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirModulo } from '@/lib/sesionApi';

const fallo = (error: string, status: number) => NextResponse.json({ error }, { status });

/** Cambia los módulos de un rol. Un trigger de la base los copia a todos los usuarios con ese rol. */
export async function PATCH(request: Request) {
  const rechazo = await exigirModulo(request, 'Configuración');
  if (rechazo) return rechazo;

  let cuerpo: Record<string, unknown>;
  try {
    cuerpo = (await request.json()) ?? {};
  } catch {
    return fallo('Los datos no llegaron completos', 400);
  }

  const { id, modulos_defecto: modulos } = cuerpo;
  if (!Number.isSafeInteger(id)) return fallo('Falta el rol', 400);
  if (!Array.isArray(modulos) || !modulos.every(m => typeof m === 'string' && m.trim())) {
    return fallo('La lista de módulos no es válida', 400);
  }

  const { data, error } = await getSupabaseAdmin()
    .from('Roles')
    .update({ modulos_defecto: [...new Set(modulos)] })
    .eq('id', id)
    .select('id, modulos_defecto');
  if (error) {
    console.error('[Roles] No se pudieron guardar los módulos:', error.message);
    return fallo('No se pudieron guardar los cambios. Intenta de nuevo', 500);
  }
  if (!data.length) return fallo('Ese rol ya no existe', 404);
  return NextResponse.json(data[0]);
}
