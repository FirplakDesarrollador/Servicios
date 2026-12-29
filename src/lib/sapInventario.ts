// Stock e inventario: datos maestros de artículo de SAP Business One. Solo lectura.
import { sapGet, SapRequestError } from '@/lib/sapServiceLayer';

export interface ArticuloResumen {
  codigo: string;
  nombre: string;
  grupo: string | null;
  enStock: number;
  comprometido: number;
  pedido: number;
  disponible: number;
  unidad: string | null;
  activo: boolean;
  inventario: boolean;
  venta: boolean;
  compra: boolean;
}

export interface StockAlmacen {
  codigo: string;
  nombre: string;
  bloqueado: boolean;
  enStock: number;
  comprometido: number;
  pedido: number;
  disponible: number;
  costo: number | null;
  minimo: number;
  maximo: number;
}

export interface CampoArticulo {
  etiqueta: string;
  valor: string;
}

export interface ArticuloDetalle extends Omit<ArticuloResumen, 'inventario'> {
  esInventario: boolean;
  nombreExtranjero: string | null;
  almacenes: StockAlmacen[];
  precios: Array<{ lista: string; precio: number; moneda: string | null }>;
  general: CampoArticulo[];
  inventario: CampoArticulo[];
  planificacion: CampoArticulo[];
  propiedades: CampoArticulo[];
  comentarios: string | null;
}

const LISTA_SELECT = 'ItemCode,ItemName,ItemsGroupCode,QuantityOnStock,QuantityOrderedFromVendors,QuantityOrderedByCustomers,InventoryUOM,Valid,Frozen,InventoryItem,SalesItem,PurchaseItem';

const texto = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v).trim();
  return s === '' || s === '-1' ? null : s;
};
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
const odata = (s: string) => `'${s.replace(/'/g, "''")}'`;
const sino = (v: unknown) => (v === 'tYES' ? 'Sí' : v === 'tNO' ? 'No' : null);
const fecha = (v: unknown) => {
  const s = texto(v);
  if (!s) return null;
  const [y, m, d] = s.slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : s;
};

// Catálogos que casi no cambian: se guardan una hora en memoria
const UNA_HORA = 60 * 60 * 1000;
function catalogo(ruta: string, clave: string, valor: string) {
  let copia: { en: number; mapa: Map<string, string> } | null = null;
  return async () => {
    if (copia && Date.now() - copia.en < UNA_HORA) return copia.mapa;
    try {
      const datos = await sapGet<{ value: any[] }>(ruta, { maxPageSize: 5000 });
      copia = { en: Date.now(), mapa: new Map(datos.value.map((f) => [String(f[clave]), String(f[valor])])) };
      return copia.mapa;
    } catch {
      return copia?.mapa || new Map<string, string>();
    }
  };
}
const grupos = catalogo('ItemGroups?$select=Number,GroupName', 'Number', 'GroupName');
const bodegas = catalogo('Warehouses?$select=WarehouseCode,WarehouseName', 'WarehouseCode', 'WarehouseName');
const listasPrecio = catalogo('PriceLists?$select=PriceListNo,PriceListName', 'PriceListNo', 'PriceListName');
const fabricantes = catalogo('Manufacturers?$select=Code,ManufacturerName', 'Code', 'ManufacturerName');

function aResumen(raw: any, gruposMapa: Map<string, string>): ArticuloResumen {
  const enStock = numero(raw.QuantityOnStock);
  const comprometido = numero(raw.QuantityOrderedByCustomers);
  const pedido = numero(raw.QuantityOrderedFromVendors);
  return {
    codigo: raw.ItemCode,
    nombre: raw.ItemName || '',
    grupo: gruposMapa.get(String(raw.ItemsGroupCode)) || null,
    enStock,
    comprometido,
    pedido,
    // Misma fórmula de SAP: en stock - comprometido + pedido
    disponible: enStock - comprometido + pedido,
    unidad: texto(raw.InventoryUOM),
    activo: raw.Valid === 'tYES' && raw.Frozen !== 'tYES',
    inventario: raw.InventoryItem === 'tYES',
    venta: raw.SalesItem === 'tYES',
    compra: raw.PurchaseItem === 'tYES',
  };
}

