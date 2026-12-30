'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import PaymentModal from '@/components/PaymentModal';
import { FormularioClienteModel } from '@/types/formulario_cliente_model';
import { motion } from 'framer-motion';
import { optimizarImagen } from '@/lib/optimizarImagen';
import BotonCamara from '@/components/BotonCamara';
import { useBorrador } from '@/lib/useBorrador';
import AvisoBorrador from '@/components/AvisoBorrador';
import { CasitaGrande } from '@/components/casita/Casita';
import {
    Upload,
    CheckCircle2,
    AlertCircle,
    Loader2,
    FileText,
    User,
    MapPin,
    Package
} from 'lucide-react';

export default function FormularioClientePage() {
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Form State
    const [formData, setFormData] = useState<FormularioClienteModel>({
        tipoPersona: 'Persona Natural',
        numeroId: '',
        razonSocial: '',
        personaContacto: '',
        correo_electronico: '',
        telefono: '',
        ciudad: '',
        direccion: '',
        puntoReferencia: '',
        tipoServicio: 'Instalación',
        productos: [{ grupo: '', medida: '', observaciones: '' }],
        confirmaRecepcion: true, // Default to true as requested
        valorPagar: 0,
    });

    // Data from database
    const [ciudades, setCiudades] = useState<any[]>([]);
    const [preciosZonas, setPreciosZonas] = useState<any[]>([]);
    const [grupos, setGrupos] = useState<string[]>([]);
    const [zonasMedidas, setZonasMedidas] = useState<any[]>([]); // All records from zonas_medidas


    // File uploads
    const [rutFile, setRutFile] = useState<File | null>(null);
    const [facturaFile, setFacturaFile] = useState<File | null>(null);
    const [uploadingRut, setUploadingRut] = useState(false);
    const [uploadingFactura, setUploadingFactura] = useState(false);
    const [showPaymentModal, setShowPaymentModal] = useState(false);

    // Consecutivo
    const [consecutivo, setConsecutivo] = useState<string>('');

    // Pre-calculated file URLs
    const [rutUrl, setRutUrl] = useState<string | null>(null);
    const [facturaUrl, setFacturaUrl] = useState<string | null>(null);

    // Random suffix for consecutivo (consistent during session)
    const [randomSuffix] = useState(() => Math.floor(10000 + Math.random() * 90000).toString());

    useEffect(() => {
        loadInitialData();
    }, []);

    useEffect(() => {
        const typePrefix = formData.tipoServicio === 'Instalación' ? 'Inst' : 'Visi';
        setConsecutivo(`Fpagina${typePrefix}${randomSuffix}`);
    }, [formData.tipoServicio, randomSuffix]);

    const loadInitialData = async () => {
        setLoading(true);
        const timeoutId = setTimeout(() => {
            setLoading(false);
        }, 7000); // 7 seconds timeout

        try {
            console.log('Fetching initial data...');
            // Load official cities and tariffs from precioszonas
            const { data: preciosData, error: preciosError } = await supabase
                .from('precioszonas')
                .select('*')
                .order('Ciudad');

            if (preciosData) {
                console.log('Precios loaded:', preciosData.length);
                setPreciosZonas(preciosData);
                // Populate select list directly from precioszonas so all cities match recargos 1:1
                setCiudades(preciosData.map((item: any) => ({
                    id: item.id,
                    ciudad: item.Ciudad
                })));
            }

            // Load grupos from vw_zonas_medidas_descripciones view
            const { data: gruposData } = await supabase
                .from('vw_zonas_medidas_descripciones')
                .select('descripcion');

            if (gruposData) {
                const gruposUnicos = gruposData.map((item: any) => item.descripcion || item.description || item.Descripcion).filter(Boolean);
                setGrupos(gruposUnicos);
            }

            // Load all zonas_medidas data
            const { data: zonasMedidasData } = await supabase
                .from('zonas_medidas')
                .select('*')
                .order('medida');

            if (zonasMedidasData) {
                setZonasMedidas(zonasMedidasData);
            }

        } catch (err) {
            console.error('Error loading data:', err);
        } finally {
            clearTimeout(timeoutId);
            setLoading(false);
        }
    };

    const borrador = useBorrador('formulario-cliente', { formData }, (v) => setFormData(v.formData), !loading);

    const handleFileUpload = async (original: File, type: 'rut' | 'factura') => {
        if (!original) return null;

        const file = await optimizarImagen(original);
        const fileExt = file.name.split('.').pop();
        const fileName = `${consecutivo}_${type}.${fileExt}`;
        const filePath = `${consecutivo}/${fileName}`;

        try {
            if (type === 'rut') setUploadingRut(true);
            if (type === 'factura') setUploadingFactura(true);

            const { data, error } = await supabase.storage
                .from('solicitudesclientes')
                .upload(filePath, file, { upsert: true });

            if (error) throw error;

            const { data: { publicUrl } } = supabase.storage
                .from('solicitudesclientes')
                .getPublicUrl(filePath);

            return publicUrl;
        } catch (err) {
            console.error(`Error uploading ${type}:`, err);
            return null;
        } finally {
            if (type === 'rut') setUploadingRut(false);
            if (type === 'factura') setUploadingFactura(false);
        }
    };



    // Helper to get medidas for a specific product
    const getMedidasForProduct = (producto: any) => {
        if (!producto.grupo || zonasMedidas.length === 0) return [];
        let medidasFiltradas = zonasMedidas.filter((zm: any) => (zm.descripcion || zm.Descripcion) === producto.grupo);

        // For Hidromasajes, also filter by cantidad_personas
        if (producto.grupo === 'Hidromasajes' && producto.cantidadPersonas) {
            medidasFiltradas = medidasFiltradas.filter((zm: any) => (zm.cantidad_personas || zm.cantidadPersonas) === producto.cantidadPersonas);
        }

        return medidasFiltradas.map((zm: any) => ({
            medida: zm.medida || zm.Medida,
            precio: zm.precio || zm.Precio
        }));
    };

    // Calculate price when dependencies change
    useEffect(() => {
        // Guard: Don't calculate if data isn't loaded yet
        if (preciosZonas.length === 0 && zonasMedidas.length === 0) return;

        if (formData.ciudad || formData.tipoServicio || formData.productos?.length) {
            let precioTotal = 0;

            // Normalize text to match correctly (e.g. "Rionegro" vs "Rionegro (Antioquia)", ignoring accents and spaces)
            const normalize = (str: string) => str ? str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim() : '';
            const formCiudad = normalize(formData.ciudad);

            // Get city tariff
            const ciudadPrecio = preciosZonas.find((p: any) => {
                const pCiudad = normalize(p.Ciudad || p.ciudad);
                return formCiudad === pCiudad || formCiudad.startsWith(pCiudad + ' ') || formCiudad.startsWith(pCiudad + '(') || formCiudad.startsWith(pCiudad + ',');
            });
            
            let tarifaCiudad = 0;
            if (ciudadPrecio) {
                if (ciudadPrecio.Tarifa && ciudadPrecio.Tarifa !== 'Sin recargo') {
                    tarifaCiudad = Number(ciudadPrecio.Tarifa) || 0;
                } else {
                    const zonaStr = (ciudadPrecio.Zona || ciudadPrecio.zona || '').toLowerCase().replace(/\s/g, '');
                    if (zonaStr === 'zona2') tarifaCiudad = 112000;
                    else if (zonaStr === 'zona3') tarifaCiudad = 236000;
                }
            }

            if (formData.tipoServicio === 'Visita de Asesoría') {
                // Rule: 60000 + City Surcharge (Fixed for the whole visit)
                precioTotal = 60000 + tarifaCiudad;
            } else {
                // Instalación or other (Fallback to installation logic)
                // We sum up the prices for all products
                
                let sumProductos = 0;
                const productos = formData.productos || [];
                
                productos.forEach((prod) => {
                    let precioProducto = 0;
                    let tarifaProducto = tarifaCiudad; // Surcharge per product
                    
                    // Rule: Double surcharge for Tubs and Whirlpools (Only applies to Installation)
                    if (prod.grupo === 'Hidromasajes' || prod.grupo === 'Tinas') {
                        tarifaProducto = tarifaCiudad * 2;
                    }

                    if (prod.grupo && prod.medida) {
                        const medidaData = zonasMedidas.find(
                            (zm: any) => (zm.descripcion || zm.Descripcion) === prod.grupo && (zm.medida || zm.Medida) === prod.medida
                        );
                        const precioVal = medidaData ? (medidaData.precio || medidaData.Precio) : 0;
                        if (precioVal) {
                            precioProducto = precioVal;
                        }
                    }

                    // Rule: Add 175,000 if Hidromasaje has gas heater
                    if (prod.grupo === 'Hidromasajes' && prod.tieneCalentadorGas) {
                        precioProducto += 175000;
                    }

                    sumProductos += (precioProducto + tarifaProducto);
                });

                precioTotal = sumProductos;
            }

            setFormData(prev => {
                if (prev.valorPagar === precioTotal) return prev;
                return { ...prev, valorPagar: precioTotal };
            });
        }
    }, [formData.ciudad, formData.tipoServicio, formData.productos, preciosZonas, zonasMedidas]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setError(null);

        try {
            // Validations
            if (!formData.numeroId || !formData.razonSocial || !formData.correo_electronico || !formData.telefono) {
                throw new Error('Por favor complete todos los campos obligatorios');
            }

            if (!formData.ciudad || !formData.direccion) {
                throw new Error('Por favor complete la información del servicio');
            }

            if (!formData.productos || formData.productos.length === 0) {
                throw new Error('Por favor agregue al menos un producto');
            }

            const incompletedProduct = formData.productos.find(p => !p.grupo || !p.medida);
            if (incompletedProduct) {
                throw new Error('Por favor complete el grupo y la medida para todos los productos agregados');
            }

            /*
            if (!formData.confirmaRecepcion) {
                throw new Error('Debe confirmar que recibió el producto');
            }
            */

            /* 
            if (!facturaFile) {
                throw new Error('Debe subir la factura (PDF o Imagen)');
            }
            */

            if (formData.tipoPersona === 'Persona Jurídica' && !rutFile) {
                throw new Error('Debe subir el RUT para personas jurídicas');
            }

            // Upload files
            let uploadedRutUrl = null;
            let uploadedFacturaUrl = null;

            if (rutFile) {
                uploadedRutUrl = await handleFileUpload(rutFile, 'rut');
                setRutUrl(uploadedRutUrl);
            }

            if (facturaFile) {
                uploadedFacturaUrl = await handleFileUpload(facturaFile, 'factura');
                if (!uploadedFacturaUrl) throw new Error('Error al subir la factura');
                setFacturaUrl(uploadedFacturaUrl);
            }

            // Open Payment Modal instead of direct success
            setSubmitting(false);
            setShowPaymentModal(true);

        } catch (err: any) {
            setError(err.message || 'Error al enviar el formulario');
            setSubmitting(false);
        }
    };

    const handlePaymentSuccess = async (soportePagoUrl: string) => {
        try {
            // Save everything to database now that we have the payment proof
            const { error: dbError } = await supabase
                .from('solicitudes_clientes')
                .insert({
                    consecutivo,
                    tipo_persona: formData.tipoPersona,
                    numeroid: parseInt(formData.numeroId),
                    nombre_razon_social: formData.razonSocial,
                    persona_contacto: formData.personaContacto,
                    correo_electronico: formData.correo_electronico,
                    telefono: parseInt(formData.telefono),
                    ciudad: formData.ciudad,
                    direccion: formData.direccion,
                    punto_referencia: formData.puntoReferencia,
                    tipodeservicio: formData.tipoServicio,
                    productos: formData.productos,
                    rut_url: rutUrl,
                    factura_url: facturaUrl,
                    soporte_pago_url: soportePagoUrl,
                    recibio_producto: formData.confirmaRecepcion,
                    valor_pagar: formData.valorPagar,
                });

            if (dbError) throw dbError;

            setShowPaymentModal(false);
            borrador.olvidar();
            setSuccess(true);
        } catch (err: any) {
            console.error('Error saving solicitud:', err);
            setError('Error al guardar la solicitud. Por favor contacte a soporte.');
            setShowPaymentModal(false);
        }
    };

    const handleAddProduct = () => {
        setFormData(prev => ({
            ...prev,
            productos: [...(prev.productos || []), { grupo: '', medida: '', observaciones: '' }]
        }));
    };

    const handleRemoveProduct = (index: number) => {
        setFormData(prev => {
            const newProductos = [...(prev.productos || [])];
            if (newProductos.length > 1) {
                newProductos.splice(index, 1);
            }
            return { ...prev, productos: newProductos };
        });
    };

    const handleUpdateProduct = (index: number, field: string, value: any) => {
        setFormData(prev => {
            const newProductos = [...(prev.productos || [])];
            
            // If changing "grupo", reset "medida", "cantidadPersonas" and "tieneCalentadorGas"
            if (field === 'grupo') {
                newProductos[index] = {
                    ...newProductos[index],
                    grupo: value,
                    medida: '',
                    cantidadPersonas: undefined,
                    tieneCalentadorGas: undefined
                };
            } else if (field === 'cantidadPersonas') {
                newProductos[index] = {
                    ...newProductos[index],
                    cantidadPersonas: value,
                    medida: '', // reset medida
                    tieneCalentadorGas: value === 2 ? undefined : newProductos[index].tieneCalentadorGas
                };
            } else {
                newProductos[index] = {
                    ...newProductos[index],
                    [field]: value
                };
            }
            
            return { ...prev, productos: newProductos };
        });
    };

    if (success) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-teal-100 flex items-center justify-center p-6">
                <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="bg-white p-12 rounded-3xl shadow-2xl max-w-lg w-full text-center"
                >
                    <div className="w-24 h-24 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-8">
                        <CheckCircle2 className="w-14 h-14 text-white" />
                    </div>
                    <h2 className="text-4xl font-bold text-slate-900 mb-6">¡Solicitud Enviada!</h2>
                    <p className="text-lg text-slate-700 mb-4 leading-relaxed">
                        Gracias por completar el formulario. Hemos recibido su solicitud y soporte de pago correctamente.
                    </p>
                    <p className="text-base text-slate-600 mb-8">
                        Número de seguimiento: <span className="font-mono font-bold text-brand text-lg">{consecutivo}</span>
                    </p>
                    <button
                        onClick={() => window.location.reload()}
                        className="px-8 py-4 bg-brand text-white text-lg rounded-xl font-semibold hover:bg-brand/90 transition-colors shadow-lg"
                    >
                        Enviar otra solicitud
                    </button>
                </motion.div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 py-6 px-4">
            <PaymentModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                consecutivo={consecutivo}
                onPaymentSuccess={handlePaymentSuccess}
            />

            <div className="max-w-5xl mx-auto">
                {/* Header */}
                <motion.div
                    initial={{ y: -20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="portada-cliente"
                >
                    <div>
                        <h1 className="text-3xl font-black text-brand mb-2 tracking-tight">Registro de Cliente</h1>
                        <p className="text-base text-slate-700 font-medium">Complete el formulario con sus datos para procesar su solicitud</p>
                    </div>
                    <div className="portada-cliente-marca">
                        <CasitaGrande className="portada-cliente-casita" escala={.7} centro={.5} />
                        <img src="/logo-firplak-wordmark.png" alt="FIRPLAK" />
                    </div>
                </motion.div>

                <AvisoBorrador
                    visible={borrador.recuperado}
                    onCerrar={borrador.ocultarAviso}
                    onDescartar={() => { borrador.olvidar(); window.location.reload(); }}
                />

                {error && (
                    <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="mb-4 p-3 bg-red-50 border-2 border-red-300 rounded-xl flex items-center gap-2">
                        <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                        <p className="text-red-800 text-sm font-semibold">{error}</p>
                    </motion.div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Información Personal */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white p-6 rounded-2xl shadow-lg border-2 border-slate-200"
                    >
                        <div className="flex items-center gap-3 mb-5 pb-3 border-b-2 border-slate-100">
                            <div className="w-12 h-12 bg-brand rounded-xl flex items-center justify-center shadow-md">
                                <User className="w-6 h-6 text-white" />
                            </div>
                            <h2 className="text-xl font-bold text-slate-900">Información Personal</h2>
                        </div>

                        {/* Tipo de Persona */}
                        <div className="mb-4">
                            <label className="block text-sm font-bold text-slate-800 mb-2">
                                Tipo de Persona *
                            </label>
                            <div className="grid grid-cols-2 gap-3">
                                {['Persona Natural', 'Persona Jurídica'].map((tipo) => (
                                    <button
                                        key={tipo}
                                        type="button"
                                        onClick={() => setFormData(prev => ({ ...prev, tipoPersona: tipo as any }))}
                                        className={`py-3 px-2 sm:px-4 whitespace-nowrap rounded-xl font-bold text-sm transition-all ${formData.tipoPersona === tipo
                                            ? 'bg-brand text-white shadow-lg scale-105'
                                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:shadow-md'
                                            }`}
                                    >
                                        {tipo}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Grid de 2 columnas para campos */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-md:mb-4">

                            {/* Cédula o NIT */}
                            <div>
                                <label className="block text-sm font-bold text-slate-800 mb-2">
                                    Cédula o NIT *
                                </label>
                                <input
                                    type="text"
                                    value={formData.numeroId}
                                    onChange={(e) => setFormData(prev => ({ ...prev, numeroId: e.target.value.replace(/\D/g, '') }))}
                                    placeholder="Ingrese su cédula o NIT"
                                    className="w-full px-4 py-3 text-sm text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                />
                            </div>

                            {/* Nombre o Razón Social */}
                            <div>
                                <label className="block text-sm font-bold text-slate-800 mb-2">
                                    Nombre o Razón Social *
                                </label>
                                <input
                                    type="text"
                                    value={formData.razonSocial}
                                    onChange={(e) => setFormData(prev => ({ ...prev, razonSocial: e.target.value }))}
                                    placeholder="Ingrese su nombre completo o razón social"
                                    className="w-full px-4 py-3 text-sm text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                />
                            </div>
                        </div>

                        {/* Persona de Contacto (solo para Jurídica) */}
                        {formData.tipoPersona === 'Persona Jurídica' && (
                            <div className="mb-4">
                                <label className="block text-sm font-bold text-slate-800 mb-2">
                                    Persona de Contacto
                                </label>
                                <input
                                    type="text"
                                    value={formData.personaContacto}
                                    onChange={(e) => setFormData(prev => ({ ...prev, personaContacto: e.target.value }))}
                                    placeholder="Nombre de la persona de contacto"
                                    className="w-full px-4 py-3 text-sm text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                />
                            </div>
                        )}

                        {/* Grid de 2 columnas para correo y teléfono */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">

                            {/* Correo */}
                            <div>
                                <label className="block text-sm font-bold text-slate-800 mb-2">
                                    Correo Electrónico *
                                </label>
                                <input
                                    type="email"
                                    value={formData.correo_electronico}
                                    onChange={(e) => setFormData(prev => ({ ...prev, correo_electronico: e.target.value }))}
                                    placeholder="correo@ejemplo.com"
                                    className="w-full px-4 py-3 text-sm text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                />
                            </div>

                            {/* Teléfono */}
                            <div>
                                <label className="block text-sm font-bold text-slate-800 mb-2">
                                    Teléfono *
                                </label>
                                <input
                                    type="tel"
                                    value={formData.telefono}
                                    onChange={(e) => setFormData(prev => ({ ...prev, telefono: e.target.value.replace(/\D/g, '') }))}
                                    placeholder="3001234567"
                                    className="w-full px-4 py-3 text-sm text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                />
                            </div>
                        </div>

                        {/* RUT Upload (solo para Jurídica) */}
                        {formData.tipoPersona === 'Persona Jurídica' && (
                            <div className="p-4 bg-brand/5 border-2 border-brand/20 rounded-xl">
                                <div className="flex items-center gap-2 mb-2">
                                    <FileText className="w-5 h-5 text-brand" />
                                    <label className="text-sm font-bold text-slate-800">
                                        Subir RUT (PDF o Imagen) *
                                    </label>
                                </div>
                                <p className="text-xs text-slate-700 mb-3 font-medium">Archivo requerido para personas jurídicas</p>

                                <label className="block">
                                    <div className="relative cursor-pointer">
                                        <div className="flex items-center justify-center gap-3 px-6 py-3 bg-white border-2 border-brand/30 rounded-xl hover:bg-brand/10 hover:border-brand/50 transition-all shadow-sm hover:shadow-md">
                                            <FileText className="w-5 h-5 text-brand" />
                                            <span className="font-bold text-brand text-sm">
                                                {rutFile ? 'Cambiar archivo' : 'Haz clic aquí para seleccionar archivo'}
                                            </span>
                                        </div>
                                        <input
                                            type="file"
                                            accept="image/*,.pdf"
                                            onChange={(e) => setRutFile(e.target.files?.[0] || null)}
                                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                        />
                                    </div>
                                </label>

                                <BotonCamara onChange={(e) => setRutFile(e.target.files?.[0] || null)} className="w-full mt-3" />

                                {rutFile && (
                                    <p className="text-sm text-emerald-600 mt-3 flex items-center gap-2 font-medium">
                                        <CheckCircle2 className="w-5 h-5" />
                                        Archivo seleccionado: {rutFile.name}
                                    </p>
                                )}
                            </div>
                        )}
                    </motion.div>

                    {/* Información del Servicio */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 }}
                        className="bg-white p-6 rounded-2xl shadow-lg border-2 border-slate-200"
                    >
                        <div className="flex items-center gap-3 mb-5 pb-3 border-b-2 border-slate-100">
                            <div className="w-12 h-12 bg-emerald-500 rounded-xl flex items-center justify-center shadow-md">
                                <MapPin className="w-6 h-6 text-white" />
                            </div>
                            <h2 className="text-xl font-bold text-slate-900">Información del Servicio</h2>
                        </div>

                        {/* Grid de 2 columnas */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                            {/* Ciudad */}
                            <div className="mb-6">
                                <label className="block text-base font-bold text-slate-800 mb-3">
                                    Ciudad *
                                </label>
                                <select
                                    value={formData.ciudad}
                                    onChange={(e) => setFormData(prev => ({ ...prev, ciudad: e.target.value }))}
                                    className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                >
                                    <option value="">Seleccione su ciudad</option>
                                    {ciudades.map((ciudad) => (
                                        <option key={ciudad.id} value={ciudad.ciudad}>
                                            {ciudad.ciudad}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Dirección */}
                            <div className="mb-6">
                                <label className="block text-base font-bold text-slate-800 mb-3">
                                    Dirección *
                                </label>
                                <input
                                    type="text"
                                    value={formData.direccion}
                                    onChange={(e) => setFormData(prev => ({ ...prev, direccion: e.target.value }))}
                                    placeholder="Calle, carrera, número"
                                    className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                />
                            </div>

                            {/* Punto de Referencia */}
                            <div className="mb-6">
                                <label className="block text-base font-bold text-slate-800 mb-3">
                                    Punto de Referencia
                                </label>
                                <input
                                    type="text"
                                    value={formData.puntoReferencia}
                                    onChange={(e) => setFormData(prev => ({ ...prev, puntoReferencia: e.target.value }))}
                                    placeholder="Ej: Frente al parque principal"
                                    className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                />
                            </div>

                            {/* Tipo de Servicio */}
                            <div className="mb-6">
                                <label className="block text-base font-bold text-slate-800 mb-3">
                                    Tipo de Servicio *
                                </label>
                                <select
                                    value={formData.tipoServicio}
                                    onChange={(e) => setFormData(prev => ({ ...prev, tipoServicio: e.target.value }))}
                                    className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                    required
                                >
                                    <option value="Instalación">Instalación</option>
                                    <option value="Visita de Asesoría">Visita de Asesoría</option>
                                </select>
                            </div>
                        </div>
                    </motion.div>




                    {/* Información del Producto */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.2 }}
                        className="bg-white p-8 rounded-3xl shadow-xl border-2 border-slate-200"
                    >
                        <div className="flex items-center gap-4 mb-8 pb-4 border-b-2 border-slate-100">
                            <div className="w-14 h-14 bg-purple-500 rounded-2xl flex items-center justify-center shadow-lg">
                                <Package className="w-7 h-7 text-white" />
                            </div>
                            <h2 className="text-2xl font-bold text-slate-900">Información del Producto</h2>
                        </div>

                        
                        {formData.productos?.map((producto, index) => {
                            const productMedidas = getMedidasForProduct(producto);
                            return (
                                <div key={index} className="mb-8 p-6 bg-slate-50 border-2 border-slate-200 rounded-2xl relative">
                                    {/* Header for Product Item */}
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="font-bold text-lg text-brand">Producto {index + 1}</h3>
                                        {formData.productos && formData.productos.length > 1 && (
                                            <button 
                                                type="button" 
                                                onClick={() => handleRemoveProduct(index)}
                                                className="text-red-500 hover:text-red-700 text-sm font-bold bg-red-50 px-3 py-1 rounded-lg"
                                            >
                                                Quitar
                                            </button>
                                        )}
                                    </div>

                                    {/* Grupo */}
                                    <div className="mb-6">
                                        <label className="block text-base font-bold text-slate-800 mb-3">
                                            Grupo de Producto
                                        </label>
                                        <select
                                            value={producto.grupo}
                                            onChange={(e) => handleUpdateProduct(index, 'grupo', e.target.value)}
                                            className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                        >
                                            <option value="">Seleccione un grupo</option>
                                            {grupos.map((grupo) => (
                                                <option key={grupo} value={grupo}>
                                                    {grupo}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Hidromasajes - Cantidad de Personas */}
                                    {producto.grupo === 'Hidromasajes' && (
                                        <div className="mb-6 p-4 bg-brand/5 border-2 border-brand/20 rounded-xl">
                                            <label className="block text-base font-bold text-slate-800 mb-3">
                                                ¿Cuántas personas es el hidromasaje? *
                                            </label>
                                            <div className="grid grid-cols-2 gap-3">
                                                {[2, 4].map((cantidad) => (
                                                    <button
                                                        key={cantidad}
                                                        type="button"
                                                        onClick={() => handleUpdateProduct(index, 'cantidadPersonas', cantidad)}
                                                        className={`py-3 px-2 sm:px-4 whitespace-nowrap rounded-xl font-bold text-sm transition-all ${producto.cantidadPersonas === cantidad
                                                            ? 'bg-brand text-white shadow-lg scale-105'
                                                            : 'bg-white text-slate-700 hover:bg-slate-100 hover:shadow-md border-2 border-slate-300'
                                                            }`}
                                                    >
                                                        {cantidad} Personas
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Hidromasajes - Calentador a Gas */}
                                    {producto.grupo === 'Hidromasajes' && producto.cantidadPersonas === 4 && (
                                        <div className="mb-6 p-4 bg-amber-50 border-2 border-amber-200 rounded-xl">
                                            <label className="block text-base font-bold text-slate-800 mb-3">
                                                ¿Tiene calentador a gas? *
                                            </label>
                                            <div className="grid grid-cols-2 gap-3">
                                                {[
                                                    { value: true, label: 'Sí' },
                                                    { value: false, label: 'No' }
                                                ].map((option) => (
                                                    <button
                                                        key={option.label}
                                                        type="button"
                                                        onClick={() => handleUpdateProduct(index, 'tieneCalentadorGas', option.value)}
                                                        className={`py-3 px-2 sm:px-4 whitespace-nowrap rounded-xl font-bold text-sm transition-all ${producto.tieneCalentadorGas === option.value
                                                            ? 'bg-brand text-white shadow-lg scale-105'
                                                            : 'bg-white text-slate-700 hover:bg-slate-100 hover:shadow-md border-2 border-slate-300'
                                                            }`}
                                                    >
                                                        {option.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Medidas */}
                                    <div className="mb-6">
                                        <label className="block text-base font-bold text-slate-800 mb-3">
                                            Medidas del Producto
                                        </label>
                                        <select
                                            value={producto.medida}
                                            onChange={(e) => handleUpdateProduct(index, 'medida', e.target.value)}
                                            className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all"
                                            disabled={
                                                !producto.grupo ||
                                                productMedidas.length === 0 ||
                                                (producto.grupo === 'Hidromasajes' && !producto.cantidadPersonas) ||
                                                (producto.grupo === 'Hidromasajes' && producto.cantidadPersonas === 4 && producto.tieneCalentadorGas === undefined)
                                            }
                                        >
                                            <option value="">Seleccione una medida</option>
                                            {productMedidas.map((m: any, idx: number) => (
                                                <option key={idx} value={m.medida}>
                                                    {m.medida}
                                                </option>
                                            ))}
                                        </select>
                                        {!producto.grupo && (
                                            <p className="text-xs text-slate-600 mt-2">Primero seleccione un grupo de producto</p>
                                        )}
                                        {producto.grupo === 'Hidromasajes' && !producto.cantidadPersonas && (
                                            <p className="text-xs text-slate-600 mt-2">Primero seleccione la cantidad de personas</p>
                                        )}
                                        {producto.grupo === 'Hidromasajes' && producto.cantidadPersonas === 4 && producto.tieneCalentadorGas === undefined && (
                                            <p className="text-xs text-slate-600 mt-2">Primero indique si tiene calentador a gas</p>
                                        )}
                                    </div>

                                    {/* Observaciones */}
                                    <div className="mb-2">
                                        <label className="block text-base font-bold text-slate-800 mb-3">
                                            Observaciones
                                        </label>
                                        <textarea
                                            value={producto.observaciones}
                                            onChange={(e) => handleUpdateProduct(index, 'observaciones', e.target.value)}
                                            placeholder="Información adicional..."
                                            rows={3}
                                            className="w-full px-5 py-4 text-base text-slate-900 border-2 border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand focus:border-brand transition-all resize-none"
                                        />
                                    </div>
                                </div>
                            );
                        })}

                        <div className="mb-8 flex justify-center">
                            <button 
                                type="button"
                                onClick={handleAddProduct}
                                className="px-6 py-3 bg-brand/10 text-brand font-bold rounded-xl border-2 border-brand/20 hover:bg-brand hover:text-white transition-all shadow-sm"
                            >
                                + Agregar otro producto
                            </button>
                        </div>

                        {/* Factura Upload */}
                        <div className="p-6 bg-amber-50 border-2 border-amber-300 rounded-2xl">
                            <div className="flex items-center gap-3 mb-3">
                                <Upload className="w-6 h-6 text-amber-600" />
                                <label className="text-base font-bold text-slate-800">
                                    Subir Factura (PDF o Imagen)
                                </label>
                            </div>
                            <p className="text-sm text-slate-700 mb-4 font-medium">Archivo opcional</p>

                            <label className="block">
                                <div className="relative cursor-pointer">
                                    <div className="flex items-center justify-center gap-3 px-6 py-4 bg-white border-2 border-amber-400 rounded-xl hover:bg-amber-100 hover:border-amber-500 transition-all shadow-sm hover:shadow-md">
                                        <Upload className="w-5 h-5 text-amber-600" />
                                        <span className="font-bold text-amber-700">
                                            {facturaFile ? 'Cambiar archivo' : 'Haz clic aquí para seleccionar archivo'}
                                        </span>
                                    </div>
                                    <input
                                        type="file"
                                        accept="image/*,.pdf"
                                        onChange={(e) => setFacturaFile(e.target.files?.[0] || null)}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                </div>
                            </label>

                            <BotonCamara onChange={(e) => setFacturaFile(e.target.files?.[0] || null)} className="w-full mt-3" />

                            {facturaFile && (
                                <p className="text-sm text-emerald-600 mt-3 flex items-center gap-2 font-medium">
                                    <CheckCircle2 className="w-5 h-5" />
                                    Archivo seleccionado: {facturaFile.name}
                                </p>
                            )}
                        </div>
                    </motion.div>

                    {/* Confirmación y Valor */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                        className="bg-white p-8 rounded-3xl shadow-xl border-2 border-slate-200"
                    >
                        {/* Checkbox Confirmación */}
                        <div className="mb-8">
                            <label className="flex items-start gap-4 cursor-pointer group">
                                <input
                                    type="checkbox"
                                    checked={formData.confirmaRecepcion}
                                    onChange={(e) => setFormData(prev => ({ ...prev, confirmaRecepcion: e.target.checked }))}
                                    className="mt-1 w-6 h-6 text-brand focus:ring-brand rounded"
                                />
                                <span className="text-base font-bold text-slate-800 group-hover:text-brand transition-colors">
                                    Confirmo que recibí el producto
                                </span>
                            </label>
                        </div>

                        {/* Valor a Pagar */}
                        <div className="p-6 bg-gradient-to-r from-brand/10 to-blue-500/10 rounded-2xl border-2 border-brand/30">
                            <label className="block text-base font-bold text-slate-800 mb-3">
                                Valor a Pagar
                            </label>
                            <div className="text-4xl font-black text-brand">
                                ${formData.valorPagar?.toLocaleString('es-CO') || '0'}
                            </div>
                            <p className="text-sm text-slate-700 mt-2 font-medium">Calculado automáticamente</p>
                        </div>
                    </motion.div>

                    {/* Submit Button */}
                    <motion.button
                        type="submit"
                        disabled={submitting || uploadingRut || uploadingFactura}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="w-full py-5 bg-gradient-to-r from-brand to-blue-600 text-white font-bold text-xl rounded-2xl shadow-2xl hover:shadow-3xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-6 h-6 animate-spin" />
                                <span className="text-lg">Enviando...</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="w-6 h-6" />
                                <span className="text-lg">Continuar con proceso de pago</span>
                            </>
                        )}
                    </motion.button>
                </form>
            </div>
        </div >
    );
}
