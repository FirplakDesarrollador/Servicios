'use client'

import { useState, useEffect, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import { motion } from 'framer-motion'
import { ArrowLeft, Search as SearchIcon, Calendar as CalendarIcon, RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { es } from 'date-fns/locale'
import PanelFiltros from '@/components/PanelFiltros'
import ServiceHistoryCard from '@/components/historial/ServiceHistoryCard'
import { parseLocalTimestamp } from '@/lib/dateUtils'

interface User {
    id: number
    display_name: string
    rol: string
    correo: string
}

interface Technician {
    id: number
    display_name: string
    rol: string
}

interface ServiceVisit {
    id: number
    consecutivo: string
    fecha_hora_inicio: string
    fecha_hora_fin: string
    tipo_de_servicio: string
    consumidor_ciudad: string
    consumidor_direccion: string
    consumidor_contacto: string
    consumidor_telefono: string
    ubicacion_ciudad: string
    ubicacion_direccion: string
    ubicacion_contacto: string
    ubicacion_telefono: string
    servicio_id: number
    estado: boolean
}

export default function HistorialServiciosPage() {
    const router = useRouter()
    const [currentUser, setCurrentUser] = useState<User | null>(null)
    const [technicians, setTechnicians] = useState<Technician[]>([])
    const [services, setServices] = useState<ServiceVisit[]>([])
    const [loading, setLoading] = useState(true)

    // Filtros
    const [selectedTechnician, setSelectedTechnician] = useState<number | null>(null)
    const [serviceStatus, setServiceStatus] = useState<boolean>(true) // true = pendientes, false = terminados
    const [startDate, setStartDate] = useState<string>('')
    const [endDate, setEndDate] = useState<string>('')
    const [searchText, setSearchText] = useState('')
    const [searchQuery, setSearchQuery] = useState('')

    useEffect(() => {
        // Load saved filters on mount
        const savedTech = sessionStorage.getItem('hs_tech')
        if (savedTech) setSelectedTechnician(Number(savedTech))
        const savedStatus = sessionStorage.getItem('hs_status')
        if (savedStatus !== null) setServiceStatus(savedStatus === 'true')
        const savedStartDate = sessionStorage.getItem('hs_startDate')
        if (savedStartDate) setStartDate(savedStartDate)
        const savedEndDate = sessionStorage.getItem('hs_endDate')
        if (savedEndDate) setEndDate(savedEndDate)
        const savedText = sessionStorage.getItem('hs_searchText')
        if (savedText) setSearchText(savedText)
        const savedQuery = sessionStorage.getItem('hs_searchQuery')
        if (savedQuery) setSearchQuery(savedQuery)

        console.log('🔵 Component mounted, loading user and technicians...')
        loadUserAndTechnicians()
    }, [])

    useEffect(() => {
        if (!loading) {
            if (selectedTechnician) sessionStorage.setItem('hs_tech', selectedTechnician.toString())
            sessionStorage.setItem('hs_status', serviceStatus.toString())
            sessionStorage.setItem('hs_startDate', startDate)
            sessionStorage.setItem('hs_endDate', endDate)
            sessionStorage.setItem('hs_searchText', searchText)
            sessionStorage.setItem('hs_searchQuery', searchQuery)
        }
    }, [selectedTechnician, serviceStatus, startDate, endDate, searchText, searchQuery, loading])

    useEffect(() => {
        if (selectedTechnician) {
            console.log('🟢 Loading services for technician:', selectedTechnician)
            loadServices()
        }
    }, [selectedTechnician, serviceStatus])

    const loadUserAndTechnicians = async () => {
        console.log('🔵 Starting loadUserAndTechnicians...')
        setLoading(true)

        try {
            console.log('🔵 Getting session...')
            const { data: { session }, error: sessionError } = await supabase.auth.getSession()

            if (sessionError) {
                console.error('❌ Session error:', sessionError)
                setLoading(false)
                router.push('/login')
                return
            }

            if (!session) {
                console.log('⚠️ No session found, redirecting to login...')
                setLoading(false)
                router.push('/login')
                return
            }

            console.log('✅ Session found, loading user data...')
            const { data: userData, error: userError } = await supabase
                .from('Usuarios')
                .select('id, display_name, rol, correo')
                .eq('correo', session.user.email)
                .single()

            if (userError) {
                console.error('❌ Error loading user data:', userError)
                setLoading(false)
                return
            }

            if (userData) {
                console.log('✅ User data loaded:', userData)
                setCurrentUser(userData)
                await loadTechnicians(userData)
            } else {
                console.error('❌ No user data found')
                setLoading(false)
            }
        } catch (error) {
            console.error('❌ Error in loadUserAndTechnicians:', error)
            setLoading(false)
        }
    }

    const loadTechnicians = async (user: User) => {
        console.log('🔵 Loading technicians for user:', user.rol)

        try {
            const technicianRoles = [
                'tecnico',
                'coordinador_tecnico',
                'asesor_tecnico',
                'promotor_tecnico',
                'promotor_tecnico_exhibiciones',
                'promotor_tecnico_comercial',
                'tecnico_externo'
            ]

            let query = supabase
                .from('Usuarios')
                .select('id, display_name, rol')
                .in('rol', technicianRoles)
                .order('display_name', { ascending: true })

            // Filtrar según rol del usuario
            const isCotizaciones = user.correo?.toLowerCase().trim() === 'cotizaciones@firplak.co' || user.correo?.toLowerCase().trim() === 'cotizaciones@firplak.com'
            
            if (!isCotizaciones) {
                if (user.rol === 'tecnico' || user.rol === 'tecnico_externo') {
                    query = query.eq('id', user.id)
                } else if (user.rol === 'supervisor_externo') {
                    query = query.eq('rol', 'tecnico_externo')
                }
            }

            const { data, error } = await query

            if (error) {
                console.error('❌ Error loading technicians:', error)
                setLoading(false)
                return
            }

            if (data) {
                console.log('✅ Technicians loaded:', data.length, 'technicians')
                setTechnicians(data)
                // Auto-seleccionar si solo hay un técnico
                if (data.length === 1) {
                    console.log('🟢 Auto-selecting single technician:', data[0].display_name)
                    setSelectedTechnician(data[0].id)
                }
            }

            setLoading(false)
            console.log('✅ Loading complete!')
        } catch (error) {
            console.error('❌ Error in loadTechnicians:', error)
            setLoading(false)
        }
    }

    const loadServices = async () => {
        if (!selectedTechnician) return

        try {
            const { data, error } = await supabase
                .from('query_visita_servicio')
                .select('*')
                .eq('tecnico_id', selectedTechnician)
                .eq('personal', false)
                .eq('estado', serviceStatus)
                .eq('reagendado', false)
                .neq('nombre', 'Preagendado')
                .not('fecha_hora_inicio', 'is', null)
                .order('fecha_hora_inicio', { ascending: false })
                .limit(100)

            if (error) throw error
            if (data) setServices(data as ServiceVisit[])
        } catch (error) {
            console.error('Error loading services:', error)
        }
    }

    // Filtrado de servicios
    const filteredServices = useMemo(() => {
        let filtered = services.filter(service => {
            // Filtro por fecha (rango)
            if (startDate || endDate) {
                const parsed = parseLocalTimestamp(service.fecha_hora_inicio)
                if (!parsed) return false
                const serviceDateStr = format(parsed, 'yyyy-MM-dd')
                if (startDate && serviceDateStr < startDate) return false
                if (endDate && serviceDateStr > endDate) return false
            }

            // Filtro por búsqueda
            if (searchQuery) {
                const query = searchQuery.toLowerCase()
                const matchesConsecutivo = service.consecutivo?.toLowerCase().includes(query)
                const matchesConsumidorCiudad = service.consumidor_ciudad?.toLowerCase().includes(query)
                const matchesUbicacionCiudad = service.ubicacion_ciudad?.toLowerCase().includes(query)

                if (!matchesConsecutivo && !matchesConsumidorCiudad && !matchesUbicacionCiudad) {
                    return false
                }
            }

            return true
        })

        // Ordenar de más nuevo a más viejo por fecha_hora_inicio
        filtered.sort((a, b) => {
            const dateA = a.fecha_hora_inicio ? new Date(a.fecha_hora_inicio).getTime() : 0
            const dateB = b.fecha_hora_inicio ? new Date(b.fecha_hora_inicio).getTime() : 0
            return dateB - dateA
        })

        return filtered
    }, [services, startDate, endDate, searchQuery])

    const handleSearch = () => {
        setSearchQuery(searchText)
    }

    const handleClearFilters = () => {
        setStartDate('')
        setEndDate('')
        setSearchText('')
        setSearchQuery('')
        sessionStorage.removeItem('hs_startDate')
        sessionStorage.removeItem('hs_endDate')
        sessionStorage.removeItem('hs_searchText')
        sessionStorage.removeItem('hs_searchQuery')
    }

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--c-navy-texto)] mx-auto mb-4"></div>
                    <p className="text-slate-600">Cargando historial...</p>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
            {/* Header */}
            <div className="max-lg:sticky max-lg:top-0 max-lg:z-30 bg-gradient-to-r from-[var(--c-navy)] to-[var(--c-navy-hondo)] text-white shadow-lg">
                <div className="max-w-7xl mx-auto px-3 py-2 md:px-4 md:py-4 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => router.push('/')}
                            className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                            aria-label="Volver"
                        >
                            <ArrowLeft className="w-6 h-6" />
                        </button>
                        <h1 className="text-lg md:text-2xl font-bold">Historial de servicios</h1>
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto px-4 py-6">
                {/* Filtros */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-xl shadow-md p-4 md:p-6 mb-5 md:mb-6"
                >
                    <div className="flex flex-wrap gap-4">
                        {/* Selector de Técnico */}
                        <div className="flex-1 min-w-[250px]">
                            <label className="block text-sm font-semibold text-[var(--c-navy-texto)] mb-2">
                                Técnico:
                            </label>
                            <select
                                value={selectedTechnician || ''}
                                onChange={(e) => setSelectedTechnician(Number(e.target.value))}
                                className="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-[var(--c-navy-texto)] focus:ring-2 focus:ring-[var(--c-navy-texto)]/20 outline-none transition-all text-slate-900 font-semibold"
                            >
                                <option value="">Seleccione el técnico...</option>
                                {technicians.map((tech) => (
                                    <option key={tech.id} value={tech.id}>
                                        {tech.display_name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <PanelFiltros
                            className="w-full md:contents"
                            interior="grid grid-cols-2 gap-4 md:contents"
                            activos={[!serviceStatus, startDate, endDate].filter(Boolean).length}
                        >
                        {/* Estado del servicio */}
                        <div className="max-md:col-span-2 md:w-[200px]">
                            <label className="block text-sm font-semibold text-[var(--c-navy-texto)] mb-2">
                                Estado del servicio
                            </label>
                            <select
                                value={serviceStatus ? 'true' : 'false'}
                                onChange={(e) => setServiceStatus(e.target.value === 'true')}
                                className="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-[var(--c-navy-texto)] focus:ring-2 focus:ring-[var(--c-navy-texto)]/20 outline-none transition-all text-slate-900 font-semibold"
                            >
                                <option value="true">Pendientes</option>
                                <option value="false">Terminados</option>
                            </select>
                        </div>

                        {/* Fecha Desde */}
                        <div className="min-w-0 md:w-[160px]">
                            <label className="block text-sm font-semibold text-[var(--c-navy-texto)] mb-2">
                                Desde (Fecha)
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-[var(--c-navy-texto)] focus:ring-2 focus:ring-[var(--c-navy-texto)]/20 outline-none transition-all text-slate-900 font-semibold"
                            />
                        </div>

                        {/* Fecha Hasta */}
                        <div className="min-w-0 md:w-[160px]">
                            <label className="block text-sm font-semibold text-[var(--c-navy-texto)] mb-2">
                                Hasta (Fecha)
                            </label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="w-full px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-[var(--c-navy-texto)] focus:ring-2 focus:ring-[var(--c-navy-texto)]/20 outline-none transition-all text-slate-900 font-semibold"
                            />
                        </div>

                        </PanelFiltros>

                        {/* Búsqueda avanzada */}
                        <div className="flex-1 min-w-0 basis-full sm:basis-auto sm:min-w-[300px]">
                            <label className="block text-sm font-semibold text-[var(--c-navy-texto)] mb-2">
                                Búsqueda avanzada
                            </label>
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                                    placeholder="Ingrese texto a buscar..."
                                    className="flex-1 min-w-0 px-4 py-2.5 rounded-lg border-2 border-slate-200 focus:border-[var(--c-navy-texto)] focus:ring-2 focus:ring-[var(--c-navy-texto)]/20 outline-none transition-all text-slate-900 font-semibold"
                                />
                                <button
                                    onClick={handleSearch}
                                    className="p-2.5 bg-[var(--c-navy)] text-white rounded-lg hover:bg-[var(--c-navy-hondo)] transition-colors"
                                    aria-label="Buscar"
                                >
                                    <SearchIcon className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={handleClearFilters}
                                    className="p-2.5 bg-slate-100 text-[var(--c-navy-texto)] rounded-lg hover:bg-slate-200 transition-colors"
                                    aria-label="Limpiar filtros"
                                >
                                    <RefreshCw className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                    </div>
                </motion.div>

                {/* Lista de Servicios */}
                {selectedTechnician ? (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white rounded-xl shadow-md p-3 md:p-6"
                    >
                        <div className="mb-4">
                            <p className="text-sm text-slate-600">
                                <span className="font-semibold text-[var(--c-navy-texto)]">Servicios: </span>
                                <span className="font-bold">{filteredServices.length}</span>
                            </p>
                        </div>

                        <div className="space-y-4">
                            {filteredServices.length === 0 ? (
                                <div className="text-center py-12 text-slate-500">
                                    <CalendarIcon className="w-12 h-12 mx-auto mb-3 opacity-30" />
                                    <p>No se encontraron servicios con los filtros seleccionados</p>
                                </div>
                            ) : (
                                filteredServices.map((service) => (
                                    <ServiceHistoryCard
                                        key={service.id}
                                        service={service}
                                    />
                                ))
                            )}
                        </div>
                    </motion.div>
                ) : (
                    <div className="bg-white rounded-xl shadow-md p-12 text-center">
                        <CalendarIcon className="w-16 h-16 mx-auto mb-4 text-slate-300" />
                        <p className="text-slate-600 text-lg">
                            Seleccione un técnico para ver el historial de servicios
                        </p>
                    </div>
                )}
            </div>
        </div>
    )
}
