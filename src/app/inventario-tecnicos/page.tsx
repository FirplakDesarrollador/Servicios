'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
    ArrowLeft, Boxes, ChevronRight, Loader2, Package, PackagePlus, Plus, RefreshCw, Search, ShieldAlert, Undo2, Users, X,
} from 'lucide-react'
import Encabezado from '@/components/Encabezado'
import { CargaCasita } from '@/components/casita/Casita'
import { fetchConSesion } from '@/lib/fetchConSesion'
import { supabase } from '@/lib/supabase'
import {
    puedeVerInventarioTecnicos,
    type ArticuloInventarioTecnicos,
    type AsignacionTecnico,
    type TecnicoInventario,
} from '@/lib/inventarioTecnicos'

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cantidad = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 4 })
const nombreRol = (rol: string) => rol.replace(/_/g, ' ')
const POR_PAGINA = 25
const fecha = (iso: string) => new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' })

const iniciales = (nombre: string) =>
    nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?'

function usePagina<T>(filas: T[], clave: string) {
    const [estado, setEstado] = useState({ clave, pagina: 0 })
    const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA))
    const pagina = Math.min(estado.clave === clave ? estado.pagina : 0, paginas - 1)
    const desde = pagina * POR_PAGINA
    return {
        visibles: filas.slice(desde, desde + POR_PAGINA),
        pagina,
        paginas,
        total: filas.length,
        desde,
        ir: (p: number) => setEstado({ clave, pagina: Math.max(0, Math.min(p, paginas - 1)) }),
    }
}

function Paginacion({ pagina, paginas, ir, total, desde, mostrados }: { pagina: number; paginas: number; ir: (p: number) => void; total: number; desde: number; mostrados: number }) {
    if (total === 0) return null
    return (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-gray-100 text-xs text-slate-500">
            <span>{desde + 1}–{desde + mostrados} de {total}</span>
            {paginas > 1 && (
                <div className="flex items-center gap-2">
                    <button type="button" onClick={() => ir(pagina - 1)} disabled={pagina === 0} className="boton-2 !py-1.5 !px-3 text-xs">Anterior</button>
                    <span>Página {pagina + 1} de {paginas}</span>
                    <button type="button" onClick={() => ir(pagina + 1)} disabled={pagina >= paginas - 1} className="boton-2 !py-1.5 !px-3 text-xs">Siguiente</button>
                </div>
            )}
        </div>
    )
}

function Buscador({ valor, cambiar, placeholder }: { valor: string; cambiar: (v: string) => void; placeholder: string }) {
    return (
        <label className="relative block flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
                value={valor}
                onChange={(e) => cambiar(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-800 outline-none focus:border-[var(--c-navy)]"
            />
        </label>
    )
}

function Esqueleto({ filas = 6 }: { filas?: number }) {
    return (
        <div className="p-4 space-y-3" aria-busy="true" aria-label="Cargando">
            {Array.from({ length: filas }).map((_, i) => (
                <div key={i} className="h-9 rounded-lg bg-slate-100 animate-pulse" />
            ))}
        </div>
    )
}

function Vacio({ icono: Icono, texto }: { icono: typeof Package; texto: string }) {
    return (
        <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-sm text-slate-500">
            <Icono className="w-8 h-8 text-slate-300" aria-hidden />
            <p>{texto}</p>
        </div>
    )
}

function Aviso({ children }: { children: React.ReactNode }) {
    return (
        <p role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">{children}</p>
    )
}

function Modal({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: React.ReactNode }) {
    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar() }
        window.addEventListener('keydown', tecla)
        return () => window.removeEventListener('keydown', tecla)
    }, [cerrar])
    return (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) cerrar() }}>
            <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-gray-200 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
                    <h3 className="text-base font-semibold text-slate-800">{titulo}</h3>
                    <button type="button" onClick={cerrar} className="boton-icono" aria-label="Cerrar"><X /></button>
                </div>
                <div className="px-5 py-4">{children}</div>
            </div>
        </div>
    )
}

