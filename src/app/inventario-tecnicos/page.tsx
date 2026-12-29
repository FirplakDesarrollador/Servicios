'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, RefreshCw, Search } from 'lucide-react'
import Encabezado from '@/components/Encabezado'
import { fetchConSesion } from '@/lib/fetchConSesion'
import type { ArticuloBodega } from '@/lib/sapInventario'

const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const cantidad = (n: number) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 })

export default function InventarioTecnicosPage() {
    const router = useRouter()
    const [articulos, setArticulos] = useState<ArticuloBodega[] | null>(null)
    const [cargando, setCargando] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [busqueda, setBusqueda] = useState('')
    const [soloConStock, setSoloConStock] = useState(false)

    const consultar = useCallback(async () => {
        try {
            const res = await fetchConSesion('/api/sap/inventario-tecnicos')
            const datos = await res.json()
            if (!datos.success) throw new Error(datos.error)
            setArticulos(datos.articulos)
            setError(null)
        } catch (e) {
            setError(e instanceof Error && e.message ? e.message : 'No se pudo consultar SAP')
        } finally {
            setCargando(false)
        }
    }, [])

    useEffect(() => {
        void (async () => { await consultar() })()
    }, [consultar])

    const actualizar = () => {
        setCargando(true)
        consultar()
    }

    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    const visibles = (articulos || []).filter((a) => {
        if (soloConStock && a.enStock <= 0) return false
        const contenido = normalizar(`${a.codigo} ${a.nombre}`)
        return palabras.every((p) => contenido.includes(p))
    })

    return (
        <div className="flex flex-col min-h-screen bg-[var(--c-suave)]">
            <Encabezado
                titulo="Inventario Técnicos"
                detalle="Bodega MP-07 (Servicios)"
                volver={() => router.push('/')}
                interior="max-w-6xl mx-auto px-4"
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

            <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6">
                {error && (
                    <p role="alert" className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                        No se pudo consultar el inventario: {error}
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
                            <label className="relative flex-1">
                                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden />
                                <input
                                    value={busqueda}
                                    onChange={(e) => setBusqueda(e.target.value)}
                                    placeholder="Buscar por código o artículo"
                                    aria-label="Buscar por código o artículo"
                                    className="w-full bg-white border border-gray-200 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-800"
                                />
                            </label>
                            <label className="flex items-center gap-2 text-sm text-slate-700">
                                <input type="checkbox" checked={soloConStock} onChange={(e) => setSoloConStock(e.target.checked)} />
                                Solo con stock
                            </label>
                            <span className="text-sm text-slate-500">{visibles.length} de {articulos.length} artículos</span>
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
                                    {visibles.map((a) => (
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
                            {visibles.length === 0 && (
                                <p className="px-4 py-10 text-center text-sm text-slate-500">
                                    {articulos.length === 0 ? 'La bodega no tiene artículos con movimiento.' : 'Ningún artículo coincide con la búsqueda.'}
                                </p>
                            )}
                        </div>
                    </>
                )}
            </main>
        </div>
    )
}