/** Busca por descripción (todas las palabras, en cualquier orden) y por código; si llegan ambos, deben cumplirse. */
export async function buscarArticulos(descripcion: string, codigo: string): Promise<ArticuloResumen[]> {
  const d = descripcion.trim();
  const c = codigo.trim();
  if (d.length < 2 && c.length < 2) return [];
  const condiciones = [
    ...(d.length >= 2 ? d.split(/\s+/).map((palabra) => `contains(ItemName,${odata(palabra)})`) : []),
    ...(c.length >= 2 ? [`(contains(ItemCode,${odata(c)}) or BarCode eq ${odata(c)})`] : []),
  ];
  const filtro = condiciones.join(' and ');
  // Primero lo que hay en bodega: así el tope de 50 tampoco deja por fuera lo que tiene stock
  const parametros = new URLSearchParams({ $select: LISTA_SELECT, $filter: filtro, $orderby: 'QuantityOnStock desc,ItemCode', $top: '50' });
  const [datos, gruposMapa] = await Promise.all([
    sapGet<{ value: any[] }>(`Items?${parametros}`.replace(/\+/g, '%20'), { maxPageSize: 50 }),
    grupos(),
  ]);
  return datos.value.map((f) => aResumen(f, gruposMapa));
}

const COSTEO: Record<string, string> = { bis_MovingAverage: 'Promedio móvil', bis_Standard: 'Estándar', bis_FIFO: 'FIFO', bis_SNB: 'Por serie o lote' };
const PLANIFICACION: Record<string, string> = { bop_MRP: 'MRP', bop_None: 'Ninguno' };
const OBTENCION: Record<string, string> = { bom_Make: 'Fabricar', bom_Buy: 'Comprar' };
const EMISION: Record<string, string> = { im_Backflush: 'Notificación posterior', im_Manual: 'Manual' };
const LISTA_MATERIALES: Record<string, string> = { iNotATree: 'No tiene', iProductionTree: 'Producción', iSalesTree: 'Ventas', iAssemblyTree: 'Montaje', iTemplateTree: 'Plantilla' };
const TIPO_MATERIAL: Record<string, string> = { mt_FinishedGoods: 'Producto terminado', mt_GoodsInProcess: 'Producto en proceso', mt_RawMaterial: 'Materia prima' };

// ── Campos definidos por usuario ───────────────────────────────────────
// Nombres, orden y valores válidos salen de la definición de SAP (tabla OITM), igual que en su ventana.
interface DefinicionCampo {
  campo: string;
  etiqueta: string;
  valores: Map<string, string>;
  tablaVinculada: string | null;
}

let copiaDefiniciones: { en: number; lista: DefinicionCampo[] } | null = null;
async function definicionesCampos(): Promise<DefinicionCampo[]> {
  if (copiaDefiniciones && Date.now() - copiaDefiniciones.en < UNA_HORA) return copiaDefiniciones.lista;
  const parametros = new URLSearchParams({ $filter: "TableName eq 'OITM'", $orderby: 'FieldID' });
  const datos = await sapGet<{ value: any[] }>(`UserFieldsMD?${parametros}`.replace(/\+/g, '%20'), { maxPageSize: 500 });
  const lista = datos.value.map((f) => ({
    campo: `U_${f.Name}`,
    etiqueta: texto(f.Description) || String(f.Name),
    valores: new Map<string, string>((f.ValidValuesMD || []).map((v: any) => [String(v.Value), String(v.Description ?? v.Value)])),
    tablaVinculada: texto(f.LinkedTable),
  }));
  copiaDefiniciones = { en: Date.now(), lista };
  return lista;
}

// Valores que SAP toma de una tabla de usuario (por ejemplo, Color)
const copiasTablas = new Map<string, { en: number; mapa: Map<string, string> }>();
async function valoresTabla(tabla: string): Promise<Map<string, string>> {
  const copia = copiasTablas.get(tabla);
  if (copia && Date.now() - copia.en < UNA_HORA) return copia.mapa;
  try {
    const datos = await sapGet<{ value: any[] }>(`U_${tabla}?$select=Code,Name`, { maxPageSize: 5000 });
    const mapa = new Map<string, string>(datos.value.map((f) => [String(f.Code), String(f.Name)]));
    copiasTablas.set(tabla, { en: Date.now(), mapa });
    return mapa;
  } catch {
    return copia?.mapa || new Map<string, string>();
  }
}

