import type { FilaVentaDetalle } from '@/lib/reportingApi';

// Convierte las líneas de Informe_ventas (Reporting API) en filas de la tabla Ventas de Supabase.
// La fuente no trae planta ni componente: salen del código del grupo de artículo (BAN03, COC01...).
// Mismas reglas de dbo.FIR_Ventas_MDRC, el procedimiento que usaba el origen anterior (FastAPI /ventasmac).

type Componente = { nombre: string; planta: string; parte: number };

const CODIGOS_POR_PLANTA: Record<string, string> = {
  Marmol: 'BAN01 BAN02 BAN28 BAN29 BAN34 COC04 COC05 COC07 ROP01 ROP02 ROP06 ROP14 ZNOPE',
  Fibra: 'BAN07 BAN08 EST01 HEM01 HEM02 HEM03 HEM04 HEM05 HEM06 HPT01 HPT02 HPT03 HPT05 HPT06 HPT07 HPT08 HPT09 MPD03 OUT01 PAP03 TIN01 TIN02 TIN03',
  Servicios: 'EMP02 INS01 INS02 INS03 IPR01 IPR02 MPD04 MPD09 OMP03 OMP04 PER01 PLM03 PRD01 PYM01 REP01 REP02 REP03',
  Comercializado: 'ACC01 BAN09 BAN10 BAN11 BAN19 CIV01 COC06 EMP04 EXH01 GRI01 GRI02 GRI03 GRI04 HCM01 IPR03 MPD05 MPD06 MPD07 OMP02 PLM01 PLM02 REV01 REV02 ROP08 SMC01',
  Muebles: 'BAN05 BAN06 BAN12 BAN15 BAN16 BAN22 BAN23 BAN24 BAN27 BAN30 BAN31 CLO01 COC01 COC02 COC08 COC09 PYM02 ROP03 ROP07 ROP10 ROP11 ROP12',
  Quarztone: 'QUA01 QUA02 QUA03',
  RTM: 'CIV02 CIV03',
};

const PLANTA_POR_CODIGO = new Map<string, string | null>([
  ...Object.entries(CODIGOS_POR_PLANTA).flatMap(([planta, codigos]) =>
    codigos.split(' ').map((c): [string, string] => [c, planta])),
  // Conocidos, pero el origen anterior tampoco les asignaba planta.
  ['COC10', null],
  ['COC11', null],
]);

const par = (nombre: string, parteMarmol: number, mueble = 'MUEBLE'): Componente[] => [
  { nombre, planta: 'Marmol', parte: parteMarmol },
  { nombre: mueble, planta: 'Muebles', parte: 1 - parteMarmol },
];

// Parte del valor y del costo de cada componente. La cantidad se divide en partes iguales.
export const KITS: Record<string, Componente[]> = {
  BAN03: par('LAVAMANOS FIRPLAK', 0.55),
  BAN04: par('LAVAMANOS ECO', 0.4),
  BAN13: par('LAVAMANOS', 0.45, 'MUEBLE CLASS'),
  BAN17: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.45 },
    { nombre: 'MUEBLE', planta: 'Comercializado', parte: 0.55 },
  ],
  // Las partes suman 1,02 en el procedimiento original; se dejó igual.
  BAN18: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.3 },
    { nombre: 'MUEBLE', planta: 'Muebles', parte: 0.43 },
    { nombre: 'PLOMERIA', planta: 'Comercializado', parte: 0.02 },
    { nombre: 'GRIFERIA', planta: 'Comercializado', parte: 0.22 },
    { nombre: 'MATERIA PRIMA', planta: 'Comercializado', parte: 0.05 },
  ],
  BAN20: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.18 },
    { nombre: 'MUEBLE', planta: 'Muebles', parte: 0.19 },
    { nombre: 'GRIFERIA', planta: 'Comercializado', parte: 0.03 },
    { nombre: 'PLOMERIA', planta: 'Comercializado', parte: 0.02 },
    { nombre: 'MATERIA PRIMA', planta: 'Comercializado', parte: 0.02 },
    { nombre: 'PPRD01', planta: 'Comercializado', parte: 0.56 },
  ],
  BAN21: par('LAVAMANOS', 0.45),
  BAN25: par('LAVAMANOS', 0.4),
  BAN26: par('LAVAMANOS', 0.55),
  ROP04: par('LAVARROPAS AQUA', 0.5),
  ROP05: par('LAVARROPAS ECO', 0.4),
  ROP09: par('LAVARROPAS PRO', 0.45),
  ROP13: par('LAVARROPAS VERSA', 0.4),
  BAN32: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.75 },
    { nombre: 'TAPA', planta: 'RTM', parte: 0.25 },
  ],
  BAN33: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.53 },
    { nombre: 'MUEBLE', planta: 'Muebles', parte: 0.45 },
    { nombre: 'MATERIA PRIMA', planta: 'Comercializado', parte: 0.02 },
  ],
  GRI05: [
    { nombre: 'MATERIA PRIMA', planta: 'Comercializado', parte: 0.1 },
    { nombre: 'PLOMERIA', planta: 'Comercializado', parte: 0.3 },
    { nombre: 'GRIFERIA', planta: 'Comercializado', parte: 0.6 },
  ],
  COC03: [
    { nombre: 'CUBIERTA', planta: 'Comercializado', parte: 0.24 },
    { nombre: 'MUEBLE SUPERIOR', planta: 'Muebles', parte: 0.24 },
    { nombre: 'MUEBLE INFERIOR', planta: 'Muebles', parte: 0.28 },
    { nombre: 'MESON COCINA', planta: 'RTM', parte: 0.24 },
  ],
  QUA04: [
    { nombre: 'LAVAMANOS', planta: 'Marmol', parte: 0.25 },
    { nombre: 'MUEBLE', planta: 'Muebles', parte: 0.42 },
    { nombre: 'MESON', planta: 'RTM', parte: 0.33 },
  ],
};

