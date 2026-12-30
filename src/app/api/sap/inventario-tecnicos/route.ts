import { NextResponse } from 'next/server';
import { exigirDesarrollador, asignadoPorArticulo, leerAsignacionesActivas } from '@/lib/inventarioTecnicosServidor';
import { obtenerArticulosBodega } from '@/lib/sapInventario';
import { BODEGA_TECNICOS, type ArticuloInventarioTecnicos } from '@/lib/inventarioTecnicos';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

// Inventario de los técnicos (solo lectura): artículos con movimiento en la bodega MP-07,
// con lo asignado a técnicos y lo disponible para asignar. Solo para el rol desarrollador.
export async function GET(request: Request) {
  const rechazo = await exigirDesarrollador(request);
  if (rechazo) return rechazo;

  try {
    const [articulos, asignaciones] = await Promise.all([
      obtenerArticulosBodega(BODEGA_TECNICOS),
      leerAsignacionesActivas(),
    ]);
    const asignado = asignadoPorArticulo(asignaciones);
    const lista: ArticuloInventarioTecnicos[] = articulos.map((a) => {
      const asig = asignado.get(a.codigo) || 0;
      return { ...a, asignado: asig, disponibleAsignar: a.enStock - asig };
    });
    // Un artículo asignado que ya no aparece en la bodega (sin movimiento en SAP) igual se muestra
    const codigos = new Set(articulos.map((a) => a.codigo));
    for (const f of asignaciones) {
      if (codigos.has(f.item_code)) continue;
      codigos.add(f.item_code);
      const asig = asignado.get(f.item_code) || 0;
      lista.push({
        codigo: f.item_code,
        nombre: f.item_name || '',
        unidad: f.unidad,
        enStock: 0,
        comprometido: 0,
        pedido: 0,
        disponible: 0,
        asignado: asig,
        disponibleAsignar: -asig,
      });
    }
    return NextResponse.json({ success: true, bodega: BODEGA_TECNICOS, articulos: lista });
  } catch (error) {
    console.error('Error consultando la bodega de técnicos en SAP:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Error consultando SAP' }, { status: 500 });
  }
}
