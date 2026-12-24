'use client';

import { motion } from 'framer-motion';
import { Briefcase, Calendar, CheckCircle2, Eye, Headset, MapPin, Share2, Trash2, User } from 'lucide-react';
import { parseLocalTimestamp } from '@/lib/dateUtils';

const COLOR_ESTADO: Record<string, string> = {
    'agendado': 'var(--e-agendado)',
    'sin agendar': 'var(--e-sin)',
    'terminado': 'var(--e-terminado)',
    'con pendientes': 'var(--e-pendientes)',
    'cancelado': 'var(--e-cancelado)',
    'preagendado': 'var(--e-pre)',
    'en progreso': 'var(--e-progreso)',
};

/** "garantia_con_repuesto_kit" → "Garantía con repuesto kit" */
const enFrase = (codigo: string) => {
    const s = codigo.replace(/_/g, ' ').trim().replace(/garantia/gi, 'garantía').replace(/instalacion/gi, 'instalación').replace(/capacitacion/gi, 'capacitación').replace(/visita tecnica/gi, 'visita técnica').toLowerCase();
    return s.charAt(0).toUpperCase() + s.slice(1);
};

interface ServiceCardProps {
    service: any;
    onClick: (service: any) => void;
    onDelete?: (service: any) => void;
    onAssignMac?: (service: any) => void;
    onCerrarService?: (service: any) => void;
    onDownloadPdf?: (service: any) => void;
    currentUserRole?: string;
}