// Los campos de usuario que le importan al negocio, con el nombre que tienen en SAP
const CAMPOS_IMPORTANTES = ['Color', 'Línea', 'Familia', 'TypeOC', 'Molde', 'Grupo', 'Garantia', 'Articulo TOC'];

async function camposDeUsuario(raw: any): Promise<CampoArticulo[]> {
  const definiciones = (await definicionesCampos()).filter((d) => CAMPOS_IMPORTANTES.includes(d.etiqueta));
  return Promise.all(definiciones.map(async (d) => {
    const crudo = raw[d.campo];
    const valor = crudo === null || crudo === undefined ? '' : String(crudo).trim();
    if (!valor) return { etiqueta: d.etiqueta, valor: '' };
    const tabla = d.tablaVinculada ? await valoresTabla(d.tablaVinculada) : null;
    return { etiqueta: d.etiqueta, valor: d.valores.get(valor) || tabla?.get(valor) || valor };
  }));
}

// ── Tabla maestra (búsqueda "*") ───────────────────────────────────────
// Todos los artículos con las columnas que usa el negocio, para copiar a Excel o descargar.
export type CeldaMaestra = string | number | null;
export interface TablaMaestra {
  columnas: Array<{ nombre: string; numerica: boolean }>;
  filas: CeldaMaestra[][];
  avisos: string[];
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Busca el campo de usuario por su descripción (o nombre técnico) en SAP, sin importar tildes ni mayúsculas. */
function buscarCampoUsuario(definiciones: DefinicionCampo[], candidatos: string[], parcial = false): DefinicionCampo | null {
  const claves = candidatos.map(normalizar);
  const sinEspacios = (s: string) => s.replace(/ /g, '');
  const exacto = definiciones.find((d) => claves.includes(normalizar(d.etiqueta)))
    || definiciones.find((d) => claves.map(sinEspacios).includes(sinEspacios(normalizar(d.campo.slice(2)))));
  if (exacto || !parcial) return exacto || null;
  return definiciones.find((d) => claves.some((c) => normalizar(d.etiqueta).includes(c))) || null;
}

// "Último precio determinado" (Last Evaluated Price, OITM.LstEvlPric): el nombre en el Service Layer cambia según la versión
const CANDIDATOS_ULTIMO_PRECIO = ['LastEvaluatedPrice', 'LastEvalPrice', 'LstEvlPric', 'LastRevaluatedPrice'];

let copiaClavesItem: { en: number; claves: Set<string> } | null = null;
async function clavesDeArticulo(): Promise<Set<string>> {
  if (copiaClavesItem && Date.now() - copiaClavesItem.en < UNA_HORA) return copiaClavesItem.claves;
  const datos = await sapGet<{ value: any[] }>('Items?$top=1', { maxPageSize: 1 });
  const claves = new Set<string>(Object.keys(datos.value[0] || {}));
  copiaClavesItem = { en: Date.now(), claves };
  return claves;
}

/** Una página de la tabla maestra. `total` y `siguiente` le dicen al navegador cuánto falta. */
export interface PaginaMaestra extends TablaMaestra {
  total: number | null;
  siguiente: number | null;
}

// Páginas cortas: SAP atiende de a una petición por sesión y así cada respuesta llega rápido y no choca con el tiempo máximo de Vercel
export const TAMANO_PAGINA_MAESTRA = 2000;
const DIEZ_MINUTOS = 10 * 60 * 1000;

interface PlanMaestro {
  select: string;
  avisos: string[];
  aFila: (raw: any) => CeldaMaestra[];
}

// Qué campos pedir y cómo leerlos: sale de la definición de SAP y se reutiliza una hora
let copiaPlan: { en: number; plan: PlanMaestro } | null = null;
let planEnCurso: Promise<PlanMaestro> | null = null;
function planMaestro(): Promise<PlanMaestro> {
  if (copiaPlan && Date.now() - copiaPlan.en < UNA_HORA) return Promise.resolve(copiaPlan.plan);
  if (!planEnCurso) {
    planEnCurso = construirPlanMaestro()
      .then((plan) => { copiaPlan = { en: Date.now(), plan }; return plan; })
      .finally(() => { planEnCurso = null; });
  }
  return planEnCurso;
}

const copiasPaginas = new Map<number, { en: number; pagina: PaginaMaestra }>();

export async function obtenerPaginaMaestra(skip: number): Promise<PaginaMaestra> {
  const copia = copiasPaginas.get(skip);
  if (copia && Date.now() - copia.en < DIEZ_MINUTOS) return copia.pagina;
  const plan = await planMaestro();
  const parametros = new URLSearchParams({
    $select: plan.select,
    $orderby: 'ItemCode',
    $top: String(TAMANO_PAGINA_MAESTRA),
    $skip: String(skip),
    ...(skip === 0 ? { $inlinecount: 'allpages' } : {}),
  });
  const datos = await sapGet<{ value: any[]; 'odata.count'?: number | string }>(`Items?${parametros}`.replace(/\+/g, '%20'), { maxPageSize: TAMANO_PAGINA_MAESTRA, timeoutMs: 55000 });
  const pagina: PaginaMaestra = {
    columnas: COLUMNAS_MAESTRAS,
    filas: datos.value.map(plan.aFila),
    avisos: plan.avisos,
    total: datos['odata.count'] !== undefined ? Number(datos['odata.count']) : null,
    siguiente: datos.value.length < TAMANO_PAGINA_MAESTRA ? null : skip + TAMANO_PAGINA_MAESTRA,
  };
  copiasPaginas.set(skip, { en: Date.now(), pagina });
  return pagina;
}

const COLUMNAS_MAESTRAS: TablaMaestra['columnas'] = [
  { nombre: 'Código', numerica: false },
  { nombre: 'Descripción del artículo', numerica: false },
  { nombre: 'En stock', numerica: true },
  { nombre: 'TypeOC', numerica: false },
  { nombre: 'Unidad de medida de compras', numerica: false },
  { nombre: 'Último precio determinado', numerica: true },
  { nombre: 'Tiempo lead', numerica: true },
  { nombre: 'Proveedor predeterminado', numerica: false },
  { nombre: 'Nivel de stock mínimo', numerica: true },
  { nombre: 'Grupo de artículos', numerica: false },
  { nombre: 'Artículo de venta', numerica: false },
  { nombre: 'Molde', numerica: false },
  { nombre: 'Cantidad por empaque (ventas)', numerica: true },
  { nombre: 'Familia', numerica: false },
  { nombre: 'Grupo', numerica: false },
  { nombre: 'Unidad de medida de ventas', numerica: false },
  { nombre: 'Descripción molde', numerica: false },
  { nombre: 'Nombre extranjero', numerica: false },
  { nombre: 'PLU del artículo', numerica: false },
  { nombre: 'Plantas', numerica: false },
];

async function construirPlanMaestro(): Promise<PlanMaestro> {
  const [claves, definiciones, gruposMapa] = await Promise.all([clavesDeArticulo(), definicionesCampos(), grupos()]);
  const avisos: string[] = [];

  const udf = (nombre: string, candidatos: string[], parcial = false) => {
    const d = buscarCampoUsuario(definiciones, candidatos, parcial);
    if (!d || !claves.has(d.campo)) {
      avisos.push(`No se encontró en SAP el campo "${nombre}".`);
      return null;
    }
    return d;
  };
  const typeOC = udf('TypeOC', ['TypeOC', 'Type OC']);
  const molde = udf('Molde', ['Molde']);
  const familia = udf('Familia', ['Familia']);
  const grupo = udf('Grupo', ['Grupo']);
  const descMolde = udf('Descripción molde', ['Descripción Molde', 'Decripción Molde', 'Descripcion del molde', 'Desc Molde', 'DescMolde'], true);
  const plu = udf('PLU del artículo', ['PLU DEL ARTICULO', 'PLU', 'PLU articulo'], true);
  const plantas = udf('Plantas', ['Plantas', 'Planta'], true);

  const ultimoPrecio = CANDIDATOS_ULTIMO_PRECIO.find((c) => claves.has(c)) || null;
  if (!ultimoPrecio) avisos.push('El Service Layer de SAP no expone el "Último precio determinado"; la columna sale vacía.');

  const estandar = ['ItemCode', 'ItemName', 'QuantityOnStock', 'PurchaseUnit', 'LeadTime', 'Mainsupplier', 'MinInventory', 'ItemsGroupCode', 'SalesItem', 'SalesQtyPerPackUnit', 'SalesUnit', 'ForeignName'];
  const usuario = [typeOC, molde, familia, grupo, descMolde, plu, plantas].filter((d): d is DefinicionCampo => !!d);
  const select = [...estandar.filter((c) => claves.has(c)), ...(ultimoPrecio ? [ultimoPrecio] : []), ...usuario.map((d) => d.campo)];

  // Valores legibles de los campos de usuario: lista de valores válidos o tabla vinculada
  const tablas = new Map<string, Map<string, string>>();
  await Promise.all(usuario.filter((d) => d.tablaVinculada).map(async (d) => tablas.set(d.campo, await valoresTabla(d.tablaVinculada as string))));
  const valorUsuario = (raw: any, d: DefinicionCampo | null): string | null => {
    if (!d) return null;
    const crudo = raw[d.campo];
    const v = crudo === null || crudo === undefined ? '' : String(crudo).trim();
    if (!v) return null;
    return d.valores.get(v) || tablas.get(d.campo)?.get(v) || v;
  };
  const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : numero(v));

