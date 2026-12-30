import { supabase } from '@/lib/supabase';

/**
 * Comerciales que, además de los servicios que ellas mismas crearon (`comercial_id`),
 * ven los servicios de las salas donde figuran como asesoras (`Ubicaciones.asesor_id`).
 *
 * Decisión de negocio: aplica solo a Luz María Echeverri (`Usuarios.id` = 8).
 * El resto de comerciales sigue viendo únicamente `comercial_id` = su id.
 * Para sumar a otra persona, agregar su id de `Usuarios` a esta lista.
 */
export const COMERCIALES_VEN_SERVICIOS_DE_SUS_SALAS: readonly number[] = [
    8, // Luz María Echeverri
];

export function comercialVeServiciosDeSusSalas(usuarioId: number | null | undefined): boolean {
    return usuarioId != null && COMERCIALES_VEN_SERVICIOS_DE_SUS_SALAS.includes(usuarioId);
}

const PAGINA_SALAS = 1000;

/** Ids de las salas (`Ubicaciones`) donde el usuario es la asesora comercial. */
export async function idsSalasDelAsesor(asesorId: number): Promise<number[]> {
    const ids: number[] = [];
    for (let desde = 0; ; desde += PAGINA_SALAS) {
        const { data, error } = await supabase
            .from('Ubicaciones')
            .select('id')
            .eq('asesor_id', asesorId)
            .order('id', { ascending: true })
            .range(desde, desde + PAGINA_SALAS - 1);
        if (error) throw error;
        const filas = data || [];
        for (const fila of filas) ids.push(fila.id);
        if (filas.length < PAGINA_SALAS) return ids;
    }
}

type ConsultaServicios = {
    eq: (columna: string, valor: unknown) => ConsultaServicios;
    or: (filtro: string) => ConsultaServicios;
};

/**
 * Filtro de visibilidad de un comercial sobre `query_servicios`.
 * `salaIds` es `null` cuando no aplica la excepción (solo `comercial_id`).
 * Si hay salas, incluye también los servicios de esas ubicaciones, aunque los haya abierto otra persona.
 */
export function aplicarVisibilidadComercial<Q extends ConsultaServicios>(
    query: Q,
    comercialId: number,
    salaIds: number[] | null,
): Q {
    if (salaIds && salaIds.length > 0) {
        return query.or(`comercial_id.eq.${comercialId},ubicacion_id.in.(${salaIds.join(',')})`) as Q;
    }
    return query.eq('comercial_id', comercialId) as Q;
}

/**
 * Salas a incluir en el filtro, o `null` si este comercial no tiene la excepción.
 * Hay que llamarlo solo cuando el rol es `comercial`.
 */
export async function salasVisiblesParaComercial(comercialId: number): Promise<number[] | null> {
    if (!comercialVeServiciosDeSusSalas(comercialId)) return null;
    return idsSalasDelAsesor(comercialId);
}
