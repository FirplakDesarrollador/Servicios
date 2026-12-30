'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Eraser, Loader2 } from 'lucide-react';
import Encabezado from '@/components/Encabezado';
import { CasitaGrande } from '@/components/casita/Casita';
import ServiceCard from '@/components/servicios-abiertos/ServiceCard';
import { generateConsecutivoPDF } from '@/lib/pdfGenerator';
import { aplicarVisibilidadComercial, salasVisiblesParaComercial } from '@/lib/serviciosComercial';

export default function ServiciosCerradosPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [searching, setSearching] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [resultIds, setResultIds] = useState<number[]>([]);
    const [services, setServices] = useState<any[]>([]);
    const [profile, setProfile] = useState<any>(null);

    useEffect(() => {
        const init = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                router.push('/login');
                return;
            }

            // Fetch current user details
            const { data: profileData } = await supabase
                .from('Usuarios')
                .select('*')
                .eq('user_id', session.user.id)
                .single();

            setProfile(profileData);

            if (profileData?.rol === 'comercial') {
                // Auto-load their closed services
                setSearching(true);
                const salaIds = await salasVisiblesParaComercial(profileData.id);
                let cerradosQuery = supabase
                    .from('query_servicios')
                    .select('*')
                    .eq('estado', false);
                cerradosQuery = aplicarVisibilidadComercial(cerradosQuery, profileData.id, salaIds);
                const { data: directSearchData, error: directSearchError } = await cerradosQuery
                    .order('created_at', { ascending: false })
                    .limit(50);

                if (!directSearchError && directSearchData) {
                    const mappedServices = directSearchData.map((s: any) => ({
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
                        fechaProgramada: s.visita_fecha_hora_inicio
                            ? new Date(s.visita_fecha_hora_inicio).toLocaleString('es-ES', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                            })
                            : 'Null'
                    }));
                    setServices(mappedServices);
                    setResultIds(mappedServices.map((s: any) => s.id));
                }
                setSearching(false);
            }
        };

        init();
    }, [router]);

    const handleSearch = async () => {
        console.log('🔍 Starting search...');
        console.log('Search term:', searchTerm);
        console.log('Profile:', profile);

        if (!searchTerm.trim()) {
            console.log('❌ Search cancelled - missing term');
            alert('Por favor ingresa un término de búsqueda');
            return;
        }

        setSearching(true);
        setServices([]);
        setResultIds([]);

        try {
            // Use direct query search as primary method (doesn't require profile)
            console.log('📡 Using direct query search...');

            // Search directly in query_servicios view for closed services
            const lowerSearch = searchTerm.toLowerCase().trim();
            
            let query = supabase
                .from('query_servicios')
                .select('*')
                .eq('estado', false) // Only closed services
                .or(`consecutivo.ilike.%${lowerSearch}%,numero_de_pedido.ilike.%${lowerSearch}%,cliente_nombre.ilike.%${lowerSearch}%,consumidor_contacto.ilike.%${lowerSearch}%,consumidor_cedula.ilike.%${lowerSearch}%,ubicacion_nit.ilike.%${lowerSearch}%,ubicacion_telefono.ilike.%${lowerSearch}%,consumidor_telefono.ilike.%${lowerSearch}%,consecutivo_sap.ilike.%${lowerSearch}%`);
                
            if (profile?.rol === 'comercial') {
                const salaIds = await salasVisiblesParaComercial(profile.id);
                query = aplicarVisibilidadComercial(query, profile.id, salaIds);
            }

            const { data: directSearchData, error: directSearchError } = await query
                .order('created_at', { ascending: false })
                .limit(50);

            if (directSearchError) {
                console.error('❌ Direct search error:', directSearchError);
                alert(`Error al buscar servicios: ${directSearchError.message}`);
                setSearching(false);
                return;
            }

            if (!directSearchData || directSearchData.length === 0) {
                console.log('⚠️ No results found');
                alert('¡Sin resultados! No se encontraron coincidencias');
                setSearching(false);
                return;
            }

            console.log(`✅ Found ${directSearchData.length} closed services via direct search`);

            // Map view fields for UI compatibility
            const mappedServices = directSearchData.map((s: any) => ({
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
                fechaProgramada: s.visita_fecha_hora_inicio
                    ? new Date(s.visita_fecha_hora_inicio).toLocaleString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    })
                    : 'Null'
            }));

            setServices(mappedServices);
            setResultIds(mappedServices.map((s: any) => s.id));
            console.log('✅ Search complete');
        } catch (err) {
            console.error('💥 Unexpected error:', err);
            alert(`Error inesperado al buscar: ${err}`);
        }

        setSearching(false);
    };

    const handleDownloadPdf = async (service: any) => {
        try {
            await generateConsecutivoPDF(service.consecutivo || `Servicio ${service.id}`, profile);
        } catch (error: any) {
            console.error('Error generating PDF:', error);
            alert(error.message || 'Error al generar el PDF');
        }
    };

    const handleClear = () => {
        setSearchTerm('');
        setResultIds([]);
        setServices([]);
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    };

    return (
        <div className="min-h-screen">
            <Encabezado titulo="Buscar Servicio Cerrado" detalle="Consulta servicios finalizados" volver={() => router.push('/')} />

            {/* Main Content */}
            <div className="max-w-7xl mx-auto px-4 py-5 md:px-6 md:py-8">
                {/* Improved Search Form */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="mb-7 flex flex-col sm:flex-row sm:items-end gap-3"
                >
                    <div className="campo busca flex-1">
                        <label htmlFor="sc-busca">Buscar servicio cerrado</label>
                        <Search aria-hidden />
                        <input
                            id="sc-busca"
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            onKeyPress={handleKeyPress}
                            placeholder="Ingresa consecutivo, cliente, cédula, NIT, teléfono o número de cliente..."
                        />
                    </div>
                    <div className="flex gap-2">
                        <button onClick={handleSearch} disabled={searching || !searchTerm.trim()} className="boton min-h-12 flex-1 sm:flex-none">
                            {searching ? <><Loader2 className="animate-spin" /> Buscando...</> : <><Search /> Buscar</>}
                        </button>
                        <button onClick={handleClear} className="boton-2 min-h-12 flex-1 sm:flex-none">
                            <Eraser /> Limpiar
                        </button>
                    </div>
                </motion.div>

                {/* Results */}
                {services.length > 0 && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                    >
                        {/* Results Counter */}
                        <p className="mb-4 px-1 text-[15px] text-[var(--c-apagado)]">
                            Servicios cerrados encontrados: <span className="font-medium text-[var(--c-tinta)]">{services.length}</span>
                        </p>

                        {/* Services List */}
                        <div className="space-y-3">
                            <AnimatePresence>
                                {services.map((service, index) => (
                                    <motion.div
                                        key={service.id}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -20 }}
                                        transition={{ delay: index * 0.05 }}
                                    >
                                        <ServiceCard 
                                            service={service} 
                                            currentUserRole={profile?.rol}
                                            onClick={(s) => router.push(`/ver-servicio/${s.id}`)} 
                                            onDownloadPdf={handleDownloadPdf}
                                        />
                                    </motion.div>
                                ))}
                            </AnimatePresence>
                        </div>
                    </motion.div>
                )}

                {/* Empty State */}
                {!searching && services.length === 0 && resultIds.length === 0 && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.2 }}
                        className="text-center pb-16"
                    >
                        <CasitaGrande className="mx-auto h-[min(22rem,40vh)] w-full" escala={.7} centro={.5} />
                        <h3 className="text-[26px] font-light">
                            Busca servicios cerrados
                        </h3>
                        <p className="mt-2 text-[var(--c-apagado)] max-w-md mx-auto leading-relaxed">
                            Ingresa un consecutivo, nombre de cliente, cédula, NIT o teléfono de cliente para comenzar
                        </p>
                    </motion.div>
                )}
            </div>
        </div>
    );
}