  const aFila = (r: any): CeldaMaestra[] => [
    r.ItemCode,
    r.ItemName || null,
    num(r.QuantityOnStock),
    valorUsuario(r, typeOC),
    texto(r.PurchaseUnit),
    ultimoPrecio ? num(r[ultimoPrecio]) : null,
    num(r.LeadTime),
    texto(r.Mainsupplier),
    num(r.MinInventory),
    gruposMapa.get(String(r.ItemsGroupCode)) || null,
    sino(r.SalesItem),
    valorUsuario(r, molde),
    num(r.SalesQtyPerPackUnit),
    valorUsuario(r, familia),
    valorUsuario(r, grupo),
    texto(r.SalesUnit),
    valorUsuario(r, descMolde),
    texto(r.ForeignName),
    valorUsuario(r, plu),
    valorUsuario(r, plantas),
  ];

  return { select: select.join(','), avisos, aFila };
}

const campos = (lista: Array<[string, string | null | undefined]>): CampoArticulo[] =>
  lista.filter((c): c is [string, string] => !!c[1]).map(([etiqueta, valor]) => ({ etiqueta, valor }));

export interface LineaMateriales {
  codigo: string;
  nombre: string | null;
  cantidad: number;
  almacen: string | null;
  esArticulo: boolean;
}

