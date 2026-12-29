'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react'
import Encabezado from '@/components/Encabezado'
import { CargaCasita } from '@/components/casita/Casita'
import { fetchConSesion } from '@/lib/fetchConSesion'
import { supabase } from '@/lib/supabase'
import { puedeVerInventarioTecnicos, type TecnicoInventario } from '@/lib/inventarioTecnicos'
import type { ArticuloBodega } from '@/lib/sapInventario'

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cantidad = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })
const POR_PAGINA = 50
const nombreRol = (rol: string) => rol.replace(/_/g, ' ')

/** Paginación sencilla en el navegador: vuelve a la primera página cuando cambia la búsqueda. */
function usePagina<T>(filas: T[], clave: string) {
    const [estado, setEstado] = useState({ clave, pagina: 0 })
    const paginas = Math.max(1, Math.ceil(filas.length / POR_PAGINA))
    const pagina = Math.min(estado.clave === clave ? estado.pagina : 0, paginas - 1)
    const desde = pagina * POR_PAGINA
    return {
        visibles: filas.slice(desde, desde + POR_PAGINA),
        pagina,
        paginas,
        ir: (p: number) => setEstado({ clave, pagina: Math.max(0, Math.min(p, paginas - 1)) }),
    }
}

function Paginacion({ pagina, paginas, ir }: { pagina: number; paginas: number; ir: (p: number) => void }) {
    if (paginas <= 1) return null
    return (
        <div className="flex items-center justify-end gap-2 mt-2 text-sm text-slate-600">
            <button type="button" onClick={() => ir(pagina - 1)} disabled={pagina === 0} className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40">Anterior</button>
            <span>Página {pagina + 1} de {paginas}</span>
            <button type="button" onClick={() => ir(pagina + 1)} disabled={pagina >= paginas - 1} className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white disabled:opacity-40">Siguiente</button>
        </div>
    )
}

function Buscador({ valor, cambiar, placeholder }: { valor: string; cambiar: (v: string) => void; placeholder: string }) {
    return (
        <label className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
                value={valor}
                onChange={(e) => cambiar(e.target.value)}
                placeholder={placeholder}
                aria-label={placeholder}
                className="w-full bg-white border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-800"
            />
        </label>
    )
}

