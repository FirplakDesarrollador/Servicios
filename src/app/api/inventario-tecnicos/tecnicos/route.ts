import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { exigirDesarrollador } from '@/lib/inventarioTecnicosServidor';
import { rolEsTecnico, type TecnicoInventario } from '@/lib/inventarioTecnicos';

export const dynamic = 'force-dynamic';

// Personas activas cuyo rol contiene "técnico" (solo lectura). Solo para el rol desarrollador.
export async function GET(request: Request) {
  const rechazo = await exigirDesarrollador(request);
  if (rechazo) return rechazo;

  try {
    const admin = getSupabaseAdmin();
    const { data: usuarios, error } = await admin
      .from('Usuarios')
      .select('id, nombres, apellidos, display_name, correo, rol, activo')
      .eq('activo', true);
    if (error) throw new Error(error.message);

    const tecnicos = (usuarios || []).filter((u) => rolEsTecnico(u.rol));
    const ids = tecnicos.map((u) => u.id);

    // Zonas asignadas (Zonas_tecnicos -> Zonas), si las hay
    const zonasPorTecnico = new Map<number, string[]>();
    if (ids.length) {
      const { data: asignaciones, error: errorZonas } = await admin
        .from('Zonas_tecnicos')
        .select('tecnico_id, Zonas(zona)')
        .in('tecnico_id', ids);
      if (errorZonas) console.error('[Inventario Técnicos] No se pudieron leer las zonas:', errorZonas.message);
      for (const a of (asignaciones || []) as Array<{ tecnico_id: number; Zonas: { zona: string | null } | { zona: string | null }[] | null }>) {
        const z = Array.isArray(a.Zonas) ? a.Zonas[0] : a.Zonas;
        if (!z?.zona) continue;
        const lista = zonasPorTecnico.get(a.tecnico_id) || [];
        if (!lista.includes(z.zona)) lista.push(z.zona);
        zonasPorTecnico.set(a.tecnico_id, lista);
      }
    }

    const lista: TecnicoInventario[] = tecnicos
      .map((u) => ({
        id: u.id,
        nombre: [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || u.display_name || u.correo || `Usuario ${u.id}`,
        correo: u.correo || null,
        rol: String(u.rol),
        zonas: (zonasPorTecnico.get(u.id) || []).sort((a, b) => a.localeCompare(b, 'es')),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

    return NextResponse.json({ success: true, tecnicos: lista });
  } catch (error) {
    console.error('Error consultando los técnicos:', error);
    return NextResponse.json({ success: false, error: 'No se pudo consultar la lista de técnicos' }, { status: 500 });
  }
}