export interface ListaMateriales {
  codigo: string;
  descripcion: string;
  cantidad: number;
  lineas: LineaMateriales[];
}

/** Lista de materiales de un artículo, un solo nivel como la ventana de SAP. Null si no tiene. */
export async function obtenerListaMateriales(codigo: string): Promise<ListaMateriales | null> {
  const parametros = new URLSearchParams({
    $select: 'TreeCode,ProductDescription,Quantity,ProductTreeLines',
    $filter: `TreeCode eq ${odata(codigo)}`,
  });
  const datos = await sapGet<{ value: any[] }>(`ProductTrees?${parametros}`.replace(/\+/g, '%20'), { maxPageSize: 1 });
  const arbol = datos.value[0];
  if (!arbol) return null;
  const lineas = [...(arbol.ProductTreeLines || [])]
    .sort((a: any, b: any) => numero(a.VisualOrder) - numero(b.VisualOrder))
    .map((l: any): LineaMateriales => ({
      codigo: l.ItemCode,
      nombre: l.ItemName ?? null,
      cantidad: numero(l.Quantity),
      almacen: l.Warehouse ?? null,
      esArticulo: !l.ItemType || l.ItemType === 'pit_Item',
    }));
  return { codigo: arbol.TreeCode, descripcion: arbol.ProductDescription || '', cantidad: numero(arbol.Quantity), lineas };
}

