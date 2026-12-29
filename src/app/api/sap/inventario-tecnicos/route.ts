import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/sesionApi';
import { obtenerArticulosBodega } from '@/lib/sapInventario';

export const maxDuration = 60;

// Bodega "Servicios" en SAP
const BODEGA_TECNICOS = 'MP-07';

// Inventario de los técnicos (solo lectura): artículos con movimiento en la bodega MP-07.
export async function GET(request: Request) {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  try {
    return NextResponse.json({ success: true, articulos: await obtenerArticulosBodega(BODEGA_TECNICOS) });
  } catch (error) {
    console.error('Error consultando la bodega de técnicos en SAP:', error);
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : 'Error consultando SAP' }, { status: 500 });
  }
}
