import {
    Wrench, FolderOpen, SearchCheck, BadgeCheck, CalendarCheck, History, LifeBuoy, Store, Database,
    Warehouse, UserCog, ChartLine, SlidersHorizontal, Inbox, FilePen, Gauge, ScanSearch, PackageSearch, type LucideIcon,
} from 'lucide-react';
import { MODULO_INVENTARIO_TECNICOS, rolPuedeVerInventarioTecnicos } from '@/lib/inventarioTecnicos';

/**
 * Módulos de la app: única lista para el inicio y para el menú inferior del celular.
 * `titulo` es el nombre del permiso tal como está en Usuarios.acceso_a_modulos: no cambiarlo.
 */
export interface Modulo {
    titulo: string;
    /** Nombre breve para el menú inferior */
    corto: string;
    icono: LucideIcon;
    ruta: string;
    /** Ruta del portal de clientes, cuando es otra */
    rutaCliente?: string;
    /** Pantallas de detalle que pertenecen a este módulo */
    detalles?: string[];
}

export const MODULOS: Modulo[] = [
    { titulo: 'Solicitar servicio', corto: 'Solicitar', icono: Wrench, ruta: '/solicitar-servicio', rutaCliente: '/solicitud-pedido-cliente' },
    { titulo: 'Servicios Abiertos', corto: 'Abiertos', icono: FolderOpen, ruta: '/servicios-abiertos', rutaCliente: '/servicios-abiertos-clientes', detalles: ['/ver-servicio', '/servicios-abiertos-cliente'] },
    { titulo: 'Buscar servicio cerrado', corto: 'Cerrados', icono: SearchCheck, ruta: '/servicios-cerrados', rutaCliente: '/servicios-cerrados-clientes', detalles: ['/servicios-cerrados-cliente'] },
    { titulo: 'Aprobaciones', corto: 'Aprobar', icono: BadgeCheck, ruta: '/aprobaciones' },
    { titulo: 'Mi agenda', corto: 'Mi agenda', icono: CalendarCheck, ruta: '/mi-agenda' },
    { titulo: 'Historial de servicios', corto: 'Historial', icono: History, ruta: '/historial-servicios' },
    { titulo: 'Ayuda', corto: 'Ayuda', icono: LifeBuoy, ruta: '/ayuda', detalles: ['/subir-ticket', '/ver-tickets'] },
    { titulo: 'Exhibiciones', corto: 'Exhibición', icono: Store, ruta: '/exhibiciones', detalles: ['/sala-details'] },
    { titulo: 'Base de datos', corto: 'Datos', icono: Database, ruta: '/base-de-datos' },
    { titulo: 'Inventario Almacenes', corto: 'Inventario', icono: Warehouse, ruta: '/inventario' },
    { titulo: 'Agenda Tecnicos', corto: 'Técnicos', icono: UserCog, ruta: '/agenda-tecnicos' },
    { titulo: 'Inventario Técnicos', corto: 'Inv. Téc.', icono: PackageSearch, ruta: '/inventario-tecnicos' },
    { titulo: 'Solicitudes Clientes', corto: 'Clientes', icono: Inbox, ruta: '/solicitudes-clientes' },
    { titulo: 'BI', corto: 'BI', icono: ChartLine, ruta: '/bi' },
    { titulo: 'Indicadores MAC', corto: 'Indicadores', icono: Gauge, ruta: '/indicadores-mac' },
    { titulo: 'Registro Solicitudes', corto: 'Registros', icono: FilePen, ruta: '/registro-solicitudes', detalles: ['/ver-registro', '/whatsapp'] },
    { titulo: 'Consultas SAP', corto: 'SAP', icono: ScanSearch, ruta: '/consultas-sap' },
    { titulo: 'Configuración', corto: 'Ajustes', icono: SlidersHorizontal, ruta: '/configuracion' },
];

const MODULOS_CLIENTE = ['Solicitar servicio', 'Servicios Abiertos', 'Buscar servicio cerrado'];

/**
 * Módulos que puede ver el usuario. En el portal de clientes son siempre los mismos tres.
 * "Inventario Técnicos" no depende de acceso_a_modulos: lo ven los roles desarrollador y mac.
 */
export function modulosVisibles(permisos: string[], esCliente: boolean, rol: string | null | undefined = ''): Modulo[] {
    return MODULOS.filter(m => m.titulo === MODULO_INVENTARIO_TECNICOS
        ? !esCliente && rolPuedeVerInventarioTecnicos(rol)
        : (esCliente ? MODULOS_CLIENTE : permisos).includes(m.titulo));
}

export const rutaDe = (m: Modulo, esCliente: boolean) => (esCliente && m.rutaCliente) || m.ruta;

export const nombreDe = (m: Modulo, esCliente: boolean) =>
    esCliente && m.titulo === 'Buscar servicio cerrado' ? 'Servicios Cerrados' : m.titulo;

/** Módulo al que pertenece la pantalla abierta (incluye sus detalles, ej. /ver-servicio/123). */
export function moduloDeRuta(ruta: string): Modulo | undefined {
    const dentro = (base?: string) => !!base && (ruta === base || ruta.startsWith(base + '/'));
    return MODULOS.find(m => dentro(m.ruta) || dentro(m.rutaCliente) || m.detalles?.some(dentro));
}

// Lo que cada rol usa más va primero; lo que no quepa en la barra queda en "Más".
const PRIORIDAD_TECNICO = ['Mi agenda', 'Servicios Abiertos', 'Historial de servicios'];
const PRIORIDAD_MAC = ['Registro Solicitudes', 'Servicios Abiertos', 'Solicitar servicio'];
const PRIORIDAD_GENERAL = ['Solicitar servicio', 'Servicios Abiertos', 'Registro Solicitudes', 'Mi agenda', 'Aprobaciones'];

/** Los tres módulos fijos del menú inferior, siempre dentro de los que el usuario ya puede ver. */
export function modulosPrincipales(visibles: Modulo[], rol: string): Modulo[] {
    const r = rol.toLowerCase();
    const prioridad = r.includes('tecnico') ? PRIORIDAD_TECNICO : r === 'mac' ? PRIORIDAD_MAC : PRIORIDAD_GENERAL;
    const orden = (m: Modulo) => { const i = prioridad.indexOf(m.titulo); return i < 0 ? 99 : i; };
    return [...visibles].sort((a, b) => orden(a) - orden(b)).slice(0, 3);
}