export async function obtenerArticulo(codigo: string): Promise<ArticuloDetalle | null> {
  let raw: any;
  try {
    raw = await sapGet(`Items(${odata(codigo)})`);
  } catch (err) {
    if (err instanceof SapRequestError && err.status === 404) return null;
    throw err;
  }
  const [gruposMapa, bodegasMapa, listasMapa, fabricantesMapa] = await Promise.all([grupos(), bodegas(), listasPrecio(), fabricantes()]);

  const almacenes: StockAlmacen[] = (raw.ItemWarehouseInfoCollection || [])
    .map((a: any) => {
      const enStock = numero(a.InStock);
      const comprometido = numero(a.Committed);
      const pedido = numero(a.Ordered);
      return {
        codigo: a.WarehouseCode,
        nombre: bodegasMapa.get(String(a.WarehouseCode)) || a.WarehouseCode,
        bloqueado: a.Locked === 'tYES',
        enStock,
        comprometido,
        pedido,
        disponible: enStock - comprometido + pedido,
        costo: numero(a.StandardAveragePrice) || null,
        minimo: numero(a.MinimalStock),
        maximo: numero(a.MaximalStock),
      };
    })
    .sort((a: StockAlmacen, b: StockAlmacen) => b.enStock - a.enStock || a.codigo.localeCompare(b.codigo));

  const precios = (raw.ItemPrices || [])
    .filter((p: any) => numero(p.Price) > 0)
    .map((p: any) => ({ lista: listasMapa.get(String(p.PriceList)) || `Lista ${p.PriceList}`, precio: numero(p.Price), moneda: texto(p.Currency) }));

  const propiedades = await camposDeUsuario(raw);

  return {
    ...aResumen(raw, gruposMapa),
    esInventario: raw.InventoryItem === 'tYES',
    nombreExtranjero: texto(raw.ForeignName),
    almacenes,
    precios,
    comentarios: texto(raw.User_Text),
    general: campos([
      ['Grupo de artículos', gruposMapa.get(String(raw.ItemsGroupCode))],
      ['Fabricante', numero(raw.Manufacturer) > 0 ? fabricantesMapa.get(String(raw.Manufacturer)) : null],
      ['Código de barras', texto(raw.BarCode)],
      ['Proveedor principal', texto(raw.Mainsupplier)],
      ['Catálogo de proveedor', texto(raw.SupplierCatalogNo)],
      ['Creado', fecha(raw.CreateDate)],
      ['Actualizado', fecha(raw.UpdateDate)],
    ]),
    inventario: campos([
      ['Unidad de inventario', texto(raw.InventoryUOM)],
      ['Unidad de venta', texto(raw.SalesUnit)],
      ['Unidad de compra', texto(raw.PurchaseUnit)],
      ['Método de costeo', COSTEO[raw.CostAccountingMethod] || texto(raw.CostAccountingMethod)],
      ['Costo promedio', numero(raw.MovingAveragePrice) ? String(numero(raw.MovingAveragePrice)) : null],
      ['Stock por almacén', sino(raw.ManageStockByWarehouse)],
      ['Stock mínimo', numero(raw.MinInventory) ? String(numero(raw.MinInventory)) : null],
      ['Stock máximo', numero(raw.MaxInventory) ? String(numero(raw.MaxInventory)) : null],
      ['Stock deseado', numero(raw.DesiredInventory) ? String(numero(raw.DesiredInventory)) : null],
    ]),
    planificacion: campos([
      ['Sistema de planificación', PLANIFICACION[raw.PlanningSystem] || texto(raw.PlanningSystem)],
      ['Método de obtención', OBTENCION[raw.ProcurementMethod] || texto(raw.ProcurementMethod)],
      ['Lista de materiales', LISTA_MATERIALES[raw.TreeType] || texto(raw.TreeType)],
      ['Método de emisión', EMISION[raw.IssueMethod] || texto(raw.IssueMethod)],
      ['Tipo de material', TIPO_MATERIAL[raw.MaterialType] || texto(raw.MaterialType)],
      ['Tiempo de entrega (días)', numero(raw.LeadTime) ? String(numero(raw.LeadTime)) : null],
      ['Cantidad mínima de pedido', numero(raw.MinOrderQuantity) ? String(numero(raw.MinOrderQuantity)) : null],
      ['Múltiplo de pedido', numero(raw.OrderMultiple) ? String(numero(raw.OrderMultiple)) : null],
    ]),
    propiedades,
  };
}

