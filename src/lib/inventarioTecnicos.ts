/**
 * Módulo "Inventario Técnicos": por ahora solo lo ve el rol desarrollador.
 * La regla vive aquí para que el menú, la pantalla y las rutas API usen la misma.
 * Cuando se abra a otros roles, basta con cambiar `puedeVerInventarioTecnicos`
 * (por ejemplo, volver a mirar Usuarios.acceso_a_modulos).
 */
export const MODULO_INVENTARIO_TECNICOS = 'Inventario Técnicos';
export const ROL_DESARROLLADOR = 'desarrollador';

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function esDesarrollador(rol: string | null | undefined): boolean {
    return sinTildes(rol || '') === ROL_DESARROLLADOR;
}

/** Solo un perfil activo con rol desarrollador. */
export function puedeVerInventarioTecnicos(perfil: { rol?: string | null; activo?: boolean | null } | null | undefined): boolean {
    return !!perfil && perfil.activo !== false && esDesarrollador(perfil.rol);
}

/** Personas cuyo rol contiene la palabra "técnico" (tecnico, técnico, coordinador_tecnico, promotor_tecnico_comercial…). */
export function rolEsTecnico(rol: string | null | undefined): boolean {
    return sinTildes(rol || '').includes('tecnico');
}

export interface TecnicoInventario {
    id: number;
    nombre: string;
    rol: string;
}

/** Artículo de MP-07 con lo ya asignado a técnicos. */
export interface ArticuloInventarioTecnicos {
    codigo: string;
    nombre: string;
    unidad: string | null;
    enStock: number;
    comprometido: number;
    pedido: number;
    disponible: number;
    /** Suma de asignaciones activas a técnicos. */
    asignado: number;
    /** enStock - asignado (nunca se deja asignar por encima de esto). */
    disponibleAsignar: number;
}

/** Lo que un técnico tiene asignado de una referencia. */
export interface AsignacionTecnico {
    codigo: string;
    nombre: string;
    unidad: string | null;
    cantidad: number;
    ultimaAsignacion: string;
}

export const BODEGA_TECNICOS = 'MP-07';
