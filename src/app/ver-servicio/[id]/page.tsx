'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { optimizarImagen } from '@/lib/optimizarImagen';
import BotonCamara from '@/components/BotonCamara';
import { motion, AnimatePresence } from 'framer-motion';
import { format, startOfWeek, addDays, subDays, isSameDay, isWithinInterval } from 'date-fns';
import { es } from 'date-fns/locale';
import { 
    getNextDays, 
    formatDateES, 
    filterVisitasByDate, 
    countVisitasByDate,
    Visita,
    parseLocalTimestamp,
    formatToLocalInput,
    formatFromLocalInput
} from '@/lib/dateUtils';
import {
    ArrowLeft,
    Calendar,
    CalendarOff,
    User,
    MessageSquare,
    CheckCircle,
    Link as LinkIcon,
    Settings as SettingsIcon,
    Info,
    Package,
    Loader2,
    AlertCircle,
    MapPin,
    Phone,
    FileText,
    Shield,
    Briefcase,
    Zap,
    Box,
    Clock,
    UserCheck,
    Lock,
    Unlock,
    Download,
    Pencil,
    XCircle,
    CheckCircle2,
    Mail,
    ExternalLink,
    ChevronLeft,
    ChevronRight,
    Paperclip,
    Trash2,
    Save,
    Square,
    CheckSquare,
    Search,
    ChevronDown,
    Check,
    Play,
} from 'lucide-react';
import { InfoField, InfoSection } from '@/components/InfoField';
import ProductsModal from '@/components/ProductsModal';
import CommentModal from '@/components/CommentModal';
import ModalCrearClienteFinal from '@/components/base-de-datos/ModalCrearClienteFinal';

import ModalEditCondebe from '@/components/ModalEditCondebe';
import ModalEditPedido from '@/components/ModalEditPedido';
import ModalEditDistribuidor from '@/components/ModalEditDistribuidor';
import ModalCerrarServicio from '@/components/servicios-abiertos/ModalCerrarServicio';
import ModalCrearRegistro from '@/app/registro-solicitudes/components/ModalCrearRegistro';
import { aplicarDireccionesAServicios } from '@/lib/direccionesCliente';

type TabType = 'informacion' | 'observaciones' | 'agendamiento' | 'aprobaciones' | 'servicios_relacionados' | 'solicitud_repuesto';

const escapeHtml = (value: unknown) => {
    if (value === null || value === undefined || value === '') return '---';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
};

const formatReportValue = (value: unknown) => escapeHtml(value);

