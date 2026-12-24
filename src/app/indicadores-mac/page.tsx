'use client';

import React, { useEffect, useState, useMemo, useCallback, useRef, Suspense, lazy, useTransition, useDeferredValue } from 'react';

import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { sinPlantaDeCatalogo } from '@/lib/reglasRadicado';
import { RegistroMAC, FilterState, QRRRecord } from './types';
import Filters, { LiveFilters, LiveFiltersContext } from './components/Filters';
import { DownloadIcon, XIcon, ListFilterIcon, ArrowLeftIcon, LayoutDashboardIcon, ListChecksIcon, UsersIcon, FileTextIcon, MessageCircleIcon, ShieldCheckIcon, ReceiptTextIcon } from 'lucide-react';
import { CargaCasita, CargaEnLinea, CasitaMini } from '@/components/casita/Casita';
import DetalleRadicadosModal from './components/DetalleRadicadosModal';
import { getBusinessDaysDifference, addBusinessDays } from './utils/businessDays';
import { computeFilterViews, normalizeGrupo, normalizePlantaName } from './utils/filterEngine';
import { CATEGORIAS, categoriaDeProblema } from './utils/categoriasProblema';
import { lineasDeProblema } from './utils/conteoProblemas';
import { completosDe, recortarVistas } from './utils/recorte';
import { etiquetaValorFecha } from './utils/fechaProducto';
import { loadQrr, persistQrrChanges, readLocalQrr, writeLocalQrr, type QrrSource } from './utils/qrrStore';

// ── Lazy loading de tabs → no bloquea el render inicial ──────────────────────
const GeneralMac = lazy(() => import('./tabs/GeneralMac').then(m => ({ default: React.memo(m.default) })));
const CanalesVentaCard = lazy(() => import('./tabs/GeneralMac').then(m => ({ default: m.CanalesVentaCard })));
const DetalleMac = lazy(() => import('./tabs/DetalleMac').then(m => ({ default: React.memo(m.default) })));
const AgentesMac = lazy(() => import('./tabs/AgentesMac').then(m => ({ default: React.memo(m.default) })));
const InformeMac = lazy(() => import('./tabs/InformeMac').then(m => ({ default: React.memo(m.default) })));
const QrrMac = lazy(() => import('./tabs/QrrMac').then(m => ({ default: React.memo(m.default) })));
const WhatsappMac = lazy(() => import('./tabs/WhatsappMac'));
const OfertasMac = lazy(() => import('./tabs/OfertasMac'));

// ── Helpers para normalización de grupo / familia (normalizeGrupo / normalizePlantaName en utils/filterEngine) ──
const getGrupoForProduct = (p: any): string => {
    const rawGrupo = p?.familia;
    if (!rawGrupo || typeof rawGrupo !== 'string' || !String(rawGrupo).trim() || String(rawGrupo).toLowerCase().includes('seleccione')) {
        return 'En Blanco';
    }
    return normalizeGrupo(rawGrupo);
};

const getPlantaForProduct = (p: any): string => {
    const rawPlanta = p?.planta;
    if (!rawPlanta || typeof rawPlanta !== 'string' || !String(rawPlanta).trim() || String(rawPlanta).toLowerCase().includes('seleccione')) {
        return 'En Blanco';
    }
    return normalizePlantaName(rawPlanta);
};

const CANAL_VENTA_MAP: Record<string, string> = {
    'canal_ditribuidor': 'Canal Distribuidor',
    'canal_distribuidor': 'Canal Distribuidor',
    'canal_exportador': 'Canal Distribuidor',
    'Canal Exportador': 'Canal Distribuidor',
    'Exportador': 'Canal Distribuidor',
    'Exportaciones': 'Canal Distribuidor',
    'canal_constructor': 'Canal Constructor',
    'canal_propio_firplakhome': 'Canal Propio Firplakhome',
    'canal_propio_ecommerce': 'Canal Propio eCommerce',
};

// ── Periodo por defecto: "carro corriendo" del año en curso ──────────────────
// La Mesa empezó a registrar el 03/07/2026; desde 2027 cada año arranca el 1 de enero.
const INICIO_OPERACION_MAC = '2026-07-03';
const inicioPeriodoActual = () => {
    const inicioAnio = `${new Date().getFullYear()}-01-01`;
    return inicioAnio > INICIO_OPERACION_MAC ? inicioAnio : INICIO_OPERACION_MAC;
};

/** Elegir meses en Informe acorta el rango de fechas a esos meses. Al soltarlos vuelve el periodo completo; un rango puesto a mano no se toca. */
const soltarRangoDeMeses = (f: FilterState): Partial<FilterState> => {
    const meses = [...f.mesCreacion].sort();
    if (meses.length === 0 || f.fechaInicial !== `${meses[0]}-01` || f.fechaFinal.slice(0, 7) !== meses[meses.length - 1]) return {};
    return { fechaInicial: inicioPeriodoActual(), fechaFinal: new Date().toISOString().split('T')[0] };
};

// ── Lectura completa paginada (Supabase devuelve máximo 1.000 filas por consulta) ──
const PAGE_SIZE = 1000;
async function fetchAllRows<T = any>(
    page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: any }>
): Promise<{ data: T[]; error: any }> {
    const all: T[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await page(from, from + PAGE_SIZE - 1);
        if (error) return { data: all, error };
        all.push(...(data || []));
        if (!data || data.length < PAGE_SIZE) return { data: all, error: null };
    }
}

// ── Densidad de la vista: escala toda la página por igual (mismo orden y estética) ──
type Densidad = 'compacta' | 'normal' | 'agrandada';
const DENSIDADES: Array<{ id: Densidad; label: string; zoom: number; size: string }> = [
    { id: 'compacta', label: 'Compacta', zoom: 0.8, size: 'text-[10px]' },
    { id: 'normal', label: 'Normal', zoom: 1, size: 'text-[12px]' },
    { id: 'agrandada', label: 'Agrandada', zoom: 1.2, size: 'text-[14px]' },
];

// ── TabSuspense wrapper ──────────────────────────────────────────────────────
function TabFallback() {
    return (
        <CargaEnLinea />
    );
}