export default function InventarioTecnicosPage() {
    const router = useRouter()
    // null = todavía verificando; la pantalla y los datos solo se muestran al desarrollador
    const [permitido, setPermitido] = useState<boolean | null>(null)
    const [articulos, setArticulos] = useState<ArticuloBodega[] | null>(null)
    const [tecnicos, setTecnicos] = useState<TecnicoInventario[] | null>(null)
    const [cargando, setCargando] = useState(true)
    const [errorArticulos, setErrorArticulos] = useState<string | null>(null)
    const [errorTecnicos, setErrorTecnicos] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [soloConStock, setSoloConStock] = useState(false)
    const [busquedaTecnico, setBusquedaTecnico] = useState('')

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
        const pedir = async <T,>(url: string, campo: string): Promise<T> => {
            const res = await fetchConSesion(url)
            const datos = await res.json().catch(() => ({}))
            if (!res.ok || !datos.success) throw new Error(datos.error || `Error ${res.status}`)
            return datos[campo] as T
        }
        const mensaje = (e: unknown, defecto: string) => (e instanceof Error && e.message ? e.message : defecto)
        return Promise.all([
            pedir<ArticuloBodega[]>('/api/sap/inventario-tecnicos', 'articulos').then(
                (a) => { setArticulos(a); setErrorArticulos(null) },
                (e) => setErrorArticulos(mensaje(e, 'No se pudo consultar SAP')),
            ),
            pedir<TecnicoInventario[]>('/api/inventario-tecnicos/tecnicos', 'tecnicos').then(
                (t) => { setTecnicos(t); setErrorTecnicos(null) },
                (e) => setErrorTecnicos(mensaje(e, 'No se pudo consultar la lista de técnicos')),
            ),
        ])
    }, [])

    useEffect(() => {
        if (!permitido) return
        let activo = true
        consultar().finally(() => { if (activo) setCargando(false) })
        return () => { activo = false }
    }, [permitido, consultar])

    const actualizar = () => {
        setCargando(true)
        consultar().finally(() => setCargando(false))
    }

    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    const articulosVisibles = (articulos || []).filter((a) => {
        if (soloConStock && a.enStock <= 0) return false
        const contenido = normalizar(`${a.codigo} ${a.nombre}`)
        return palabras.every((p) => contenido.includes(p))
    })
    const palabrasTecnico = normalizar(busquedaTecnico).split(/\s+/).filter(Boolean)
    const tecnicosVisibles = (tecnicos || []).filter((t) => {
        const contenido = normalizar(`${t.nombre} ${t.correo || ''} ${nombreRol(t.rol)} ${t.zonas.join(' ')}`)
        return palabrasTecnico.every((p) => contenido.includes(p))
    })
    const pagArticulos = usePagina(articulosVisibles, `${busqueda}|${soloConStock}`)
    const pagTecnicos = usePagina(tecnicosVisibles, busquedaTecnico)

    if (permitido === null) return <CargaCasita />

    if (!permitido) {
        return (
            <div className="flex flex-col min-h-screen bg-[var(--c-suave)]">
                <Encabezado titulo="Inventario Técnicos" volver={() => router.push('/')} interior="max-w-6xl mx-auto px-4" />
                <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-16 flex flex-col items-center gap-3 text-center">
                    <ShieldAlert className="w-10 h-10 text-slate-400" aria-hidden />
                    <p className="text-slate-700 font-medium">Este módulo por ahora solo está disponible para el desarrollador.</p>
                    <button type="button" onClick={() => router.push('/')} className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-sm">Volver al inicio</button>
                </main>
            </div>
        )
    }

    return (
        <div className="flex flex-col min-h-screen bg-[var(--c-suave)]">
            <Encabezado
                titulo="Inventario Técnicos"
                detalle="Bodega MP-07 (Servicios) y técnicos"
                volver={() => router.push('/')}
                interior="max-w-7xl mx-auto px-4"
            >
                <button
                    type="button"
                    onClick={actualizar}
                    disabled={cargando}
                    className="regresar rounded-full disabled:opacity-50"
                    aria-label="Actualizar"
                    title="Actualizar"
                >
                    <RefreshCw className={cargando ? 'animate-spin' : ''} />
                </button>
            </Encabezado>

            <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-6 items-start">
                {/* Materiales de la bodega MP-07 */}
                <section aria-labelledby="titulo-materiales">
                    <h2 id="titulo-materiales" className="text-base font-semibold text-slate-800 mb-3">Materiales de la bodega MP-07</h2>
                    {errorArticulos && (
                        <p role="alert" className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                            No se pudo consultar el inventario: {errorArticulos}
                        </p>
                    )}
                    {!articulos && cargando && (
                        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Consultando SAP…
                        </div>
                    )}
                    {articulos && (
                        <>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-3">
                                <Buscador valor={busqueda} cambiar={setBusqueda} placeholder="Buscar por código o artículo" />
                                <label className="flex items-center gap-2 text-sm text-slate-700">
                                    <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} />
                                    Solo con stock
                                </label>
                                <span className="text-sm text-slate-500">{articulosVisibles.length} de {articulos.length} artículos</span>
                            </div>

                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-x-auto">
                                <table className="w-full text-sm text-slate-800">
                                    <thead className="bg-slate-50 text-xs text-slate-500">
                                        <tr>
                                            <th className="text-left font-semibold px-4 py-3">Código</th>
                                            <th className="text-left font-semibold px-4 py-3">Artículo</th>
                                            <th className="text-left font-semibold px-4 py-3">Unidad</th>
                                            <th className="text-right font-semibold px-4 py-3">En stock</th>
                                            <th className="text-right font-semibold px-4 py-3">Comprometido</th>
                                            <th className="text-right font-semibold px-4 py-3">Pedido</th>
                                            <th className="text-right font-semibold px-4 py-3">Disponible</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagArticulos.visibles.map((a) => (
                                            <tr key={a.codigo} className="border-t border-gray-100">
                                                <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">{a.codigo}</td>
                                                <td className="px-4 py-2.5 min-w-[220px]">{a.nombre}</td>
                                                <td className="px-4 py-2.5">{a.unidad}</td>
                                                <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{cantidad(a.enStock)}</td>
                                                <td className="px-4 py-2.5 text-right tabular-nums">{cantidad(a.comprometido)}</td>
                                                <td className="px-4 py-2.5 text-right tabular-nums">{cantidad(a.pedido)}</td>
                                                <td className={`px-4 py-2.5 text-right tabular-nums ${a.disponible < 0 ? 'text-red-600' : ''}`}>{cantidad(a.disponible)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {articulosVisibles.length === 0 && (
                                    <p className="px-4 py-10 text-center text-sm text-slate-500">
                                        {articulos.length === 0 ? 'La bodega no tiene artículos con movimiento.' : 'Ningún artículo coincide con la búsqueda.'}
                                    </p>
                                )}
                            </div>
                            <Paginacion {...pagArticulos} />
                            <p className="mt-2 text-xs text-slate-500">Se muestran los artículos de MP-07 con existencias, comprometido o pedido en SAP.</p>
                        </>
                    )}
                </section>

                {/* Técnicos */}
                <section aria-labelledby="titulo-tecnicos">
                    <h2 id="titulo-tecnicos" className="text-base font-semibold text-slate-800 mb-3">Técnicos</h2>
                    {errorTecnicos && (
                        <p role="alert" className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                            No se pudo consultar la lista de técnicos: {errorTecnicos}
                        </p>
                    )}
                    {!tecnicos && cargando && (
                        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> Cargando técnicos…
                        </div>
                    )}
                    {tecnicos && (
                        <>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-3">
                                <Buscador valor={busquedaTecnico} cambiar={setBusquedaTecnico} placeholder="Buscar técnico por nombre, correo, rol o zona" />
                                <span className="text-sm text-slate-500">{tecnicosVisibles.length} de {tecnicos.length} técnicos</span>
                            </div>
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-x-auto">
                                <table className="w-full text-sm text-slate-800">
                                    <thead className="bg-slate-50 text-xs text-slate-500">
                                        <tr>
                                            <th className="text-left font-semibold px-4 py-3">Nombre</th>
                                            <th className="text-left font-semibold px-4 py-3">Correo</th>
                                            <th className="text-left font-semibold px-4 py-3">Rol</th>
                                            <th className="text-left font-semibold px-4 py-3">Zona</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {pagTecnicos.visibles.map((t) => (
                                            <tr key={t.id} className="border-t border-gray-100">
                                                <td className="px-4 py-2.5 min-w-[160px]">{t.nombre}</td>
                                                <td className="px-4 py-2.5 text-slate-600 break-all">{t.correo || '—'}</td>
                                                <td className="px-4 py-2.5 whitespace-nowrap capitalize">{nombreRol(t.rol)}</td>
                                                <td className="px-4 py-2.5">{t.zonas.length ? t.zonas.join(', ') : '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                {tecnicosVisibles.length === 0 && (
                                    <p className="px-4 py-10 text-center text-sm text-slate-500">
                                        {tecnicos.length === 0 ? 'No hay técnicos activos.' : 'Ningún técnico coincide con la búsqueda.'}
                                    </p>
                                )}
                            </div>
                            <Paginacion {...pagTecnicos} />
                        </>
                    )}
                </section>
            </main>
        </div>
    )
}