const formatReportDateTime = (value: string | null | undefined) => {
    if (!value) return '---';
    const parsedLocal = parseLocalTimestamp(value);
    const date = parsedLocal && !Number.isNaN(parsedLocal.getTime()) ? parsedLocal : new Date(value);

    if (Number.isNaN(date.getTime())) return escapeHtml(value);

    return date.toLocaleString('es-CO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });
};

const formatReportDate = (value: string | null | undefined) => {
    if (!value) return '---';
    const parsedLocal = parseLocalTimestamp(value);
    const date = parsedLocal && !Number.isNaN(parsedLocal.getTime()) ? parsedLocal : new Date(value);

    if (Number.isNaN(date.getTime())) return escapeHtml(value);

    return date.toLocaleDateString('es-CO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    });
};

const buildReportRows = (rows: Array<[string, unknown]>) => rows.map(([label, value]) => `
    <tr>
        <th>${escapeHtml(label)}</th>
        <td>${formatReportValue(value)}</td>
    </tr>
`).join('');

const buildServiceReportHtml = ({
    service,
    comments,
    visits,
    products,
    spareParts,
    generatedAt,
    generatedBy
}: {
    service: any;
    comments: any[];
    visits: any[];
    products: any[];
    spareParts: any[];
    generatedAt: Date;
    generatedBy: any;
}) => {
    const generatedAtText = generatedAt.toLocaleString('es-CO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
    });


    const buildGridHtml = (data: [string, any][]) => {
        return `<div class="info-grid">
            ${data.map(([label, value]) => `
                <div class="info-card">
                    <div class="info-label">${escapeHtml(label)}</div>
                    <div class="info-value">${formatReportValue(value)}</div>
                </div>
            `).join('')}
        </div>`;
    };

    const status = service.estado !== false ? 'Abierto' : 'Cerrado';
    const generalGrid = buildGridHtml([
        ['Consecutivo', service.consecutivo],
        ['Fecha solicitud', formatReportDate(service.created_at)],
        ['Tipo de servicio', service.tipo_de_servicio],
        ['Pedido / factura', service.numero_de_pedido],
        ['Facturado', service.facturado ? 'Si' : 'No'],
        ['Canal de venta', service.canal_de_venta],
        ['Asesor comercial', service.asesor_nombre],
        ['Coordinador', service.coordinador_nombre],
        ['Tecnico actual', service.tecnico_nombre],
        ['Zona de atencion', service.consumidor_zona || service.ubicacion_zona || 'Sin asignar']
    ]);

    const distributorRows = buildReportRows([
        ['Cliente', service.cliente_nombre || '---'],
        ['NIT Cliente', service.cliente_nit || '---'],
        ['Obra / Ubicacion', service.ubicacion_nombre],
        ['NIT Obra', service.ubicacion_nit],
        ['Departamento', service.ubicacion_departamento],
        ['Ciudad', service.ubicacion_ciudad],
        ['Direccion', service.ubicacion_direccion],
        ['Contacto', service.ubicacion_contacto],
        ['Telefono', service.ubicacion_telefono]
    ]);

    const consumerRows = buildReportRows([
        ['Nombre', service.consumidor_contacto],
        ['Cedula', service.consumidor_cedula],
        ['Correo', service.consumidor_correo],
        ['Telefono', service.consumidor_telefono],
        ['Departamento', service.consumidor_departamento],
        ['Ciudad', service.consumidor_ciudad],
        ['Direccion', service.consumidor_direccion],
        ['Descripcion direccion', service.consumidor_descripcion_direccion]
    ]);

    const visitRows = visits.length > 0
        ? visits.map((visit, index) => {
            const isCancelled = visit.estado === false && (!!visit.motivo_cancelacion || visit.reagendado);
            const visitStatus = visit.estado === true ? 'Activa' : isCancelled ? 'Cancelada / reagendada' : 'Terminada';
            const statusBg = visitStatus === 'Activa' ? '#dbeafe' : visitStatus === 'Terminada' ? '#dcfce7' : '#fee2e2';
            const statusColor = visitStatus === 'Activa' ? '#1e40af' : visitStatus === 'Terminada' ? '#166534' : '#991b1b';
            const hasDetails = !!visit.diagnostico_servicio || !!visit.trabajo_realizado_servicio || !!visit.motivo_cancelacion;

            return `
                <tr style="background: ${index % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                    <td style="text-align: center; font-weight: 600; width: 28px;">${index + 1}</td>
                    <td style="width: 80px;">
                        <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600; background: ${statusBg}; color: ${statusColor};">
                            ${escapeHtml(visitStatus)}
                        </span>
                    </td>
                    <td>${formatReportDateTime(visit.fecha_hora_inicio)}</td>
                    <td>${formatReportDateTime(visit.fecha_hora_fin)}</td>
                    <td>${formatReportDateTime(visit.fecha_hora_inicio_real)}</td>
                    <td>${formatReportDateTime(visit.fecha_hora_fin_real)}</td>
                    <td style="font-weight: 500;">${formatReportValue(visit.tecnico_nombre || visit.nombre)}</td>
                    <td style="color: #64748b;">${formatReportValue(visit.modificado_por)}</td>
                </tr>
                ${hasDetails ? `
                <tr style="background: ${index % 2 === 0 ? '#fafcff' : '#f1f5f9'}; border-bottom: 2px solid #cbd5e1;">
                    <td colspan="8" style="padding: 10px 14px; border-top: none;">
                        ${visit.motivo_cancelacion ? `
                            <div style="margin-bottom: 8px; padding: 6px 10px; background: #fef2f2; border-left: 3px solid #ef4444; border-radius: 4px;">
                                <strong style="color: #991b1b; font-size: 10px; text-transform: uppercase;">Motivo Cancelación:</strong>
                                <span style="color: #7f1d1d; font-size: 11px; margin-left: 6px;">${escapeHtml(visit.motivo_cancelacion)}</span>
                            </div>
                        ` : ''}
                        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 14px;">
                            <div style="background: #ffffff; padding: 10px 12px; border-radius: 6px; border: 1px solid #e2e8f0;">
                                <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: #2563eb; margin-bottom: 4px; letter-spacing: 0.05em;">Diagnóstico</div>
                                <div style="font-size: 11px; color: #1e293b; line-height: 1.5; white-space: pre-wrap; word-break: break-word;">${formatReportValue(visit.diagnostico_servicio)}</div>
                            </div>
                            <div style="background: #ffffff; padding: 10px 12px; border-radius: 6px; border: 1px solid #e2e8f0;">
                                <div style="font-size: 10px; font-weight: 700; text-transform: uppercase; color: #059669; margin-bottom: 4px; letter-spacing: 0.05em;">Trabajo Realizado</div>
                                <div style="font-size: 11px; color: #1e293b; line-height: 1.5; white-space: pre-wrap; word-break: break-word;">${formatReportValue(visit.trabajo_realizado_servicio)}</div>
                            </div>
                        </div>
                    </td>
                </tr>
                ` : ''}
            `;
        }).join('')
        : '<tr><td colspan="8" class="empty">No hay agendamientos registrados.</td></tr>';

    const commentRows = comments.length > 0
        ? comments.map((comment) => `
            <tr>
                <td style="white-space: nowrap;">${formatReportDateTime(comment.created_at)}</td>
                <td>${formatReportValue(comment.display_name || comment.usuario_nombre)}</td>
                <td>${formatReportValue(comment.rol)}</td>
                <td>${formatReportValue(comment.tipo)}</td>
                <td style="word-break: break-word;">${formatReportValue(comment.contenido)}</td>
                <td>${Array.isArray(comment.documentos) && comment.documentos.length > 0 ? comment.documentos.map((doc: string) => {
                    const isImage = doc.match(/\.(jpeg|jpg|gif|png|webp|heic)($|\?)/i);
                    const isVideo = doc.match(/\.(mp4|mov|avi|webm)($|\?)/i);
                    if (isImage) {
                        return `<img src="${escapeHtml(doc)}" alt="Evidencia" style="max-width: 80px; max-height: 80px; margin: 2px; border-radius: 4px; border: 1px solid #cbd5e1; object-fit: cover;" />`;
                    }
                    if (isVideo) {
                        return ''; // No mostrar videos en el PDF según solicitud
                    }
                    return `<div><a href="${escapeHtml(doc)}" style="font-size:10px;">Ver archivo</a></div>`;
                }).join('') : '---'}</td>
            </tr>
        `).join('')
        : '<tr><td colspan="6" class="empty">No hay observaciones registradas.</td></tr>';

    const productRows = products.length > 0
        ? products.map((item) => {
            const product = item.Productos || item.productos || item;
            return `
                <tr>
                    <td>${formatReportValue(product.referencia || product.codigo || product.id)}</td>
                    <td>${formatReportValue(product.descripcion || product.nombre || product.producto)}</td>
                    <td>${formatReportValue(item.cantidad)}</td>
                </tr>
            `;
        }).join('')
        : '<tr><td colspan="3" class="empty">No hay productos registrados.</td></tr>';

    const sparePartRows = spareParts.length > 0
        ? spareParts.map((item) => {
            const sparePart = item.Repuestos || item.repuestos || item;
            return `
                <tr>
                    <td>${formatReportValue(sparePart.referencia || sparePart.codigo || sparePart.id)}</td>
                    <td>${formatReportValue(sparePart.descripcion || sparePart.nombre || sparePart.repuesto)}</td>
                    <td>${formatReportValue(item.cantidad)}</td>
                </tr>
            `;
        }).join('')
        : '<tr><td colspan="3" class="empty">No hay repuestos registrados.</td></tr>';

    return `<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8" />
    <title>Ficha de servicio ${escapeHtml(service.consecutivo || service.id)}</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        * { box-sizing: border-box; }
        body { margin: 0; padding: 32px; color: #1e293b; font-family: 'Inter', sans-serif; background: #f1f5f9; }
        .page { max-width: 1180px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06); overflow: hidden; }
        header { padding: 24px 32px; color: #ffffff; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 24px; border-bottom: 4px solid #3b82f6; }
        h1 { margin: 0 0 4px; font-size: 20px; font-weight: 700; letter-spacing: -0.02em; }
        .header-sub { color: #94a3b8; font-size: 13px; font-weight: 500; }
        h2 { margin: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.1em; color: #3b82f6; font-weight: 600; display: flex; align-items: center; gap: 8px; }
        h2::before { content: ""; display: block; width: 4px; height: 16px; background: #3b82f6; border-radius: 2px; }
        section { padding: 32px 40px; }
        section:not(:last-child) { border-bottom: 1px solid #f1f5f9; }
        .meta { text-align: right; font-size: 12px; line-height: 1.6; color: #cbd5e1; }
        .meta strong { color: #ffffff; font-weight: 600; }
        table { width: 100%; border-collapse: separate; border-spacing: 0; margin-top: 12px; font-size: 11px; border-radius: 6px; overflow: hidden; border: 1px solid #e2e8f0; table-layout: auto; word-break: break-word; overflow-wrap: break-word; }
        th, td { padding: 6px 10px; vertical-align: top; text-align: left; line-height: 1.4; border-bottom: 1px solid #e2e8f0; word-break: break-word; overflow-wrap: break-word; }
        tr:last-child th, tr:last-child td { border-bottom: none; }
        th { width: 160px; background: #f8fafc; color: #475569; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; border-right: 1px solid #e2e8f0; }
        td { color: #0f172a; background: #ffffff; }
        thead th { width: auto; background: #f1f5f9; color: #1e293b; border-right: none; border-bottom: 2px solid #e2e8f0; font-size: 10px; }
        .empty { color: #94a3b8; text-align: center; padding: 24px; font-style: italic; background: #f8fafc; }
        .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
        .footer { padding: 24px 40px; color: #94a3b8; font-size: 12px; text-align: center; background: #f8fafc; }
        
        .info-grid { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
        .info-card { flex: 1 1 calc(20% - 10px); min-width: 140px; background: #f8fafc; border: 1px solid #e2e8f0; padding: 10px 12px; border-radius: 6px; }
        .info-label { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600; margin-bottom: 4px; }
        .info-value { color: #0f172a; font-size: 12px; font-weight: 500; word-break: break-word; }
        
        .print-toolbar { position: fixed; bottom: 24px; right: 24px; z-index: 1000; }
        .btn-print { background: #2563eb; color: #ffffff; border: none; padding: 12px 20px; border-radius: 50px; font-weight: 600; font-size: 13px; font-family: inherit; box-shadow: 0 10px 25px -5px rgba(37, 99, 235, 0.4); cursor: pointer; display: flex; align-items: center; gap: 8px; transition: all 0.2s; }
        .btn-print:hover { background: #1d4ed8; transform: translateY(-2px); }

        @page { margin: 8mm; size: A4 portrait; }
        @media print {
            * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
                box-sizing: border-box !important;
            }
            body { padding: 0 !important; margin: 0 !important; background: #fff !important; }
            .print-toolbar { display: none !important; }
            .page { border: 0 !important; border-radius: 0 !important; box-shadow: none !important; max-width: 100% !important; width: 100% !important; margin: 0 !important; }
            header { padding: 18px 24px !important; background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%) !important; }
            section { padding: 18px 24px !important; }
            table { border: 1px solid #cbd5e1 !important; width: 100% !important; max-width: 100% !important; table-layout: auto !important; }
            tr { break-inside: avoid !important; page-break-inside: avoid !important; }
            th, td { border-color: #cbd5e1 !important; }
        }
    </style>
</head>
<body>
    <div class="print-toolbar">
        <button class="btn-print" onclick="window.print()">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            Imprimir / Guardar en PDF
        </button>
    </div>
    <div class="page">
        <header>
            <div style="text-align: left;">
                <h1>Ficha de Servicio</h1>
                <div class="header-sub">${escapeHtml(service.consecutivo || `Servicio ${service.id}`)}</div>
            </div>
            <div style="text-align: center; display: flex; justify-content: center;">
                <img src="${window.location.origin}/logo-firplak.png" alt="Firplak" style="height: 64px; object-fit: contain; filter: brightness(0) invert(1);" />
            </div>
            <div class="meta" style="text-align: right;">
                <strong>Fecha y hora de descarga</strong><br />
                ${escapeHtml(generatedAtText)}<br />
                <strong>Descargado por</strong><br />
                ${formatReportValue(generatedBy?.display_name || generatedBy?.nombres || generatedBy?.correo || generatedBy?.email)}
            </div>
        </header>

        <section>
            <h2>Informacion general</h2>
            ${generalGrid}
        </section>

        <section class="two-col">
            <div>
                <h2>Datos del canal / distribuidor</h2>
                <table><tbody>${distributorRows}</tbody></table>
            </div>
            <div>
                <h2>Datos del cliente final</h2>
                <table><tbody>${consumerRows}</tbody></table>
            </div>
        </section>

        <section>
            <h2>Agendamientos, terminaciones y cancelaciones</h2>
            <table>
                <thead>
                    <tr>
                        <th style="width: 28px; text-align: center;">#</th>
                        <th style="width: 80px;">Estado</th>
                        <th>Inicio programado</th>
                        <th>Fin programado</th>
                        <th>Inicio real / cancelacion</th>
                        <th>Fin real</th>
                        <th>Tecnico</th>
                        <th>Modificado por</th>
                    </tr>
                </thead>
                <tbody>${visitRows}</tbody>
            </table>
        </section>

        <section>
            <h2>Observaciones</h2>
            <table>
                <thead>
                    <tr>
                        <th>Fecha</th>
                        <th>Usuario</th>
                        <th>Rol</th>
                        <th>Tipo</th>
                        <th>Contenido</th>
                        <th>Documentos</th>
                    </tr>
                </thead>
                <tbody>${commentRows}</tbody>
            </table>
        </section>

        <section class="two-col">
            <div>
                <h2>Productos</h2>
                <table>
                    <thead><tr><th>Referencia</th><th>Descripcion</th><th>Cantidad</th></tr></thead>
                    <tbody>${productRows}</tbody>
                </table>
            </div>
            <div>
                <h2>Repuestos</h2>
                <table>
                    <thead><tr><th>Referencia</th><th>Descripcion</th><th>Cantidad</th></tr></thead>
                    <tbody>${sparePartRows}</tbody>
                </table>
            </div>
        </section>

        ${(() => {
            const signedVisits = visits.filter(v => v.firma_base64);
            return signedVisits.length > 0 ? `
                <section>
                    <h2>Firma del cliente</h2>
                    <div style="display: flex; gap: 24px; flex-wrap: wrap; margin-top: 16px;">
                        ${signedVisits.map((v) => `
                            <div style="border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; background: #f8fafc; min-width: 250px; text-align: center;">
                                <img src="${v.firma_base64.startsWith('data:image') ? escapeHtml(v.firma_base64) : `data:image/png;base64,${escapeHtml(v.firma_base64)}`}" alt="Firma" style="max-height: 120px; max-width: 100%; object-fit: contain; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px;" />
                                <div style="font-size: 13px; font-weight: 600; color: #0f172a; margin-bottom: 4px;">${escapeHtml(v.nombre_persona_recibe || '---')}</div>
                                <div style="font-size: 11px; color: #64748b; text-transform: uppercase;">C.C: ${escapeHtml(v.cedula_persona_recibe || '---')}</div>
                            </div>
                        `).join('')}
                    </div>
                </section>
            ` : '';
        })()}

        <div class="footer" style="display: flex; justify-content: space-between; align-items: center; border-top: 4px solid #3b82f6; padding: 24px 40px; color: #64748b; font-size: 11px; line-height: 1.5; background: #ffffff; text-align: left;">
            <div style="display: flex; align-items: center; gap: 12px;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                <div>
                    <div style="color: #0f172a;">(604) 444 17 71</div>
                    <div>servicioalcliente@firplak.com</div>
                </div>
            </div>
            <div style="display: flex; align-items: center; gap: 12px;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1e293b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                <div>
                    <div style="color: #0f172a;">Autopista Sur Calle 29 # 41-15</div>
                    <div>Itagüí, Antioquia, Colombia.</div>
                </div>
            </div>
            <div style="text-align: right;">
                <div style="color: #0f172a; font-size: 14px; font-weight: 600;">www.<span style="color: #1e293b;">firplak</span>.com</div>
                <div style="margin-top: 4px; font-size: 9px; color: #94a3b8;">Generado: ${escapeHtml(generatedAtText)}</div>
            </div>
        </div>
    </div>
</body>
</html>`;
};

export default function VerServicioPage() {
    const router = useRouter();
    const params = useParams();
    const id = params.id as string;

    const [loading, setLoading] = useState(true);
    const [service, setService] = useState<any>(null);
    const [currentUser, setCurrentUser] = useState<any>(null);
    const [activeTab, setActiveTab] = useState<TabType>('informacion');

    // Modal states
    const [showProductsModal, setShowProductsModal] = useState(false);
    const [showCommentModal, setShowCommentModal] = useState(false);
    const [showEditConsumerModal, setShowEditConsumerModal] = useState(false);
    const [showEditDistribuidorModal, setShowEditDistribuidorModal] = useState(false);
    const [showEditCondebeModal, setShowEditCondebeModal] = useState(false);
    const [showEditPedidoModal, setShowEditPedidoModal] = useState(false);
    const [showCloseModal, setShowCloseModal] = useState(false);
    const [loadingInvoice, setLoadingInvoice] = useState(false);
    const [refreshComments, setRefreshComments] = useState(0);
    const [technicians, setTechnicians] = useState<any[]>([]);
    const [downloadingReport, setDownloadingReport] = useState(false);

    const fetchService = useCallback(async () => {
        if (!id) return;

        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
            router.push('/login');
            return;
        }

        // Fetch User Info
        const { data: userData } = await supabase
            .from('Usuarios')
            .select('*')
            .eq('user_id', session.user.id)
            .single();
        setCurrentUser(userData);

        const decodedId = decodeURIComponent(id as string);
        const isNumericId = !isNaN(Number(decodedId));
        let query = supabase.from('query_servicios').select('*');
        
        if (isNumericId) {
            query = query.eq('id', decodedId);
        } else {
            query = query.eq('consecutivo', decodedId);
        }

        const { data, error } = await query.single();

        if (error) {
            console.error('Error fetching service:', error);
            alert('Error al cargar el servicio');
            router.push('/servicios-abiertos');
            return;
        }

        // La vista trae la dirección principal; si el servicio tiene otra escogida, se muestra esa
        const [conDireccion] = await aplicarDireccionesAServicios([data]);
        setService(conDireccion);
        setLoading(false);
    }, [id, router]);

    useEffect(() => {
        fetchService();
        
        const fetchTechs = async () => {
            const { data } = await supabase
                .from('Usuarios')
                .select('*')
                .in('rol', [
                    'tecnico',
                    'coordinador_tecnico',
                    'asesor_tecnico',
                    'promotor_tecnico',
                    'promotor_tecnico_exhibiciones',
                    'promotor_tecnico_comercial'
                ])
                .order('display_name');
            setTechnicians(data || []);
        };
        fetchTechs();
    }, [fetchService]);

    const handleDownloadServiceReport = async () => {
        if (!service?.id || downloadingReport) return;

        setDownloadingReport(true);
        try {
            const [
                commentsRes,
                visitsViewRes,
                visitsRes,
                productsRes,
                sparePartsRes
            ] = await Promise.all([
                supabase
                    .from('query_comentarios')
                    .select('*')
                    .eq('servicio_id', service.id)
                    .order('created_at', { ascending: true }),
                supabase
                    .from('query_visita_firma')
                    .select('*')
                    .eq('servicio_id', service.id)
                    .order('created_at', { ascending: true }),
                supabase
                    .from('Visitas')
                    .select('*')
                    .eq('servicio_id', service.id)
                    .order('created_at', { ascending: true }),
                supabase
                    .from('productos_servicios')
                    .select('*, Productos(*)')
                    .eq('servicio_id', service.id),
                supabase
                    .from('Repuestos_Servicios')
                    .select('*, Repuestos(*)')
                    .eq('servicio_id', service.id)
            ]);

            const firstError = commentsRes.error || visitsViewRes.error || visitsRes.error || productsRes.error || sparePartsRes.error;
            if (firstError) throw firstError;

            const visitsById = new Map<number, any>();
            (visitsRes.data || []).forEach((visit: any) => visitsById.set(visit.id, visit));
            (visitsViewRes.data || []).forEach((visit: any) => {
                const existing = visitsById.get(visit.id) || {};
                visitsById.set(visit.id, { ...existing, ...visit });
            });

            const visits = Array.from(visitsById.values()).sort((a, b) => {
                const aDate = new Date(a.created_at || a.fecha_hora_inicio || 0).getTime();
                const bDate = new Date(b.created_at || b.fecha_hora_inicio || 0).getTime();
                return aDate - bDate;
            });

            const generatedAt = new Date();
            const html = buildServiceReportHtml({
                service,
                comments: commentsRes.data || [],
                visits,
                products: productsRes.data || [],
                spareParts: sparePartsRes.data || [],
                generatedAt,
                generatedBy: currentUser
            });

            const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const safeName = (service.consecutivo || `servicio-${service.id}`)
                .toString()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-zA-Z0-9-_]/g, '_');

            link.href = url;
            link.download = `ficha-servicio-${safeName}.html`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error: any) {
            console.error('Error downloading service report:', error);
            alert(`Error al descargar la ficha del servicio: ${error.message || 'Intente nuevamente.'}`);
        } finally {
            setDownloadingReport(false);
        }
    };

    const tabs = useMemo(() => [
        { id: 'informacion' as TabType, label: 'Información', icon: Info },
        { id: 'observaciones' as TabType, label: 'Observaciones', icon: MessageSquare },
        { id: 'agendamiento' as TabType, label: 'Agendamiento', icon: Calendar },
        { id: 'aprobaciones' as TabType, label: 'Aprobaciones', icon: CheckCircle },
        { id: 'servicios_relacionados' as TabType, label: 'Servicios relacionados', icon: LinkIcon },
        { id: 'solicitud_repuesto' as TabType, label: 'Solicitud Repuesto', icon: SettingsIcon },
    ], []);

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
                <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="flex flex-col items-center gap-4"
                >
                    <Loader2 className="w-12 h-12 text-brand animate-spin" />
                    <p className="text-slate-500 font-medium tracking-tight">Cargando detalles del servicio...</p>
                </motion.div>
            </div>
        );
    }

    if (!service) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
                <AlertCircle className="w-16 h-16 text-rose-500 mb-4" />
                <h2 className="text-2xl font-black text-slate-800 mb-2">Servicio no encontrado</h2>
                <button
                    onClick={() => router.push('/servicios-abiertos')}
                    className="text-brand hover:underline font-bold"
                >
                    Volver a servicios abiertos
                </button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50">
            {/* Header */}
            <header className="bg-white border-b border-slate-200 max-lg:sticky max-lg:top-0 max-lg:z-30">
                <div className="max-w-7xl mx-auto px-3 md:px-4 h-14 md:h-16 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 md:gap-4 min-w-0">
                        <button aria-label="Volver"
                            onClick={() => {
                                // Si se llegó navegando dentro de la app, volver atrás. Si esta página fue la
                                // que se cargó en la pestaña (pestaña nueva, enlace directo o tras el login),
                                // no hay a dónde volver dentro de la app: ir al listado.
                                const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
                                const cargaDirecta = !nav || new URL(nav.name).pathname === window.location.pathname;
                                if (!cargaDirecta && window.history.length > 1) {
                                    router.back();
                                } else {
                                    router.push(service.estado === false ? '/servicios-cerrados' : '/servicios-abiertos');
                                }
                            }}
                            className="p-2 hover:bg-slate-100 rounded-md transition-colors"
                        >
                            <ArrowLeft className="w-5 h-5 text-slate-500" />
                        </button>
                        <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden md:block leading-none mb-1">Servicios Profesionales</span>
                            <h1 className="text-base font-bold text-slate-900 leading-tight md:leading-none">Detalle<span className="hidden md:inline"> del Servicio</span></h1>
                            <span className="md:hidden block text-xs font-medium text-slate-500 truncate max-w-[9.5rem]">{service.consecutivo}</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
                        <div className="hidden md:flex flex-col items-end mr-4">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{service.consecutivo}</span>
                            <span className="text-xs font-medium text-slate-600">ID: {service.id}</span>
                        </div>
                        <div className={`
                            px-2 md:px-3 py-1.5 rounded-md text-[11px] font-bold uppercase tracking-wider flex items-center gap-2
                            ${service.estado !== false
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                : 'bg-rose-50 text-rose-700 border border-rose-100'
                            }
                        `}>
                            <div className={`w-1.5 h-1.5 rounded-full ${service.estado !== false ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                            {service.estado !== false ? 'Abierto' : 'Cerrado'}
                        </div>
                        {service.facturado && (
                            <div className="px-2 md:px-3 py-1.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-[11px] font-bold uppercase tracking-wider flex items-center gap-2">
                                <Zap className="w-3.5 h-3.5 max-md:hidden" />
                                Facturado
                            </div>
                        )}
                    </div>
                </div>

                {/* Navigation Tabs */}
                <div className="max-w-7xl mx-auto px-4">
                    <div className="flex gap-6 md:gap-8 overflow-x-auto scrollbar-hide">
                        {tabs.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`
                                        flex items-center gap-2 py-3 md:py-4 text-xs font-bold uppercase tracking-wider md:tracking-widest border-b-2 transition-all whitespace-nowrap
                                        ${isActive 
                                            ? 'border-blue-600 text-blue-600' 
                                            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}
                                    `}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </header>

            {/* Main Content Area */}
            <main className="max-w-7xl mx-auto p-3 md:p-6">
                {service.estado === false && (
                    <div className="mb-6 bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-rose-800 shadow-sm">
                        <div className="w-10 h-10 rounded-xl bg-rose-100 flex items-center justify-center shrink-0">
                            <Lock className="w-5 h-5 text-rose-600" />
                        </div>
                        <div>
                            <p className="text-xs font-black uppercase tracking-wider text-rose-900">Servicio Cerrado (Modo Solo Lectura)</p>
                            <p className="text-xs font-medium text-rose-700">Este servicio ya ha sido cerrado. Por restricción de la aplicación no se puede editar la información ni agregar más productos, visitas u observaciones.</p>
                        </div>
                    </div>
                )}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={activeTab}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -5 }}
                        transition={{ duration: 0.15 }}
                    >
                        {activeTab === 'informacion' && (
                            <InformacionTab
                                service={service}
                                onShowProducts={() => setShowProductsModal(true)}
                                onEditConsumer={() => setShowEditConsumerModal(true)}
                                onEditCondebe={() => setShowEditCondebeModal(true)}
                                onEditFactura={() => setShowEditPedidoModal(true)}
                                onEditDistribuidor={() => setShowEditDistribuidorModal(true)}
                                onCloseService={() => setShowCloseModal(true)}
                                onDownloadReport={handleDownloadServiceReport}
                                isDownloadingReport={downloadingReport}
                                currentUser={currentUser}
                            />
                        )}
                        {activeTab === 'observaciones' && (
                            <ObservacionesTab
                                service={service}
                                refreshTrigger={refreshComments}
                                onAddComment={() => setShowCommentModal(true)}
                                currentUser={currentUser}
                            />
                        )}
                        {activeTab === 'agendamiento' && (
                            <AgendamientoTab 
                                service={service} 
                                technicians={technicians}
                                currentUser={currentUser}
                                onRefresh={fetchService}
                            />
                        )}
                        {activeTab === 'aprobaciones' && (
                            <AprobacionesTab 
                                service={service} 
                                currentUser={currentUser} 
                                onRefresh={fetchService}
                            />
                        )}
                        {activeTab === 'servicios_relacionados' && <ServiciosRelacionadosTab service={service} />}
                        {activeTab === 'solicitud_repuesto' && <SolicitudRepuestoTab service={service} />}
                    </motion.div>
                </AnimatePresence>
            </main>

            {/* Modals */}
            <ProductsModal
                isOpen={showProductsModal}
                onClose={() => setShowProductsModal(false)}
                servicioId={service.id}
                isClosed={service.estado === false}
            />
            <CommentModal
                isOpen={showCommentModal}
                onClose={() => setShowCommentModal(false)}
                serviceId={service.id}
                consecutivo={service.consecutivo}
                currentUser={currentUser}
                onSuccess={() => setRefreshComments(prev => prev + 1)}
                isClosed={service.estado === false}
            />
            <ModalCrearClienteFinal
                isOpen={showEditConsumerModal && service.estado !== false}
                onClose={() => setShowEditConsumerModal(false)}
                onSuccess={() => {
                    fetchService(); // Actualizar datos después de editar
                }}
                initialData={service}
                serviceId={id}
            />
            <ModalEditCondebe
                isOpen={showEditCondebeModal && service.estado !== false}
                onClose={() => setShowEditCondebeModal(false)}
                onSuccess={() => {
                    fetchService(); // Actualizar datos después de editar
                }}
                serviceId={service.id}
                initialData={{
                    consecutivo: service.consecutivo,
                    tipo_de_servicio: service.tipo_de_servicio,
                    facturado: service.facturado
                }}
                isClosed={service.estado === false}
            />
            <ModalEditPedido
                isOpen={showEditPedidoModal && service.estado !== false}
                onClose={() => setShowEditPedidoModal(false)}
                onSuccess={() => {
                    fetchService(); // Actualizar datos después de editar
                }}
                serviceId={service.id}
                initialData={{
                    numero_de_pedido: service.numero_de_pedido
                }}
                isClosed={service.estado === false}
            />
            <ModalEditDistribuidor
                isOpen={showEditDistribuidorModal && service.estado !== false}
                onClose={() => setShowEditDistribuidorModal(false)}
                onSuccess={() => {
                    fetchService();
                }}
                initialData={service}
                isClosed={service.estado === false}
            />

            <ModalCerrarServicio
                isOpen={showCloseModal}
                onClose={() => setShowCloseModal(false)}
                onSuccess={() => {
                    fetchService(); // Refresh service data to reflect closed status
                    setRefreshComments(prev => prev + 1); // Refresh comments to show closure note
                    setShowCloseModal(false);
                }}
                service={service}
                currentUser={currentUser}
            />
        </div>
    );
}

function InformacionTab({ 
    service, 
    onShowProducts,
    onEditConsumer,
    onEditCondebe,
    onEditFactura,
    onEditDistribuidor,
    onCloseService,
    onDownloadReport,
    isDownloadingReport,
    currentUser
}: { 
    service: any, 
    onShowProducts: () => void,
    onEditConsumer: () => void,
    onEditCondebe: () => void,
    onEditFactura: () => void,
    onEditDistribuidor: () => void,
    onCloseService: () => void,
    onDownloadReport: () => void,
    isDownloadingReport: boolean,
    currentUser?: any
}) {
    const router = useRouter();
    const [showCrearRadicadoModal, setShowCrearRadicadoModal] = useState(false);
    const [initialRadicadoData, setInitialRadicadoData] = useState<any>(null);
    const [loadingRadicado, setLoadingRadicado] = useState(false);
    const [radicados, setRadicados] = useState<any[]>([]);

    const handleOpenCrearRadicado = async () => {
        setLoadingRadicado(true);
        try {
            // Fetch first comment
            const { data: comments } = await supabase
                .from('query_comentarios')
                .select('*')
                .eq('servicio_id', service.id)
                .order('created_at', { ascending: true })
                .limit(1);

            // Fetch products
            const { data: products } = await supabase
                .from('productos_servicios')
                .select('*, producto:producto_id(*)')
                .eq('servicio_id', service.id);

            // Fetch repuestos
            const { data: repuestos } = await supabase
                .from('Repuestos_Servicios')
                .select('*, repuesto:repuesto_id(*)')
                .eq('servicio_id', service.id);

            const initialComment = comments && comments.length > 0 ? comments[0].contenido : '';
            const initialAttachments = comments && comments.length > 0 && Array.isArray(comments[0].documentos) 
                ? comments[0].documentos.map((url: string) => {
                    const name = url.split('/').pop() || 'Archivo adjunto';
                    const ext = name.split('.').pop()?.toLowerCase();
                    let type = 'application/octet-stream';
                    if (ext && ['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(ext)) {
                        type = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
                    } else if (ext && ['mp4', 'webm', 'ogg'].includes(ext)) {
                        type = `video/${ext}`;
                    } else if (ext === 'pdf') {
                        type = 'application/pdf';
                    }
                    return { url, name, type };
                }) 
                : [];
                
            const initialProducts = [
                ...(products ? products.map(p => ({
                    id: p.producto?.id || p.producto_id || p.id,
                    sku: p.producto?.sku || p.producto?.referencia || p.producto?.codigo || p.codigo,
                    nombre: p.producto?.nombre || p.producto?.descripcion || p.producto?.producto || p.descripcion,
                    cantidad: p.cantidad || 1
                })) : []),
                ...(repuestos ? repuestos.map((r: any) => ({
                    id: r.repuesto?.id || r.id,
                    sku: r.repuesto?.sku || r.repuesto?.referencia || r.repuesto?.codigo || r.repuesto?.id || r.repuesto_id,
                    nombre: r.repuesto?.nombre || r.repuesto?.descripcion || r.repuesto?.repuesto || 'Repuesto',
                    cantidad: r.cantidad || 1
                })) : [])
            ];

            setInitialRadicadoData({
                ...service,
                initial_comment: initialComment,
                initial_attachments: initialAttachments,
                initial_products: initialProducts
            });
        } catch (error) {
            console.error("Error fetching radicado prep data:", error);
            setInitialRadicadoData(service);
        } finally {
            setLoadingRadicado(false);
            setShowCrearRadicadoModal(true);
        }
    };

    useEffect(() => {
        const fetchRadicados = async () => {
            try {
                const { data, error } = await supabase
                    .from('registro_solicitudes')
                    .select('id, consecutivo, estado, tipo_solicitud, created_at')
                    .ilike('servicio_creado_consecutivo', `%${service.consecutivo}%`)
                    .order('created_at', { ascending: false });

                if (error) throw error;
                setRadicados(data || []);
            } catch (error) {
                console.error('Error fetching radicados:', error);
            }
        };

        if (service?.consecutivo) {
            fetchRadicados();
        }
    }, [service?.consecutivo]);

    const isClosed = service.estado === false;

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                <div className="lg:col-span-3 space-y-6">
                    <InfoSection title="Información General">
                        <InfoField 
                            label="Consecutivo" 
                            value={service.consecutivo} 
                            icon={FileText} 
                            rightElement={
                                !isClosed && currentUser?.rol !== 'comercial' ? (
                                    <button
                                        onClick={onEditCondebe}
                                        className="p-1.5 hover:bg-slate-100 text-blue-600 rounded-md transition-colors"
                                        title="Editar"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                ) : null
                            }
                        />
                        <InfoField
                            label="Fecha Solicitud"
                            value={service.created_at ? new Date(service.created_at).toLocaleDateString('es-CO', {
                                day: '2-digit', month: 'short', year: 'numeric'
                            }) : '---'}
                            icon={Calendar}
                        />
                        <InfoField label="Asesor Comercial" value={service.asesor_nombre} icon={User} />
                        <InfoField label="Canal de Venta" value={service.canal_de_venta} icon={Briefcase} />
                        <InfoField 
                            label="Tipo de Servicio" 
                            value={service.tipo_de_servicio} 
                            icon={Shield} 
                        />
                        <InfoField 
                            label="Pedido / Factura" 
                            value={service.numero_de_pedido} 
                            icon={Zap} 
                            rightElement={
                                !isClosed && currentUser?.rol !== 'comercial' ? (
                                    <button
                                        onClick={onEditFactura}
                                        className="p-1.5 hover:bg-slate-100 text-blue-600 rounded-md transition-colors"
                                        title="Editar"
                                    >
                                        <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                ) : null
                            }
                        />
                        <InfoField label="Coordinador" value={service.coordinador_nombre} icon={UserCheck} />
                        <InfoField label="Zona de Atención" value={service.consumidor_zona || service.ubicacion_zona || 'Sin asignar'} icon={MapPin} />
                        {service.estado === false && (
                            <InfoField label="Cerrado Por" value={service.nombre_cerrado_por || 'Sistema'} icon={UserCheck} />
                        )}
                    </InfoSection>

                    {/* Canal Data Section */}
                    <InfoSection 
                        title="Datos del Canal / Distribuidor"
                        rightElement={
                            !isClosed && (currentUser?.rol?.toLowerCase() === 'mac' || currentUser?.rol === 'desarrollador') ? (
                                <button
                                    onClick={onEditDistribuidor}
                                    className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5"
                                >
                                    <Pencil className="w-3 h-3" />
                                    Editar Información
                                </button>
                            ) : undefined
                        }
                    >
                        <InfoField label="Cliente" value={service.cliente_nombre || '---'} />
                        <InfoField label="NIT Cliente" value={service.cliente_nit || '---'} />
                        <InfoField label="Obra / Ubicación" value={service.ubicacion_nombre} />
                        <InfoField label="NIT Obra" value={service.ubicacion_nit} />
                        <InfoField label="Departamento" value={service.ubicacion_departamento} />
                        <InfoField label="Ciudad" value={service.ubicacion_ciudad} />
                        <InfoField label="Dirección" value={service.ubicacion_direccion} fullWidth />
                        <InfoField label="Contacto" value={service.ubicacion_contacto} />
                        <InfoField label="Teléfono" value={service.ubicacion_telefono} icon={Phone} />
                    </InfoSection>

                    {/* Consumer Data Section */}
                    {service.consumidor_contacto && (
                        <InfoSection 
                            title="Datos del Cliente Final" 
                            rightElement={
                                !isClosed ? (
                                    <button
                                        onClick={onEditConsumer}
                                        className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1.5"
                                    >
                                        <Pencil className="w-3 h-3" />
                                        Editar Información
                                    </button>
                                ) : undefined
                            }
                        >
                            <InfoField label="Nombre" value={service.consumidor_contacto} icon={User} />
                            <InfoField label="Cédula" value={service.consumidor_cedula} />
                            <InfoField label="Teléfono" value={service.consumidor_telefono} icon={Phone} />
                            <InfoField label="Correo Electrónico" value={service.consumidor_correo} icon={Mail} />
                            <InfoField label="Departamento" value={service.consumidor_departamento} />
                            <InfoField label="Ciudad" value={service.consumidor_ciudad} />
                            <InfoField label={service.direccion_cliente_alias ? `Dirección (${service.direccion_cliente_alias})` : 'Dirección'} value={service.consumidor_direccion} fullWidth />
                            <InfoField label="Descripción de la direccion" value={service.consumidor_descripcion_direccion} fullWidth />
                        </InfoSection>
                    )}
                </div>

                <div className="space-y-6">
                    <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm">
                        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2">Acciones Rápidas</h4>
                        <button
                            onClick={onShowProducts}
                            className="w-full h-12 flex items-center justify-center gap-3 bg-slate-900 text-white rounded-md text-sm font-semibold hover:bg-slate-800 transition-colors mb-3"
                        >
                            <Package className="w-4 h-4" />
                            Ver Productos
                        </button>

                        <button
                            onClick={onDownloadReport}
                            disabled={isDownloadingReport}
                            className="w-full h-12 flex items-center justify-center gap-3 bg-blue-600 text-white rounded-md text-sm font-semibold hover:bg-blue-700 transition-colors mb-3 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                            {isDownloadingReport ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4" />
                            )}
                            {isDownloadingReport ? 'Generando ficha...' : 'Descargar Ficha de Servicios'}
                        </button>

                        {service.estado === false && (
                            <button
                                onClick={() => router.push(`/solicitar-servicio?parent_id=${service.id}`)}
                                className="w-full h-12 flex items-center justify-center gap-3 bg-emerald-600 text-white rounded-md text-sm font-semibold hover:bg-emerald-700 transition-colors"
                            >
                                <LinkIcon className="w-4 h-4" />
                                Crear servicio enlazado
                            </button>
                        )}

                        <button
                            onClick={handleOpenCrearRadicado}
                            disabled={loadingRadicado}
                            className="w-full h-12 flex items-center justify-center gap-3 bg-amber-500 text-white rounded-md text-sm font-semibold hover:bg-amber-600 transition-colors mt-3 disabled:opacity-50"
                        >
                            <FileText className="w-4 h-4" />
                            Crear Radicado Enlazado
                        </button>

                        {service.estado === true && (
                            <button
                                onClick={onCloseService}
                                className="w-full h-12 flex items-center justify-center gap-3 bg-rose-600 text-white rounded-md text-sm font-semibold hover:bg-rose-700 transition-colors mt-3"
                            >
                                <CheckCircle2 className="w-4 h-4" />
                                Cerrar Servicio
                            </button>
                        )}
                    </div>

                    {/* Radicados Enlazados */}
                    {radicados.length > 0 && (
                        <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm mt-6">
                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-4 border-b border-slate-100 pb-2 flex items-center justify-between">
                                <span>Radicados Enlazados</span>
                                <span className="bg-amber-100 text-amber-700 py-0.5 px-2 rounded-full text-[10px]">{radicados.length}</span>
                            </h4>
                            <div className="space-y-3">
                                {radicados.map(rad => (
                                    <a
                                        key={rad.id}
                                        href={`/ver-registro/${rad.id}`} 
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="block p-4 border border-slate-200 hover:border-amber-400 hover:shadow-md rounded-xl transition-all group bg-slate-50 hover:bg-white"
                                    >
                                        <div className="flex justify-between items-start mb-2">
                                            <span className="text-sm font-black text-slate-800 group-hover:text-amber-600 transition-colors flex items-center gap-1.5">
                                                <FileText className="w-4 h-4 text-amber-500" />
                                                {rad.consecutivo}
                                            </span>
                                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                                rad.estado === 'Cerrado' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                            }`}>
                                                {rad.estado || 'Abierto'}
                                            </span>
                                        </div>
                                        <div className="text-xs text-slate-500 mb-1">{rad.tipo_solicitud || 'Sin tipo'}</div>
                                        <div className="text-[10px] text-slate-400 flex items-center justify-between">
                                            <span>{new Date(rad.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                                            <span className="text-amber-600 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 font-bold">Ver Radicado <LinkIcon className="w-3 h-3"/></span>
                                        </div>
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}


                </div>
            </div>

            {/* Modal Crear Radicado */}
            {showCrearRadicadoModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-[90vw] h-[90vh] overflow-hidden flex flex-col relative">
                        <ModalCrearRegistro
                            onClose={() => setShowCrearRadicadoModal(false)}
                            onSuccess={() => {
                                setShowCrearRadicadoModal(false);
                                // Fetch radicados again manually or force a re-render
                                const fetchRadicados = async () => {
                                    try {
                                        const { data, error } = await supabase
                                            .from('registro_solicitudes')
                                            .select('id, consecutivo, estado, tipo_solicitud, created_at')
                                            .ilike('servicio_creado_consecutivo', `%${service.consecutivo}%`)
                                            .order('created_at', { ascending: false });
                                        if (!error && data) setRadicados(data);
                                    } catch (e) { }
                                };
                                fetchRadicados();
                                alert(`Radicado creado y enlazado al servicio ${service.consecutivo} exitosamente`);
                            }}
                            servicioPreEnlazado={service.consecutivo}
                            initialData={initialRadicadoData || service}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}

function ObservacionesTab({ service, refreshTrigger, onAddComment, currentUser }: { service: any, refreshTrigger: number, onAddComment: () => void, currentUser: any }) {
    const [comentarios, setComentarios] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editContent, setEditContent] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const fetchComentarios = useCallback(async () => {
        const { data, error } = await supabase
            .from('query_comentarios')
            .select('*')
            .eq('servicio_id', service.id)
            .order('id', { ascending: false });

        if (error) {
            console.error('Error fetching comentarios:', error);
        } else {
            setComentarios(data || []);
        }
        setLoading(false);
    }, [service.id]);

    useEffect(() => {
        fetchComentarios();
    }, [fetchComentarios, refreshTrigger]);

    const [showLightbox, setShowLightbox] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);
    const [editAttachments, setEditAttachments] = useState<string[]>([]);
    const [newAttachments, setNewAttachments] = useState<File[]>([]);
    const editFileInputRef = useRef<HTMLInputElement>(null);

    const isFileHidden = useCallback((url: string) => {
        if (!service?.soportes_pago || !Array.isArray(service.soportes_pago)) return false;
        const isTechnician = currentUser?.rol === 'tecnico' || currentUser?.rol === 'tecnico_externo';
        if (!isTechnician) return false;
        return service.soportes_pago.includes(url);
    }, [service?.soportes_pago, currentUser?.rol]);

    const allMedia = useMemo(() => {
        const media: string[] = [];
        comentarios.forEach(c => {
            (c.documentos || []).forEach((doc: string) => {
                if (isFileHidden(doc)) return;
                if (/\.(jpg|jpeg|png|webp|gif|svg|mp4|webm|ogg|mov)$/i.test(doc)) {
                    media.push(doc);
                }
            });
        });
        return media;
    }, [comentarios, isFileHidden]);

    const handleOpenLightbox = (url: string) => {
        const index = allMedia.indexOf(url);
        if (index !== -1) {
            setLightboxIndex(index);
            setShowLightbox(true);
        }
    };

    const handleNext = useCallback(() => {
        setLightboxIndex((prev) => (prev + 1) % allMedia.length);
    }, [allMedia.length]);

    const handlePrev = useCallback(() => {
        setLightboxIndex((prev) => (prev - 1 + allMedia.length) % allMedia.length);
    }, [allMedia.length]);

    useEffect(() => {
        if (!showLightbox) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowRight') handleNext();
            if (e.key === 'ArrowLeft') handlePrev();
            if (e.key === 'Escape') setShowLightbox(false);
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showLightbox, handleNext, handlePrev]);

    const handleStartEdit = (comentario: any) => {
        if (service.estado === false) return;
        setEditingId(comentario.id);
        setEditContent(comentario.contenido);
        setEditAttachments(comentario.documentos || []);
        setNewAttachments([]);
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setEditContent('');
        setEditAttachments([]);
        setNewAttachments([]);
    };

    const handleRemoveExistingAttachment = (url: string) => {
        setEditAttachments(prev => prev.filter(item => item !== url));
    };

    const handleFileChangeEditing = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            setNewAttachments(prev => [...prev, ...Array.from(e.target.files!)]);
        }
    };

    const handleUpdateComment = async (id: number) => {
        if (service.estado === false) return;
        if (!editContent.trim() && editAttachments.length === 0 && newAttachments.length === 0) return;
        setIsSaving(true);
        try {
            // 1. Upload new files if any
            let finalUrls = [...editAttachments];
            
            if (newAttachments.length > 0) {
                const uploadPromises = newAttachments.map(async (original) => {
                    const file = await optimizarImagen(original);
                    const fileExt = file.name.split('.').pop();
                    const fileName = `${crypto.randomUUID()}.${fileExt}`;
                    
                    const sanitizePath = (path: string) => {
                        return path
                            .normalize("NFD")
                            .replace(/[\u0300-\u036f]/g, "")
                            .replace(/ñ/g, "n")
                            .replace(/Ñ/g, "N")
                            .replace(/[^a-zA-Z0-9\/\-_.]/g, "_");
                    };

                    const folderPath = sanitizePath(service.consecutivo || service.id.toString());
                    const filePath = `${folderPath}/documentos/${fileName}`;

                    const { error: uploadError } = await supabase.storage
                        .from('servicios')
                        .upload(filePath, file);

                    if (uploadError) throw uploadError;

                    const { data: { publicUrl } } = supabase.storage
                        .from('servicios')
                        .getPublicUrl(filePath);

                    return publicUrl;
                });

                const uploadedUrls = await Promise.all(uploadPromises);
                finalUrls = [...finalUrls, ...uploadedUrls];
            }

            // 2. Update Database
            const { error } = await supabase
                .from('Comentarios')
                .update({ 
                    contenido: editContent,
                    documentos: finalUrls
                })
                .eq('id', id);

            if (error) throw error;
            
            handleCancelEdit();
            fetchComentarios();
        } catch (error) {
            console.error('Error updating comment:', error);
            alert('Error al actualizar el comentario');
        } finally {
            setIsSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 text-brand animate-spin" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-brand" />
                    Observaciones
                    <span className="ml-2 text-sm font-medium text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">
                        {comentarios.length}
                    </span>
                </h3>
                {service.estado !== false ? (
                    <button 
                        onClick={onAddComment}
                        className="bg-brand text-white px-5 py-2.5 rounded-2xl text-sm font-bold shadow-lg shadow-brand/20 hover:scale-[1.02] active:scale-[0.98] transition-all"
                    >
                        Añadir observación
                    </button>
                ) : (
                    <div className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-500 rounded-2xl text-xs font-bold">
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                        Observaciones bloqueadas (Cerrado)
                    </div>
                )}
            </div>

            {comentarios.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center">
                    <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <MessageSquare className="w-8 h-8 text-slate-200" />
                    </div>
                    <p className="text-slate-500 font-medium tracking-tight">No hay observaciones registradas para este servicio.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {comentarios.map((comentario, index) => {
                        const isAuthor = comentario.usuario_id === currentUser?.id;
                        const isServiceOpen = service.estado !== false;
                        const canEdit = isAuthor && isServiceOpen;
                        const isEditing = editingId === comentario.id;

                        return (
                            <motion.div
                                key={comentario.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.05 }}
                                className="bg-white rounded-3xl border border-slate-100 p-6 premium-shadow"
                            >
                                <div className="flex items-start gap-4 mb-4">
                                    {comentario.url_foto ? (
                                        <img src={comentario.url_foto} alt="" className="w-12 h-12 rounded-2xl object-cover ring-2 ring-slate-50" />
                                    ) : (
                                        <div className="w-12 h-12 rounded-2xl bg-brand/10 flex items-center justify-center">
                                            <User className="w-6 h-6 text-brand" />
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <div>
                                                <p className="font-bold text-slate-800 tracking-tight">{comentario.display_name}</p>
                                                <p className="text-[11px] font-bold text-brand uppercase tracking-widest">{comentario.rol}</p>
                                            </div>
                                            <div className="flex items-start gap-4">
                                                {canEdit && !isEditing && (
                                                    <button 
                                                        onClick={() => handleStartEdit(comentario)}
                                                        className="text-[10px] font-bold text-blue-600 uppercase hover:underline"
                                                    >
                                                        Editar
                                                    </button>
                                                )}
                                                <div className="text-right">
                                                    <p className="text-xs font-semibold text-slate-400">
                                                        {new Date(comentario.created_at).toLocaleDateString('es-ES', {
                                                            day: '2-digit', month: 'short'
                                                        })}
                                                    </p>
                                                    <p className="text-[11px] font-medium text-slate-300">
                                                        {new Date(comentario.created_at).toLocaleTimeString('es-ES', {
                                                            hour: '2-digit', minute: '2-digit'
                                                        })}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="pl-0 md:pl-16">
                                    {isEditing ? (
                                        <div className="space-y-4">
                                            <textarea
                                                value={editContent}
                                                onChange={(e) => setEditContent(e.target.value)}
                                                className="w-full min-h-[120px] p-6 bg-slate-50 border border-slate-200 rounded-[2rem] text-sm focus:outline-none focus:ring-4 focus:ring-brand/5 focus:border-brand/20 transition-all font-medium text-slate-700 resize-none"
                                                placeholder="Edita tu observación..."
                                                autoFocus
                                            />

                                            {/* Gestión de Adjuntos en Edición */}
                                            <div className="space-y-3">
                                                <div className="flex items-center justify-between px-2">
                                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Gestionar adjuntos</span>
                                                    <button 
                                                        onClick={() => editFileInputRef.current?.click()}
                                                        className="flex items-center gap-1.5 text-xs font-bold text-brand hover:underline"
                                                    >
                                                        <Paperclip className="w-3.5 h-3.5" />
                                                        Añadir
                                                    </button>
                                                </div>

                                                <input 
                                                    type="file" 
                                                    multiple 
                                                    hidden 
                                                    ref={editFileInputRef}
                                                    onChange={handleFileChangeEditing}
                                                    accept="image/*,.pdf"
                                                />

                                                <BotonCamara onChange={handleFileChangeEditing} className="w-full" />

                                                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                                    {/* Existentes */}
                                                    {editAttachments.map((url, idx) => (
                                                        <div key={`exist-${idx}`} className="relative group aspect-square rounded-2xl overflow-hidden border border-slate-100 bg-slate-50">
                                                            {/\.(jpg|jpeg|png|webp|gif|svg)$/i.test(url) ? (
                                                                <img src={url} className="w-full h-full object-cover" alt="" />
                                                            ) : (
                                                                <div className="w-full h-full flex items-center justify-center">
                                                                    <Package className="w-6 h-6 text-slate-200" />
                                                                </div>
                                                            )}
                                                            <button 
                                                                onClick={() => handleRemoveExistingAttachment(url)}
                                                                className="absolute top-1 right-1 p-1.5 bg-rose-500 text-white rounded-lg shadow-lg opacity-0 visible-tactil group-hover:opacity-100 transition-opacity"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </button>
                                                            <div className="absolute bottom-0 left-0 right-0 p-1 bg-black/40 backdrop-blur-sm">
                                                                <p className="text-[8px] text-white font-bold text-center uppercase tracking-tighter">Existente</p>
                                                            </div>
                                                        </div>
                                                    ))}

                                                    {/* Nuevos */}
                                                    {newAttachments.map((file, idx) => (
                                                        <div key={`new-${idx}`} className="relative group aspect-square rounded-2xl overflow-hidden border-2 border-dashed border-brand/20 bg-brand/5 flex flex-col items-center justify-center p-2 text-center">
                                                            {file.type.startsWith('image/') ? (
                                                                <Zap className="w-5 h-5 text-brand/30" />
                                                            ) : (
                                                                <Package className="w-5 h-5 text-brand/30" />
                                                            )}
                                                            <p className="text-[8px] font-bold text-brand/60 truncate w-full mt-1">{file.name}</p>
                                                            <button 
                                                                onClick={() => setNewAttachments(prev => prev.filter((_, i) => i !== idx))}
                                                                className="absolute top-1 right-1 p-1.5 bg-rose-500 text-white rounded-lg shadow-lg"
                                                            >
                                                                <Trash2 className="w-3 h-3" />
                                                            </button>
                                                            <div className="absolute bottom-0 left-0 right-0 p-1 bg-brand">
                                                                <p className="text-[8px] text-white font-bold text-center uppercase tracking-tighter">Nuevo</p>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                                <button
                                                    onClick={handleCancelEdit}
                                                    className="px-6 py-3 text-xs font-black text-slate-400 uppercase tracking-widest hover:text-slate-600 transition-all"
                                                >
                                                    Cancelar
                                                </button>
                                                <button
                                                    onClick={() => handleUpdateComment(comentario.id)}
                                                    disabled={isSaving || (!editContent.trim() && editAttachments.length === 0 && newAttachments.length === 0)}
                                                    className="px-8 py-3 text-xs font-black text-white bg-brand rounded-2xl shadow-xl shadow-brand/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                                                >
                                                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar Cambios'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <>
                                            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">{comentario.contenido}</p>

                                            {comentario.tipo && (
                                                <div className="mt-4">
                                                    <span className="inline-flex items-center px-3 py-1 rounded-xl text-[10px] font-bold uppercase tracking-wider bg-slate-50 text-slate-500 border border-slate-100">
                                                        {comentario.tipo}
                                                    </span>
                                                </div>
                                            )}

                                            {comentario.documentos?.length > 0 && (
                                                <div className="mt-4 flex flex-wrap gap-4">
                                                    {comentario.documentos.filter((doc: string) => !isFileHidden(doc)).map((doc: string, idx: number) => {
                                                        const isImage = /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(doc);
                                                        const isVideo = /\.(mp4|webm|ogg|mov)$/i.test(doc);
                                                        
                                                        if (isImage || isVideo) {
                                                            return (
                                                                <button 
                                                                    key={idx} 
                                                                    onClick={() => handleOpenLightbox(doc)}
                                                                    className="relative group block"
                                                                >
                                                                    <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-slate-100 shadow-sm group-hover:border-brand/40 group-hover:shadow-md transition-all">
                                                                        {isImage ? (
                                                                            <img 
                                                                                src={doc} 
                                                                                alt={`Adjunto ${idx + 1}`}
                                                                                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                                                                            />
                                                                        ) : (
                                                                            <div className="w-full h-full bg-slate-900 flex items-center justify-center">
                                                                                <video 
                                                                                    src={doc} 
                                                                                    className="w-full h-full object-cover opacity-60"
                                                                                />
                                                                                <div className="absolute inset-0 flex items-center justify-center">
                                                                                    <div className="w-8 h-8 bg-white/20 backdrop-blur-md rounded-full flex items-center justify-center border border-white/30">
                                                                                        <Play className="w-4 h-4 text-white fill-white" />
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                        <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                                            <Zap className="w-4 h-4 text-white drop-shadow-md" />
                                                                        </div>
                                                                    </div>
                                                                    <span className={`absolute -top-2 -right-2 px-2 py-0.5 text-[8px] font-black text-white rounded-lg shadow-lg border-2 border-white ${isImage ? 'bg-brand' : 'bg-slate-800'}`}>
                                                                        {isImage ? 'IMG' : 'VIDEO'}
                                                                    </span>
                                                                </button>
                                                            );
                                                        }

                                                        return (
                                                            <a 
                                                                key={idx} 
                                                                href={doc} 
                                                                target="_blank" 
                                                                rel="noreferrer"
                                                                className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:bg-brand/5 hover:text-brand border border-slate-100 transition-all shadow-sm"
                                                            >
                                                                <Package className="w-4 h-4" />
                                                                DOC {idx + 1}
                                                                <ExternalLink className="w-3 h-3 opacity-40" />
                                                            </a>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {/* Lightbox UI */}
            <AnimatePresence>
                {showLightbox && (
                    <motion.div 
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 md:p-12"
                    >
                        <button 
                            onClick={() => setShowLightbox(false)}
                            className="absolute top-8 right-8 p-4 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all z-[210]"
                        >
                            <XCircle className="w-8 h-8" />
                        </button>

                        <div className="relative w-full h-full flex items-center justify-center">
                            {allMedia.length > 1 && (
                                <>
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                                        className="absolute left-0 md:-left-12 p-6 text-white/40 hover:text-white transition-all z-20"
                                    >
                                        <ChevronLeft className="w-12 h-12" />
                                    </button>
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); handleNext(); }}
                                        className="absolute right-0 md:-right-12 p-6 text-white/40 hover:text-white transition-all z-20"
                                    >
                                        <ChevronRight className="w-12 h-12" />
                                    </button>
                                </>
                            )}

                            {allMedia[lightboxIndex] && /\.(mp4|webm|ogg|mov)$/i.test(allMedia[lightboxIndex]) ? (
                                <video 
                                    key={lightboxIndex}
                                    src={allMedia[lightboxIndex]}
                                    controls
                                    autoPlay
                                    className="max-w-full max-h-[80vh] rounded-2xl shadow-2xl"
                                />
                            ) : (
                                <motion.img 
                                    key={lightboxIndex}
                                    initial={{ opacity: 0, scale: 0.9, y: 20 }}
                                    animate={{ opacity: 1, scale: 1, y: 0 }}
                                    src={allMedia[lightboxIndex]} 
                                    className="max-w-full max-h-full object-contain rounded-2xl shadow-2xl"
                                />
                            )}
                        </div>

                        <div className="mt-8 text-center space-y-2">
                            <p className="text-white font-black uppercase tracking-[0.3em] text-xs">Visualizando evidencia</p>
                            <p className="text-white/40 font-bold text-[10px] uppercase tracking-widest">
                                Archivo {lightboxIndex + 1} de {allMedia.length} • Use las flechas del teclado
                            </p>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function AgendamientoTab({ service, technicians, currentUser, onRefresh }: { service: any, technicians: any[], currentUser: any, onRefresh: () => void }) {
    const isClosed = service.estado === false;
    const [aplicaTecnico, setAplicaTecnico] = useState(service.aplica_tecnico ?? true);
    const [selectedTechId, setSelectedTechId] = useState<string>('');
    const [fechaInicio, setFechaInicio] = useState<string>('');
    const [fechaFin, setFechaFin] = useState<string>('');
    const [isSaving, setIsSaving] = useState(false);
    const [loadingVisit, setLoadingVisit] = useState(true);
    const [hasSavedVisit, setHasSavedVisit] = useState(false);
    const [isCancelling, setIsCancelling] = useState(false);
    const [cancelReason, setCancelReason] = useState('');

    const [isDurationModalOpen, setIsDurationModalOpen] = useState(false);
    const [tempStartTime, setTempStartTime] = useState<Date | null>(null);

    const [currentVisitId, setCurrentVisitId] = useState<number | null>(null);
    const [historialVisitas, setHistorialVisitas] = useState<any[]>([]);
    const [selectedSignature, setSelectedSignature] = useState<{
        src: string;
        nombre: string;
        cedula: string;
    } | null>(null);

    // Estados para el calendario de disponibilidad
    const [selectedWeekStart, setSelectedWeekStart] = useState<Date>(() => {
        const now = new Date();
        return startOfWeek(now, { weekStartsOn: 1 });
    });
    const [techVisitas, setTechVisitas] = useState<Visita[]>([]);
    const [loadingAvailability, setLoadingAvailability] = useState(false);

    const getSignatureSrc = (signature: string) =>
        signature.startsWith('data:image') ? signature : `data:image/png;base64,${signature}`;

    const fetchHistorialVisitas = useCallback(async () => {
        try {
            const { data, error } = await supabase
                .from('query_visita_firma')
                .select('*')
                .eq('servicio_id', service.id)
                .eq('estado', false)
                .order('created_at', { ascending: false });
            
            if (error) throw error;
            setHistorialVisitas(data || []);
        } catch (error) {
            console.error('Error fetching visit history:', error);
        }
    }, [service.id]);

    useEffect(() => {
        const fetchCurrentVisit = async () => {
            const { data } = await supabase
                .from('Visitas')
                .select('*')
                .eq('servicio_id', service.id)
                .eq('estado', true)
                .limit(1)
                .maybeSingle();
            
            if (data) {
                setSelectedTechId(data.tecnico_id);
                setHasSavedVisit(true);
                setCurrentVisitId(data.id);
                if (data.fecha_hora_inicio) {
                    setFechaInicio(formatToLocalInput(data.fecha_hora_inicio));
                }
                if (data.fecha_hora_fin) {
                    setFechaFin(formatToLocalInput(data.fecha_hora_fin));
                }
            } else {
                setCurrentVisitId(null);
            }
            setLoadingVisit(false);
        };
        fetchCurrentVisit();
        fetchHistorialVisitas();
    }, [service.id, fetchHistorialVisitas]);

    useEffect(() => {
        if (!selectedTechId) {
            setTechVisitas([]);
            return;
        }

        const fetchAvailability = async () => {
            setLoadingAvailability(true);
            try {
                const startRange = subDays(selectedWeekStart, 7);
                const endRange = addDays(selectedWeekStart, 14);

                const { data, error } = await supabase
                    .from('Visitas')
                    .select('*')
                    .eq('tecnico_id', selectedTechId)
                    .eq('estado', true)
                    .gte('fecha_hora_inicio', startRange.toISOString())
                    .lte('fecha_hora_inicio', endRange.toISOString());
                
                if (error) throw error;
                setTechVisitas(data || []);
            } catch (error) {
                console.error('Error fetching technician availability:', error);
            } finally {
                setLoadingAvailability(false);
            }
        };

        fetchAvailability();
    }, [selectedTechId, selectedWeekStart]);

    const timeSlots = useMemo(() => {
        const slots = [];
        for (let h = 5; h <= 18; h++) {
            slots.push(`${h.toString().padStart(2, '0')}:00`);
            slots.push(`${h.toString().padStart(2, '0')}:30`);
        }
        return slots;
    }, []);

    const weekDays = useMemo(() => {
        const monday = startOfWeek(selectedWeekStart, { weekStartsOn: 1 });
        return getNextDays(monday, 7);
    }, [selectedWeekStart]);

    const displayedDays = useMemo(() => {
        return getNextDays(selectedWeekStart, 4);
    }, [selectedWeekStart]);

    const getSlotVisitas = (day: Date, timeStr: string): Visita[] => {
        const [h, m] = timeStr.split(':').map(Number);
        const slotStart = new Date(day);
        slotStart.setHours(h, m, 0, 0);
        const slotEnd = new Date(slotStart.getTime() + 30 * 60000);

        const dayVisitas = filterVisitasByDate(techVisitas, day);
        return dayVisitas.filter(v => {
            if (!v.fecha_hora_inicio || !v.fecha_hora_fin) return false;
            const vStart = parseLocalTimestamp(v.fecha_hora_inicio);
            const vEnd = parseLocalTimestamp(v.fecha_hora_fin);
            if (!vStart || !vEnd) return false;
            return (slotStart < vEnd && slotEnd > vStart);
        });
    };

    const isSlotOccupied = (day: Date, timeStr: string) => getSlotVisitas(day, timeStr).length > 0;

    // Detalle del servicio que bloquea un horario ocupado
    const [bloqueoInfo, setBloqueoInfo] = useState<{
        slotLabel: string;
        visitas: Visita[];
        servicios: Record<number, any>;
        loading: boolean;
    } | null>(null);

    const handleOccupiedSlotClick = async (day: Date, timeStr: string) => {
        const visitas = getSlotVisitas(day, timeStr);
        if (visitas.length === 0) return;
        const slotLabel = `${format(day, "EEEE d 'de' MMMM", { locale: es })} · ${timeStr}`;
        setBloqueoInfo({ slotLabel, visitas, servicios: {}, loading: true });

        const servicioIds: number[] = Array.from(
            new Set(visitas.map(v => v.servicio_id).filter((sid): sid is number => sid != null))
        );
        const servicios: Record<number, any> = {};
        if (servicioIds.length > 0) {
            const { data, error } = await supabase
                .from('query_servicios')
                .select('id, consecutivo, tipo_de_servicio, cliente_nombre, consumidor_contacto, consumidor_ciudad, estado')
                .in('id', servicioIds);
            if (error) console.error('Error fetching blocking services:', error);
            (data || []).forEach((s: any) => { servicios[s.id] = s; });
        }
        setBloqueoInfo(prev => prev && prev.slotLabel === slotLabel ? { ...prev, servicios, loading: false } : prev);
    };

    const handleSelectSlot = (day: Date, timeStr: string) => {
        if (isClosed) return;
        const [h, m] = timeStr.split(':').map(Number);
        const clickedTime = new Date(day);
        clickedTime.setHours(h, m, 0, 0);

        // Si ya hay selección y el click cae dentro del rango -> limpiar
        if (fechaInicio && fechaFin) {
            const startDate = new Date(fechaInicio);
            const endDate = new Date(fechaFin);
            if (clickedTime >= startDate && clickedTime < endDate) {
                setFechaInicio('');
                setFechaFin('');
                return;
            }
        }

        // Abrir modal de duración
        setTempStartTime(clickedTime);
        setIsDurationModalOpen(true);
    };

    const handleDurationSelect = (durationMinutes: number) => {
        if (!tempStartTime) return;
        
        const formatForInput = (date: Date) => {
            const yyyy = date.getFullYear();
            const MM = String(date.getMonth() + 1).padStart(2, '0');
            const dd = String(date.getDate()).padStart(2, '0');
            const hh = String(date.getHours()).padStart(2, '0');
            const mm = String(date.getMinutes()).padStart(2, '0');
            return `${yyyy}-${MM}-${dd}T${hh}:${mm}`;
        };

        const endTime = new Date(tempStartTime.getTime() + durationMinutes * 60000);
        
        setFechaInicio(formatForInput(tempStartTime));
        setFechaFin(formatForInput(endTime));
        setIsDurationModalOpen(false);
        setTempStartTime(null);
    };

    const handleSave = async (withoutSchedule: boolean = false) => {
        if (isClosed) {
            alert('No se puede modificar el agendamiento de un servicio cerrado.');
            return;
        }
        if (aplicaTecnico && !selectedTechId) {
            alert('Por favor seleccione un técnico.');
            return;
        }

        if (withoutSchedule) {
            const confirmed = window.confirm('¿Está seguro de que desea agendar este servicio con el técnico seleccionado sin definir fecha ni horario?');
            if (!confirmed) return;
        }

        setIsSaving(true);
        try {
            // ─── 1. Resolver coordinador a partir de la zona del técnico ───
            let finalCoordinadorId = service.coordinador_id;
            
            if (aplicaTecnico && selectedTechId) {
                const { data: techZone } = await supabase
                    .from('Zonas_tecnicos')
                    .select(`zona:Zonas ( coordinador_id )`)
                    .eq('tecnico_id', selectedTechId)
                    .limit(1)
                    .maybeSingle();
                
                const coordId = (techZone as any)?.zona?.coordinador_id;
                if (coordId) finalCoordinadorId = coordId;
            }

            // ─── 2. Actualizar el servicio ───
            const { error: servError } = await supabase
                .from('Servicios')
                .update({ 
                    aplica_tecnico: aplicaTecnico,
                    coordinador_id: finalCoordinadorId
                })
                .eq('id', service.id);
            
            if (servError) throw new Error(`Error actualizando servicio: ${servError.message}`);

            // ─── 3. Guardar la Visita ───
            if (aplicaTecnico && selectedTechId) {
                // Convertir fechas locales (yyyy-MM-ddTHH:mm) a formato de base de datos local
                const toLocalForDB = (localStr: string): string | null => {
                    return formatFromLocalInput(localStr);
                };

                const fechaInicioDB = withoutSchedule ? null : toLocalForDB(fechaInicio);
                const fechaFinDB = withoutSchedule ? null : toLocalForDB(fechaFin);

                const visitData = {
                    tecnico_id: selectedTechId,
                    fecha_hora_inicio: fechaInicioDB,
                    fecha_hora_fin: fechaFinDB,
                    servicio_id: service.id,
                    // Sin fecha, el nombre debe ser 'Preagendado' para que
                    // la app de técnicos (FlutterFlow) no cargue esta visita en Mi agenda.
                    nombre: fechaInicioDB
                        ? (service.consecutivo || `Servicio-${service.id}`)
                        : 'Preagendado',
                    estado: true,
                    recurrente: false,
                    reagendado: false,
                    personal: false,
                    modified_by: currentUser?.id
                };

                console.log('[AgendamientoTab] Guardando visita:', visitData);

                // Buscar si ya existe una visita activa para este servicio
                const { data: existingVisit, error: fetchError } = await supabase
                    .from('Visitas')
                    .select('id')
                    .eq('servicio_id', service.id)
                    .eq('estado', true)
                    .limit(1);

                if (fetchError) throw new Error(`Error buscando visita existente: ${fetchError.message}`);

                if (existingVisit && existingVisit.length > 0) {
                    // ── UPDATE ──
                    const { error: updateError } = await supabase
                        .from('Visitas')
                        .update(visitData)
                        .eq('id', existingVisit[0].id);
                    
                    if (updateError) throw new Error(`Error actualizando visita: ${updateError.message}`);
                    setCurrentVisitId(existingVisit[0].id);
                    console.log('[AgendamientoTab] Visita actualizada, id:', existingVisit[0].id);
                } else {
                    // ── INSERT ──
                    const { data: insertedData, error: insertError } = await supabase
                        .from('Visitas')
                        .insert([visitData])
                        .select('id');
                    
                    if (insertError) throw new Error(`Error creando visita: ${insertError.message}`);
                    if (insertedData?.[0]?.id) {
                        setCurrentVisitId(insertedData[0].id);
                    }
                    console.log('[AgendamientoTab] Visita creada correctamente');
                }
            } else {
                // Si no aplica técnico, desactivar visitas activas
                await supabase
                    .from('Visitas')
                    .update({ estado: false, modified_by: currentUser?.id })
                    .eq('servicio_id', service.id);
                setCurrentVisitId(null);
            }

            alert(withoutSchedule ? 'Servicio agendado sin fecha ni horario correctamente.' : 'Agendamiento guardado correctamente.');
            if (withoutSchedule) {
                setFechaInicio('');
                setFechaFin('');
            }
            setHasSavedVisit(true);
            onRefresh();
            fetchHistorialVisitas();
        } catch (error: any) {
            console.error('[AgendamientoTab] Error en handleSave:', error);
            alert(`Error al guardar: ${error.message}`);
        } finally {
            setIsSaving(false);
        }
    };

    const handleCancelVisit = async () => {
        if (isClosed) {
            alert('No se puede cancelar la visita de un servicio cerrado.');
            return;
        }
        if (!cancelReason.trim()) {
            alert('Por favor ingrese el motivo de la cancelación.');
            return;
        }

        setIsSaving(true);
        try {
            // 1. Desactivar la visita
            const { data: visitData, error: visitError } = await supabase
                .from('Visitas')
                .update({ 
                    estado: false,
                    reagendado: true,
                    modified_by: currentUser?.id
                })
                .eq('servicio_id', service.id)
                .eq('estado', true)
                .select('id');
            
            if (visitError) throw visitError;
            
            const canceledVisitId = visitData?.[0]?.id || currentVisitId;

            // 2. Guardar el comentario
            const { error: commentError } = await supabase
                .from('Comentarios')
                .insert([{
                    servicio_id: service.id,
                    visita_id: canceledVisitId,
                    contenido: cancelReason,
                    usuario_id: currentUser?.id,
                    tipo: 'motivo_cancelacion_visita'
                }]);
            
            if (commentError) throw commentError;

            alert('Agendamiento cancelado correctamente.');
            setHasSavedVisit(false);
            setFechaInicio('');
            setFechaFin('');
            setIsCancelling(false);
            setCancelReason('');
            onRefresh();
            fetchHistorialVisitas();
        } catch (error: any) {
            console.error('Error al cancelar agendamiento:', error);
            alert(`Error al cancelar: ${error.message}`);
        } finally {
            setIsSaving(false);
        }
    };

    if (loadingVisit) {
        return (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
                <Loader2 className="w-10 h-10 text-brand animate-spin" />
                <p className="text-slate-400 font-bold uppercase tracking-widest text-[10px]">Cargando agenda...</p>
            </div>
        );
    }

    return (
        <div className="max-w-7xl mx-auto space-y-8 pb-12 px-4">
            {isClosed && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3 text-amber-900 shadow-sm">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4 text-amber-700" />
                    </div>
                    <div>
                        <p className="text-xs font-black uppercase tracking-wider text-amber-900">Agendamiento en Modo Solo Lectura</p>
                        <p className="text-xs font-medium text-amber-700">El servicio está cerrado. Toda la agenda técnica se encuentra en modo solo lectura.</p>
                    </div>
                </div>
            )}
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                    <h3 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                        <Calendar className="w-6 h-6 text-brand" />
                        Gestión de Agendamiento
                    </h3>
                    <p className="text-xs font-medium text-slate-400 mt-1 uppercase tracking-widest">Asignación de personal técnico y horarios</p>
                </div>
                
                <div className="flex items-center gap-4 bg-white px-6 py-3 rounded-2xl border border-slate-100 shadow-sm">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">¿Aplica Técnico?</span>
                    <button
                        onClick={() => !isClosed && setAplicaTecnico(!aplicaTecnico)}
                        disabled={isClosed}
                        className={`relative w-14 h-7 rounded-full transition-all duration-300 ${aplicaTecnico ? 'bg-brand' : 'bg-slate-200'} flex items-center px-1 ${isClosed ? 'opacity-60 cursor-not-allowed' : ''}`}
                    >
                        <div className={`w-5 h-5 bg-white rounded-full shadow-lg transition-all duration-300 transform ${aplicaTecnico ? 'translate-x-7' : 'translate-x-0'}`} />
                        {aplicaTecnico ? (
                            <Zap className="w-3 h-3 text-white absolute left-2 opacity-100 transition-opacity" />
                        ) : (
                            <Lock className="w-3 h-3 text-slate-400 absolute right-2 opacity-100 transition-opacity" />
                        )}
                    </button>
                </div>
            </div>

            <AnimatePresence mode="wait">
                {aplicaTecnico ? (
                    <motion.div
                        key="active"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="bg-white rounded-[2.5rem] border border-slate-100 p-8 md:p-12 premium-shadow space-y-10"
                    >
                        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-2">
                            <div className="space-y-4 flex-1 max-w-2xl">
                                <label className="flex items-center gap-3 text-[10px] font-black text-brand uppercase tracking-[0.3em] ml-1">
                                    <div className="w-8 h-8 bg-brand/10 rounded-xl flex items-center justify-center">
                                        <UserCheck className="w-4 h-4 text-brand" />
                                    </div>
                                    Técnico Responsable
                                </label>
                                
                                <div className="relative">
                                    <div className="absolute -inset-1 bg-gradient-to-r from-brand/20 to-blue-500/20 rounded-[2.5rem] blur opacity-25" />
                                    <div className={`relative ${isClosed ? 'pointer-events-none opacity-80' : ''}`}>
                                        <DropdownSingleSelect 
                                            options={technicians.map(t => ({ 
                                                id: t.id, 
                                                label: `${t.display_name} ${t.cedula ? `(${t.cedula})` : ''}`,
                                                url_foto: t.url_foto,
                                                display_name: t.display_name,
                                                rol: t.rol
                                            }))}
                                            selectedId={selectedTechId}
                                            onChange={(id) => setSelectedTechId(id)}
                                            placeholder="Seleccione un técnico para ver su agenda..."
                                        />
                                    </div>
                                </div>
                            </div>

                            {!isClosed && selectedTechId && !hasSavedVisit && !isCancelling && (
                                <button
                                    type="button"
                                    onClick={() => handleSave(true)}
                                    disabled={isSaving}
                                    className="h-[58px] px-6 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs uppercase tracking-wider rounded-2xl shadow-lg shadow-amber-500/20 hover:shadow-xl hover:shadow-amber-500/30 active:scale-95 transition-all flex items-center justify-center gap-2.5 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                                    title="Agendar al técnico sin definir fecha ni horario"
                                >
                                    <CalendarOff className="w-4 h-4" />
                                    Agendar sin fecha ni horario
                                </button>
                            )}
                        </div>

                        {/* ── Resumen del rango agendado ── */}
                        {fechaInicio && (
                            <motion.div 
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="flex items-center gap-6 p-8 bg-gradient-to-br from-emerald-50 via-teal-50 to-emerald-50/30 border border-emerald-100 rounded-[2.5rem] shadow-xl shadow-emerald-500/5"
                            >
                                <div className="w-16 h-16 bg-emerald-500 rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-emerald-500/40 transform rotate-3">
                                    <Calendar className="w-8 h-8 text-white" />
                                </div>
                                <div className="flex-1">
                                    <p className="text-[10px] font-black text-emerald-600 uppercase tracking-[0.4em] mb-2">Visita Programada</p>
                                    <h5 className="text-xl font-black text-slate-800 tracking-tight leading-none mb-2">
                                        {format(parseLocalTimestamp(fechaInicio)!, "EEEE, d 'de' MMMM", { locale: es })}
                                    </h5>
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center gap-2 px-3 py-1.5 bg-white rounded-xl border border-emerald-100 shadow-sm">
                                            <Clock className="w-3.5 h-3.5 text-emerald-500" />
                                            <span className="text-xs font-black text-slate-700">
                                                {format(parseLocalTimestamp(fechaInicio)!, 'HH:mm', { locale: es })} 
                                                {' → '}
                                                {fechaFin ? format(parseLocalTimestamp(fechaFin)!, 'HH:mm', { locale: es }) : '--:--'}
                                            </span>
                                        </div>
                                        {fechaFin && (
                                            <span className="text-[10px] font-black text-emerald-600 uppercase tracking-widest bg-emerald-100/50 px-3 py-1.5 rounded-xl">
                                                Duración: {Math.round(((parseLocalTimestamp(fechaFin)?.getTime() || 0) - (parseLocalTimestamp(fechaInicio)?.getTime() || 0)) / 60000)} min
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    {!isClosed && hasSavedVisit && !isCancelling && (
                                        <button
                                            onClick={() => setIsCancelling(true)}
                                            className="px-6 py-4 bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-rose-500/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
                                        >
                                            <XCircle className="w-4 h-4" />
                                            Cancelar Cita
                                        </button>
                                    )}
                                    {!isClosed && !hasSavedVisit && (
                                        <button
                                            onClick={() => { setFechaInicio(''); setFechaFin(''); }}
                                            className="p-4 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-2xl transition-all border border-transparent hover:border-rose-100"
                                            title="Limpiar selección"
                                        >
                                            <XCircle className="w-6 h-6" />
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        )}

                        {/* ── Resumen cuando está agendado SIN fecha ni horario ── */}
                        {hasSavedVisit && !fechaInicio && (
                            <motion.div 
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 p-8 bg-gradient-to-br from-amber-50 via-orange-50/50 to-amber-50/30 border border-amber-200/60 rounded-[2.5rem] shadow-xl shadow-amber-500/5"
                            >
                                <div className="flex items-center gap-6">
                                    <div className="w-16 h-16 bg-amber-500 rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-amber-500/30 transform rotate-3">
                                        <CalendarOff className="w-8 h-8 text-white" />
                                    </div>
                                    <div>
                                        <span className="inline-block text-[10px] font-black text-amber-700 uppercase tracking-[0.3em] mb-1">
                                            Agendado Sin Fecha
                                        </span>
                                        <h5 className="text-xl font-black text-slate-800 tracking-tight leading-tight">
                                            Técnico asignado sin fecha ni horario
                                        </h5>
                                        <p className="text-xs text-slate-500 font-medium mt-1">
                                            El técnico está asignado a la atención, pero la fecha y hora de la visita están pendientes por definir.
                                        </p>
                                    </div>
                                </div>
                                {!isClosed && (
                                    <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                                        <button
                                            type="button"
                                            onClick={() => setHasSavedVisit(false)}
                                            className="px-5 py-3.5 bg-white border border-slate-200 hover:border-brand/40 text-slate-700 hover:text-brand text-[10px] font-black uppercase tracking-wider rounded-2xl shadow-sm hover:shadow transition-all flex items-center gap-2"
                                            title="Abrir calendario para asignar fecha y hora"
                                        >
                                            <Calendar className="w-4 h-4 text-brand" />
                                            Definir Fecha/Hora
                                        </button>
                                        {!isCancelling && (
                                            <button
                                                type="button"
                                                onClick={() => setIsCancelling(true)}
                                                className="px-5 py-3.5 bg-rose-500 text-white text-[10px] font-black uppercase tracking-wider rounded-2xl shadow-xl shadow-rose-500/20 hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
                                            >
                                                <XCircle className="w-4 h-4" />
                                                Cancelar Cita
                                            </button>
                                        )}
                                    </div>
                                )}
                            </motion.div>
                        )}

                        {/* ── UI de Cancelación ── */}
                        <AnimatePresence>
                            {isCancelling && (
                                <motion.div
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    className="bg-rose-50/50 border border-rose-100 rounded-[2rem] p-8 space-y-6"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-rose-500 rounded-xl flex items-center justify-center shadow-lg shadow-rose-200">
                                            <AlertCircle className="w-5 h-5 text-white" />
                                        </div>
                                        <div>
                                            <h4 className="text-[10px] font-black text-rose-600 uppercase tracking-[0.2em]">Motivo de Cancelación</h4>
                                            <p className="text-[9px] text-rose-400 font-bold uppercase tracking-widest mt-0.5">Este motivo se guardará como un comentario en el servicio</p>
                                        </div>
                                    </div>

                                    <textarea
                                        value={cancelReason}
                                        onChange={(e) => setCancelReason(e.target.value)}
                                        placeholder="Escriba aquí el por qué de la cancelación..."
                                        className="w-full p-6 bg-white border border-rose-100 rounded-[2rem] focus:outline-none focus:ring-4 focus:ring-rose-500/5 transition-all resize-none text-slate-700 font-medium text-sm"
                                        rows={3}
                                    />

                                    <div className="flex justify-end gap-3">
                                        <button
                                            onClick={() => { setIsCancelling(false); setCancelReason(''); }}
                                            className="px-6 py-3 bg-white text-slate-400 text-[9px] font-black uppercase rounded-2xl border border-slate-200 hover:bg-slate-50 transition-all"
                                        >
                                            Volver
                                        </button>
                                        <button
                                            onClick={handleCancelVisit}
                                            disabled={isSaving || !cancelReason.trim()}
                                            className="px-8 py-3 bg-rose-500 text-white text-[9px] font-black uppercase rounded-2xl shadow-xl shadow-rose-500/20 hover:scale-105 transition-all disabled:opacity-50 disabled:grayscale"
                                        >
                                            {isSaving ? 'Procesando...' : 'Confirmar Cancelación'}
                                        </button>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* ── Calendario de disponibilidad ── */}
                        {selectedTechId && !hasSavedVisit && !isCancelling && (
                            <div className="space-y-6 mt-8 pt-8 border-t border-slate-100">
                                {/* Header + Nav */}
                                <div className="flex items-center justify-between flex-wrap gap-4">
                                    <div>
                                        <h4 className="text-sm font-black text-slate-800 tracking-tight flex items-center gap-2">
                                            <div className="w-8 h-8 bg-gradient-to-br from-brand to-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-brand/20">
                                                <Clock className="w-4 h-4 text-white" />
                                            </div>
                                            Agenda del Técnico
                                        </h4>
                                        <p className="text-[10px] text-slate-400 font-medium mt-1 ml-10">Toque los horarios disponibles para agendar</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <button onClick={() => setSelectedWeekStart(subDays(selectedWeekStart, 7))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center transition-all shadow-sm">
                                            <ChevronLeft className="w-4 h-4 text-slate-600" />
                                        </button>
                                        <div className="flex gap-0.5 bg-white p-1 rounded-2xl border border-slate-200 shadow-sm">
                                            {weekDays.map((day, idx) => {
                                                const isSel = isSameDay(day, selectedWeekStart);
                                                const isToday = isSameDay(day, new Date());
                                                return (
                                                    <button key={idx} onClick={() => setSelectedWeekStart(day)}
                                                        className={`w-10 h-10 rounded-xl flex flex-col items-center justify-center transition-all ${
                                                            isSel 
                                                                ? 'bg-gradient-to-br from-brand to-blue-600 text-white shadow-lg shadow-brand/30 scale-105' 
                                                                : isToday 
                                                                    ? 'bg-brand/5 text-brand border border-brand/20' 
                                                                    : 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                                                        }`}>
                                                        <span className="text-[7px] font-bold uppercase leading-none">{format(day, 'EEE', { locale: es }).substring(0, 3)}</span>
                                                        <span className="text-xs font-black leading-none mt-0.5">{format(day, 'd')}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <button onClick={() => setSelectedWeekStart(addDays(selectedWeekStart, 7))} className="w-9 h-9 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 flex items-center justify-center transition-all shadow-sm">
                                            <ChevronRight className="w-4 h-4 text-slate-600" />
                                        </button>
                                        <div className="w-px h-6 bg-slate-200 mx-1" />
                                        <button onClick={() => { setFechaInicio(''); setFechaFin(''); }}
                                            className="h-9 px-4 bg-white text-slate-500 text-[9px] font-bold uppercase rounded-xl border border-slate-200 hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-all shadow-sm">
                                            Limpiar
                                        </button>
                                    </div>
                                </div>

                                {/* Leyenda */}
                                <div className="flex items-center gap-6 px-1">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                                        <span className="text-[9px] font-bold text-slate-400 uppercase">Disponible</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-brand" />
                                        <span className="text-[9px] font-bold text-slate-400 uppercase">Seleccionado</span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2.5 h-2.5 rounded-full bg-slate-200" />
                                        <span className="text-[9px] font-bold text-slate-400 uppercase">Ocupado</span>
                                    </div>
                                </div>

                                {loadingAvailability ? (
                                    <div className="h-80 flex flex-col items-center justify-center gap-4 bg-slate-50/50 rounded-3xl border border-dashed border-slate-200">
                                        <div className="relative">
                                            <div className="w-12 h-12 border-3 border-slate-200 border-t-brand rounded-full animate-spin" />
                                        </div>
                                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Cargando disponibilidad...</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                                        {displayedDays.map((day, dIdx) => {
                                            const dayColors = [
                                                { bg: 'from-blue-500 to-indigo-600', light: 'bg-blue-50', accent: 'text-blue-600', dot: 'bg-blue-500' },
                                                { bg: 'from-violet-500 to-purple-600', light: 'bg-violet-50', accent: 'text-violet-600', dot: 'bg-violet-500' },
                                                { bg: 'from-teal-500 to-cyan-600', light: 'bg-teal-50', accent: 'text-teal-600', dot: 'bg-teal-500' },
                                                { bg: 'from-amber-500 to-orange-600', light: 'bg-amber-50', accent: 'text-amber-600', dot: 'bg-amber-500' },
                                            ];
                                            const color = dayColors[dIdx % 4];
                                            const isToday = isSameDay(day, new Date());

                                            return (
                                                <div key={dIdx} className={`rounded-2xl border overflow-hidden transition-all hover:shadow-lg ${isToday ? 'border-brand/30 shadow-md shadow-brand/5' : 'border-slate-100 bg-white'}`}>
                                                    {/* Header del día con gradiente */}
                                                    <div className={`px-4 py-4 bg-gradient-to-r ${color.bg} relative overflow-hidden`}>
                                                        <div className="absolute inset-0 bg-white/10" />
                                                        <div className="relative">
                                                            <p className="text-[10px] font-bold text-white/70 uppercase tracking-widest">{format(day, 'EEEE', { locale: es })}</p>
                                                            <p className="text-lg font-black text-white leading-tight">{format(day, "d 'de' MMMM", { locale: es })}</p>
                                                            {isToday && (
                                                                <span className="inline-block mt-1 text-[8px] font-bold uppercase tracking-widest bg-white/20 text-white px-2 py-0.5 rounded-md backdrop-blur-sm">Hoy</span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Slots */}
                                                    <div className="h-[300px] overflow-y-auto p-2 space-y-0.5">
                                                        {timeSlots.map((time, tIdx) => {
                                                            const occupied = isSlotOccupied(day, time);
                                                            const slotDate = new Date(day);
                                                            const [h, m] = time.split(':').map(Number);
                                                            slotDate.setHours(h, m, 0, 0);
                                                            // Rango completo seleccionado
                                                            const isInRange = fechaInicio && fechaFin && slotDate >= parseLocalTimestamp(fechaInicio)! && slotDate < parseLocalTimestamp(fechaFin)!;
                                                            // Solo inicio seleccionado (esperando segundo click)
                                                            const isStartOnly = fechaInicio && !fechaFin && format(slotDate, 'yyyy-MM-dd HH:mm') === format(parseLocalTimestamp(fechaInicio)!, 'yyyy-MM-dd HH:mm');
                                                            const isSelected = isInRange || isStartOnly;
                                                            const isHour = m === 0;

                                                            return (
                                                                <button key={tIdx} disabled={!occupied && isClosed}
                                                                    onClick={() => occupied ? handleOccupiedSlotClick(day, time) : handleSelectSlot(day, time)}
                                                                    title={occupied ? 'Ver el servicio que ocupa este horario' : undefined}
                                                                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left transition-all group ${
                                                                        occupied
                                                                            ? 'bg-red-50/80 cursor-pointer hover:bg-red-100/80'
                                                                            : isClosed
                                                                            ? 'bg-red-50/80 cursor-not-allowed'
                                                                            : isSelected 
                                                                                ? `${color.light} ring-1 ring-inset ring-current/10 ${color.accent}` 
                                                                                : 'hover:bg-slate-50 active:bg-slate-100'
                                                                    } ${isHour ? 'mt-1' : ''}`}>
                                                                    {/* Dot indicador */}
                                                                    <div className={`w-2 h-2 rounded-full flex-shrink-0 transition-all ${
                                                                        occupied ? 'bg-red-400' : isSelected ? color.dot : 'bg-emerald-400 group-hover:scale-125'
                                                                    }`} />
                                                                    {/* Hora */}
                                                                    <span className={`text-[10px] font-mono w-10 flex-shrink-0 transition-colors ${
                                                                        occupied ? 'text-red-300 line-through font-medium' :
                                                                        isHour ? 'font-black text-slate-600' : 'font-medium text-slate-300'
                                                                    } ${isSelected ? `${color.accent} font-bold` : ''}`}>
                                                                        {time}
                                                                    </span>
                                                                    {/* Barra visual */}
                                                                    <div className="flex-1 h-1 rounded-full bg-slate-100 overflow-hidden">
                                                                        <div className={`h-full rounded-full transition-all ${
                                                                            occupied ? 'w-full bg-red-300' : isSelected ? `w-full ${color.dot}` : 'w-0 group-hover:w-full bg-emerald-300'
                                                                        }`} style={{ transition: 'width 0.3s ease' }} />
                                                                    </div>
                                                                    {/* Icono estado */}
                                                                    <div className="w-5 flex-shrink-0 flex justify-center">
                                                                        {isSelected && <Check className={`w-3.5 h-3.5 ${color.accent}`} />}
                                                                        {occupied && <Lock className="w-3.5 h-3.5 text-red-400" />}
                                                                    </div>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        {bloqueoInfo && typeof document !== 'undefined' && createPortal(
                            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4"
                                onClick={() => setBloqueoInfo(null)}>
                                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
                                    onClick={e => e.stopPropagation()}>
                                    <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-start justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="w-9 h-9 rounded-xl bg-red-100 flex items-center justify-center flex-shrink-0">
                                                <Lock className="w-4 h-4 text-red-500" />
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-bold text-red-400 uppercase tracking-widest">Horario ocupado</p>
                                                <p className="text-sm font-black text-slate-700 capitalize">{bloqueoInfo.slotLabel}</p>
                                            </div>
                                        </div>
                                        <button onClick={() => setBloqueoInfo(null)} className="text-slate-400 hover:text-slate-600" aria-label="Cerrar">
                                            <XCircle className="w-5 h-5" />
                                        </button>
                                    </div>
                                    <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
                                        {bloqueoInfo.loading ? (
                                            <div className="flex items-center justify-center gap-2 py-6 text-slate-400">
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                <span className="text-xs font-bold uppercase tracking-widest">Cargando...</span>
                                            </div>
                                        ) : bloqueoInfo.visitas.map(v => {
                                            const s = v.servicio_id != null ? bloqueoInfo.servicios[v.servicio_id] : null;
                                            const vStart = v.fecha_hora_inicio ? parseLocalTimestamp(v.fecha_hora_inicio) : null;
                                            const vEnd = v.fecha_hora_fin ? parseLocalTimestamp(v.fecha_hora_fin) : null;
                                            const rango = vStart && vEnd ? `${format(vStart, 'HH:mm')} - ${format(vEnd, 'HH:mm')}` : '';
                                            const esEste = v.servicio_id === service.id;
                                            const href = s ? `/ver-servicio/${encodeURIComponent(s.consecutivo || s.id)}` : v.servicio_id != null ? `/ver-servicio/${v.servicio_id}` : null;

                                            const contenido = (
                                                <>
                                                    <div className="flex items-center justify-between gap-2">
                                                        <p className="text-sm font-black text-slate-700">
                                                            {s?.consecutivo || (v.servicio_id != null ? `Servicio ${v.servicio_id}` : (v.nombre || (v.personal ? 'Bloqueo personal' : 'Bloqueo de agenda')))}
                                                        </p>
                                                        {href && <ExternalLink className="w-4 h-4 text-brand flex-shrink-0" />}
                                                    </div>
                                                    {esEste && <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest">Es este mismo servicio</p>}
                                                    {s?.tipo_de_servicio && <p className="text-xs text-slate-500">{s.tipo_de_servicio}</p>}
                                                    {(s?.cliente_nombre || s?.consumidor_contacto) && (
                                                        <p className="text-xs text-slate-500">
                                                            {[s.consumidor_contacto, s.cliente_nombre].filter(Boolean).join(' · ')}
                                                            {s.consumidor_ciudad ? ` · ${s.consumidor_ciudad}` : ''}
                                                        </p>
                                                    )}
                                                    {!s && v.servicio_id == null && v.nombre && v.personal && <p className="text-xs text-slate-500">Bloqueo personal</p>}
                                                    {rango && (
                                                        <p className="text-[11px] font-mono font-bold text-slate-400 flex items-center gap-1">
                                                            <Clock className="w-3 h-3" /> {rango}
                                                        </p>
                                                    )}
                                                </>
                                            );

                                            return href ? (
                                                <a key={v.id} href={href} target="_blank" rel="noopener noreferrer"
                                                    className="block rounded-xl border border-slate-100 p-3 space-y-1 hover:border-brand/40 hover:bg-slate-50 transition-colors">
                                                    {contenido}
                                                </a>
                                            ) : (
                                                <div key={v.id} className="rounded-xl border border-slate-100 p-3 space-y-1">
                                                    {contenido}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>,
                            document.body
                        )}

                    </motion.div>
                ) : (
                    <motion.div
                        key="inactive"
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="bg-slate-100/50 rounded-[2.5rem] border border-dashed border-slate-200 p-16 text-center space-y-4"
                    >
                        <div className="w-20 h-20 bg-slate-200/50 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Briefcase className="w-10 h-10 text-slate-400" />
                        </div>
                        <h4 className="text-xl font-black text-slate-400 uppercase tracking-tight">Servicio sin técnico</h4>
                        <p className="text-sm font-medium text-slate-400 max-w-sm mx-auto">
                            Este servicio está marcado como "No requiere técnico". No es necesario agendar visitas para este tipo de atención.
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>

            {!isClosed && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-4 pt-6">
                    {aplicaTecnico && selectedTechId && !hasSavedVisit && (
                        <button
                            type="button"
                            onClick={() => handleSave(true)}
                            disabled={isSaving || !selectedTechId}
                            className="h-16 px-8 bg-amber-500 hover:bg-amber-600 text-white rounded-3xl text-xs font-black uppercase tracking-wider transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 shadow-xl shadow-amber-500/20 active:scale-95"
                        >
                            <CalendarOff className="w-5 h-5" />
                            Agendar sin fecha ni horario
                        </button>
                    )}
                    <button
                        onClick={() => handleSave(false)}
                        disabled={isSaving || (aplicaTecnico && !selectedTechId)}
                        className="group relative h-16 px-12 bg-slate-900 text-white rounded-3xl text-sm font-black uppercase tracking-[0.2em] shadow-2xl hover:bg-slate-800 active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-4"
                    >
                        {isSaving ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                        ) : (
                            <Save className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        )}
                        Guardar Agendamiento
                    </button>
                </div>
            )}

            {/* Historial de visitas agendadas */}
            {historialVisitas.length > 0 && (
                <div className="mt-12 pt-8 border-t border-slate-200 space-y-6">
                    <h3 className="text-center font-black text-slate-800 uppercase tracking-tight text-lg mb-6">
                        Historial de visitas agendadas
                    </h3>
                    <div className="space-y-4">
                        {historialVisitas.map((visit) => {
                            const isCancelled = !!visit.motivo_cancelacion;
                            
                            // Date/Time helper values
                            const getDurationString = (start: string | null, end: string | null) => {
                                if (!start || !end) return 'N/A';
                                try {
                                    const startDate = parseLocalTimestamp(start);
                                    const endDate = parseLocalTimestamp(end);
                                    if (!startDate || !endDate) return 'N/A';
                                    const diffMs = endDate.getTime() - startDate.getTime();
                                    if (diffMs < 0) return '0 horas y 0 minutos';
                                    const diffHrs = Math.floor(diffMs / 3600000);
                                    const diffMins = Math.round((diffMs % 3600000) / 60000);
                                    return `${diffHrs} horas y ${diffMins} minutos`;
                                } catch {
                                    return 'N/A';
                                }
                            };

                            const getFormattedDateTime = (start: string | null, end: string | null) => {
                                if (!start || !end) return 'N/A';
                                try {
                                    const startDate = parseLocalTimestamp(start);
                                    const endDate = parseLocalTimestamp(end);
                                    if (!startDate || !endDate) return 'N/A';
                                    const dateStr = startDate.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
                                    const timeStartStr = startDate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    const timeEndStr = endDate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    return `${dateStr} ${timeStartStr} - ${timeEndStr}`;
                                } catch {
                                    return 'N/A';
                                }
                            };

                            const getCancelFormattedDateTime = (scheduledStart: string | null, scheduledEnd: string | null) => {
                                if (!scheduledStart || !scheduledEnd) return 'N/A';
                                try {
                                    const datePart = parseLocalTimestamp(scheduledStart);
                                    const timePart = parseLocalTimestamp(scheduledEnd);
                                    if (!datePart || !timePart) return 'N/A';
                                    const dateStr = datePart.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
                                    const timeStrStart = datePart.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    const timeStrEnd = timePart.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    return `${dateStr} ${timeStrStart} - ${timeStrEnd}`;
                                } catch {
                                    return 'N/A';
                                }
                            };

                            const getCancellationDateTime = (cancelDate: string | null) => {
                                if (!cancelDate) return 'No registrada';
                                try {
                                    const realDate = parseLocalTimestamp(cancelDate);
                                    if (!realDate) return 'No registrada';
                                    const dateStr = realDate.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });
                                    const timeStr = realDate.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
                                    return `${dateStr} ${timeStr}`;
                                } catch {
                                    return 'No registrada';
                                }
                            };

                            return (
                                <div key={visit.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col gap-4">
                                    {isCancelled ? (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <XCircle className="w-5 h-5 text-red-500" />
                                                <span className="text-sm font-bold text-red-500 uppercase tracking-wider">Cancelada</span>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                                <div>
                                                    <p className="font-bold text-slate-700">Fecha y hora programada:</p>
                                                    <p className="text-slate-600 font-medium mt-1">
                                                        {getCancelFormattedDateTime(visit.fecha_hora_inicio, visit.fecha_hora_fin)}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Técnico asignado:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.tecnico_nombre || 'N/A'}</p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Fecha y hora cancelación:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{getCancellationDateTime(visit.motivo_cancelacion_fecha)}</p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Cancelado por:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.modificado_por || 'N/A'}</p>
                                                </div>
                                            </div>
                                            
                                            <div className="mt-2 bg-red-50 border border-red-100 rounded-2xl p-4">
                                                <p className="font-black text-red-800 text-xs uppercase tracking-wider mb-1 flex items-center gap-2">
                                                    <MessageSquare className="w-4 h-4" />
                                                    Motivo de la cancelación:
                                                </p>
                                                <p className="text-red-900 font-medium text-sm whitespace-pre-wrap leading-relaxed">
                                                    {visit.motivo_cancelacion || 'N/A'}
                                                </p>
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="flex items-center gap-2">
                                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                                <span className="text-sm font-bold text-emerald-500 uppercase tracking-wider">Terminada</span>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                                <div>
                                                    <p className="font-bold text-slate-700">Fecha y hora:</p>
                                                    <p className="text-slate-600 font-medium mt-1">
                                                        {getFormattedDateTime(visit.fecha_hora_inicio_real, visit.fecha_hora_fin_real)}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Duración:</p>
                                                    <p className="text-slate-600 font-medium mt-1">
                                                        {getDurationString(visit.fecha_hora_inicio_real, visit.fecha_hora_fin_real)}
                                                    </p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Técnico asignado:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.tecnico_nombre || 'N/A'}</p>
                                                </div>

                                                <div>
                                                    <p className="font-bold text-slate-700">Persona que recibe:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.nombre_persona_recibe || 'N/A'}</p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Cédula de quien recibe:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.cedula_persona_recibe || 'N/A'}</p>
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-700">Correo de quien recibe:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.correo_persona_recibe || 'N/A'}</p>
                                                </div>

                                                <div>
                                                    <p className="font-bold text-slate-700">Teléfono de quien recibe:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.telefono_persona_recibe || 'N/A'}</p>
                                                </div>
                                                <div className="md:col-span-2">
                                                    <p className="font-bold text-slate-700">Diagnóstico:</p>
                                                    <p className="text-slate-600 font-medium mt-1">{visit.diagnostico_servicio || 'N/A'}</p>
                                                </div>
                                            </div>

                                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-t border-slate-100 pt-3 mt-1 text-xs gap-4">
                                                <div className="flex-1">
                                                    <p className="font-bold text-slate-700">Trabajo realizado:</p>
                                                    <p className="text-slate-600 font-medium mt-1 whitespace-pre-wrap">{visit.trabajo_realizado_servicio || 'N/A'}</p>
                                                </div>
                                                {visit.firma_base64 && (
                                                    <div className="flex items-center gap-2 mt-3 md:mt-0 self-end md:self-auto">
                                                        <span className="font-bold text-slate-700">Firma:</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedSignature({
                                                                src: getSignatureSrc(visit.firma_base64),
                                                                nombre: visit.nombre_persona_recibe || 'N/A',
                                                                cedula: visit.cedula_persona_recibe || 'N/A'
                                                            })}
                                                            className="group rounded-xl focus:outline-none focus:ring-4 focus:ring-[var(--c-navy-texto)]/15"
                                                            title="Ver firma ampliada"
                                                        >
                                                            <img 
                                                                src={getSignatureSrc(visit.firma_base64)}
                                                                alt="Firma" 
                                                                className="h-12 object-contain bg-slate-50 border border-slate-200 rounded-xl p-1 transition-all group-hover:border-[var(--c-navy-texto)]/40 group-hover:shadow-md"
                                                            />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            <AnimatePresence>
                {selectedSignature && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
                        onClick={() => setSelectedSignature(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.94, y: 18 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.94, y: 18 }}
                            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                            className="relative w-full max-w-3xl rounded-[32px] bg-white p-6 shadow-2xl border border-white/30"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="flex items-start justify-between gap-4 mb-5">
                                <div>
                                    <h3 className="text-lg font-black text-[var(--c-navy-texto)] uppercase tracking-wider">Firma del cliente</h3>
                                    <p className="text-xs font-bold text-slate-400 mt-1">Vista ampliada</p>
                                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Cliente</p>
                                            <p className="text-sm font-black text-[var(--c-navy-texto)] mt-1">{selectedSignature.nombre}</p>
                                        </div>
                                        <div className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Cédula</p>
                                            <p className="text-sm font-black text-[var(--c-navy-texto)] mt-1">{selectedSignature.cedula}</p>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedSignature(null)}
                                    className="h-11 w-11 rounded-2xl bg-slate-50 text-slate-400 hover:bg-slate-100 hover:text-slate-700 flex items-center justify-center transition-colors"
                                    aria-label="Cerrar vista de firma"
                                >
                                    <XCircle className="h-6 w-6" />
                                </button>
                            </div>

                            <div className="min-h-[260px] rounded-[24px] border border-slate-100 bg-slate-50 p-6 flex items-center justify-center">
                                <img
                                    src={selectedSignature.src}
                                    alt="Firma ampliada"
                                    className="max-h-[65vh] w-full object-contain"
                                />
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {isDurationModalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
                    >
                        <motion.div
                            initial={{ scale: 0.94, y: 18 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.94, y: 18 }}
                            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
                            className="w-full max-w-sm rounded-[32px] bg-white p-8 shadow-2xl border border-white/30"
                        >
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="text-xl font-black text-slate-800 tracking-tight">Duración</h3>
                                    <p className="text-xs font-bold text-slate-400 mt-1 uppercase tracking-widest">¿Cuánto tomará el servicio?</p>
                                </div>
                                <button
                                    onClick={() => {
                                        setIsDurationModalOpen(false);
                                        setTempStartTime(null);
                                    }}
                                    className="p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 rounded-xl transition-all"
                                >
                                    <XCircle className="w-6 h-6" />
                                </button>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                {[
                                    { label: '30 min', val: 30 },
                                    { label: '1 hora', val: 60 },
                                    { label: '1.5 horas', val: 90 },
                                    { label: '2 horas', val: 120 },
                                    { label: '3 horas', val: 180 },
                                    { label: '4 horas', val: 240 },
                                    { label: '6 horas', val: 360 },
                                    { label: '8 horas', val: 480 },
                                ].map((opt) => (
                                    <button
                                        key={opt.val}
                                        onClick={() => handleDurationSelect(opt.val)}
                                        className="py-4 bg-slate-50 hover:bg-brand/10 border border-slate-100 hover:border-brand/30 rounded-2xl text-sm font-bold text-slate-600 hover:text-brand transition-all shadow-sm"
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                            
                            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-3">
                                <div className="relative flex-1">
                                    <input 
                                        type="number" 
                                        min="1"
                                        placeholder="Ej: 5 (horas)"
                                        id="custom-duration-input"
                                        className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-brand/30 transition-all placeholder:text-slate-400 placeholder:font-normal"
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                const val = parseFloat(e.currentTarget.value);
                                                if (!isNaN(val) && val > 0) {
                                                    handleDurationSelect(val * 60);
                                                }
                                            }
                                        }}
                                        onInput={(e) => {
                                            // Solo permitir números y un punto decimal
                                            e.currentTarget.value = e.currentTarget.value.replace(/[^0-9.]/g, '');
                                        }}
                                    />
                                </div>
                                <button
                                    onClick={() => {
                                        const input = document.getElementById('custom-duration-input') as HTMLInputElement;
                                        if (input) {
                                            const val = parseFloat(input.value);
                                            if (!isNaN(val) && val > 0) {
                                                handleDurationSelect(val * 60);
                                            }
                                        }
                                    }}
                                    className="px-6 py-3 bg-brand text-white text-sm font-bold uppercase tracking-wider rounded-xl hover:bg-blue-600 transition-all shadow-md shadow-brand/20"
                                >
                                    Aplicar
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}



function DropdownSingleSelect({ options, selectedId, onChange, placeholder }: { options: any[], selectedId: string | number | null, onChange: (id: any) => void, placeholder: string }) {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const filteredOptions = options.filter(opt => 
        opt.label.toLowerCase().includes(search.toLowerCase())
    );

    const selectedOption = options.find(opt => opt.id === selectedId);

    return (
        <div ref={containerRef} className="relative w-full">
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-full h-16 px-14 bg-slate-50 border-2 border-slate-100 rounded-3xl text-sm font-bold text-slate-700 text-left flex items-center justify-between focus:outline-none focus:border-brand/40 focus:ring-8 focus:ring-brand/5 transition-all cursor-pointer hover:bg-slate-100/50"
            >
                <div className="absolute left-6 top-1/2 -translate-y-1/2 pointer-events-none">
                    {selectedOption?.url_foto ? (
                        <div className="w-6 h-6 rounded-lg overflow-hidden border border-slate-200">
                            <img src={selectedOption.url_foto} className="w-full h-full object-cover" />
                        </div>
                    ) : (
                        <User className="w-5 h-5 text-brand/40" />
                    )}
                </div>
                
                <span className="truncate pr-4">
                    {selectedOption ? selectedOption.label.split(' - ')[0] : placeholder}
                </span>

                <div className="absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                    <ChevronDown className={`w-5 h-5 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
                </div>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 5, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        className="absolute z-[100] top-full left-0 w-full bg-white border border-slate-100 rounded-[2rem] shadow-2xl p-4 space-y-4 overflow-hidden"
                    >
                        <div className="relative">
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar técnico..."
                                className="w-full h-12 pl-12 pr-4 bg-slate-50 border border-slate-100 rounded-2xl text-xs font-bold text-slate-600 focus:outline-none focus:border-brand/20 transition-all"
                            />
                            <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                        </div>

                        <div className="max-h-60 overflow-y-auto pr-2 space-y-1 custom-scrollbar">
                            {filteredOptions.length > 0 ? (
                                filteredOptions.map((opt) => {
                                    const isSelected = selectedId === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                onChange(opt.id);
                                                setIsOpen(false);
                                            }}
                                            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left transition-all ${
                                                isSelected 
                                                    ? 'bg-brand text-white shadow-lg' 
                                                    : 'text-slate-500 hover:bg-slate-50'
                                            }`}
                                        >
                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden border-2 ${isSelected ? 'border-white/40' : 'border-slate-100'}`}>
                                                {opt.url_foto ? (
                                                    <img src={opt.url_foto} alt={opt.display_name} className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className={`w-full h-full bg-gradient-to-br ${isSelected ? 'from-white/20 to-white/10' : 'from-blue-500 to-indigo-600'} flex items-center justify-center text-white text-[10px] font-black italic shadow-inner`}>
                                                        {(opt.display_name || 'U')[0].toUpperCase()}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex flex-col">
                                                <span className={`text-[11px] font-bold ${isSelected ? 'text-white' : 'text-slate-700'}`}>
                                                    {opt.display_name}
                                                </span>
                                                <span className={`text-[9px] font-medium uppercase tracking-widest ${isSelected ? 'text-white/70' : 'text-slate-400'}`}>
                                                    {opt.rol?.replace(/_/g, ' ')}
                                                </span>
                                            </div>
                                            {isSelected && <Check className="w-4 h-4 ml-auto" />}
                                        </button>
                                    );
                                })
                            ) : (
                                <p className="text-center py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Sin resultados</p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

function AprobacionesTab({ service, currentUser, onRefresh }: { service: any, currentUser: any, onRefresh: () => void }) {
    const [documento, setDocumento] = useState('');
    const [observacion, setObservacion] = useState('');
    const [ordenVenta, setOrdenVenta] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);

    const isServiceOpen = service.estado !== false;
    const logistica = service.aprobacion_logistica || {};
    const director = service.aprobacion_director || {};

    const canApproveLogistica = isServiceOpen && (currentUser?.rol === 'desarrollador' || currentUser?.rol === 'auxiliar_novedades') && logistica.estado === 'Pendiente';
    const canApproveDirector = isServiceOpen && currentUser?.rol === 'director_comercial' && director.estado === 'Pendiente';

    const getDocumentLabel = () => {
        if (service.decision_cliente === 'Quiere Nota Credito y Dinero') return '# de Nota crédito';
        if (service.decision_cliente === 'Acepta Reposicion') return '# de Documento de devolución';
        return 'No aplica';
    };

    const handleLogisticaAction = async (estado: 'Aprobado' | 'Rechazado') => {
        if (!isServiceOpen) {
            alert('No se pueden gestionar aprobaciones en un servicio cerrado.');
            return;
        }
        if (estado === 'Aprobado' && !documento && getDocumentLabel() !== 'No aplica') {
            alert('Por favor ingrese el número de documento');
            return;
        }
        if (estado === 'Rechazado' && !observacion) {
            alert('Por favor ingrese una observación');
            return;
        }

        if (!window.confirm(`¿Está seguro que desea ${estado.toLowerCase()} esta solicitud?`)) return;

        setIsUpdating(true);
        try {
            const updateData: any = {
                estado,
                fecha: new Date().toISOString(),
                usuario: currentUser?.display_name || currentUser?.nombre || 'Usuario',
            };

            if (estado === 'Aprobado') updateData.documento = documento;
            else updateData.observacion = observacion;

            const { error } = await supabase
                .from('Servicios')
                .update({ aprobacion_logistica: updateData })
                .eq('id', service.id);

            if (error) throw error;
            
            alert(`Acción realizada con éxito: ${estado}`);
            onRefresh();
        } catch (error) {
            console.error('Error updating logistica approval:', error);
            alert('Error al procesar la aprobación');
        } finally {
            setIsUpdating(false);
        }
    };

    const handleDirectorAction = async (estado: 'Aprobado' | 'Rechazado') => {
        if (!isServiceOpen) {
            alert('No se pueden gestionar aprobaciones en un servicio cerrado.');
            return;
        }
        if (!window.confirm(`¿Está seguro que desea ${estado.toLowerCase()} esta solicitud?`)) return;

        setIsUpdating(true);
        try {
            const updateData = {
                estado,
                fecha: new Date().toISOString(),
                usuario: currentUser?.display_name || currentUser?.nombre || 'Usuario',
            };

            const { error } = await supabase
                .from('Servicios')
                .update({ aprobacion_director: updateData })
                .eq('id', service.id);

            if (error) throw error;
            
            alert(`Acción realizada con éxito: ${estado}`);
            onRefresh();
        } catch (error) {
            console.error('Error updating director approval:', error);
            alert('Error al procesar la aprobación');
        } finally {
            setIsUpdating(false);
        }
    };

    const StatusCard = ({ title, data, canApprove, onApprove, onReject }: any) => {
        const isAprobado = data.estado === 'Aprobado';
        const isRechazado = data.estado === 'Rechazado';
        const isPendiente = data.estado === 'Pendiente';

        return (
            <div className="space-y-3">
                <h3 className="text-sm font-medium text-slate-500">{title}</h3>

                {isPendiente && canApprove ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 shadow-sm">
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={onReject}
                                disabled={isUpdating}
                                className="w-full flex items-center justify-center gap-2 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-transparent border-rose-200 rounded-lg text-sm font-semibold transition-all shadow-sm"
                            >
                                <XCircle className="w-4 h-4" />
                                Rechazar
                            </button>
                            <button
                                onClick={onApprove}
                                disabled={isUpdating}
                                className="w-full flex items-center justify-center gap-2 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 rounded-lg text-sm font-semibold transition-all shadow-sm"
                            >
                                <CheckCircle2 className="w-4 h-4" />
                                Aprobar
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-sm min-h-[100px] flex flex-col justify-center">
                        <div className="flex items-center gap-2">
                            {isAprobado ? (
                                <CheckCircle className="w-5 h-5 text-emerald-500" />
                            ) : isRechazado ? (
                                <XCircle className="w-5 h-5 text-rose-500" />
                            ) : isPendiente ? (
                                <Clock className="w-5 h-5 text-amber-500" />
                            ) : (
                                <span className="font-bold text-slate-400 text-lg">≠</span>
                            )}
                            <span className={`font-medium ${
                                isAprobado ? 'text-emerald-500' : 
                                isRechazado ? 'text-rose-500' : 
                                isPendiente ? 'text-amber-500' : 
                                'text-slate-500'
                            }`}>
                                {data.estado || 'No aplica'}
                            </span>
                        </div>
                        
                        {(isAprobado || isRechazado) && (
                            <div className="space-y-1">
                                {data.usuario && (
                                    <div className="text-xs">
                                        <span className="font-bold text-slate-700">Por: </span>
                                        <span className="text-slate-500">{data.usuario}</span>
                                    </div>
                                )}
                                {data.fecha && (
                                    <div className="text-xs">
                                        <span className="font-bold text-slate-700">Fecha: </span>
                                        <span className="text-slate-500">
                                            {new Date(data.fecha).toLocaleString('es-ES', {
                                                day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                                            })}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="flex flex-col gap-6 px-4" style={{ maxWidth: '1200px' }}>
            {!isServiceOpen && (
                <div className="w-full bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center gap-3 text-amber-900 shadow-sm">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4 text-amber-700" />
                    </div>
                    <div>
                        <p className="text-xs font-black uppercase tracking-wider text-amber-900">Aprobaciones en Modo Solo Lectura</p>
                        <p className="text-xs font-medium text-amber-700">El servicio está cerrado. No es posible aprobar ni rechazar solicitudes ni modificar la orden de venta.</p>
                    </div>
                </div>
            )}
            <div className="flex flex-wrap items-start justify-start gap-8">
            {/* PRIMERA COLUMNA */}
            <div className="w-[300px] flex flex-col gap-6">
                <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-500 block">
                        {getDocumentLabel()}
                    </label>
                    <input
                        type="text"
                        value={documento}
                        onChange={(e) => setDocumento(e.target.value)}
                        placeholder="Ingrese el número..."
                        readOnly={!canApproveLogistica}
                        className={`w-full border p-2.5 rounded-lg text-sm bg-slate-50 text-slate-700 transition-all ${
                            canApproveLogistica ? 'border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand bg-white' : 'border-slate-200 cursor-not-allowed opacity-80'
                        }`}
                    />
                </div>
                
                <div className="space-y-2">
                    <label className="text-sm font-medium text-slate-500 block">
                        Observación
                    </label>
                    <input
                        type="text"
                        value={observacion}
                        onChange={(e) => setObservacion(e.target.value)}
                        placeholder="Observaciones..."
                        readOnly={!canApproveLogistica}
                        className={`w-full border p-2.5 rounded-lg text-sm bg-slate-50 text-slate-700 transition-all ${
                            canApproveLogistica ? 'border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand bg-white' : 'border-slate-200 cursor-not-allowed opacity-80'
                        }`}
                    />
                </div>

                <StatusCard 
                    title="Logistica" 
                    data={logistica}
                    canApprove={canApproveLogistica}
                    onApprove={() => handleLogisticaAction('Aprobado')}
                    onReject={() => handleLogisticaAction('Rechazado')}
                />
            </div>

            {/* SEGUNDA COLUMNA */}
            <div className="w-[300px] flex flex-col pt-3">
                <StatusCard 
                    title="Director comercial" 
                    data={director}
                    canApprove={canApproveDirector}
                    onApprove={() => handleDirectorAction('Aprobado')}
                    onReject={() => handleDirectorAction('Rechazado')}
                />
            </div>

            {/* TERCERA COLUMNA */}
            <div className="w-[300px] flex flex-col gap-2 pt-3">
                <label className="text-sm font-medium text-slate-500 block">
                    # de OV (Digitación - Ventas internas)
                </label>
                <div className="relative">
                    <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] text-slate-400 font-medium">Orden de venta...</span>
                    <input
                        type="text"
                        value={ordenVenta}
                        onChange={(e) => setOrdenVenta(e.target.value)}
                        placeholder="null"
                        readOnly={!isServiceOpen || !(currentUser?.rol === 'desarrollador' || currentUser?.rol === 'director_comercial' || currentUser?.rol === 'auxiliar_pedidos')}
                        className={`w-full border p-2.5 rounded-lg text-sm transition-all text-slate-700 ${
                            !isServiceOpen || !(currentUser?.rol === 'desarrollador' || currentUser?.rol === 'director_comercial' || currentUser?.rol === 'auxiliar_pedidos')
                                ? 'bg-slate-50 border-slate-200 cursor-not-allowed opacity-80'
                                : 'bg-white border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand'
                        }`}
                    />
                </div>
            </div>
            </div>
        </div>
    );
}

function ServiciosRelacionadosTab({ service }: { service: any }) {
    const [relacionados, setRelacionados] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    useEffect(() => {
        const fetchRelacionados = async () => {
            // First, make sure we have the service_parent_id (it might not be in the view)
            let parentId = service.service_parent_id;
            
            if (parentId === undefined) {
                const { data: sData } = await supabase
                    .from('Servicios')
                    .select('service_parent_id')
                    .eq('id', service.id)
                    .single();
                if (sData) parentId = sData.service_parent_id;
            }

            // Fetch both the parent and any children
            const query = supabase.from('Servicios').select('*');
            
            if (parentId && service.id) {
                query.or(`id.eq.${parentId},service_parent_id.eq.${service.id}`);
            } else if (service.id) {
                query.eq('service_parent_id', service.id);
            } else {
                setLoading(false);
                return;
            }

            const { data, error } = await query.neq('id', service.id);

            if (!error) {
                setRelacionados(data || []);
            }
            setLoading(false);
        };

        fetchRelacionados();
    }, [service.id, service.service_parent_id]);

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <Loader2 className="w-8 h-8 text-brand animate-spin" />
            </div>
        );
    }

    if (relacionados.length === 0) {
        return (
            <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center premium-shadow">
                <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                    <LinkIcon className="w-8 h-8 text-slate-200" />
                </div>
                <h3 className="text-lg font-bold text-slate-800 mb-2">Servicios Relacionados</h3>
                <p className="text-slate-500 font-medium">No hay servicios relacionados registrados.</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800">Servicios Relacionados</h3>
                <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-full">
                    {relacionados.length} {relacionados.length === 1 ? 'vínculo' : 'vínculos'}
                </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {relacionados.map((s) => (
                    <div 
                        key={s.id}
                        onClick={() => router.push(`/ver-servicio/${s.id}`)}
                        className="bg-white p-5 rounded-2xl border border-slate-200 hover:border-brand hover:shadow-md cursor-pointer transition-all flex items-center justify-between group"
                    >
                        <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] font-black text-brand uppercase tracking-wider px-2 py-0.5 bg-brand/5 rounded-md">
                                    {s.consecutivo}
                                </span>
                                {s.id === service.service_parent_id && (
                                    <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider px-2 py-0.5 bg-amber-50 rounded-md">
                                        Principal
                                    </span>
                                )}
                            </div>
                            <span className="text-sm font-bold text-slate-700 mt-1">{s.tipo_de_servicio}</span>
                            <span className="text-[11px] text-slate-400 font-medium">
                                {new Date(s.created_at).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' })}
                            </span>
                        </div>
                        <div className="w-10 h-10 bg-slate-50 group-hover:bg-brand/10 rounded-xl flex items-center justify-center transition-colors">
                            <ExternalLink className="w-5 h-5 text-slate-300 group-hover:text-brand transition-colors" />
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function SolicitudRepuestoTab({ service }: { service: any }) {
    return (
        <div className="bg-white rounded-3xl border border-slate-100 p-12 text-center premium-shadow">
            <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <SettingsIcon className="w-8 h-8 text-slate-200" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 mb-2">Solicitud de Repuesto</h3>
            <p className="text-slate-500 font-medium">No hay solicitudes de repuesto para este servicio.</p>
        </div>
    );
}
