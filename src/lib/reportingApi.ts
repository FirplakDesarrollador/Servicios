// Reporting API de Firplak (repositorio firplak-reporting-api): lee las tablas de informes de SQL Server
// que se cargan desde SAP. Es la misma fuente de Indicadores Firplak. Solo servidor.

const PAGE_SIZE = 1000;
const MAX_INTENTOS = 3;

export type FilaVentaDetalle = {
  company: string | null;
  documentType: string | null;
  docEntry: number;
  lineNum: number;
  docNum: number;
  date: string;
  seniorSeller: string | null;
  juniorSeller: string | null;
  channel: string | null;
  zone: string | null;
  territory: string | null;
  customerGroup: string | null;
  customerSubgroup: string | null;
  customerCode: string | null;
  customer: string | null;
  storeCode: string | null;
  store: string | null;
  costCenter: string | null;
  itemGroup: string | null;
  family: string | null;
  itemCode: string | null;
  itemDescription: string | null;
  quantity: number | null;
  price: number | null;
  discountPercent: number | null;
  netPrice: number | null;
  valueTotal: number | null;
  unitCost: number | null;
  costTotal: number | null;
  project: string | null;
  city: string | null;
  phone: string | null;
  noveltyEndDate: string | null;
  customerSegment: string | null;
  customerStrategy: string | null;
  customerType: string | null;
  creditCode: string | null;
  creditType: string | null;
  creditConceptCode: string | null;
  creditConcept: string | null;
  comments: string | null;
};

type Pagina<T> = {
  rows: T[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  loadedAt: string | null;
};

async function fetchReporting<T>(path: string, params: Record<string, string>): Promise<Pagina<T>> {
  const baseUrl = process.env.REPORTING_API_URL?.trim().replace(/\/+$/, '');
  const token = process.env.REPORTING_API_TOKEN?.trim();
  if (!baseUrl || !token) {
    throw new Error('Faltan las variables REPORTING_API_URL o REPORTING_API_TOKEN');
  }

  const url = `${baseUrl}${path}?${new URLSearchParams(params)}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    throw new Error(`No se pudo conectar con la Reporting API: ${err.cause?.code || err.name}`);
  }
  if (!res.ok) {
    throw new Error(`Reporting API ${path} respondió ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const data = (await res.json()) as Pagina<T>;
  if (!Array.isArray(data?.rows) || !data.pagination) {
    throw new Error(`Reporting API ${path} devolvió una respuesta con otro formato`);
  }
  return data;
}

/** Rangos mensuales [desde, hasta] que cubren el periodo. */
export function mesesEntre(desde: string, hasta: string): [string, string][] {
  const meses: [string, string][] = [];
  for (let inicio = desde; inicio <= hasta; ) {
    const [anio, mes] = inicio.split('-').map(Number);
    const fin = new Date(Date.UTC(anio, mes, 0)).toISOString().slice(0, 10);
    meses.push([inicio, fin < hasta ? fin : hasta]);
    inicio = new Date(Date.UTC(anio, mes, 1)).toISOString().slice(0, 10);
  }
  return meses;
}

// Las tablas se recargan solas durante el día. Si una cambia mientras se pagina, sobran o faltan filas:
// se compara contra el total y se vuelve a leer.
async function leerTodo<T>(path: string, params: Record<string, string>, clave: (fila: T) => string) {
  for (let intento = 1; intento <= MAX_INTENTOS; intento++) {
    const porClave = new Map<string, T>();
    let total = -1;
    let cambio = false;
    let loadedAt: string | null = null;
    for (let page = 1; ; page++) {
      const data = await fetchReporting<T>(path, { ...params, page: String(page), pageSize: String(PAGE_SIZE) });
      if (total === -1) total = data.pagination.total;
      loadedAt = data.loadedAt;
      if (data.pagination.total !== total) { cambio = true; break; }
      for (const fila of data.rows) porClave.set(clave(fila), fila);
      if (page >= data.pagination.totalPages) break;
    }
    if (!cambio && porClave.size === total) return { filas: [...porClave.values()], loadedAt };
  }
  throw new Error(`Los datos de ${path} cambiaron mientras se leían (${MAX_INTENTOS} intentos)`);
}

const ventasDelMes = (desde: string, hasta: string) =>
  leerTodo<FilaVentaDetalle>(
    '/api/v1/ventas-detalle',
    { fechaDesde: desde, fechaHasta: hasta, compania: 'Firplak' },
    (r) => `${r.company}|${r.documentType}|${r.docEntry}|${r.lineNum}`,
  );

export type FilaProducto = { itemCode: string; itemDescription: string; group: string; plant: string };

/** Maestro de artículos de SAP con grupo y planta. */
export async function fetchProductos() {
  return leerTodo<FilaProducto>('/api/v1/productos', {}, (r) => r.itemCode);
}

/** Líneas de factura y nota crédito de Firplak (sin Viventta) entre dos fechas AAAA-MM-DD, inclusivas. */
export async function fetchVentasDetalle(desde: string, hasta: string) {
  const meses = mesesEntre(desde, hasta);
  const partes: Awaited<ReturnType<typeof ventasDelMes>>[] = new Array(meses.length);
  let siguiente = 0;
  const lector = async () => {
    while (siguiente < meses.length) {
      const i = siguiente++;
      partes[i] = await ventasDelMes(...meses[i]);
    }
  };
  await Promise.all([lector(), lector(), lector()]);
  return {
    filas: partes.flatMap((p) => p.filas),
    cargadoEn: partes.map((p) => p.loadedAt).filter(Boolean).sort().at(-1) ?? null,
  };
}
