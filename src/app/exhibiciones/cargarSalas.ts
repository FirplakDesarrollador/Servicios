import { supabase } from '@/lib/supabase'
import { QueryUbicacionesRow } from '@/types/supabase'

type CamposMantenimiento =
    'ultimo_mantenimiento_id' | 'ultimo_mantenimiento_consecutivo' | 'ultimo_mantenimiento_fecha_cierre'
type SalaSinMantenimiento = Omit<QueryUbicacionesRow, CamposMantenimiento>

interface MantenimientoRow {
    id: number
    consecutivo: string | null
    ubicacion_id: number
    fecha_cierre: string | null
}

const PAGINA = 1000

async function cargarSalasBase(activo: boolean, asesorIds: number[] | null): Promise<SalaSinMantenimiento[]> {
    const res: SalaSinMantenimiento[] = []
    for (let desde = 0; ; desde += PAGINA) {
        let query = supabase
            .from('query_ubicaciones_fast')
            .select('*')
            .eq('activo', activo)
            .in('cliente_tipo', ['Distribuidor', 'Propio'])
        if (asesorIds) query = query.in('asesor_id', asesorIds)

        const { data, error } = await query
            .order('cliente_nombre', { ascending: true })
            .order('nombre', { ascending: true })
            .order('id', { ascending: true })
            .range(desde, desde + PAGINA - 1)
        if (error) throw error
        const filas = (data || []) as SalaSinMantenimiento[]
        res.push(...filas)
        if (filas.length < PAGINA) return res
    }
}

// Mismo criterio que query_ubicaciones: el primero por fecha_cierre descendente, con los que
// siguen sin cerrar (null) adelante.
async function cargarUltimosMantenimientos(): Promise<Map<number, MantenimientoRow>> {
    const porSala = new Map<number, MantenimientoRow>()
    for (let desde = 0; ; desde += PAGINA) {
        const { data, error } = await supabase
            .from('Servicios')
            .select('id, consecutivo, ubicacion_id, fecha_cierre')
            .in('tipo_de_servicio', ['mantenimiento_con_kit', 'mantenimiento'])
            .not('ubicacion_id', 'is', null)
            .order('fecha_cierre', { ascending: false, nullsFirst: true })
            .order('id', { ascending: true })
            .range(desde, desde + PAGINA - 1)
        if (error) throw error
        const filas = (data || []) as MantenimientoRow[]
        for (const m of filas) {
            if (!porSala.has(m.ubicacion_id)) porSala.set(m.ubicacion_id, m)
        }
        if (filas.length < PAGINA) return porSala
    }
}

/**
 * Salas de clientes Distribuidor y Propio con su último mantenimiento.
 * No usa query_ubicaciones: esa vista busca el mantenimiento sala por sala y, con la lista
 * completa, supera el límite de tiempo de la base (error 57014).
 */
export async function cargarSalas(activo: boolean, asesorIds: number[] | null): Promise<QueryUbicacionesRow[]> {
    const [salas, mantenimientos] = await Promise.all([
        cargarSalasBase(activo, asesorIds),
        cargarUltimosMantenimientos(),
    ])
    return salas.map(sala => {
        const m = mantenimientos.get(sala.id)
        return {
            ...sala,
            ultimo_mantenimiento_id: m?.id ?? null,
            ultimo_mantenimiento_consecutivo: m?.consecutivo ?? null,
            ultimo_mantenimiento_fecha_cierre: m?.fecha_cierre ?? null,
        }
    })
}
