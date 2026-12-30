import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseAdmin';
import { fetchProductos } from '@/lib/reportingApi';

const BATCH_SIZE = 500;

export const maxDuration = 300;

// Valores del enum product_group en Supabase. Un valor fuera de esta lista hace
// fallar la tanda completa del upsert, por eso se filtra antes.
const GRUPOS_VALIDOS = new Set([
  'BANERA', 'BANO', 'COCINAS', 'EXHIBIDOR', 'GRIFERIA', 'HIDROEMP', 'HIDROPOR',
  'MPDIRECT', 'PLOMERIA', 'REPUESTO', 'ROPAS', 'SERVICIOS', 'ZOCALOS', 'QUARTZSTONE',
  'WELLNESS',
]);

// Nombres que usa SAP distintos al enum de Supabase.
const ALIAS_GRUPO: Record<string, string> = {
  EXHIBICN: 'EXHIBIDOR',
};

// SAP devuelve "BAÑO", "BAÑERA"; el enum no tiene tildes ni eñes.
function normalizeGrupo(value: unknown): string {
  const g = String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();
  return ALIAS_GRUPO[g] ?? g;
}

type ProductoRow = { sku: string; nombre: string; grupo: string; planta?: string };

// Origen: Reporting API /api/v1/productos (tabla Informe_productos, que se carga desde SAP cada día a las 5:00).
// Solo se sincronizan sku, nombre, grupo y planta. El resto de columnas de Productos
// (precio, código de barras, colores, diseños, medidas) no se tocan.
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  const secret = process.env.CRON_SECRET;
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startTime = Date.now();

  try {
    const { filas: rows, loadedAt } = await fetchProductos();
    console.log(`[sync-productos] Filas recibidas: ${rows.length}`);

    if (rows.length === 0) {
      throw new Error('La Reporting API devolvió 0 productos; no se actualiza nada');
    }

    // Si el endpoint cambia de columnas, abortar en vez de escribir basura.
    const faltantes = ['itemCode', 'itemDescription', 'group', 'plant'].filter(c => !(c in rows[0]));
    if (faltantes.length) {
      throw new Error(`La Reporting API no trae las columnas: ${faltantes.join(', ')}`);
    }

    // Deduplica por SKU (quitando espacios) y separa filas con grupo desconocido.
    const porSku = new Map<string, ProductoRow>();
    const gruposDesconocidos: Record<string, number> = {};
    for (const r of rows) {
      const sku = String(r.itemCode ?? '').trim();
      if (!sku) continue;
      const grupo = normalizeGrupo(r.group);
      if (!GRUPOS_VALIDOS.has(grupo)) {
        const k = grupo || '(vacío)';
        gruposDesconocidos[k] = (gruposDesconocidos[k] ?? 0) + 1;
        continue;
      }
      const planta = String(r.plant ?? '').trim();
      porSku.set(sku, { sku, nombre: String(r.itemDescription ?? '').trim(), grupo, ...(planta ? { planta } : {}) });
    }
    const productos = Array.from(porSku.values());

    const { searchParams } = new URL(request.url);
    if (searchParams.get('dry') === '1') {
      return NextResponse.json({
        success: true,
        recibidas: rows.length,
        fuente_cargada_en: loadedAt,
        a_sincronizar: productos.length,
        grupos_desconocidos: gruposDesconocidos,
        sample: productos[0] ?? null,
      });
    }

    // Filas sin planta se suben aparte y sin esa columna, para no borrar la planta ya cargada.
    const conPlanta = productos.filter(p => p.planta);
    const sinPlanta = productos.filter(p => !p.planta);

    let upserted = 0;
    const errores: string[] = [];
    for (const lote of [conPlanta, sinPlanta]) {
      for (let i = 0; i < lote.length; i += BATCH_SIZE) {
        const batch = lote.slice(i, i + BATCH_SIZE);
        const { error } = await getSupabaseAdmin()
          .from('Productos')
          .upsert(batch, { onConflict: 'sku' });
        if (error) {
          console.error(`[sync-productos] Error en upsert (batch ${i}):`, error.message);
          errores.push(error.message);
        } else {
          upserted += batch.length;
        }
      }
    }

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
    const result = {
      success: errores.length === 0,
      recibidas: rows.length,
      fuente_cargada_en: loadedAt,
      upserted,
      sin_planta: sinPlanta.length,
      grupos_desconocidos: gruposDesconocidos,
      errores: errores.slice(0, 5),
      elapsed_seconds: elapsed,
    };
    console.log('[sync-productos] Completado:', JSON.stringify(result));

    return NextResponse.json(result, { status: errores.length ? 500 : 200 });
  } catch (error: any) {
    console.error('[sync-productos] Error:', error.message);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