const codigoGrupo = (grupo: string | null) => String(grupo ?? '').trim().toUpperCase().slice(0, 5);

/** false si el grupo de artículo no está en las reglas: su venta queda sin planta. */
export const grupoConocido = (grupo: string | null) => {
  const codigo = codigoGrupo(grupo);
  return codigo in KITS || PLANTA_POR_CODIGO.has(codigo);
};

// "Nota Crédito" -> "NOTA CREDITO", como ya está guardado en Ventas.
const tipoDocumento = (tipo: string | null) =>
  String(tipo ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();

// Se factura por valor, no por unidades: su cantidad no cuenta.
const ARTICULO_SIN_CANTIDAD = 'VZNOPE-0011-000-0000';

const redondear = (n: number) => Math.round(n * 1e4) / 1e4;

/** Filas de Ventas de una línea: una por componente si es kit, ninguna si la línea no tiene valor. */
export function filasVenta(r: FilaVentaDetalle) {
  if (!r.valueTotal) return [];
  const codigo = codigoGrupo(r.itemGroup);
  const tipo = tipoDocumento(r.documentType);
  // Las notas crédito restan siempre, venga como venga el signo de la fuente.
  const conSigno = (n: number | null) => {
    if (n === null) return null;
    return tipo.startsWith('NOTA') ? -Math.abs(n) : n;
  };
  const cantidad = r.itemCode === ARTICULO_SIN_CANTIDAD ? 0 : conSigno(r.quantity);
  const valor = conSigno(r.valueTotal);
  const costo = conSigno(r.costTotal);

  const componentes: { nombre: string | null; planta: string | null; parte: number }[] =
    KITS[codigo] ?? [{ nombre: null, planta: PLANTA_POR_CODIGO.get(codigo) ?? null, parte: 1 }];

  return componentes.map((c) => {
    const valorParte = valor === null ? null : redondear(valor * c.parte);
    const costoParte = costo === null ? null : redondear(costo * c.parte);
    const contribucion = valorParte === null || costoParte === null ? null : redondear(valorParte - costoParte);
    return {
      tipo_documento: tipo,
      fecha_contabilizacion: r.date,
      num_documento: r.docNum,
      vendedor_senior: r.seniorSeller,
      vendedor_junior: r.juniorSeller,
      tipo_venta: r.channel,
      zona: r.zone,
      territorio: r.territory,
      grupo_cliente: r.customerGroup,
      subgrupo_cliente: r.customerSubgroup,
      cod_cliente: r.customerCode,
      nombre_cliente: r.customer,
      codigo_punto_venta: r.storeCode,
      descripcion_punto_venta: r.store,
      centro_costos: r.costCenter,
      grupo_articulo: r.itemGroup,
      familia: r.family,
      codigo_articulo: r.itemCode,
      descripcion_articulo: r.itemDescription,
      planta: c.planta,
      componente_kit: c.nombre,
      cantidad: cantidad === null ? null : redondear(cantidad / componentes.length),
      precio_venta: r.price,
      descuento_pct: r.discountPercent,
      precio_tras_descuento: r.netPrice,
      valor_total: valorParte,
      costo: r.unitCost,
      costo_total: costoParte,
      contribucion_bruta: contribucion,
      margen_bruta: contribucion === null || !valorParte ? null : redondear(contribucion / valorParte),
      obra: r.project,
      ciudad: r.city,
      telefono: r.phone,
      fecha_fin_novedad: r.noveltyEndDate,
      segmento_cliente: r.customerSegment,
      estrategia_cliente: r.customerStrategy,
      tipo_cliente: r.customerType,
      codigo_tipo_nc: r.creditCode,
      tipos_nc: r.creditType,
      codigo_concepto_nc: r.creditConceptCode,
      conceptos_notas_credito: r.creditConcept,
      comentarios: r.comments,
    };
  });
}

export type FilaVenta = ReturnType<typeof filasVenta>[number];