export default function IndicadoresMacPage() {
    const [data, setData] = useState<RegistroMAC[]>([]);
    const [razones, setRazones] = useState<any[]>([]);
    const [defectosRef, setDefectosRef] = useState<any[]>([]);
    const [showExportModal, setShowExportModal] = useState(false);
    const [exportStartDate, setExportStartDate] = useState('');
    const [exportEndDate, setExportEndDate] = useState('');
    const [responsablesRef, setResponsablesRef] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState(0);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isPending, startTransition] = useTransition();

    const [densidad, setDensidad] = useState<Densidad>('normal');
    useEffect(() => {
        try {
            const stored = localStorage.getItem('mac_densidad') as Densidad | null;
            if (stored && DENSIDADES.some(d => d.id === stored)) setDensidad(stored);
        } catch { /* sin almacenamiento local */ }
    }, []);
    const cambiarDensidad = (d: Densidad) => {
        setDensidad(d);
        try { localStorage.setItem('mac_densidad', d); } catch { /* sin almacenamiento local */ }
    };
    // En celular (< 640 px) la vista va al 100%: reducirla haría ilegible el texto. El selector se oculta allí.
    const [esPantallaPequena, setEsPantallaPequena] = useState(false);
    useEffect(() => {
        const mq = window.matchMedia('(max-width: 639px)');
        const actualizar = () => setEsPantallaPequena(mq.matches);
        actualizar();
        mq.addEventListener('change', actualizar);
        return () => mq.removeEventListener('change', actualizar);
    }, []);
    const zoom = esPantallaPequena ? 1 : DENSIDADES.find(d => d.id === densidad)?.zoom ?? 1;

    // ── QRR compartidos (tabla mac_qrr en Supabase; localStorage como respaldo) ──
    const [qrrRecords, setQrrRecordsState] = useState<QRRRecord[]>([]);
    const [qrrSource, setQrrSource] = useState<QrrSource>('local');
    const [qrrSyncError, setQrrSyncError] = useState<string | null>(null);
    const qrrRef = useRef<QRRRecord[]>([]);
    const qrrSourceRef = useRef<QrrSource>('local');

    useEffect(() => {
        const local = readLocalQrr();
        qrrRef.current = local;
        setQrrRecordsState(local);
        loadQrr().then(({ records, source }) => {
            qrrRef.current = records;
            qrrSourceRef.current = source;
            setQrrRecordsState(records);
            setQrrSource(source);
        });
    }, []);

    // Misma firma que un setState: QrrMac e Informe no cambian. Guarda en Supabase solo lo modificado.
    const setQrrRecords = useCallback<React.Dispatch<React.SetStateAction<QRRRecord[]>>>((action) => {
        const prev = qrrRef.current;
        const next = typeof action === 'function' ? action(prev) : action;
        qrrRef.current = next;
        setQrrRecordsState(next);
        writeLocalQrr(next);
        if (qrrSourceRef.current === 'db') {
            persistQrrChanges(prev, next)
                .then(() => setQrrSyncError(null))
                .catch((err: Error) => setQrrSyncError(err.message));
        }
    }, []);

    const handleAddQRR = useCallback((partial: Partial<QRRRecord>) => {
        const newRec: QRRRecord = {
            id: crypto.randomUUID ? crypto.randomUUID() : `qrr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            fechaInicio: new Date().toISOString().split('T')[0],
            origen: 'Análisis de indicadores',
            referencia: '',
            responsable: '',
            problema: '',
            numCasos: 0,
            numUnidades: 0,
            impactoDinero: 0,
            accion: '',
            plazo: '',
            estado: 'pendiente',
            fechaCompromiso: '',
            avancePorcentaje: 0,
            ultimaActualizacion: new Date().toISOString().split('T')[0],
            observaciones: '',
            evidencia: '',
            registrosAsociados: [],
            prioridad: 'seguimiento',
            ...partial,
        };
        setQrrRecords(prev => [...prev, newRec]);
        // Switch to QRR tab
        startTransition(() => {
            setActiveTab(5);
        });
    }, [setQrrRecords]);

    const [filters, setFilters] = useState<FilterState>({
        fechaInicial: inicioPeriodoActual(),
        fechaFinal: new Date().toISOString().split('T')[0],
        estado: [],
        canalVenta: [],
        tipoSolicitud: [],
        agenteMac: [],
        defectos: [],
        productos: [],
        ciudades: [],
        responsables: [],
        zonas: [],
        plantas: [],
        clientes: [],
        mesPresupuesto: [],
        mesCreacion: [],
        estadoRiesgo: [],
        mercado: [],
        fechaCompra: [],
        fechaFabricacion: [],
        diaCreacion: [],
        textoProducto: [],
        categorias: [],
    });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            // ── Ejecutar todas las queries en paralelo ────────────────────────
            const [
                registrosResult,
                razonesResult,
                defectosResult,
                responsablesResult,
                zonasResult,
                clientesResult,
            ] = await Promise.all([
                // Paginado: Supabase entrega máximo 1.000 filas por consulta; sin paginar, los radicados y
                // clientes por encima de ese número se perdían sin aviso.
                fetchAllRows((from, to) => supabase
                    .from('registro_solicitudes')
                    .select(`
                        *,
                        Usuarios!registro_solicitudes_tratado_por_id_fkey(nombres, apellidos, rol),
                        AsesorMAC:Usuarios!registro_solicitudes_asesor_mac_id_fkey(nombres, apellidos),
                        CerradoPor:Usuarios!registro_solicitudes_cerrado_por_id_fkey(nombres, apellidos),
                        Ubicaciones:cliente_id(id, cliente_id, nit, nombre, ciudad_id, ciudades:ciudad_id(ciudad, zona_id, zonas:zona_id(zona))),
                        Consumidores:cliente_final_id(ciudad_id, ciudades:ciudad_id(ciudad, zona_id, zonas:zona_id(zona)))
                    `)
                    .order('id', { ascending: true })
                    .range(from, to)),
                supabase.from('razones_queja').select('id, razon'),
                supabase.from('defectos').select('id, defecto'),
                supabase.from('responsable_queja').select('id, responsable'),
                supabase.from('zonas').select('id, zona'),
                fetchAllRows((from, to) => supabase.from('Clientes').select('id, nombre, nit, Mercado').order('id', { ascending: true }).range(from, to)),
            ]);

            if (registrosResult.error) throw registrosResult.error;

            const razonesData = razonesResult.data || [];
            const defectosData = defectosResult.data || [];
            const responsablesData = responsablesResult.data || [];
            const zonasRef = zonasResult.data || [];

            setRazones(razonesData);
            setDefectosRef(defectosData);
            setResponsablesRef(responsablesData);

            // Maps de lookup para IDs → nombres (O(1) en vez de .find())
            const defectosMap = new Map<string, string>(defectosData.map((d: any) => [String(d.id), d.defecto]));
            const razonesMap = new Map<string, string>(razonesData.map((r: any) => [String(r.id), r.razon]));
            const responsablesMap = new Map<string, string>(responsablesData.map((r: any) => [String(r.id), r.responsable]));
            const zonasMap = new Map<string, string>(zonasRef.map((z: any) => [String(z.id), z.zona]));

            // Maps de lookup para Clientes → Mercado (O(1))
            const clientesData = (clientesResult.data || []) as any[];
            const clienteByIdMap = new Map<number, string>();
            const clienteByNitMap = new Map<string, string>();
            const clienteByNameMap = new Map<string, string>();

            clientesData.forEach((c: any) => {
                const rawMercado = c.Mercado || c.mercado;
                let normMercado = 'Sin clasificar';
                if (rawMercado && String(rawMercado).trim()) {
                    const trimmed = String(rawMercado).trim();
                    const lower = trimmed.toLowerCase();
                    if (lower === 'nacional') normMercado = 'Nacional';
                    else if (lower === 'internacional') normMercado = 'Internacional';
                    else normMercado = trimmed;
                }

                if (c.id) clienteByIdMap.set(Number(c.id), normMercado);
                if (c.nit) {
                    const cleanNit = String(c.nit).trim().replace(/\s+/g, '');
                    if (cleanNit) {
                        clienteByNitMap.set(cleanNit, normMercado);
                        const digits = cleanNit.replace(/\D/g, '');
                        if (digits) clienteByNitMap.set(digits, normMercado);
                    }
                }
                if (c.nombre) {
                    const cleanName = String(c.nombre).trim().toLowerCase();
                    if (cleanName) clienteByNameMap.set(cleanName, normMercado);
                }
            });

            const getNombreProblemaDirect = (id: number | string): string => {
                const key = String(id);
                return defectosMap.get(key) || razonesMap.get(key) || `ID ${id}`;
            };


            // ── Pre-convertir `created_at` a timestamp numérico ──────────────
            const now = Date.now();
            const registrosData = registrosResult.data as any[];

            const processed = registrosData.map(r => {
                // REGLA GLOBAL: El estado se define única y exclusivamente por la existencia de la Fecha de Verificación.
                const isClosed = !!r.fecha_verificacion;
                const estado = isClosed ? 'Cerrado' : 'Abierto';

                const createdAt = new Date(r.created_at);
                // ── Timestamp numérico para comparaciones rápidas en filtros ──
                const createdAtTs = createdAt.getTime();

                const fechaCierre = isClosed ? new Date(r.fecha_verificacion) : null;
                const fechaReferencia = fechaCierre || new Date(now);

                const diasHabilesAbierta = getBusinessDaysDifference(createdAt, fechaReferencia);

                let estadoRiesgo: 'Excelente' | 'Regular' | 'Riesgo de demanda' | 'Demandante' = 'Excelente';
                if (diasHabilesAbierta > 20) estadoRiesgo = 'Demandante';
                else if (diasHabilesAbierta >= 16) estadoRiesgo = 'Riesgo de demanda';
                else if (diasHabilesAbierta >= 11) estadoRiesgo = 'Regular';

                // Lógica de ciudad y zona
                let ciudad = 'No definida';
                let zona = 'No definida';
                let zonaId = null;

                if (r.cliente_final_id && r.Consumidores?.ciudades) {
                    ciudad = r.Consumidores.ciudades.ciudad || ciudad;
                    const zonaName = r.Consumidores.ciudades.zonas?.zona;
                    const zonaIdVal = r.Consumidores.ciudades.zona_id;
                    if (zonaName) zona = zonaName;
                    else if (zonaIdVal) zonaId = zonaIdVal;
                }
                if (zona === 'No definida' && r.cliente_id && r.Ubicaciones?.ciudades) {
                    if (!r.cliente_final_id) ciudad = r.Ubicaciones.ciudades.ciudad || ciudad;
                    const zonaName = r.Ubicaciones.ciudades.zonas?.zona;
                    const zonaIdVal = r.Ubicaciones.ciudades.zona_id;
                    if (zonaName) zona = zonaName;
                    else if (zonaIdVal) zonaId = zonaIdVal;
                }

                if (zonaId && zona === 'No definida') {
                    zona = zonasMap.get(String(zonaId)) || `Zona ${zonaId}`;
                }

                const agenteNombre = r.AsesorMAC
                    ? `${r.AsesorMAC.nombres} ${r.AsesorMAC.apellidos}`.trim()
                    : (r.Usuarios?.rol?.toLowerCase() === 'mac' ? `${r.Usuarios.nombres} ${r.Usuarios.apellidos}`.trim() : 'Sin Asignar');

                const _defectosNombres = new Set<string>();
                const _responsablesNombres = new Set<string>();
                const _productosNombres = new Set<string>();
                const _plantasNombres = new Set<string>();
                const _gruposNombres = new Set<string>();

                // productos_compra SOLO aporta descripciones de producto / sku para filtros de productos (NUNCA plantas ni grupos)
                if (Array.isArray(r.productos_compra)) {
                    r.productos_compra.forEach((p: any) => {
                        _productosNombres.add(p.descripcion || p.nombre || p.sku || p.referencia || 'Desconocido');
                        const code = p.codigo || p.referencia || p.sku || p.codigo_producto || p.cod_producto || p.cod;
                        if (code && String(code).trim()) _productosNombres.add(String(code).trim());
                    });
                }

                // El UNICO origen de Plantas y Grupos/Familias es productos_novedad (JSON guardado en cada radicado)
                let hasValidPlanta = false;
                let hasValidGrupo = false;

                if (Array.isArray(r.productos_novedad) && r.productos_novedad.length > 0) {
                    r.productos_novedad.forEach((p: any) => {
                        // Solo cuenta lo que categorizó el agente: la planta del catálogo no es una categorización
                        p.planta = sinPlantaDeCatalogo(p).planta;
                        p._grupo = getGrupoForProduct(p);
                        p._planta = getPlantaForProduct(p);

                        if (p._grupo && p._grupo !== 'En Blanco') {
                            hasValidGrupo = true;
                            _gruposNombres.add(String(p._grupo).toUpperCase().trim());
                        } else {
                            _gruposNombres.add('EN BLANCO');
                        }

                        if (p._planta && p._planta !== 'En Blanco') {
                            hasValidPlanta = true;
                            _plantasNombres.add(String(p._planta).toUpperCase().trim());
                        } else {
                            _plantasNombres.add('EN BLANCO');
                        }

                        _productosNombres.add(p.descripcion || p.nombre || p.sku || p.referencia || 'Desconocido');
                        const code = p.codigo || p.referencia || p.sku || p.codigo_producto || p.cod_producto || p.cod;
                        if (code && String(code).trim()) _productosNombres.add(String(code).trim());
                        let hasProblema = false;
                        let hasResp = false;
                        // Pares defecto/responsable con su nombre: base del conteo de problemas (utils/conteoProblemas)
                        p._problemas = (Array.isArray(p.problemas) ? p.problemas : []).map((prob: any) => ({
                            defecto: prob.tipo_problema_id ? getNombreProblemaDirect(prob.tipo_problema_id) : 'En Blanco',
                            responsable: prob.responsable_problema_id ? (responsablesMap.get(String(prob.responsable_problema_id)) || `ID ${prob.responsable_problema_id}`) : 'En Blanco',
                        }));
                        if (Array.isArray(p.problemas)) {
                            p.problemas.forEach((prob: any, idx: number) => {
                                if (prob.tipo_problema_id) {
                                    hasProblema = true;
                                    const nombreProblema = getNombreProblemaDirect(prob.tipo_problema_id);
                                    _defectosNombres.add(nombreProblema);
                                    if (idx === 0) p.defecto = nombreProblema;
                                }
                                if (prob.responsable_problema_id) {
                                    hasResp = true;
                                    const nombreResp = responsablesMap.get(String(prob.responsable_problema_id)) || `ID ${prob.responsable_problema_id}`;
                                    _responsablesNombres.add(nombreResp);
                                    if (idx === 0) p.responsable = nombreResp;
                                }
                            });
                        }
                        if (!hasProblema && p.tipo_problema_id) {
                            const nombreProblema = getNombreProblemaDirect(p.tipo_problema_id);
                            _defectosNombres.add(nombreProblema);
                            p.defecto = nombreProblema;
                        }
                        if (!hasResp && p.responsable_problema_id) {
                            const nombreResp = responsablesMap.get(String(p.responsable_problema_id)) || `ID ${p.responsable_problema_id}`;
                            _responsablesNombres.add(nombreResp);
                            p.responsable = nombreResp;
                        }
                    });
                } else {
                    _gruposNombres.add('EN BLANCO');
                    _plantasNombres.add('EN BLANCO');
                }

                if (!hasValidPlanta) _plantasNombres.add('EN BLANCO');
                if (!hasValidGrupo) _gruposNombres.add('EN BLANCO');

                const fechaObjetivo = addBusinessDays(createdAt, 15);
                const mesPresupuestoKey = `${fechaObjetivo.getFullYear()}-${String(fechaObjetivo.getMonth() + 1).padStart(2, '0')}`;
                const mesCreacionKey = `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}`;
                const clienteFinalOrPrincipal = r.cliente_final_nombre || r.cliente_nombre || 'Desconocido';

                // Determinar Mercado a través de Clientes
                let mercado = 'Sin clasificar';
                const ubiClienteId = r.Ubicaciones?.cliente_id;
                if (ubiClienteId && clienteByIdMap.has(Number(ubiClienteId))) {
                    mercado = clienteByIdMap.get(Number(ubiClienteId))!;
                } else if (r.cliente_id && clienteByIdMap.has(Number(r.cliente_id))) {
                    mercado = clienteByIdMap.get(Number(r.cliente_id))!;
                }

                if (mercado === 'Sin clasificar' && r.Ubicaciones?.nit) {
                    const cleanNit = String(r.Ubicaciones.nit).trim().replace(/\s+/g, '');
                    const digits = cleanNit.replace(/\D/g, '');
                    if (clienteByNitMap.has(cleanNit)) {
                        mercado = clienteByNitMap.get(cleanNit)!;
                    } else if (digits && clienteByNitMap.has(digits)) {
                        mercado = clienteByNitMap.get(digits)!;
                    }
                }

                if (mercado === 'Sin clasificar') {
                    const candidates = [r.cliente_nombre, r.Ubicaciones?.nombre].filter(Boolean);
                    for (const cand of candidates) {
                        const cleanCand = String(cand).trim().toLowerCase();
                        if (cleanCand && clienteByNameMap.has(cleanCand)) {
                            mercado = clienteByNameMap.get(cleanCand)!;
                            break;
                        }
                    }
                }

                if (mercado === 'Sin clasificar' && r.canal_venta) {
                    const canalLower = String(r.canal_venta).toLowerCase();
                    if (canalLower.includes('ecommerce') || canalLower.includes('firplakhome') || canalLower.includes('propio')) {
                        mercado = 'Nacional';
                    } else if (canalLower.includes('exportador') || canalLower.includes('exportacion')) {
                        mercado = 'Internacional';
                    }
                }

                const registro = {
                    ...r,
                    fecha_cierre: r.fecha_cierre || null,
                    canal_venta: CANAL_VENTA_MAP[r.canal_venta] || r.canal_venta,
                    estado,
                    mercado,
                    _mercado: mercado,
                    // ── Timestamps numéricos para filtros rápidos ──────────────
                    _createdAtTs: createdAtTs,
                    _fechaCierre: fechaCierre,
                    _diasHabilesAbierta: diasHabilesAbierta,
                    _tiempoCierre: fechaCierre ? diasHabilesAbierta : null,
                    _estadoRiesgo: estadoRiesgo,
                    _valorInvertido: r.valor_total || 0,
                    _ciudad: ciudad,
                    _zona: zona,
                    _agenteNombre: agenteNombre,
                    _cerradoPorNombre: r.CerradoPor ? (`${r.CerradoPor.nombres || ''} ${r.CerradoPor.apellidos || ''}`.trim() || undefined) : undefined,
                    _defectosNombres: Array.from(_defectosNombres),
                    _responsablesNombres: Array.from(_responsablesNombres),
                    _productosNombres: Array.from(_productosNombres),
                    _plantasNombres: Array.from(_plantasNombres),
                    _gruposNombres: Array.from(_gruposNombres),
                    _clientePrincipalFinal: clienteFinalOrPrincipal,
                    _mesPresupuestoKey: mesPresupuestoKey,
                    _mesCreacionKey: mesCreacionKey,
                } as RegistroMAC;
                registro._categorias = [...new Set(lineasDeProblema(registro).map(categoriaDeProblema))];
                return registro;
            });

            setData(processed);
        } catch (error) {
            console.error('Error fetching MAC indicators data:', error);
        } finally {
            setLoading(false);
        }
    };

    // ── Filtros ──────────────────────────────────────────────────────────────
    // Los controles de filtro se actualizan al instante (filters) y los cálculos usan una copia diferida
    // (deferredFilters): React recalcula tablas y gráficas sin congelar la pantalla mientras se escribe
    // una fecha o se encadenan clics. Una sola pasada calcula la vista filtrada y las vistas cruzadas.
    const deferredFilters = useDeferredValue(filters);
    const isUpdating = deferredFilters !== filters || isPending;
    const views = useMemo(() => computeFilterViews(data, deferredFilters), [data, deferredFilters]);
    // General e Informe suman solo los problemas que cumplen; las demás hojas muestran el radicado completo.
    const recortadas = useMemo(() => recortarVistas(views, deferredFilters), [views, deferredFilters]);
    const completos = useCallback((k: keyof typeof views.except) => completosDe(views.except[k], recortadas.except[k]), [views, recortadas]);

    const filteredData = useMemo(() => completosDe(views.all, recortadas.all), [views, recortadas]);
    const dataForDefectos = recortadas.except.defectos;
    const dataForResponsables = recortadas.except.responsables;
    const dataForCiudades = recortadas.except.ciudades;
    const dataForZonas = recortadas.except.zonas;
    const dataForClientes = recortadas.except.clientes;
    const dataForProductos = recortadas.except.productos;
    const dataForPlantas = recortadas.except.plantas;
    const dataForMesPresupuesto = useMemo(() => completos('mesPresupuesto'), [completos]);
    const dataForMesCreacion = recortadas.except.mesCreacion;
    const dataForCanalVenta = recortadas.except.canalVenta;
    const dataForMercado = recortadas.except.mercado;
    const dataForEstadoRiesgo = useMemo(() => completos('estadoRiesgo'), [completos]);
    const dataForFechaCompra = recortadas.except.fechaCompra;
    const dataForFechaFabricacion = recortadas.except.fechaFabricacion;
    const dataForDiaCreacion = useMemo(() => completos('diaCreacion'), [completos]);
    const dataForAgente = useMemo(() => completos('agenteMac'), [completos]);
    const dataForMesDetalle = useMemo(() => completos('mesCreacion'), [completos]);
    const dataForCategorias = recortadas.except.categorias;
    // Informe compara contra otro periodo: mismos filtros, sin el de fechas. Solo se calcula en esa hoja.
    const viewsComparables = useMemo(
        () => (activeTab === 3 ? recortarVistas(computeFilterViews(data, { ...deferredFilters, fechaInicial: '', fechaFinal: '', mesCreacion: [] }), deferredFilters) : null),
        [activeTab, data, deferredFilters],
    );
    const liveFiltersCtx = useMemo(() => ({ filters, setFilters }), [filters]);
    const verticalFiltersEl = useMemo(() => <LiveFilters data={data} activeTab={activeTab} isVertical={true} />, [data, activeTab]);

    // ── useCallback para evitar re-renders innecesarios en hijos ─────────────
    const handleFilterToggle = useCallback((key: keyof FilterState, value: string, e?: any) => {
        startTransition(() => {
            setFilters(prev => {
                const isMulti = e?.ctrlKey || e?.metaKey;
                const currentArray = prev[key] as string[];
                const rango = key === 'mesCreacion' ? soltarRangoDeMeses(prev) : {};

                if (isMulti) {
                    if (currentArray.includes(value)) {
                        return { ...prev, ...rango, [key]: currentArray.filter(v => v !== value) };
                    } else {
                        return { ...prev, ...rango, [key]: [...currentArray, value] };
                    }
                } else {
                    if (currentArray.length === 1 && currentArray[0] === value) {
                        return { ...prev, ...rango, [key]: [] };
                    }
                    return { ...prev, ...rango, [key]: [value] };
                }
            });
        });
    }, []);

    const confirmExport = () => {
        let toExport = data;
        if (exportStartDate) {
            toExport = toExport.filter(d => new Date(d.created_at) >= new Date(exportStartDate + 'T00:00:00'));
        }
        if (exportEndDate) {
            toExport = toExport.filter(d => new Date(d.created_at) <= new Date(exportEndDate + 'T23:59:59'));
        }
        exportToExcel(toExport);
        setShowExportModal(false);
    };

    const exportToExcel = async (dataToExport: RegistroMAC[] = filteredData) => {
        const allRows: Record<string, any>[] = [];

        const razonesMapExport = new Map(razones.map(r => [String(r.id), r.razon]));
        const responsablesMapExport = new Map(responsablesRef.map(r => [String(r.id), r.responsable]));

        dataToExport.forEach(d => {
            const baseRow: Record<string, any> = {};
            Object.entries(d).forEach(([key, val]) => {
                if (key.startsWith('_')) return;
                if (key === 'productos_compra' || key === 'productos_novedad') return;
                if (['cliente_id', 'cliente_final_id', 'cliente_nombre', 'cliente_final_nombre', 'canal_venta', 'fecha_compra', 'fecha_fabricacion'].includes(key)) return;
                if (val && typeof val === 'object') return;
                baseRow[key] = val;
            });

            baseRow['Cliente_Principal'] = d.cliente_nombre || 'No definido';
            baseRow['Cliente_Final'] = d.cliente_final_nombre || 'No definido';
            baseRow['Canal_Venta'] = d.canal_venta || 'No definido';
            baseRow['Mercado'] = d._mercado || 'Sin clasificar';
            baseRow['Agente_MAC'] = d._agenteNombre || 'Sin Asignar';
            baseRow['Ciudad'] = d._ciudad || 'No definida';
            baseRow['Zona'] = d._zona || 'No definida';
            baseRow['Estado_Riesgo'] = d._estadoRiesgo || 'Excelente';
            baseRow['Dias_Habiles'] = d._diasHabilesAbierta || 0;
            if (d._fechaCierre) {
                baseRow['Fecha_Cierre'] = new Date(d._fechaCierre).toLocaleDateString();
            }
            // @ts-ignore
            baseRow['Fecha_Verificacion'] = d.fecha_verificacion ? new Date(d.fecha_verificacion).toLocaleDateString() : '';

            const productosCompra = Array.isArray(d.productos_compra) ? d.productos_compra : [];
            const productosNovedad = Array.isArray(d.productos_novedad) ? d.productos_novedad : [];

            const novedadRows: Record<string, any>[] = [];
            productosNovedad.forEach(pn => {
                const problemas = Array.isArray(pn.problemas) && pn.problemas.length > 0
                    ? pn.problemas
                    : [{ tipo_problema_id: '', responsable_problema_id: '' }];

                problemas.forEach((prob: any) => {
                    novedadRows.push({
                        'Novedad_Cantidad': pn.cantidad || 1,
                        'Novedad_SKU': pn.sku || pn.codigo || '',
                        'Novedad_Referencia': pn.referencia || pn.sku || pn.codigo || '',
                        'Novedad_Descripcion': pn.descripcion || pn.nombre || '',
                        'Novedad_Grupo': getGrupoForProduct(pn),
                        'Novedad_Familia': getGrupoForProduct(pn),
                        'Novedad_Planta': getPlantaForProduct(pn),
                        'Novedad_Medidas': pn.medidas || '',
                        'Novedad_Tipo_Problema': prob.tipo_problema_id ? (razonesMapExport.get(String(prob.tipo_problema_id)) || prob.tipo_problema_id) : '',
                        'Novedad_Responsable_Problema': prob.responsable_problema_id ? (responsablesMapExport.get(String(prob.responsable_problema_id)) || prob.responsable_problema_id) : '',
                        'Novedad_Fecha_Compra': pn.fecha_compra || '',
                        'Novedad_Fecha_Fabricacion': pn.fecha_fabricacion || '',
                    });
                });
            });

            const maxRows = Math.max(1, productosCompra.length, novedadRows.length);

            for (let i = 0; i < maxRows; i++) {
                const row = { ...baseRow };

                if (i < productosCompra.length) {
                    const pc = productosCompra[i];
                    row['Compra_Cantidad'] = pc.cantidad || 1;
                    row['Compra_SKU'] = pc.sku || pc.codigo || '';
                    row['Compra_Referencia'] = pc.referencia || pc.sku || '';
                    row['Compra_Descripcion'] = pc.descripcion || pc.nombre || '';
                    row['Fecha_Compra'] = pc.fecha_compra || (i < novedadRows.length ? novedadRows[i].Novedad_Fecha_Compra : '') || '';
                    row['Fecha_Fabricacion'] = pc.fecha_fabricacion || (i < novedadRows.length ? novedadRows[i].Novedad_Fecha_Fabricacion : '') || '';
                } else {
                    row['Compra_Cantidad'] = '';
                    row['Compra_SKU'] = '';
                    row['Compra_Referencia'] = '';
                    row['Compra_Descripcion'] = '';
                    row['Fecha_Compra'] = (i < novedadRows.length ? novedadRows[i].Novedad_Fecha_Compra : '') || '';
                    row['Fecha_Fabricacion'] = (i < novedadRows.length ? novedadRows[i].Novedad_Fecha_Fabricacion : '') || '';
                }

                if (i < novedadRows.length) {
                    row['Novedad_Cantidad'] = novedadRows[i].Novedad_Cantidad;
                    row['Novedad_SKU'] = novedadRows[i].Novedad_SKU;
                    row['Novedad_Referencia'] = novedadRows[i].Novedad_Referencia;
                    row['Novedad_Descripcion'] = novedadRows[i].Novedad_Descripcion;
                    row['Novedad_Grupo'] = novedadRows[i].Novedad_Grupo;
                    row['Novedad_Familia'] = novedadRows[i].Novedad_Familia;
                    row['Novedad_Planta'] = novedadRows[i].Novedad_Planta;
                    row['Novedad_Medidas'] = novedadRows[i].Novedad_Medidas;
                    row['Novedad_Tipo_Problema'] = novedadRows[i].Novedad_Tipo_Problema;
                    row['Novedad_Responsable_Problema'] = novedadRows[i].Novedad_Responsable_Problema;
                } else {
                    row['Novedad_Cantidad'] = '';
                    row['Novedad_SKU'] = '';
                    row['Novedad_Referencia'] = '';
                    row['Novedad_Descripcion'] = '';
                    row['Novedad_Grupo'] = '';
                    row['Novedad_Familia'] = '';
                    row['Novedad_Planta'] = '';
                    row['Novedad_Medidas'] = '';
                    row['Novedad_Tipo_Problema'] = '';
                    row['Novedad_Responsable_Problema'] = '';
                    row['Novedad_Fecha_Compra'] = '';
                    row['Novedad_Fecha_Fabricacion'] = '';
                }

                allRows.push(row);
            }
        });

        const { descargarExcel } = await import('@/lib/descargarExcel');
        await descargarExcel(`Base_Datos_MAC_${new Date().toISOString().slice(0, 10)}.xlsx`, [{
            nombre: 'Base de Datos MAC',
            objetos: allRows,
        }]);
    };

    // El id se conserva aunque se quiten hojas: 3 = Informe, 5 = QRR, 6 = WhatsApp
    const tabs: Array<{ id: number; label: string; icon: React.ElementType }> = [
        { id: 0, label: 'General', icon: LayoutDashboardIcon },
        { id: 1, label: 'Detalle', icon: ListChecksIcon },
        { id: 2, label: 'Agentes', icon: UsersIcon },
        { id: 3, label: 'Informe', icon: FileTextIcon },
        { id: 5, label: 'QRR', icon: ShieldCheckIcon },
        { id: 6, label: 'WhatsApp', icon: MessageCircleIcon },
        { id: 7, label: 'Ofertas', icon: ReceiptTextIcon },
    ];

    if (loading) {
        return <CargaCasita texto="Cargando indicadores" />;
    }

    const crossFilterDefs = [
        { key: 'mercado', label: 'Mercado' },
        { key: 'categorias', label: 'Categoría' },
        { key: 'defectos', label: 'Defecto' },
        { key: 'productos', label: 'Producto' },
        { key: 'ciudades', label: 'Ciudad' },
        { key: 'responsables', label: 'Responsable' },
        { key: 'zonas', label: 'Zona' },
        { key: 'clientes', label: 'Cliente' },
        { key: 'mesPresupuesto', label: 'Mes SLA' },
        { key: 'mesCreacion', label: 'Mes Ingreso' },
        { key: 'fechaCompra', label: 'Compra' },
        { key: 'fechaFabricacion', label: 'Fabricación' },
        { key: 'diaCreacion', label: 'Día' },
        { key: 'agenteMac', label: 'Agente' },
        { key: 'textoProducto', label: 'Producto contiene' },
    ];

    return (
        <div className="min-h-screen bg-cream flex flex-col font-sans text-brand-dark" style={{ zoom }}>
            <header className="encabezado sticky top-0 z-20">
                <div className="encabezado-fila px-3 sm:px-6 justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                        <Link href="/" aria-label="Volver al menú principal" title="Volver al menú principal" className="regresar rounded-full">
                            <ArrowLeftIcon />
                        </Link>
                        <CasitaMini />
                        <div className="min-w-0">
                            <h1>Indicadores MAC</h1>
                            <p className="hidden lg:block">Inteligencia de la Mesa de Atención al Cliente</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <span
                            className={`hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-medium transition-opacity ${isUpdating ? 'opacity-100 bg-sage-soft text-brand' : 'opacity-0'}`}
                            aria-live="polite"
                        >
                            <span className="w-1.5 h-1.5 rounded-full bg-brand-light animate-pulse" /> Actualizando
                        </span>
                        <span className="hidden md:inline text-xs text-stone-500 tabular-nums">
                            <span className="font-semibold text-brand-dark">{filteredData.length.toLocaleString('es-CO')}</span> de {data.length.toLocaleString('es-CO')} registros
                        </span>
                        <div className="vista max-sm:hidden" role="group" aria-label="Tamaño de la vista">
                            {DENSIDADES.map(d => (
                                <button
                                    key={d.id}
                                    onClick={() => cambiarDensidad(d.id)}
                                    title={`Vista ${d.label.toLowerCase()}`}
                                    aria-pressed={densidad === d.id}
                                    className="flex items-center gap-1.5"
                                >
                                    <span className={`font-semibold leading-none ${d.size}`}>A</span>
                                    <span className="hidden xl:inline">{d.label}</span>
                                </button>
                            ))}
                        </div>
                        <button
                            onClick={() => setShowExportModal(true)}
                            className="boton"
                        >
                            <DownloadIcon className="w-3.5 h-3.5" />
                            <span>Exportar<span className="hidden sm:inline"> Excel</span></span>
                        </button>
                    </div>
                </div>

                {/* Pestañas */}
                <nav className="pestanas px-2 sm:px-6 [scrollbar-width:none]" role="tablist" aria-label="Hojas de indicadores">
                    {tabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.label}
                                onClick={() => startTransition(() => setActiveTab(tab.id))}
                                role="tab"
                                aria-selected={active}
                                className="pestana"
                            >
                                <Icon className="w-4 h-4" />
                                {tab.label}
                            </button>
                        );
                    })}
                </nav>
            </header>

            {/* Filtros cruzados activos */}
            {crossFilterDefs.some(f => (filters[f.key as keyof FilterState] as string[]).length > 0) && (
                <div className="bg-white/90 backdrop-blur border-b border-border px-3 sm:px-6 py-1.5 md:py-2.5 flex md:flex-wrap items-center justify-between gap-3 sticky top-[6.75rem] lg:top-[7.5rem] z-10">
                    <div className="flex md:flex-wrap items-center gap-2 flex-1 min-w-0 max-md:overflow-x-auto max-md:whitespace-nowrap [scrollbar-width:none] max-md:[&>*]:shrink-0">
                        <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-brand-light mr-1 flex items-center gap-1.5"><ListFilterIcon className="w-3.5 h-3.5" /><span className="max-md:sr-only">Filtros cruzados</span></span>
                        {crossFilterDefs.map(f => (filters[f.key as keyof FilterState] as string[]).map((val: string, idx: number) => {
                            let displayLabel = f.label;
                            let displayVal = val;
                            if (f.key === 'productos' && val.startsWith('PL:')) {
                                displayLabel = 'Planta';
                                displayVal = val.substring(3);
                            } else if (f.key === 'productos' && val.startsWith('GF:')) {
                                displayLabel = 'Grupo';
                                displayVal = val.substring(3);
                            } else if (f.key === 'fechaCompra' || f.key === 'fechaFabricacion') {
                                displayVal = etiquetaValorFecha(val);
                            } else if (f.key === 'categorias') {
                                displayVal = CATEGORIAS.find((c) => c.id === val)?.nombre || val;
                            } else if (f.key === 'diaCreacion') {
                                displayVal = val.split('-').reverse().join('/');
                            } else if ((f.key === 'mesCreacion' || f.key === 'mesPresupuesto') && /^\d{4}-\d{2}$/.test(val)) {
                                displayVal = etiquetaValorFecha(`M:${val}`);
                            }
                            return (
                                <span key={`${f.key}-${idx}`} className="bg-brand-soft text-brand text-xs pl-2.5 pr-1 py-1 rounded-full flex items-center gap-1.5 animate-fade-in">
                                    <span className="text-brand-light">{displayLabel}:</span> <span className="font-semibold">{displayVal}</span>
                                    <button onClick={() => setFilters(prev => ({ ...prev, ...(f.key === 'mesCreacion' ? soltarRangoDeMeses(prev) : {}), [f.key]: (prev[f.key as keyof FilterState] as string[]).filter(v => v !== val) }))} className="w-5 h-5 flex items-center justify-center rounded-full hover:bg-brand hover:text-white transition-colors cursor-pointer" title="Quitar filtro">
                                        <XIcon className="w-3 h-3" />
                                    </button>
                                </span>
                            );
                        }))}
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="text-xs font-semibold bg-brand text-white h-8 px-3 rounded-lg hover:bg-brand-hover transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                            Ver {filteredData.length}<span className="max-sm:sr-only"> registros</span>
                        </button>
                        <button
                            onClick={() => setFilters(prev => ({
                                ...prev, defectos: [], productos: [], plantas: [], ciudades: [], responsables: [], zonas: [], clientes: [], mesPresupuesto: [], canalVenta: [], mercado: [], fechaCompra: [], fechaFabricacion: [], diaCreacion: [], agenteMac: [], textoProducto: [], categorias: [],
                                // Informe siempre mide un periodo: ahí se conservan los meses elegidos
                                ...(activeTab === 3 ? {} : { mesCreacion: [], ...soltarRangoDeMeses(prev) }),
                            }))}
                            className="text-xs font-medium text-stone-500 hover:text-red-600 h-8 px-2 transition-colors whitespace-nowrap cursor-pointer"
                        >
                            Limpiar
                        </button>
                    </div>
                </div>
            )}

            <LiveFiltersContext.Provider value={liveFiltersCtx}>
            <main className={`flex-1 p-3 sm:p-6 overflow-auto transition-opacity duration-150 ${isUpdating ? "opacity-70" : "opacity-100"}`}>
                {activeTab === 7 ? (
                    <Suspense fallback={<TabFallback />}>
                        <OfertasMac />
                    </Suspense>
                ) : activeTab === 6 ? (
                    <Suspense fallback={<TabFallback />}>
                        <WhatsappMac />
                    </Suspense>
                ) : activeTab === 3 ? (
                    <div className="transition-opacity duration-300">
                        <Suspense fallback={<TabFallback />}>
                            <InformeMac 
                                data={recortadas.all}
                                prevData={data}
                                dataForCategorias={dataForCategorias}
                                dataForCanalVenta={dataForCanalVenta}
                                dataForProductos={dataForProductos}
                                dataForPlantas={dataForPlantas}
                                dataForMercado={dataForMercado}
                                filters={deferredFilters}
                                setFilters={setFilters} 
                                onFilterToggle={handleFilterToggle} 
                                filtersComponent={verticalFiltersEl}
                                dataComparable={viewsComparables?.all || recortadas.all}
                                dataComparableCategorias={viewsComparables?.except.categorias || recortadas.all}
                                dataComparableProductos={viewsComparables?.except.productos || recortadas.all}
                                dataComparablePlantas={viewsComparables?.except.plantas || recortadas.all}
                                onAddQRR={handleAddQRR}
                            />
                        </Suspense>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <Filters filters={filters} setFilters={setFilters} data={data} activeTab={activeTab} isVertical={false} />

                        <div className="mt-2 transition-opacity duration-300">
                            <Suspense fallback={<TabFallback />}>
                                {activeTab === 0 && (
                                    <GeneralMac
                                        data={recortadas.all}
                                        radicados={filteredData}
                                        dataForCategorias={dataForCategorias}
                                        dataForDefectos={dataForDefectos}
                                        dataForResponsables={dataForResponsables}
                                        dataForCiudades={dataForCiudades}
                                        dataForZonas={dataForZonas}
                                        dataForClientes={dataForClientes}
                                        dataForProductos={dataForProductos}
                                        dataForMesCreacion={dataForMesCreacion}
                                        dataForCanalVenta={dataForCanalVenta}
                                        dataForMercado={dataForMercado}
                                        dataForFechaCompra={dataForFechaCompra}
                                        dataForFechaFabricacion={dataForFechaFabricacion}
                                        prevData={data}
                                        filters={deferredFilters}
                                        setFilters={setFilters}
                                        onFilterToggle={handleFilterToggle}
                                        razones={razones}
                                        defectosRef={defectosRef}
                                        responsablesRef={responsablesRef}
                                    />
                                )}
                                {activeTab === 1 && <DetalleMac data={recortadas.all} dataForMesPresupuesto={dataForMesPresupuesto} dataForMesCreacion={dataForMesDetalle} dataForEstadoRiesgo={dataForEstadoRiesgo} dataForDiaCreacion={dataForDiaCreacion} prevData={data} filters={deferredFilters} setFilters={setFilters} onFilterToggle={handleFilterToggle} />}
                                {activeTab === 2 && <AgentesMac data={filteredData} prevData={data} filters={deferredFilters} setFilters={setFilters} onFilterToggle={handleFilterToggle} dataForAgente={dataForAgente} />}
                                {activeTab === 5 && (qrrSource === 'local' || qrrSyncError) && (
                                    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
                                        <span className="mt-0.5 w-2 h-2 shrink-0 rounded-full bg-amber-500" />
                                        <span>
                                            {qrrSyncError
                                                ? <>No se pudo guardar el último cambio en la base de datos ({qrrSyncError}). Quedó guardado en este navegador; recarga la página para reintentar.</>
                                                : <>Los QRR se están guardando <strong>solo en este navegador</strong>. Para compartirlos con el equipo y guardar su histórico, falta crear la tabla en Supabase (archivo <code>supabase/create_mac_qrr.sql</code>).</>}
                                        </span>
                                    </div>
                                )}
                                {activeTab === 5 && <QrrMac data={filteredData} prevData={data} filters={deferredFilters} qrrRecords={qrrRecords} setQrrRecords={setQrrRecords} />}
                            </Suspense>
                        </div>
                    </div>
                )}
            </main>
            </LiveFiltersContext.Provider>

            {isModalOpen && (
                <DetalleRadicadosModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    data={recortadas.all}
                />
            )}

            {/* Modal de Exportación a Excel */}
            {showExportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-dark/40 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-white rounded-2xl border border-border shadow-[0_30px_60px_-20px_rgba(37,65,83,0.45)] w-full max-w-md overflow-hidden animate-scale-in">
                        <div className="px-6 py-4 flex items-center justify-between border-b border-border">
                            <h3 className="text-brand-dark font-semibold flex items-center gap-2">
                                <DownloadIcon className="w-5 h-5" /> Exportar Base de Datos
                            </h3>
                            <button onClick={() => setShowExportModal(false)} className="text-stone-400 hover:text-brand transition-colors cursor-pointer">
                                <XIcon className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6">
                            <p className="text-sm text-stone-500 mb-6">
                                Selecciona el rango de fechas de creación de las solicitudes que deseas descargar. Si dejas los campos vacíos, se descargará toda la base de datos.
                            </p>

                            <div className="grid grid-cols-2 gap-4 mb-6">
                                <div>
                                    <label className="block text-xs font-bold text-stone-600 mb-1">Fecha Desde</label>
                                    <input
                                        type="date"
                                        value={exportStartDate}
                                        onChange={e => setExportStartDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-brand/20 focus:outline-none text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-stone-600 mb-1">Fecha Hasta</label>
                                    <input
                                        type="date"
                                        value={exportEndDate}
                                        onChange={e => setExportEndDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-brand/20 focus:outline-none text-sm"
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end [&>button]:whitespace-nowrap gap-3 pt-4 border-t border-border">
                                <button
                                    onClick={() => setShowExportModal(false)}
                                    className="px-4 py-2 text-sm font-bold text-stone-500 hover:bg-cream-light rounded-lg transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={confirmExport}
                                    className="px-4 py-2 text-sm font-bold text-white bg-brand hover:bg-brand-hover rounded-xl transition-colors flex items-center gap-2"
                                >
                                    <DownloadIcon className="w-4 h-4" /> Descargar Excel
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
