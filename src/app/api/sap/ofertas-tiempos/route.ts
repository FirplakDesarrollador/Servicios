import { NextResponse } from 'next/server';
import { exigirSesion } from '@/lib/sesionApi';
import { fetchApiSap } from '@/lib/apiSap';
import { procesarTiempos, type FilaApiTiempo } from '@/app/indicadores-mac/utils/ofertasTiempos';

// Tiempo de oferta confirmada a orden de venta (solo lectura), por fecha de confirmación:
//   ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// Fuente: API SAP /tiempo (cambios de estado de la oferta y la orden que salió de ella).

export const dynamic = 'force-dynamic';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const rechazo = await exigirSesion(request);
  if (rechazo) return rechazo;

  const { searchParams } = new URL(request.url);
  const desde = searchParams.get('desde') || '';
  const hasta = searchParams.get('hasta') || '';
  if (!FECHA.test(desde) || !FECHA.test(hasta)) {
    return NextResponse.json({ success: false, error: 'Fechas desde/hasta no válidas' }, { status: 400 });
  }

  try {
    const filas = (await fetchApiSap('/tiempo', 90000)) as FilaApiTiempo[];
    const tiempos = procesarTiempos(filas).filter((t) => {
      const dia = t.confirmada.slice(0, 10);
      return dia >= desde && dia <= hasta;
    });
    return NextResponse.json({ success: true, tiempos });
  } catch (error: any) {
    console.error('Error leyendo tiempos de ofertas (API SAP /tiempo):', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 502 });
  }
}
