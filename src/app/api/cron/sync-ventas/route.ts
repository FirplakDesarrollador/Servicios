import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchVentasDetalle } from '@/lib/reportingApi';
import { filasVenta, grupoConocido } from '@/lib/ventasSap';

// Origen: Reporting API /api/v1/ventas-detalle (tabla Informe_ventas, que se carga desde SAP cada 15 minutos).
// ?dry=1 lee y compara contra lo cargado, sin escribir.

const BATCH_SIZE = 500;
// Primer día que guarda la tabla Ventas.
const VENTAS_DESDE = '2026-01-01';
// Si más de esta parte de las líneas trae un grupo de artículo sin regla, cambió la fuente: no se escribe.
const MAX_SIN_REGLA = 0.05;

export const maxDuration = 300;

type TotalMes = { filas: number; valor: number };

function sumarMes(meses: Record<string, TotalMes>, fecha: string | null, valor: number | null) {
  const mes = String(fecha ?? '').slice(0, 7) || '(sin fecha)';
  const total = (meses[mes] ??= { filas: 0, valor: 0 });
  total.filas++;
  total.valor += Number(valor ?? 0);
}

async function mesesCargados() {
  const meses: Record<string, TotalMes> = {};
  let ultimoId = 0;
  for (;;) {
    const { data, error } = await getSupabaseAdmin()
      .from('Ventas')
      .select('id, fecha_contabilizacion, valor_total')
      .gt('id', ultimoId)
      .order('id', { ascending: true })
      .limit(1000);
    if (error) throw new Error(`Error leyendo Ventas: ${error.message}`);
    if (!data?.length) return meses;
    for (const r of data) sumarMes(meses, r.fecha_contabilizacion, r.valor_total);
    ultimoId = data[data.length - 1].id;
  }
}

export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startTime = Date.now();

  try {
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
    const { filas: lineas, cargadoEn } = await fetchVentasDetalle(VENTAS_DESDE, hoy);

    // Una respuesta vacía casi seguro es una falla de la fuente: no se toca la tabla.
    if (lineas.length === 0) {
      throw new Error('ventas-detalle devolvió 0 líneas; no se reemplaza la tabla Ventas');
    }

    const gruposSinRegla: Record<string, number> = {};
    for (const l of lineas) {
      if (grupoConocido(l.itemGroup)) continue;
      const grupo = l.itemGroup ?? '(vacío)';
      gruposSinRegla[grupo] = (gruposSinRegla[grupo] ?? 0) + 1;
    }
    const sinRegla = Object.values(gruposSinRegla).reduce((a, b) => a + b, 0);
    const filas = lineas.flatMap(filasVenta);

    const { searchParams } = new URL(request.url);
    if (searchParams.get('dry') === '1') {
      const nuevo: Record<string, TotalMes> = {};
      for (const f of filas) sumarMes(nuevo, f.fecha_contabilizacion, f.valor_total);
      return NextResponse.json({
        success: true,
        lineas: lineas.length,
        filas: filas.length,
        fuente_cargada_en: cargadoEn,
        grupos_sin_regla: gruposSinRegla,
        por_mes: { nuevo, cargado: await mesesCargados() },
        sample: filas[0],
      });
    }

    if (sinRegla > lineas.length * MAX_SIN_REGLA) {
      throw new Error(`${sinRegla} de ${lineas.length} líneas traen un grupo de artículo sin regla; no se reemplaza la tabla Ventas`);
    }

    // Primero se inserta lo nuevo y al final se borra lo anterior: si algo falla, queda lo que había.
    const supabase = getSupabaseAdmin();
    const { data: ultima, error: idError } = await supabase
      .from('Ventas').select('id').order('id', { ascending: false }).limit(1).maybeSingle();
    if (idError) throw new Error(`Error leyendo Ventas: ${idError.message}`);
    const ultimoIdAnterior: number = ultima?.id ?? 0;

    for (let i = 0; i < filas.length; i += BATCH_SIZE) {
      const { error } = await supabase.from('Ventas').insert(filas.slice(i, i + BATCH_SIZE));
      if (error) {
        const { error: undoError } = await supabase.from('Ventas').delete().gt('id', ultimoIdAnterior);
        throw new Error(
          `Error insertando Ventas (fila ${i}): ${error.message}. ` +
          (undoError ? `No se pudo deshacer: ${undoError.message}` : 'Se conservan las ventas anteriores'),
        );
      }
    }

    const { error: deleteError } = await supabase.from('Ventas').delete().lte('id', ultimoIdAnterior);
    if (deleteError) {
      // Sin este borrado las ventas quedarían dobles: se quita lo recién insertado.
      const { error: undoError } = await supabase.from('Ventas').delete().gt('id', ultimoIdAnterior);
      throw new Error(
        `Error borrando las ventas anteriores: ${deleteError.message}. ` +
        (undoError ? `Las ventas quedaron duplicadas: ${undoError.message}` : 'Se conservan las ventas anteriores'),
      );
    }

    const result = {
      success: true,
      lineas: lineas.length,
      inserted: filas.length,
      fuente_cargada_en: cargadoEn,
      grupos_sin_regla: gruposSinRegla,
      elapsed_seconds: ((Date.now() - startTime) / 1000).toFixed(1),
    };
    console.log('[sync-ventas] Completado:', JSON.stringify(result));

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[sync-ventas] Error:', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