async function pedir<T>(url: string, campo: string, init?: RequestInit): Promise<T> {
    const res = await fetchConSesion(url, init)
    const datos = await res.json().catch(() => ({}))
    if (!res.ok || !datos.success) {
        const e = new Error(datos.error || `Error ${res.status}`) as Error & { disponible?: number }
        if (typeof datos.disponible === 'number') e.disponible = datos.disponible
        throw e
    }
    return datos[campo] as T
}

const json = (cuerpo: unknown): RequestInit => ({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
})

export default function InventarioTecnicosPage() {
    const router = useRouter()
    const [permitido, setPermitido] = useState<boolean | null>(null)
    const [articulos, setArticulos] = useState<ArticuloInventarioTecnicos[] | null>(null)
    const [tecnicos, setTecnicos] = useState<TecnicoInventario[] | null>(null)
    const [cargando, setCargando] = useState(true)
    const [errorArticulos, setErrorArticulos] = useState<string | null>(null)
    const [errorTecnicos, setErrorTecnicos] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [soloConStock, setSoloConStock] = useState(false)
    const [busquedaTecnico, setBusquedaTecnico] = useState('')
    const [seleccionado, setSeleccionado] = useState<TecnicoInventario | null>(null)
    const [asignaciones, setAsignaciones] = useState<AsignacionTecnico[] | null>(null)
    const [cargandoAsignaciones, setCargandoAsignaciones] = useState(false)
    const [errorAsignaciones, setErrorAsignaciones] = useState<string | null>(null)
    const [asignar, setAsignar] = useState<{ codigo?: string } | null>(null)
    const [devolver, setDevolver] = useState<AsignacionTecnico | null>(null)
    const [mensaje, setMensaje] = useState<string | null>(null)

    useEffect(() => {
        let activo = true
        ;(async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) return // GuardaSesion manda al login
            const { data } = await supabase.from('Usuarios').select('rol, activo').eq('user_id', session.user.id).maybeSingle()
            if (activo) setPermitido(puedeVerInventarioTecnicos(data))
        })()
        return () => { activo = false }
    }, [])

    const consultar = useCallback(() => {
        const msg = (e: unknown, defecto: string) => (e instanceof Error && e.message ? e.message : defecto)
        return Promise.all([
            pedir<ArticuloInventarioTecnicos[]>('/api/sap/inventario-tecnicos', 'articulos').then(
                (a) => { setArticulos(a); setErrorArticulos(null) },
                (e) => setErrorArticulos(msg(e, 'No se pudo consultar SAP')),
            ),
            pedir<TecnicoInventario[]>('/api/inventario-tecnicos/tecnicos', 'tecnicos').then(
                (t) => { setTecnicos(t); setErrorTecnicos(null) },
                (e) => setErrorTecnicos(msg(e, 'No se pudo consultar la lista de técnicos')),
            ),
        ])
    }, [])

    const consultarAsignaciones = useCallback(async (tecnicoId: number) => {
        setCargandoAsignaciones(true)
        try {
            const lista = await pedir<AsignacionTecnico[]>(`/api/inventario-tecnicos/asignaciones?tecnico_id=${tecnicoId}`, 'asignaciones')
            setAsignaciones(lista)
            setErrorAsignaciones(null)
        } catch (e) {
            setErrorAsignaciones(e instanceof Error && e.message ? e.message : 'No se pudieron consultar las asignaciones')
        } finally {
            setCargandoAsignaciones(false)
        }
    }, [])

    useEffect(() => {
        if (!permitido) return
        let activo = true
        consultar().finally(() => { if (activo) setCargando(false) })
        return () => { activo = false }
    }, [permitido, consultar])

    useEffect(() => {
        if (!seleccionado) return
        let activo = true
        pedir<AsignacionTecnico[]>(`/api/inventario-tecnicos/asignaciones?tecnico_id=${seleccionado.id}`, 'asignaciones').then(
            (lista) => { if (activo) { setAsignaciones(lista); setErrorAsignaciones(null) } },
            (e) => { if (activo) setErrorAsignaciones(e instanceof Error && e.message ? e.message : 'No se pudieron consultar las asignaciones') },
        ).finally(() => { if (activo) setCargandoAsignaciones(false) })
        return () => { activo = false }
    }, [seleccionado])

    useEffect(() => {
        if (!mensaje) return
        const t = setTimeout(() => setMensaje(null), 5000)
        return () => clearTimeout(t)
    }, [mensaje])

    const seleccionar = (t: TecnicoInventario) => {
        setAsignaciones(null)
        setErrorAsignaciones(null)
        setCargandoAsignaciones(true)
        setSeleccionado(t)
    }

    const actualizar = () => {
        setCargando(true)
        Promise.all([
            consultar(),
            seleccionado ? consultarAsignaciones(seleccionado.id) : Promise.resolve(),
        ]).finally(() => setCargando(false))
    }

    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    const articulosVisibles = (articulos || []).filter((a) => {
        if (soloConStock && a.enStock <= 0 && a.asignado <= 0) return false
        const contenido = normalizar(`${a.codigo} ${a.nombre}`)
        return palabras.every((p) => contenido.includes(p))
    })
    const palabrasTecnico = normalizar(busquedaTecnico).split(/\s+/).filter(Boolean)
    const tecnicosVisibles = (tecnicos || []).filter((t) => {
        const contenido = normalizar(`${t.nombre} ${nombreRol(t.rol)}`)
        return palabrasTecnico.every((p) => contenido.includes(p))
    })
    const pagArticulos = usePagina(articulosVisibles, `${busqueda}|${soloConStock}`)
    const resumen = useMemo(() => {
        const lista = articulos || []
        return {
            conStock: lista.filter((a) => a.enStock > 0).length,
            asignado: lista.reduce((s, a) => s + a.asignado, 0),
            disponible: lista.reduce((s, a) => s + Math.max(0, a.disponibleAsignar), 0),
        }
    }, [articulos])

    if (permitido === null) return <CargaCasita />

    if (!permitido) {
        return (
            <div className="flex flex-col min-h-screen bg-[var(--c-suave)]">
                <Encabezado titulo="Inventario Técnicos" volver={() => router.push('/')} interior="max-w-6xl mx-auto px-4" />
                <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-16 flex flex-col items-center gap-3 text-center">
                    <ShieldAlert className="w-10 h-10 text-slate-400" aria-hidden />
                    <p className="text-slate-700 font-medium">Este módulo por ahora solo está disponible para el desarrollador.</p>
                    <button type="button" onClick={() => router.push('/')} className="boton-2">Volver al inicio</button>
                </main>
            </div>
        )
    }

    const tablaInventario = (
        <section aria-labelledby="titulo-materiales" className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-col gap-3">
                <div className="flex items-center gap-3">
                    <span className="grid place-items-center w-9 h-9 rounded-xl bg-slate-100 text-[var(--c-navy)]"><Boxes className="w-5 h-5" aria-hidden /></span>
                    <div className="min-w-0">
                        <h2 id="titulo-materiales" className="text-base font-semibold text-slate-800">Inventario general · Bodega MP-07</h2>
                        <p className="text-xs text-slate-500">Existencias en SAP, lo asignado a técnicos y lo que queda disponible para asignar.</p>
                    </div>
                </div>
                {articulos && (
                    <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-xl bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">Referencias con stock</p>
                            <p className="text-lg font-semibold tabular-nums text-slate-800">{resumen.conStock}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">Unidades asignadas</p>
                            <p className="text-lg font-semibold tabular-nums text-slate-800">{cantidad(resumen.asignado)}</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 px-3 py-2">
                            <p className="text-[11px] text-slate-500">Disponible para asignar</p>
                            <p className="text-lg font-semibold tabular-nums text-slate-800">{cantidad(resumen.disponible)}</p>
                        </div>
                    </div>
                )}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <Buscador valor={busqueda} cambiar={setBusqueda} placeholder="Buscar por código o artículo" />
                    <label className="flex items-center gap-2 text-sm text-slate-700 whitespace-nowrap">
                        <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} />
                        Solo con stock
                    </label>
                </div>
            </div>
            {errorArticulos && <div className="px-4 sm:px-5 pb-3"><Aviso>No se pudo consultar el inventario: {errorArticulos}</Aviso></div>}
            {!articulos && cargando && <Esqueleto />}
            {articulos && (
                <>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-slate-800">
                            <thead className="bg-slate-50 text-xs text-slate-500">
                                <tr>
                                    <th className="text-left font-semibold px-4 py-3">Código</th>
                                    <th className="text-left font-semibold px-4 py-3">Artículo</th>
                                    <th className="text-left font-semibold px-3 py-3">Unidad</th>
                                    <th className="text-right font-semibold px-3 py-3">En stock</th>
                                    <th className="text-right font-semibold px-3 py-3">Asignado</th>
                                    <th className="text-right font-semibold px-4 py-3">Disponible para asignar</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pagArticulos.visibles.map((a) => (
                                    <tr key={a.codigo} className="border-t border-gray-100">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 font-mono text-xs">{a.codigo}</td>
                                        <td className="px-4 py-2.5 min-w-[180px]">{a.nombre}</td>
                                        <td className="px-3 py-2.5 text-slate-600">{a.unidad || '—'}</td>
                                        <td className="px-3 py-2.5 text-right tabular-nums">{cantidad(a.enStock)}</td>
                                        <td className="px-3 py-2.5 text-right tabular-nums">{a.asignado > 0 ? <span className="inline-block rounded-full bg-sky-50 text-sky-800 px-2 py-0.5 text-xs font-semibold">{cantidad(a.asignado)}</span> : <span className="text-slate-400">0</span>}</td>
                                        <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${a.disponibleAsignar < 0 ? 'text-red-600' : a.disponibleAsignar === 0 ? 'text-slate-400' : 'text-emerald-700'}`}>{cantidad(a.disponibleAsignar)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {articulosVisibles.length === 0 && (
                            <Vacio icono={Package} texto={articulos.length === 0 ? 'La bodega no tiene artículos con movimiento.' : 'Ningún artículo coincide con la búsqueda.'} />
                        )}
                    </div>
                    <Paginacion {...pagArticulos} mostrados={pagArticulos.visibles.length} />
                </>
            )}
        </section>
    )

    return (
        <div className="flex flex-col min-h-screen bg-[var(--c-suave)]">
            <Encabezado
                titulo="Inventario Técnicos"
                detalle="Bodega MP-07 (Servicios) y asignación a técnicos"
                volver={() => (seleccionado ? setSeleccionado(null) : router.push('/'))}
                interior="max-w-7xl mx-auto px-4"
            >
                <button type="button" onClick={actualizar} disabled={cargando} className="regresar rounded-full disabled:opacity-50" aria-label="Actualizar" title="Actualizar">
                    <RefreshCw className={cargando ? 'animate-spin' : ''} />
                </button>
            </Encabezado>

            {mensaje && (
                <div role="status" className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[var(--c-navy)] text-white text-sm rounded-full px-4 py-2 shadow-lg">
                    {mensaje}
                </div>
            )}

            {!seleccionado ? (
                <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
                    {tablaInventario}

                    <section aria-labelledby="titulo-tecnicos" className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                        <div className="px-4 pt-4 pb-3 flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                                <span className="grid place-items-center w-9 h-9 rounded-xl bg-slate-100 text-[var(--c-navy)]"><Users className="w-5 h-5" aria-hidden /></span>
                                <div className="min-w-0">
                                    <h2 id="titulo-tecnicos" className="text-base font-semibold text-slate-800">Técnicos</h2>
                                    <p className="text-xs text-slate-500">Elige un técnico para ver su inventario.</p>
                                </div>
                                {tecnicos && <span className="ml-auto text-xs text-slate-500 whitespace-nowrap">{tecnicosVisibles.length} de {tecnicos.length}</span>}
                            </div>
                            <Buscador valor={busquedaTecnico} cambiar={setBusquedaTecnico} placeholder="Buscar técnico por nombre o rol" />
                        </div>
                        {errorTecnicos && <div className="px-4 pb-3"><Aviso>No se pudo consultar la lista de técnicos: {errorTecnicos}</Aviso></div>}
                        {!tecnicos && cargando && <Esqueleto filas={8} />}
                        {tecnicos && (
                            <ul className="divide-y divide-gray-100 max-h-[70vh] overflow-y-auto">
                                {tecnicosVisibles.map((t) => (
                                    <li key={t.id}>
                                        <button
                                            type="button"
                                            onClick={() => seleccionar(t)}
                                            className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 focus:bg-slate-50 outline-none"
                                        >
                                            <span className="grid place-items-center w-9 h-9 shrink-0 rounded-full bg-[var(--c-navy)] text-white text-xs font-semibold">{iniciales(t.nombre)}</span>
                                            <span className="min-w-0 flex-1">
                                                <span className="block text-sm font-medium text-slate-800 truncate">{t.nombre}</span>
                                                <span className="block text-xs text-slate-500 capitalize">{nombreRol(t.rol)}</span>
                                            </span>
                                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
                                        </button>
                                    </li>
                                ))}
                                {tecnicosVisibles.length === 0 && (
                                    <li><Vacio icono={Users} texto={tecnicos.length === 0 ? 'No hay técnicos activos.' : 'Ningún técnico coincide con la búsqueda.'} /></li>
                                )}
                            </ul>
                        )}
                    </section>
                </main>
            ) : (
                <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 flex flex-col gap-5">
                    <button type="button" onClick={() => setSeleccionado(null)} className="self-start inline-flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
                        <ArrowLeft className="w-4 h-4" aria-hidden /> Volver al inventario general
                    </button>

                    <section className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                        <div className="px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4 border-b border-gray-100">
                            <span className="grid place-items-center w-12 h-12 shrink-0 rounded-full bg-[var(--c-navy)] text-white text-sm font-semibold">{iniciales(seleccionado.nombre)}</span>
                            <div className="min-w-0 flex-1">
                                <h2 className="text-lg font-semibold text-slate-800 truncate">{seleccionado.nombre}</h2>
                                <p className="text-sm text-slate-500 capitalize">{nombreRol(seleccionado.rol)}</p>
                            </div>
                            <button type="button" onClick={() => setAsignar({})} className="boton inline-flex items-center gap-2 self-start sm:self-auto">
                                <Plus className="w-4 h-4" aria-hidden /> Asignar artículo
                            </button>
                        </div>

                        <div className="px-4 sm:px-5 pt-4 pb-2">
                            <h3 className="text-sm font-semibold text-slate-700">Inventario asignado a este técnico</h3>
                        </div>
                        {errorAsignaciones && <div className="px-4 sm:px-5 pb-3"><Aviso>{errorAsignaciones}</Aviso></div>}
                        {!asignaciones && cargandoAsignaciones && <Esqueleto filas={3} />}
                        {asignaciones && (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-slate-800">
                                    <thead className="bg-slate-50 text-xs text-slate-500">
                                        <tr>
                                            <th className="text-left font-semibold px-4 py-3">Código</th>
                                            <th className="text-left font-semibold px-4 py-3">Producto</th>
                                            <th className="text-left font-semibold px-3 py-3">Unidad</th>
                                            <th className="text-right font-semibold px-3 py-3">Cantidad</th>
                                            <th className="text-left font-semibold px-3 py-3">Última asignación</th>
                                            <th className="text-right font-semibold px-4 py-3"><span className="sr-only">Acciones</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {asignaciones.map((a) => (
                                            <tr key={a.codigo} className="border-t border-gray-100">
                                                <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 font-mono text-xs">{a.codigo}</td>
                                                <td className="px-4 py-2.5 min-w-[180px]">{a.nombre || '—'}</td>
                                                <td className="px-3 py-2.5 text-slate-600">{a.unidad || '—'}</td>
                                                <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{cantidad(a.cantidad)}</td>
                                                <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{fecha(a.ultimaAsignacion)}</td>
                                                <td className="px-4 py-2.5">
                                                    <div className="flex justify-end gap-2">
                                                        <button type="button" onClick={() => setAsignar({ codigo: a.codigo })} className="boton-2 inline-flex items-center gap-1.5 !py-1.5 !px-3 text-xs">
                                                            <PackagePlus className="w-3.5 h-3.5" aria-hidden /> Asignar más
                                                        </button>
                                                        <button type="button" onClick={() => setDevolver(a)} className="boton-2 inline-flex items-center gap-1.5 !py-1.5 !px-3 text-xs">
                                                            <Undo2 className="w-3.5 h-3.5" aria-hidden /> Devolver
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {asignaciones.length === 0 && (
                                    <Vacio icono={Package} texto="Este técnico todavía no tiene inventario asignado." />
                                )}
                            </div>
                        )}
                    </section>
                </main>
            )}

            {asignar && seleccionado && (
                <FormularioAsignar
                    tecnico={seleccionado}
                    articulos={articulos || []}
                    codigoInicial={asignar.codigo}
                    cerrar={() => setAsignar(null)}
                    guardado={async (texto) => {
                        setAsignar(null)
                        setMensaje(texto)
                        await Promise.all([consultar(), consultarAsignaciones(seleccionado.id)])
                    }}
                />
            )}
            {devolver && seleccionado && (
                <FormularioDevolver
                    tecnico={seleccionado}
                    asignacion={devolver}
                    cerrar={() => setDevolver(null)}
                    guardado={async (texto) => {
                        setDevolver(null)
                        setMensaje(texto)
                        await Promise.all([consultar(), consultarAsignaciones(seleccionado.id)])
                    }}
                />
            )}
        </div>
    )
}

function FormularioAsignar({ tecnico, articulos, codigoInicial, cerrar, guardado }: {
    tecnico: TecnicoInventario
    articulos: ArticuloInventarioTecnicos[]
    codigoInicial?: string
    cerrar: () => void
    guardado: (mensaje: string) => Promise<void>
}) {
    const opciones = articulos.filter((a) => a.disponibleAsignar > 0 || a.codigo === codigoInicial)
    const [codigo, setCodigo] = useState(codigoInicial || '')
    const [valor, setValor] = useState('')
    const [guardando, setGuardando] = useState(false)
    const [fallo, setFallo] = useState<string | null>(null)
    const articulo = articulos.find((a) => a.codigo === codigo)
    const maximo = articulo ? Math.max(0, articulo.disponibleAsignar) : 0
    const n = Number(valor.replace(',', '.'))
    const valido = !!articulo && Number.isFinite(n) && n > 0 && n <= maximo

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!valido || !articulo) return
        setGuardando(true)
        setFallo(null)
        try {
            await pedir('/api/inventario-tecnicos/asignaciones', 'ok', json({ tecnico_id: tecnico.id, codigo: articulo.codigo, cantidad: n }))
            await guardado(`Se asignaron ${cantidad(n)} ${articulo.unidad || ''} de ${articulo.codigo} a ${tecnico.nombre}`.replace(/\s+/g, ' '))
        } catch (err) {
            setFallo(err instanceof Error ? err.message : 'No se pudo asignar')
        } finally {
            setGuardando(false)
        }
    }

    return (
        <Modal titulo="Asignar artículo" cerrar={cerrar}>
            <form onSubmit={enviar} className="flex flex-col gap-4">
                <p className="text-sm text-slate-600">Técnico: <span className="font-medium text-slate-800">{tecnico.nombre}</span></p>
                <label className="flex flex-col gap-1 text-sm text-slate-700">
                    Artículo de MP-07
                    <select
                        value={codigo}
                        onChange={(e) => { setCodigo(e.target.value); setFallo(null) }}
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-slate-800"
                        required
                    >
                        <option value="">Selecciona un artículo</option>
                        {opciones.map((a) => (
                            <option key={a.codigo} value={a.codigo} disabled={a.disponibleAsignar <= 0}>
                                {a.codigo} · {a.nombre} (disponible {cantidad(Math.max(0, a.disponibleAsignar))} {a.unidad || ''})
                            </option>
                        ))}
                    </select>
                </label>
                {opciones.every((a) => a.disponibleAsignar <= 0) && (
                    <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">No hay artículos con cantidad disponible para asignar.</p>
                )}
                <label className="flex flex-col gap-1 text-sm text-slate-700">
                    Cantidad
                    <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        max={maximo || undefined}
                        value={valor}
                        onChange={(e) => { setValor(e.target.value); setFallo(null) }}
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-slate-800"
                        required
                    />
                </label>
                {articulo && (
                    <p className="text-xs text-slate-500">
                        En stock: {cantidad(articulo.enStock)} · Asignado: {cantidad(articulo.asignado)} · Máximo que puedes asignar: <span className="font-semibold text-slate-700">{cantidad(maximo)}</span>
                    </p>
                )}
                {articulo && valor !== '' && n > maximo && (
                    <p className="text-sm text-red-600">No puedes asignar más de lo disponible ({cantidad(maximo)}).</p>
                )}
                {fallo && <Aviso>{fallo}</Aviso>}
                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={cerrar} className="boton-2">Cancelar</button>
                    <button type="submit" disabled={!valido || guardando} className="boton inline-flex items-center gap-2">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Asignar
                    </button>
                </div>
            </form>
        </Modal>
    )
}

function FormularioDevolver({ tecnico, asignacion, cerrar, guardado }: {
    tecnico: TecnicoInventario
    asignacion: AsignacionTecnico
    cerrar: () => void
    guardado: (mensaje: string) => Promise<void>
}) {
    const [valor, setValor] = useState(String(asignacion.cantidad))
    const [guardando, setGuardando] = useState(false)
    const [fallo, setFallo] = useState<string | null>(null)
    const n = Number(valor.replace(',', '.'))
    const valido = Number.isFinite(n) && n > 0 && n <= asignacion.cantidad

    const enviar = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!valido) return
        setGuardando(true)
        setFallo(null)
        try {
            await pedir('/api/inventario-tecnicos/asignaciones', 'ok', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ tecnico_id: tecnico.id, codigo: asignacion.codigo, cantidad: n }),
            })
            await guardado(`Se devolvieron ${cantidad(n)} ${asignacion.unidad || ''} de ${asignacion.codigo}`.replace(/\s+/g, ' '))
        } catch (err) {
            setFallo(err instanceof Error ? err.message : 'No se pudo devolver')
        } finally {
            setGuardando(false)
        }
    }

    return (
        <Modal titulo="Devolver al inventario" cerrar={cerrar}>
            <form onSubmit={enviar} className="flex flex-col gap-4">
                <p className="text-sm text-slate-600">
                    <span className="font-medium text-slate-800">{tecnico.nombre}</span> tiene {cantidad(asignacion.cantidad)} {asignacion.unidad || ''} de {asignacion.nombre || asignacion.codigo} ({asignacion.codigo}).
                    Lo que devuelvas vuelve a quedar disponible para asignar.
                </p>
                <label className="flex flex-col gap-1 text-sm text-slate-700">
                    Cantidad a devolver
                    <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        max={asignacion.cantidad}
                        value={valor}
                        onChange={(e) => { setValor(e.target.value); setFallo(null) }}
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-slate-800"
                        required
                    />
                </label>
                {valor !== '' && n > asignacion.cantidad && <p className="text-sm text-red-600">No puedes devolver más de lo asignado ({cantidad(asignacion.cantidad)}).</p>}
                {fallo && <Aviso>{fallo}</Aviso>}
                <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={cerrar} className="boton-2">Cancelar</button>
                    <button type="submit" disabled={!valido || guardando} className="boton inline-flex items-center gap-2">
                        {guardando && <Loader2 className="w-4 h-4 animate-spin" aria-hidden />} Devolver
                    </button>
                </div>
            </form>
        </Modal>
    )
}
