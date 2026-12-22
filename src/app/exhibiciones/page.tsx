'use client'


import { useEffect, useState, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { ArrowLeft, RefreshCw, Eraser, FileSpreadsheet } from 'lucide-react'
import PanelFiltros from '@/components/PanelFiltros'
import SalaCard from '@/components/exhibiciones/SalaCard'
import { cargarSalas } from './cargarSalas'
import { QueryUbicacionesRow } from '@/types/supabase'
import { exportarInformeExhibiciones } from './exportarExhibiciones'

interface Usuario {
    id: number
    display_name: string
}

export default function ExhibicionesPage() {
    const router = useRouter()
    const isMountedRef = useRef(true)

    const [loading, setLoading] = useState(true)
    const [salas, setSalas] = useState<QueryUbicacionesRow[]>([])
    const [errorCarga, setErrorCarga] = useState(false)
    const [asesores, setAsesores] = useState<Usuario[]>([])

    // User info
    const [userId, setUserId] = useState<number | null>(null)
    const [userRole, setUserRole] = useState<string>('')
    const [userColaboradores, setUserColaboradores] = useState<number[]>([])

    // Filters
    const [estadoActivo, setEstadoActivo] = useState<boolean>(true)
    const [busqueda, setBusqueda] = useState('')
    const [asesorId, setAsesorId] = useState<number | null>(null)
    const [mantenimiento, setMantenimiento] = useState<string>('')

    // Clear browser cache on mount to prevent stale loading states
    useEffect(() => {
        if (typeof window !== 'undefined' && 'caches' in window) {
            caches.keys().then(names => {
                names.forEach(name => {
                    if (name.includes('next')) {
                        caches.delete(name)
                    }
                })
            }).catch(err => console.log('Cache clear error:', err))
        }
    }, [])

    // Load user data
    useEffect(() => {
        isMountedRef.current = true

        async function loadProfile() {
            if (!isMountedRef.current) return
            try {
                const { data: { session } } = await supabase.auth.getSession()
                if (!session) {
                    router.push('/login')
                    return
                }

                const { data: profile, error: profileError } = await supabase
                    .from('Usuarios')
                    .select('id, rol, id_colaboradores')
                    .eq('user_id', session.user.id)
                    .maybeSingle()

                if (profileError || !profile) {
                    console.error('[Exhibiciones] Profile error:', profileError)
                    return
                }

                if (isMountedRef.current) {
                    setUserId(profile.id)
                    setUserRole(profile.rol)
                    setUserColaboradores(profile.id_colaboradores || [])
                }
                
                // Always load all advisors for everyone once
                const { data: asesoresData } = await supabase
                    .from('Usuarios')
                    .select('id, display_name')
                    .in('rol', ['comercial', 'mac', 'coordinador_comercial', 'director_comercial', 'ecommerce'])
                    .order('display_name', { ascending: true })

                if (asesoresData && isMountedRef.current) {
                    setAsesores(asesoresData)
                }

            } catch (error) {
                console.error('[Exhibiciones] Unexpected profile error:', error)
            }
        }

        loadProfile()

        return () => {
            isMountedRef.current = false
        }
    }, [router])

    // Load salas when user or estadoActivo changes
    useEffect(() => {
        if (!userId || !userRole) return

        let isActive = true
        async function loadSalas() {
            setLoading(true)
            setErrorCarga(false)
            try {
                const soloSuyas = ['comercial', 'promotor', 'asesor_tecnico'].includes(userRole)
                const asesorIds = soloSuyas ? [userId!, ...(userColaboradores || [])] : null
                const salasData = await cargarSalas(estadoActivo, asesorIds)

                if (isActive) setSalas(salasData)
            } catch (error) {
                console.error('[Exhibiciones] Error loading salas:', error)
                if (isActive) {
                    setSalas([])
                    setErrorCarga(true)
                }
            } finally {
                if (isActive) setLoading(false)
            }
        }

        loadSalas()

        return () => {
            isActive = false
        }
    }, [userId, userRole, userColaboradores, estadoActivo])

    // Filter salas (now includes estadoActivo filter)
    const filteredSalas = useMemo(() => {
        return salas.filter(sala => {

            // Búsqueda avanzada
            if (busqueda) {
                const searchLower = busqueda.toLowerCase()
                const matches = [
                    sala.nombre,
                    sala.cliente_nombre,
                    sala.direccion,
                    sala.nombre_contacto,
                    sala.ciudad,
                    sala.departamento,
                    sala.zona,
                    sala.coordinador_nombre,
                    sala.nit,
                    sala.cliente_nit
                ].some(field => field?.toLowerCase().includes(searchLower))

                if (!matches) return false
            }

            // Filtro por asesor
            if (asesorId && sala.asesor_id !== asesorId) {
                return false
            }

            // Filtro por mantenimiento
            if (mantenimiento) {
                const fechaCierre = sala.ultimo_mantenimiento_fecha_cierre

                if (mantenimiento === 'No registra') {
                    if (fechaCierre) return false
                } else if (mantenimiento.startsWith('Mas de')) {
                    if (!fechaCierre) return false

                    const meses = parseInt(mantenimiento.split(' ')[2])
                    const fechaLimite = new Date()
                    fechaLimite.setMonth(fechaLimite.getMonth() - meses)

                    if (new Date(fechaCierre) > fechaLimite) return false
                }
            }

            return true
        })
    }, [salas, estadoActivo, busqueda, asesorId, mantenimiento])

    const handleClearFilters = () => {
        setEstadoActivo(true)
        setBusqueda('')
        setAsesorId(null)
        setMantenimiento('')
    }

    const handleRefresh = () => {
        window.location.reload()
    }

    const [exportando, setExportando] = useState(false)
    const handleExportar = async () => {
        if (filteredSalas.length === 0) {
            alert('No hay salas para exportar con los filtros aplicados')
            return
        }
        setExportando(true)
        try {
            await exportarInformeExhibiciones(filteredSalas)
        } catch (error) {
            console.error('[Exhibiciones] Error exportando informe:', error)
            alert('Hubo un error al generar el informe de Excel.')
        } finally {
            setExportando(false)
        }
    }

    const rolesConFiltroAsesor = ['everyone'] // Dummy value


    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-brand/5 to-slate-100">
            {/* Header */}
            <div className="max-lg:sticky max-lg:top-0 max-lg:z-30 bg-gradient-to-r from-brand to-brand-dark text-white shadow-lg">
                <div className="max-w-7xl mx-auto px-3 py-2 md:px-4 md:py-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <button
                                onClick={() => router.push('/')}
                                aria-label="Volver al inicio"
                                className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                            >
                                <ArrowLeft className="w-6 h-6" />
                            </button>
                            <h1 className="text-lg md:text-2xl font-semibold">Clientes y almacenes</h1>
                        </div>
                        <button
                            onClick={handleRefresh}
                            aria-label="Actualizar"
                            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                        >
                            <RefreshCw className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="max-w-7xl mx-auto px-4 py-6">
                <div className="bg-white rounded-lg shadow-md p-4 mb-6">
                    <div className="flex flex-wrap gap-4 items-end">
                        {/* Búsqueda */}
                        <div className="flex-grow min-w-[200px]">
                            <label className="block text-xs font-medium text-[var(--c-navy-texto)] mb-1">
                                Búsqueda avanzada
                            </label>
                            <input
                                type="text"
                                value={busqueda}
                                onChange={(e) => setBusqueda(e.target.value)}
                                placeholder="Ingrese texto a buscar..."
                                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--c-navy-texto)] focus:border-[var(--c-navy-texto)]"
                            />
                        </div>

                        <PanelFiltros
                            className="w-full md:contents"
                            interior="flex flex-col gap-4 md:contents"
                            activos={[!estadoActivo, asesorId, mantenimiento].filter(Boolean).length}
                        >
                        {/* Estado */}
                        <div className="flex-shrink-0 md:-order-1">
                            <label className="block text-xs font-medium text-brand mb-1">
                                Estado del cliente
                            </label>
                            <select
                                value={estadoActivo ? 'true' : 'false'}
                                onChange={(e) => setEstadoActivo(e.target.value === 'true')}
                                className="w-full md:w-36 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand focus:border-brand"
                            >
                                <option value="true">Activo</option>
                                <option value="false">Inactivo</option>
                            </select>
                        </div>


                        {/* Filtro por asesor - Now for everyone */}
                        {true && (

                            <div className="flex-shrink-0">
                                <label className="block text-xs font-medium text-[var(--c-navy-texto)] mb-1">
                                    Filtrar por asesor
                                </label>
                                <select
                                    value={asesorId || ''}
                                    onChange={(e) => setAsesorId(e.target.value ? parseInt(e.target.value) : null)}
                                    className="w-full md:w-56 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--c-navy-texto)] focus:border-[var(--c-navy-texto)]"
                                >
                                    <option value="">Todos los asesores...</option>
                                    {asesores.map(asesor => (
                                        <option key={asesor.id} value={asesor.id}>
                                            {asesor.display_name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {/* Último mantenimiento */}
                        <div className="flex-shrink-0">
                            <label className="block text-xs font-medium text-[var(--c-navy-texto)] mb-1">
                                Último mantenimiento
                            </label>
                            <select
                                value={mantenimiento}
                                onChange={(e) => setMantenimiento(e.target.value)}
                                className="w-full md:w-56 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-[var(--c-navy-texto)] focus:border-[var(--c-navy-texto)]"
                            >
                                <option value="">Todos...</option>
                                <option value="No registra">No registra</option>
                                <option value="Mas de 2 meses">Más de 2 meses</option>
                                <option value="Mas de 3 meses">Más de 3 meses</option>
                                <option value="Mas de 4 meses">Más de 4 meses</option>
                                <option value="Mas de 5 meses">Más de 5 meses</option>
                            </select>
                        </div>

                        </PanelFiltros>

                        {/* Clear button */}
                        <button
                            onClick={handleClearFilters}
                            className="p-2 text-brand hover:bg-brand/5 rounded-lg transition-colors"
                            title="Limpiar filtros"
                            aria-label="Limpiar filtros"
                        >
                            <Eraser className="w-8 h-8" />
                        </button>
                    </div>
                </div>

                {/* Results count */}
                <div className="flex justify-between items-center mb-4">
                    <p className="text-sm text-gray-700">
                        <span className="font-medium text-[var(--c-navy-texto)]">Salas encontradas: </span>
                        <span className="text-sm">{errorCarga ? '—' : filteredSalas.length}</span>
                    </p>
                    <div className="flex items-center gap-4">
                        {busqueda && (
                            <p className="text-sm text-red-600">
                                búsqueda aplicada: &quot;{busqueda}&quot;
                            </p>
                        )}
                        <button
                            onClick={handleExportar}
                            disabled={exportando || loading || errorCarga}
                            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                            title="Descarga clientes, salas y unidades en exhibición de las salas filtradas"
                        >
                            <FileSpreadsheet className="w-4 h-4" />
                            {exportando ? 'Generando...' : 'Informe Excel'}
                        </button>
                    </div>
                </div>

                {/* Loading */}
                {loading ? (
                    <div className="flex justify-center items-center py-20">
                        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand"></div>
                    </div>
                ) : (
                    /* Salas list */
                    <div className="space-y-3">
                        {errorCarga ? (
                            <div role="alert" className="text-center py-20 px-4">
                                <p className="font-medium text-red-600">No se pudieron cargar las salas</p>
                                <p className="mt-1 text-sm text-gray-600">
                                    La consulta falló o tardó demasiado. Las salas siguen guardadas; intente de nuevo.
                                </p>
                                <button
                                    onClick={handleRefresh}
                                    className="mt-4 px-4 py-2 text-sm font-medium text-white bg-brand hover:bg-brand-dark rounded-lg transition-colors"
                                >
                                    Reintentar
                                </button>
                            </div>
                        ) : filteredSalas.length === 0 ? (
                            <div className="text-center py-20 text-gray-500">
                                No se encontraron salas con los filtros aplicados
                            </div>
                        ) : (
                            filteredSalas.map(sala => (
                                <div
                                    key={sala.id}
                                    onClick={() => router.push(`/sala-details?id=${sala.id}&from=exhibiciones`)}
                                    className="cursor-pointer"
                                >
                                    <SalaCard sala={sala} />
                                </div>
                            ))
                        )}
                    </div>
                )}
            </div>
        </div>
    )
}