// ── Artículos de una bodega ────────────────────────────────────────────
export interface ArticuloBodega {
  codigo: string;
  nombre: string;
  unidad: string | null;
  enStock: number;
  comprometido: number;
  pedido: number;
  disponible: number;
}

/** Artículos de una bodega con existencias, comprometido o pedido. Los que están todo en cero no se traen. */
export async function obtenerArticulosBodega(bodega: string): Promise<ArticuloBodega[]> {
  const W = 'Items/ItemWarehouseInfoCollection';
  const primera =
    `$crossjoin(Items,${W})` +
    `?$expand=Items($select=ItemCode,ItemName,InventoryUOM),${W}($select=WarehouseCode,InStock,Committed,Ordered)` +
    `&$filter=Items/ItemCode eq ${W}/ItemCode and ${W}/WarehouseCode eq ${odata(bodega)}` +
    ` and (${W}/InStock ne 0 or ${W}/Committed ne 0 or ${W}/Ordered ne 0)`;

  const filas: ArticuloBodega[] = [];
  // El crossjoin puede repetir un artículo entre páginas: se deja una sola fila por código
  const vistos = new Set<string>();
  let ruta: string | null = encodeURI(primera).replace(/'/g, '%27');
  while (ruta) {
    const datos: any = await sapGet(ruta, { maxPageSize: 5000, timeoutMs: 55000 });
    for (const fila of datos.value || []) {
      const item = fila.Items;
      const stock = fila[W];
      if (!item?.ItemCode || !stock || vistos.has(item.ItemCode)) continue;
      vistos.add(item.ItemCode);
      const enStock = numero(stock.InStock);
      const comprometido = numero(stock.Committed);
      const pedido = numero(stock.Ordered);
      filas.push({
        codigo: item.ItemCode,
        nombre: item.ItemName || '',
        unidad: texto(item.InventoryUOM),
        enStock,
        comprometido,
        pedido,
        disponible: enStock - comprometido + pedido,
      });
    }
    const siguiente: string | undefined = datos['odata.nextLink'] || datos['@odata.nextLink'];
    ruta = siguiente ? siguiente.replace(/^.*\/b1s\/v[12]\//, '') : null;
  }
  // Primero lo que hay en existencia
  return filas.sort((a, b) => Number(b.enStock > 0) - Number(a.enStock > 0) || a.codigo.localeCompare(b.codigo));
}

/** Existencia (OnHand) de un artículo en una bodega. Solo lectura. Devuelve null si el artículo no existe. */
export async function obtenerStockArticuloBodega(
  codigo: string,
  bodega: string,
): Promise<{ codigo: string; nombre: string; unidad: string | null; enStock: number } | null> {
  let raw: { ItemCode?: string; ItemName?: string; InventoryUOM?: unknown; ItemWarehouseInfoCollection?: Array<{ WarehouseCode?: unknown; InStock?: unknown }> };
  try {
    raw = await sapGet(`Items(${odata(codigo)})?$select=ItemCode,ItemName,InventoryUOM,ItemWarehouseInfoCollection`);
  } catch (err) {
    if (err instanceof SapRequestError && err.status === 404) return null;
    throw err;
  }
  if (!raw?.ItemCode) return null;
  const almacen = (raw.ItemWarehouseInfoCollection || []).find((a) => String(a.WarehouseCode) === bodega);
  return {
    codigo: raw.ItemCode,
    nombre: raw.ItemName || '',
    unidad: texto(raw.InventoryUOM),
    enStock: almacen ? numero(almacen.InStock) : 0,
  };
}
