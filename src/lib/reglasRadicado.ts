// Reglas de negocio para cerrar un radicado (Mesa de Atención al Cliente).

// Se cuentan productos distintos (líneas), no unidades: un cliente puede comprar 240 unidades de un
// producto y reportar novedad en una sola; ese radicado es válido.
const totalProductos = (productos: unknown): number => (Array.isArray(productos) ? productos.length : 0);

/**
 * Un radicado no se puede cerrar sin producto de compra, ni con menos productos con novedad que
 * productos comprados (cada producto comprado debe tener al menos un producto con novedad; una
 * compra puede tener varias piezas afectadas). Devuelve los incumplimientos, vacío si cumple.
 */
export function incumplimientosProductos(productosCompra: unknown, productosNovedad: unknown): string[] {
    const compra = totalProductos(productosCompra);
    const novedad = totalProductos(productosNovedad);
    if (compra === 0) return ['Producto de compra (todo radicado debe tener al menos uno)'];
    if (novedad < compra) {
        return [`Productos con novedad: hay ${compra} de compra y solo ${novedad} con novedad. Deben ser igual o más que los comprados`];
    }
    return [];
}

const vacio = (v: unknown): boolean => v === null || v === undefined || String(v).trim() === '';

/** Datos del radicado que se exigen para cerrarlo (los de la pestaña Clasificación y la OV). */
export interface DatosCierre {
    orden_venta?: unknown;
    vendedor_id?: unknown;
    fecha_verificacion?: unknown;
    valor_servicio?: unknown;
    valor_flete?: unknown;
    valor_producto?: unknown;
}

/**
 * Campos obligatorios para cerrar un radicado (botón Cerrar o registrar la Fecha de Verificación):
 * Orden de Venta, Vendedor, Fecha de Verificación, Valor Servicio, Valor Flete, Valor Producto (0 es
 * un valor válido) y, por cada producto con novedad, Fecha de Compra, Fecha de Fabricación y al
 * menos un Defecto con su Responsable. Familia y Planta se validan aparte contra las opciones del
 * clasificador. Devuelve los incumplimientos, vacío si cumple.
 */
export function camposFaltantesCierre(datos: DatosCierre, productosNovedad: unknown): string[] {
    const faltan: string[] = [];
    if (vacio(datos.orden_venta)) faltan.push('Orden de Venta (OV)');
    if (vacio(datos.vendedor_id)) faltan.push('Vendedor');
    if (vacio(datos.fecha_verificacion)) faltan.push('Fecha de Verificación');
    if (vacio(datos.valor_servicio)) faltan.push('Valor Servicio');
    if (vacio(datos.valor_flete)) faltan.push('Valor Flete');
    if (vacio(datos.valor_producto)) faltan.push('Valor Producto');

    const productos: any[] = Array.isArray(productosNovedad) ? productosNovedad : [];
    const nombre = (p: any, i: number) => `producto #${i + 1} (${p?.referencia || p?.sku || 'sin referencia'})`;
    productos.forEach((p: any, i: number) => {
        const campos: string[] = [];
        if (vacio(p?.fecha_compra)) campos.push('Fecha de Compra');
        if (vacio(p?.fecha_fabricacion)) campos.push('Fecha de Fabricación');
        const problemas: any[] = Array.isArray(p?.problemas) ? p.problemas : [];
        if (problemas.length === 0) campos.push('Defecto y Responsable');
        else {
            if (problemas.some((pr: any) => vacio(pr?.tipo_problema_id))) campos.push('Defecto');
            if (problemas.some((pr: any) => vacio(pr?.responsable_problema_id))) campos.push('Responsable');
        }
        if (campos.length > 0) faltan.push(`${campos.join(', ')} del ${nombre(p, i)}`);
    });
    return faltan;
}

// ── Categorización: la Planta y la Familia las define cada agente ──────────────────────────────────
// El catálogo de productos trae planta (en mayúsculas: MARMOL, FIBRA, MUEBLES). Ese dato no es una
// categorización: un producto con novedad nace vacío hasta que el agente lo clasifique y guarde.
const PLANTAS_DEL_CLASIFICADOR = ['Marmol', 'Muebles', 'Fibra', 'Comercializado', 'Servicios', 'RTM', 'Quarztone'];

/** Producto con novedad recién agregado: sin planta ni familia, a la espera del agente. */
export function sinCategorizar<T extends Record<string, any>>(producto: T): Omit<T, 'planta' | 'familia'> {
    const { planta: _planta, familia: _familia, ...resto } = producto;
    return resto;
}

/**
 * Radicados ya creados: si nunca se clasificó (no tiene familia) y su planta no es una opción del
 * clasificador, esa planta vino del catálogo y se trata como vacía.
 */
export function sinPlantaDeCatalogo<T extends Record<string, any>>(producto: T): T {
    if (!producto?.familia && producto?.planta && !PLANTAS_DEL_CLASIFICADOR.includes(producto.planta)) {
        return { ...producto, planta: '' };
    }
    return producto;
}
