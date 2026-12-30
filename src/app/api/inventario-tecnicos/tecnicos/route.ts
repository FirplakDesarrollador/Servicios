import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirDesarrollador } from '@/lib/inventarioTecnicosServidor';
import { rolEsTecnico, type TecnicoInventario } from '@/lib/inventarioTecnicos';

export const dynamic = 'force-dynamic';

// Personas activas cuyo rol contiene "técnico" (solo lectura): solo nombre y rol. Solo para el rol desarrollador.
export async function GET(request: Request) {
  const rechazo = await exigirDesarrollador(request);
  if (rechazo) return rechazo;

  try {
    const admin = getSupabaseAdmin();
    const { data: usuarios, error } = await admin
      .from('Usuarios')
      .select('id, nombres, apellidos, display_name, rol, activo')
      .eq('activo', true);
    if (error) throw new Error(error.message);

    const tecnicos = (usuarios || []).filter((u) => rolEsTecnico(u.rol));
    const lista: TecnicoInventario[] = tecnicos
      .map((u) => ({
        id: u.id,
        nombre: [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || u.display_name || `Usuario ${u.id}`,
        rol: String(u.rol),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

    return NextResponse.json({ success: true, tecnicos: lista });
  } catch (error) {
    console.error('Error consultando los técnicos:', error);
    return NextResponse.json({ success: false, error: 'No se pudo consultar la lista de técnicos' }, { status: 500 });
  }
}