export default function ServiceCard({ service, onClick, onDelete, onAssignMac, onCerrarService, onDownloadPdf, currentUserRole }: ServiceCardProps) {
    // Normalization helper
    const getVal = (snake: string, camel: string) => service[snake] || service[camel];

    const estadoAgendamiento = getVal('estado_agendamiento', 'estadoAgendamiento');
    const tipoDeServicio     = getVal('tipo_de_servicio', 'tipoDeServicio');
    const consecutivo        = getVal('consecutivo', 'consecutivo');
    const createdAt          = getVal('created_at', 'createdAt');
    const asesorMacNombre    = getVal('asesor_mac_nombre', 'asesorMacNombre');
    const numeroDePedido     = getVal('numero_de_pedido', 'numeroDePedido');
    const asesorNombre       = getVal('asesor_nombre', 'asesorNombre');
    const tecnicoNombre      = getVal('tecnico_nombre', 'tecnicoNombre');

    const ubicacionNombre  = getVal('ubicacion_nombre', 'ubicacionNombre');
    const ubicacionCiudad  = getVal('ubicacion_ciudad', 'ubicacionCiudad');

    const consumidorContacto = getVal('consumidor_contacto', 'consumidorContacto');
    const consumidorTelefono = getVal('consumidor_telefono', 'consumidorTelefono');
    const consumidorDireccion = getVal('consumidor_direccion', 'consumidorDireccion');
    const consumidorCiudad    = getVal('consumidor_ciudad', 'consumidorCiudad');
    const consumidorDetalleDir = getVal('consumidor_descripcion_direccion', 'consumidorDescripcionDireccion');

    const displayCiudad = consumidorCiudad || ubicacionCiudad;

    // Cada estado tiene su color de luz (--e-* en globals.css)
    const estadoLegible = estadoAgendamiento || 'Sin agendar';
    const colorEstado = COLOR_ESTADO[estadoLegible.toLowerCase()] || COLOR_ESTADO['sin agendar'];
    const sinAgendar = colorEstado === COLOR_ESTADO['sin agendar'];
    const tipoLegible = tipoDeServicio ? enFrase(String(tipoDeServicio)) : '';
    const puedeEliminar = !!onDelete && currentUserRole !== 'comercial';

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text).catch(() => {});
    };

    const copyPublicLink = () => {
        const url = `${window.location.origin}/consultar-estado/${consecutivo}`;
        copyToClipboard(url);
    };

    // Additional fields from the screenshot/DB
    const ubicacionContacto    = getVal('ubicacion_contacto', 'ubicacionContacto');
    const consumidorDepartamento = getVal('consumidor_departamento', 'consumidorDepartamento');
    const consumidorCedula      = getVal('consumidor_cedula', 'consumidorCedula');
    const tecnicoCedula         = getVal('tecnico_cedula', 'tecnicoCedula');

    const citaTexto = service.visita_fecha_hora_inicio
        ? parseLocalTimestamp(service.visita_fecha_hora_inicio)?.toLocaleString('es-CO', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })
        : 'Pendiente por agendar';

    return (
        <motion.article
            layout="position"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
            data-servicio={service.id}
            className="servicio tarjeta-luz"
            style={{ '--e': colorEstado } as React.CSSProperties}
        >
            {/* Celular: solo lo esencial y las acciones; el resto está en el detalle */}
            <div className="md:hidden flex flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <p className="servicio-os">{consecutivo || 'SC-0000'}</p>
                        <p className="text-sm text-[var(--c-apagado)]">{tipoLegible || 'Sin tipo de servicio'}</p>
                    </div>
                    <span className={`estado-luz shrink-0 pt-1 text-sm font-medium ${sinAgendar ? 'vacio' : ''}`}>{estadoLegible}</span>
                </div>

                <dl className="flex flex-col gap-2 text-sm">
                    <DatoMovil icono={User} nombre="Cliente" valor={consumidorContacto || ubicacionNombre} />
                    <DatoMovil icono={MapPin} nombre="Ciudad" valor={displayCiudad} />
                    <DatoMovil icono={Calendar} nombre="Cita" valor={citaTexto} />
                    <DatoMovil icono={Briefcase} nombre="Técnico" valor={tecnicoNombre || 'Sin asignar'} />
                </dl>

                {(onAssignMac || asesorMacNombre) && (
                    <button
                        type="button"
                        onClick={() => onAssignMac?.(service)}
                        disabled={!onAssignMac}
                        className={`servicio-mac rounded-full ${asesorMacNombre ? '' : 'vacio'}`}
                    >
                        <Headset aria-hidden />
                        <span>{asesorMacNombre ? `MAC: ${asesorMacNombre}` : 'Asignar asesor MAC'}</span>
                    </button>
                )}

                <div className="flex items-center gap-2 pt-1">
                    <button type="button" onClick={() => onClick(service)} className="boton flex-1">
                        <Eye aria-hidden /> Ver detalle
                    </button>
                    <button type="button" onClick={copyPublicLink} aria-label="Copiar enlace para el cliente" className="boton-icono rounded-full">
                        <Share2 aria-hidden />
                    </button>
                    {onCerrarService && (
                        <button type="button" onClick={() => onCerrarService(service)} aria-label="Cerrar servicio" className="boton-icono rounded-full">
                            <CheckCircle2 aria-hidden />
                        </button>
                    )}
                    {puedeEliminar && (
                        <button type="button" onClick={() => onDelete(service)} aria-label="Eliminar servicio" className="boton-icono rounded-full">
                            <Trash2 aria-hidden />
                        </button>
                    )}
                </div>
            </div>

            {/* Tableta y computador */}
            <div className="hidden md:block">
                <div className="servicio-fila">
                    <span className="servicio-id">
                        <span className="servicio-os">{consecutivo || 'SC-0000'}</span>
                        <span className={`estado-luz ${sinAgendar ? 'vacio' : ''}`}>{estadoLegible}</span>
                    </span>

                    <button
                        type="button"
                        onClick={() => onAssignMac?.(service)}
                        disabled={!onAssignMac}
                        className={`servicio-mac rounded-full ${asesorMacNombre ? '' : 'vacio'}`}
                        title={onAssignMac ? 'Asignar Asesor MAC' : ''}
                    >
                        <Headset aria-hidden />
                        <span>{asesorMacNombre || 'Sin MAC'}</span>
                    </button>

                    <span className="text-sm text-[var(--c-apagado)] whitespace-nowrap">
                        Creado {createdAt ? new Date(createdAt).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '---'}
                    </span>

                    <div className="servicio-acciones">
                        <button type="button" onClick={copyPublicLink} className="boton-icono rounded-full" title="Copiar Link" aria-label="Copiar Link">
                            <Share2 />
                        </button>
                        {puedeEliminar && (
                            <button type="button" onClick={() => onDelete(service)} className="boton-icono rounded-full" title="Eliminar servicio" aria-label="Eliminar servicio">
                                <Trash2 />
                            </button>
                        )}
                        {onCerrarService && (
                            <button type="button" onClick={() => onCerrarService(service)} className="boton-icono rounded-full" title="Cerrar Servicio" aria-label="Cerrar Servicio">
                                <CheckCircle2 />
                            </button>
                        )}
                        <button type="button" onClick={() => onClick(service)} className="boton-icono principal rounded-full" title="Ver detalles" aria-label="Ver detalles">
                            <Eye />
                        </button>
                    </div>
                </div>

                <div className="servicio-bloques">
                    <Bloque titulo="Información del Servicio" valor={tipoLegible}>
                        <Dato nombre="Número de pedido" valor={numeroDePedido} />
                        <Dato nombre="Canal / Distribuidor" valor={ubicacionNombre} />
                        <Dato nombre="Contacto Canal" valor={ubicacionContacto} />
                    </Bloque>
                    <Bloque titulo="Datos del Cliente" valor={consumidorContacto}>
                        <Dato nombre="Cédula cliente" valor={consumidorCedula} />
                        <Dato nombre="Teléfono" valor={consumidorTelefono} />
                    </Bloque>
                    <Bloque titulo="Ubicación de Visita" valor={displayCiudad}>
                        <Dato nombre="Departamento" valor={consumidorDepartamento} />
                        <Dato nombre="Dirección exacta" valor={consumidorDireccion} detalle={consumidorDetalleDir} />
                        <Dato nombre="Asesor comercial" valor={asesorNombre} />
                    </Bloque>
                    <Bloque titulo="Fecha y Hora de Cita" valor={citaTexto} tenue={!service.visita_fecha_hora_inicio}>
                        <Dato nombre="Técnico asignado" valor={tecnicoNombre} />
                        <Dato nombre="Cédula técnico" valor={tecnicoCedula} />
                    </Bloque>
                </div>
            </div>
        </motion.article>
    );
}

function DatoMovil({ icono: Icono, nombre, valor }: { icono: React.ElementType, nombre: string, valor?: string | null }) {
    return (
        <div className="flex items-start gap-2">
            <Icono className="w-4 h-4 mt-0.5 shrink-0 text-[var(--c-apagado)]" aria-hidden />
            <dt className="w-16 shrink-0 text-[var(--c-apagado)]">{nombre}</dt>
            <dd className="min-w-0 font-medium break-words">{valor || 'Sin dato'}</dd>
        </div>
    );
}

function Bloque({ titulo, valor, tenue, children }: { titulo: string, valor?: string | null, tenue?: boolean, children: React.ReactNode }) {
    return (
        <section>
            <h3>{titulo}</h3>
            <strong className={tenue || !valor ? 'tenue' : ''}>{valor || '---'}</strong>
            <dl>{children}</dl>
        </section>
    );
}

function Dato({ nombre, valor, detalle }: { nombre: string, valor?: string | null, detalle?: string | null }) {
    return (
        <div>
            <dt>{nombre}</dt>
            <dd>{valor || '---'}{detalle && <small>{detalle}</small>}</dd>
        </div>
    );
}
