'use client';

import { useEffect, useMemo, useState, Suspense } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Eraser, FileDown, Users, ChevronRight } from 'lucide-react';
import Encabezado from '@/components/Encabezado';
import { CargaCasita } from '@/components/casita/Casita';
import { chispas } from '@/components/casita/chispas';
import PanelFiltros from '@/components/PanelFiltros';
import ServiceCard from '@/components/servicios-abiertos/ServiceCard';
import ModalCerrarServicio from '@/components/servicios-abiertos/ModalCerrarServicio';
import ModalExportarCSV from '@/components/servicios-abiertos/ModalExportarCSV';
import { generateConsecutivoPDF } from '@/lib/pdfGenerator';
import { aplicarDireccionesAServicios } from '@/lib/direccionesCliente';

export default function ServiciosAbiertosPage() {
    return (
        <Suspense fallback={<CargaCasita texto="Cargando servicios..." />}>
            <ServiciosAbiertosContent />
        </Suspense>
    );
}

function ServiciosAbiertosContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [loading, setLoading] = useState(true);
    const [services, setServices] = useState<any[]>([]);
    const [filteredServices, setFilteredServices] = useState<any[]>([]);
    const [technicians, setTechnicians] = useState<any[]>([]);
    const [macAdvisors, setMacAdvisors] = useState<any[]>([]);
    const [profile, setProfile] = useState<any>(null);

    // Filter States initialized from URL
    const [searchTerm, setSearchTerm] = useState(searchParams.get('q') || '');
    const [filterDateStart, setFilterDateStart] = useState(searchParams.get('ds') || '');
    const [filterDateEnd, setFilterDateEnd] = useState(searchParams.get('de') || '');
    const [filterStatus, setFilterStatus] = useState(searchParams.get('st') || '');
    const [filterTechnician, setFilterTechnician] = useState(searchParams.get('tech') || '');
    const [filterMacAdvisor, setFilterMacAdvisor] = useState(searchParams.get('mac') || '');
    const [filterCoordinator, setFilterCoordinator] = useState(searchParams.get('coord') || '');
    const [showUnassignedOnly, setShowUnassignedOnly] = useState(searchParams.get('unassigned') === 'true');
    const [assigningMacService, setAssigningMacService] = useState<any>(null);
    const [isUpdatingMac, setIsUpdatingMac] = useState(false);
    const [closingService, setClosingService] = useState<any>(null);
    const [showExportModal, setShowExportModal] = useState(false);
    const [filterKey, setFilterKey] = useState(0);

    // Pagination States initialized from URL
    const [currentPage, setCurrentPage] = useState(Number(searchParams.get('p')) || 1);
    const itemsPerPage = 50;

    // Sync filters to URL only if they changed
    useEffect(() => {
        const params = new URLSearchParams();
        if (searchTerm) params.set('q', searchTerm);
        if (filterDateStart) params.set('ds', filterDateStart);
        if (filterDateEnd) params.set('de', filterDateEnd);
        if (filterStatus) params.set('st', filterStatus);
        if (filterTechnician) params.set('tech', filterTechnician);
        if (filterMacAdvisor) params.set('mac', filterMacAdvisor);
        if (filterCoordinator) params.set('coord', filterCoordinator);
        if (showUnassignedOnly) params.set('unassigned', 'true');
        if (currentPage > 1) params.set('p', currentPage.toString());

        const currentQuery = searchParams.toString();
        const nextQuery = params.toString();

        if (currentQuery !== nextQuery) {
            const nextUrl = nextQuery ? `?${nextQuery}` : '/servicios-abiertos';
            router.replace(nextUrl, { scroll: false });
        }
    }, [searchTerm, filterDateStart, filterDateEnd, filterStatus, filterTechnician, filterMacAdvisor, filterCoordinator, showUnassignedOnly, currentPage, router, searchParams]);

    useEffect(() => {
        const init = async () => {
            const timeoutId = setTimeout(() => {
                setLoading(false);
            }, 6000); // 6 seconds security timeout for list pages

            try {
                const { data: { session }, error: authError } = await supabase.auth.getSession();
                if (authError) throw authError;

                if (!session) {
                    router.push('/login');
                    return;
                }

                // Fetch profile first to know the role
                const profileRes = await supabase.from('Usuarios').select('*').eq('user_id', session.user.id).single();
                
                let servicesQuery = supabase.from('query_servicios').select('*').eq('estado', true).order('created_at', { ascending: false });
                
                if (profileRes.data && profileRes.data.rol === 'comercial') {
                    servicesQuery = servicesQuery.eq('comercial_id', profileRes.data.id);
                }

                // Parallel fetch for services, techs and macs
                const [servicesRes, techRes, macRes] = await Promise.all([
                    servicesQuery,
                    supabase.from('Usuarios').select('*').in('rol', ['tecnico', 'coordinador_tecnico', 'asesor_tecnico', 'promotor_tecnico', 'promotor_tecnico_exhibiciones', 'promotor_tecnico_comercial']).order('display_name'),
                    supabase.from('Usuarios').select('*').eq('rol', 'mac').not('user_id', 'is', null).order('display_name')
                ]);

                // Handle Profile
                if (profileRes.data) setProfile(profileRes.data);

                // Handle Services
                if (servicesRes.error) console.error('Error fetching services:', servicesRes.error.message);
                if (servicesRes.data) {
                    const mappedServices = servicesRes.data.map((s: any) => ({
                        ...s,
                        ubicacionNombre: s.ubicacion_nombre || s.ubicacionNombre,
                        ubicacionCiudad: s.ubicacion_ciudad || s.ubicacionCiudad,
                        consumidorNombre: s.consumidor_nombre || s.consumidorNombre,
                        asesorNombre: s.asesor_nombre || s.asesorNombre,
                        coordinadorNombre: s.coordinador_nombre || s.coordinadorNombre,
                        macNombre: s.mac_nombre || s.macNombre || s.asesor_mac_nombre,
                        asesorMacNombre: s.mac_nombre || s.macNombre || s.asesor_mac_nombre,
                        asesorMacId: s.asesor_mac_id || s.asesorMacId,
                        tecnicoNombre: s.tecnico_nombre || s.tecnicoNombre,
                        tipoDeServicio: s.tipo_de_servicio || s.tipoDeServicio,
                        numeroDePedido: s.numero_de_pedido || s.numeroDePedido,
                        estadoAgendamiento: s.estado_visita || s.estadoVisita || 'Sin agendar',
                        fechaProgramada: s.visita_fecha_hora_inicio ? new Date(s.visita_fecha_hora_inicio).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Null'
                    }));
                    setServices(mappedServices);
                    setFilteredServices(mappedServices);

                    // En segundo plano: la dirección escogida para cada servicio (la vista trae la principal)
                    aplicarDireccionesAServicios(mappedServices).then(conDireccion => {
                        if (conDireccion.some((s, i) => s !== mappedServices[i])) setServices(conDireccion);
                    });
                }

                // Handle Technicians & MACs
                setTechnicians(techRes.data || []);
                setMacAdvisors(macRes.data || []);

            } catch (err) {
                console.error('Initialization error:', err);
                // Even on error, we must hide loading
            } finally {
                clearTimeout(timeoutId);
                setLoading(false);
            }
        };

        init();
    }, []);

    // Coordinadoras presentes en los servicios cargados (sin repetir, orden alfabético)
    const coordinators = useMemo(() => {
        const nombres = new Map<string, string>();
        services.forEach((s: any) => {
            const nombre = String(s.coordinadorNombre || '').trim();
            if (nombre && !nombres.has(nombre.toLowerCase())) nombres.set(nombre.toLowerCase(), nombre);
        });
        return Array.from(nombres.values()).sort((a, b) => a.localeCompare(b, 'es'));
    }, [services]);

    // Filtering logic
    useEffect(() => {
        let result = [...services];

        if (searchTerm) {
            const lowerSearch = searchTerm.toLowerCase();
            result = result.filter(s =>
                String(s.consecutivo || '').toLowerCase().includes(lowerSearch) ||
                String(s.numero_de_pedido || '').toLowerCase().includes(lowerSearch) ||
                String(s.ubicacion_nombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.consumidor_nombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.asesor_nombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.tecnico_nombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.macNombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.coordinador_nombre || '').toLowerCase().includes(lowerSearch) ||
                String(s.ubicacion_ciudad || '').toLowerCase().includes(lowerSearch) ||
                String(s.tipo_de_servicio || '').toLowerCase().includes(lowerSearch) ||
                String(s.ubicacion_nit || '').toLowerCase().includes(lowerSearch) ||
                String(s.consumidor_cedula || '').toLowerCase().includes(lowerSearch) ||
                String(s.ubicacion_telefono || '').toLowerCase().includes(lowerSearch) ||
                String(s.consumidor_telefono || '').toLowerCase().includes(lowerSearch)
            );
        }

        if (filterDateStart) {
            result = result.filter(s => s.created_at && s.created_at >= filterDateStart);
        }
        if (filterDateEnd) {
            // Include entire end day
            result = result.filter(s => s.created_at && s.created_at <= filterDateEnd + 'T23:59:59.999Z');
        }

        if (filterStatus) {
            result = result.filter(s =>
                (s.estadoAgendamiento || '').toLowerCase().trim() === filterStatus.toLowerCase().trim()
            );
        }

        if (filterTechnician) {
            result = result.filter(s =>
                (s.tecnicoNombre || '').toLowerCase().trim() === filterTechnician.toLowerCase().trim()
            );
        }

        if (filterMacAdvisor) {
            result = result.filter(s =>
                (s.asesor_mac_id || s.asesorMacId)?.toString() === filterMacAdvisor.toString()
            );
        }

        if (filterCoordinator) {
            result = result.filter(s =>
                (s.coordinadorNombre || '').toLowerCase().trim() === filterCoordinator.toLowerCase().trim()
            );
        }

        if (showUnassignedOnly) {
            // Filter by warranty/broken service types without MAC advisor assigned
            const warrantyTypes = [
                'garantia_sin_pedido',
                'garantia_con_repuesto_kit',
                'garantia_con_pedido_de_reposicion',
                'quebrados_logistica',
                'error_en_pedido_referencia'
            ];
            result = result.filter(s => {
                const serviceType = (s.tipoDeServicio || '').toLowerCase().trim();
                const hasType = warrantyTypes.includes(serviceType);
                const noMacAdvisor = !s.asesorMacNombre || String(s.asesorMacNombre).trim() === '';
                return hasType && noMacAdvisor;
            });
        }

        setFilteredServices(result);
        setCurrentPage(1); // Reset to first page on filter change
    }, [searchTerm, filterDateStart, filterDateEnd, filterStatus, filterTechnician, filterMacAdvisor, filterCoordinator, showUnassignedOnly, services]);

    const handleClearFilters = () => {
        setSearchTerm('');
        setFilterDateStart('');
        setFilterDateEnd('');
        setFilterStatus('');
        setFilterTechnician('');
        setFilterMacAdvisor('');
        setFilterCoordinator('');
        setShowUnassignedOnly(false);
        setCurrentPage(1);
        setFilterKey(prev => prev + 1); // Forzar re-render de los inputs
    };

    const handleDeleteService = async (service: any) => {
        const confirmed = window.confirm('¿Seguro que desea eliminar este servicio? Se recomienda hablar con el coordinador en caso de que ya esté agendado.');
        if (!confirmed) return;

        try {
            const { error } = await supabase
                .from('Servicios')
                .delete()
                .eq('id', service.id);

            if (error) throw error;

            alert('¡Acción exitosa! Servicio eliminado correctamente');
            // Refresh list
            setServices(prev => prev.filter(s => s.id !== service.id));
        } catch (error: any) {
            console.error('Error deleting service:', error);
            alert('Error al eliminar: ' + error.message);
        }
    };

    const handleExportCSV = () => {
        setShowExportModal(true);
    };

    const handleDownloadPdf = async (service: any) => {
        try {
            await generateConsecutivoPDF(service.consecutivo || `Servicio ${service.id}`, profile);
        } catch (error: any) {
            console.error('Error generating PDF:', error);
            alert(error.message || 'Error al generar el PDF');
        }
    };

    const handleAssignMac = async (advisorId: string, advisorName: string) => {
        if (!assigningMacService) return;
        setIsUpdatingMac(true);
        try {
            const { error } = await supabase
                .from('Servicios')
                .update({ 
                    asesor_mac_id: advisorId
                })
                .eq('id', assigningMacService.id);

            if (error) throw error;

            // Update local state
            setServices(prev => prev.map(s => 
                s.id === assigningMacService.id 
                    ? { ...s, asesor_mac_id: advisorId, asesor_mac_nombre: advisorName, asesorMacNombre: advisorName }
                    : s
            ));
            
            setAssigningMacService(null);
            alert('Asesor MAC asignado correctamente');
        } catch (error: any) {
            console.error('Error assigning MAC:', error);
            alert('Error al asignar: ' + error.message);
        } finally {
            setIsUpdatingMac(false);
        }
    };

    if (loading) {
        return <CargaCasita texto="Cargando servicios..." />;
    }

    return (
        <div className="min-h-screen bg-[var(--c-suave)]">
            <Encabezado titulo="Servicios Abiertos" volver={() => router.push("/")} interior="max-w-[1440px] mx-auto px-3 md:px-8">
                <button onClick={() => router.push('/solicitudes-clientes')} aria-label="Solicitudes de clientes" className="boton-2 max-sm:w-11 max-sm:!p-0">
                    <Users />
                    <span className="hidden sm:inline">Solicitudes Clientes</span>
                </button>
                <button onClick={handleExportCSV} aria-label="Exportar CSV" className="boton-2 max-md:w-11 max-md:!p-0">
                    <FileDown />
                    <span className="hidden md:inline">Exportar CSV</span>
                </button>
            </Encabezado>

            <main className="max-w-[1440px] mx-auto px-4 pb-8 pt-4 md:px-8 md:pt-5">
                {/* Filters Section */}
                <div key={filterKey} className="mb-5 md:mb-6">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3 md:gap-x-3 md:gap-y-4 items-end">
                        {/* Search */}
                        <div className="campo busca md:col-span-2">
                            <label htmlFor="sa-busca">Búsqueda avanzada</label>
                            <Search aria-hidden />
                            <input
                                id="sa-busca"
                                type="text"
                                placeholder="Buscar por cliente, pedido, técnico..."
                                data-uso={!!searchTerm}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>

                        <PanelFiltros
                            className="md:contents"
                            interior="grid grid-cols-1 gap-4 md:contents"
                            activos={[filterDateStart || filterDateEnd, filterStatus, filterTechnician, filterMacAdvisor, filterCoordinator, showUnassignedOnly].filter(Boolean).length}
                        >
                        {/* Date Range */}
                        <div className="campo md:col-span-2">
                            <label htmlFor="sa-desde">Fecha de creación</label>
                            <div className="flex items-center gap-2 text-[var(--c-apagado)]">
                                <input id="sa-desde" type="date" data-uso={!!filterDateStart} value={filterDateStart} onChange={(e) => setFilterDateStart(e.target.value)} title="Fecha de inicio" />
                                <span>-</span>
                                <input type="date" aria-label="Fecha fin" data-uso={!!filterDateEnd} value={filterDateEnd} onChange={(e) => setFilterDateEnd(e.target.value)} title="Fecha fin" />
                            </div>
                        </div>

                        {/* Status */}
                        <div className="campo">
                            <label htmlFor="sa-estado">Estado agendamiento</label>
                            <select id="sa-estado" className="cursor-pointer" data-uso={!!filterStatus} value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                                <option value="">Todos los estados</option>
                                <option value="Agendado">Agendado</option>
                                <option value="Sin agendar">Sin agendar</option>
                                <option value="Terminado">Terminado</option>
                                <option value="Con pendientes">Con pendientes</option>
                                <option value="Cancelado">Cancelado</option>
                                <option value="Preagendado">Preagendado</option>
                                <option value="En progreso">En progreso</option>
                            </select>
                        </div>

                        {/* Technician */}
                        <div className="campo">
                            <label htmlFor="sa-tecnico">Filtrar por técnico</label>
                            <select id="sa-tecnico" className="cursor-pointer" data-uso={!!filterTechnician} value={filterTechnician} onChange={(e) => setFilterTechnician(e.target.value)}>
                                <option value="">Todos los técnicos</option>
                                {technicians.map(tech => (
                                    <option key={tech.id} value={tech.display_name}>{tech.display_name}</option>
                                ))}
                            </select>
                        </div>

                        {/* MAC Advisor */}
                        <div className="campo">
                            <label htmlFor="sa-mac">Filtrar por asesor MAC</label>
                            <select id="sa-mac" className="cursor-pointer" data-uso={!!filterMacAdvisor} value={filterMacAdvisor} onChange={(e) => setFilterMacAdvisor(e.target.value)}>
                                <option value="">Todos los asesores MAC</option>
                                {macAdvisors.map(mac => (
                                    <option key={mac.id} value={mac.id}>{mac.display_name}</option>
                                ))}
                            </select>
                        </div>

                        {/* Coordinator */}
                        <div className="campo">
                            <label htmlFor="sa-coord">Filtrar por coordinadora</label>
                            <select id="sa-coord" className="cursor-pointer" data-uso={!!filterCoordinator} value={filterCoordinator} onChange={(e) => setFilterCoordinator(e.target.value)}>
                                <option value="">Todas las coordinadoras</option>
                                {coordinators.map(nombre => (
                                    <option key={nombre} value={nombre}>{nombre}</option>
                                ))}
                            </select>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 md:col-span-4">
                            <button onClick={handleClearFilters} className="boton-2">
                                <Eraser />
                                Limpiar
                            </button>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setShowUnassignedOnly(!showUnassignedOnly)}
                                    role="switch"
                                    aria-checked={showUnassignedOnly}
                                    aria-label="Ver solo garantías sin asignar"
                                    className="interruptor"
                                />
                                <span className="text-[15px]">Garantías sin asignar</span>
                            </div>
                        </div>
                        </PanelFiltros>
                    </div>
                </div>

                {/* Results Summary & Legend */}
                <div className="flex flex-wrap items-center justify-between mb-3 md:mb-4 px-1 gap-x-7 gap-y-3">
                    <p className="text-[15px] text-[var(--c-apagado)]">
                        Mostrando <span className="font-medium text-[var(--c-tinta)]">{filteredServices.length}</span> de {services.length} servicios
                    </p>

                    <div className="hidden md:flex flex-wrap items-center gap-x-5 gap-y-2">
                        <StatusLegendItem color="var(--e-agendado)" label="Agendado" />
                        <StatusLegendItem color="var(--e-sin)" label="Sin agendar" vacio />
                        <StatusLegendItem color="var(--e-terminado)" label="Terminado" />
                        <StatusLegendItem color="var(--e-pendientes)" label="Con pendientes" />
                        <StatusLegendItem color="var(--e-cancelado)" label="Cancelado" />
                        <StatusLegendItem color="var(--e-pre)" label="Preagendado" />
                        <StatusLegendItem color="var(--e-progreso)" label="En progreso" />
                    </div>
                </div>

                {/* Services Grid */}
                {filteredServices.length === 0 ? (
                    <div className="py-20 text-center">
                        <h3 className="text-[26px] font-light">No se encontraron servicios</h3>
                        <p className="mt-2 mb-6 text-[var(--c-apagado)]">Prueba ajustando los filtros o el término de búsqueda.</p>
                        <button onClick={handleClearFilters} className="boton-2">Ver todos los servicios</button>
                    </div>
                ) : (
                    <div className="flex flex-col gap-6">
                        <div className="grid grid-cols-1 gap-3">
                            <AnimatePresence mode='popLayout'>
                                {filteredServices
                                    .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                                    .map(service => (
                                        <ServiceCard
                                            key={service.id || service.consecutivo}
                                            service={service}
                                            currentUserRole={profile?.rol}
                                            onDelete={handleDeleteService}
                                            onClick={(s) => router.push(`/ver-servicio/${s.id}`)}
                                            onAssignMac={(s) => setAssigningMacService(s)}
                                            onCerrarService={(s) => setClosingService(s)}
                                            onDownloadPdf={handleDownloadPdf}
                                        />
                                ))}
                            </AnimatePresence>
                        </div>
                        
                        {/* Pagination Controls */}
                        {filteredServices.length > itemsPerPage && (
                            <div className="flex items-center justify-center gap-4 py-4">
                                <button
                                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                                    disabled={currentPage === 1}
                                    className="boton-2"
                                >
                                    Anterior
                                </button>
                                <span className="text-sm font-medium text-slate-500">
                                    Página {currentPage} de {Math.ceil(filteredServices.length / itemsPerPage)}
                                </span>
                                <button
                                    onClick={() => setCurrentPage(p => Math.min(Math.ceil(filteredServices.length / itemsPerPage), p + 1))}
                                    disabled={currentPage >= Math.ceil(filteredServices.length / itemsPerPage)}
                                    className="boton-2"
                                >
                                    Siguiente
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </main>

            {/* Modal de Asignación MAC */}
            <AnimatePresence>
                {assigningMacService && (
                    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setAssigningMacService(null)}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: 20 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: 20 }}
                            className="bg-white w-full max-w-md rounded-[1.75rem] relative overflow-hidden flex flex-col"
                        >
                            <div className="p-7 pb-3">
                                <h2 className="text-2xl font-normal">Asignar Asesor MAC</h2>
                                <p className="text-[15px] text-[var(--c-apagado)]">{assigningMacService.consecutivo}</p>
                                <p className="mt-3 text-[15px] text-[var(--c-apagado)] leading-relaxed">
                                    Selecciona un asesor para el seguimiento de esta garantía.
                                </p>
                            </div>

                            <div className="flex-1 overflow-y-auto max-h-[400px] px-4 flex flex-col gap-1 custom-scrollbar">
                                {macAdvisors.map(mac => (
                                    <button
                                        key={mac.id}
                                        onClick={() => handleAssignMac(mac.id, mac.display_name)}
                                        disabled={isUpdatingMac}
                                        className="flex items-center gap-4 p-2.5 rounded-2xl group text-left"
                                    >
                                        <div className="w-11 h-11 bg-slate-100 rounded-full overflow-hidden shrink-0">
                                            <img 
                                                src={mac.url_foto || 'https://lnphhmowklqiomownurw.supabase.co/storage/v1/object/public/publico/fotos/withoutphoto.png'} 
                                                className="w-full h-full object-cover" alt="" 
                                            />
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-base font-medium leading-tight">{mac.display_name}</p>
                                            <p className="text-sm text-[var(--c-apagado)] uppercase">{(mac.rol || 'Asesor MAC').replace(/_/g, ' ')}</p>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-slate-200 group-hover:text-indigo-500 group-hover:translate-x-1 transition-all" />
                                    </button>
                                ))}
                                {macAdvisors.length === 0 && (
                                    <div className="p-8 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                                        <p className="text-sm font-bold text-slate-400">No se encontraron usuarios mac</p>
                                    </div>
                                )}
                            </div>

                            <div className="p-6">
                                <button onClick={() => setAssigningMacService(null)} className="boton-2 w-full">
                                    Cancelar operación
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            <ModalCerrarServicio
                isOpen={!!closingService}
                onClose={() => setClosingService(null)}
                onSuccess={() => {
                    chispas(document.querySelector(`[data-servicio="${closingService.id}"]`));
                    // Update local state to remove closed service
                    setServices(prev => prev.filter(s => s.id !== closingService.id));
                    setClosingService(null);
                }}
                service={closingService}
                currentUser={profile}
            />

            <ModalExportarCSV 
                isOpen={showExportModal}
                onClose={() => setShowExportModal(false)}
                services={filteredServices}
            />
        </div>
    );
}

function StatusLegendItem({ color, label, vacio }: { color: string, label: string, vacio?: boolean }) {
    return (
        <span className={`estado-luz text-sm text-[var(--c-apagado)] ${vacio ? 'vacio' : ''}`} style={{ '--e': color } as React.CSSProperties}>
            {label}
        </span>
    );
}
