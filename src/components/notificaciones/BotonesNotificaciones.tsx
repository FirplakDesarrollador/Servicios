'use client';

import { createElement, useRef, useState } from 'react';
import {
    Bell, BellPlus, BellRing, CalendarCheck, CheckCheck, CircleCheck, FilePen, Loader2, MessageSquare,
    Package, Trash2, UserCheck, Wrench, X, type LucideIcon,
} from 'lucide-react';
import { fechaChat } from '@/lib/fechaChat';
import {
    alternarAvisosEquipo, cargarNotificaciones, enlaceDe, marcarLeida, useNotificaciones, verAnteriores, type Notificacion,
} from '@/lib/notificaciones';

const ICONOS: [RegExp, LucideIcon][] = [
    [/asignado/, UserCheck], [/creado|cerrado|terminada|aprobacion/, CircleCheck], [/^visita/, CalendarCheck],
    [/comentario/, MessageSquare], [/productos/, Package], [/eliminado/, Trash2], [/^radicado/, FilePen],
];
const iconoDe = (tipo: string) => ICONOS.find(([patron]) => patron.test(tipo))?.[1] ?? Wrench;

const BOTON = 'relative w-8 h-8 flex items-center justify-center rounded-lg text-white transition-all shadow-none';

function Fila({ n }: { n: Notificacion }) {
    const enlace = enlaceDe(n);
    const contenido = (
        <>
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--c-suave)] text-[var(--c-oliva-texto)]">
                {createElement(iconoDe(n.tipo), { className: 'h-4 w-4', 'aria-hidden': true })}
            </span>
            <span className="min-w-0 flex-1">
                <span className={`block text-[13px] leading-snug break-words ${n.leida_at ? 'font-medium' : 'font-bold'}`}>{n.titulo}</span>
                {n.mensaje && <span className="mt-0.5 block text-xs leading-snug text-[var(--c-apagado)] line-clamp-3 break-words">{n.mensaje}</span>}
                <time dateTime={n.created_at} className="mt-1 block text-[11px] text-[var(--c-apagado)] tabular-nums first-letter:uppercase">{fechaChat(n.created_at)}</time>
            </span>
            {!n.leida_at && (
                <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-red-500"><span className="sr-only">Sin leer</span></span>
            )}
        </>
    );
    const clase = 'flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[var(--c-suave)]';
    const leer = () => { if (!n.leida_at) marcarLeida(n.id); };
    return (
        <li className="border-t border-[var(--c-linea)]">
            {enlace
                ? <a href={enlace} target="_blank" rel="noopener" onClick={leer} className={clase}>{contenido}</a>
                : <button type="button" onClick={leer} className={clase}>{contenido}</button>}
        </li>
    );
}

/** Los dos botones del encabezado: avisos en este equipo y campana con la lista. */
export default function BotonesNotificaciones() {
    const { lista, sinLeer, hayMas, carga, enEquipo } = useNotificaciones();
    const panel = useRef<HTMLDialogElement>(null);
    const [soloSinLeer, setSoloSinLeer] = useState(false);
    const visibles = soloSinLeer ? lista.filter(n => !n.leida_at) : lista;
    const etiquetaEquipo = enEquipo ? 'Desactivar avisos en este equipo' : 'Activar avisos en este equipo';

    return (
        <>
            <button
                type="button" onClick={alternarAvisosEquipo} aria-label={etiquetaEquipo} title={etiquetaEquipo}
                className={`${BOTON} ${enEquipo ? 'bg-white/30 hover:bg-white/40' : 'bg-white/10 hover:bg-white/20'}`}
            >
                {enEquipo ? <BellRing className="w-4 h-4" aria-hidden /> : <BellPlus className="w-4 h-4" aria-hidden />}
            </button>
            <button
                type="button" onClick={() => { panel.current?.showModal(); cargarNotificaciones(); }} aria-haspopup="dialog" title="Notificaciones"
                aria-label={sinLeer ? `Notificaciones, ${sinLeer} sin leer` : 'Notificaciones'}
                className={`${BOTON} bg-white/10 hover:bg-white/20`}
            >
                <Bell className="w-4 h-4" aria-hidden />
                {sinLeer > 0 && (
                    <span aria-hidden className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-none tabular-nums">
                        {sinLeer > 99 ? '99+' : sinLeer}
                    </span>
                )}
            </button>

            <dialog
                ref={panel}
                aria-label="Notificaciones"
                onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
                className="fixed inset-auto right-3 top-[calc(env(safe-area-inset-top)+3.5rem)] m-0 w-[min(25rem,calc(100vw-1.5rem))] max-w-none overflow-hidden rounded-2xl border border-[var(--c-linea)] bg-[rgb(var(--sup))] p-0 text-[var(--c-tinta)] shadow-2xl backdrop:bg-black/20"
            >
                <div className="flex max-h-[min(38rem,calc(100dvh-5rem))] flex-col">
                    <div className="flex items-center justify-between gap-2 pl-4 pr-2 pt-2">
                        <h2 className="text-base font-bold">Notificaciones</h2>
                        <button type="button" onClick={() => panel.current?.close()} aria-label="Cerrar" className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--c-apagado)] hover:bg-[var(--c-suave)]">
                            <X className="h-4 w-4" aria-hidden />
                        </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-3">
                        <div className="flex gap-1">
                            {[false, true].map(v => (
                                <button
                                    key={String(v)} type="button" aria-pressed={soloSinLeer === v} onClick={() => setSoloSinLeer(v)}
                                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--c-apagado)] aria-pressed:bg-brand aria-pressed:text-white"
                                >
                                    {v ? `Sin leer${sinLeer ? ` (${sinLeer})` : ''}` : 'Todas'}
                                </button>
                            ))}
                        </div>
                        {sinLeer > 0 && (
                            <button type="button" onClick={() => marcarLeida()} className="flex items-center gap-1 text-xs font-semibold text-[var(--c-oliva-texto)] hover:underline">
                                <CheckCheck className="h-3.5 w-3.5" aria-hidden /> Marcar todas como leídas
                            </button>
                        )}
                    </div>
                    <div className="overflow-y-auto overscroll-contain">
                        {carga === 'error' && (
                            <div className="border-t border-[var(--c-linea)] px-4 py-6 text-center text-sm">
                                <p>No se pudieron cargar las notificaciones.</p>
                                <button type="button" onClick={cargarNotificaciones} className="mt-2 font-bold text-[var(--c-oliva-texto)] underline">Reintentar</button>
                            </div>
                        )}
                        {carga === 'cargando' && (
                            <div className="flex justify-center border-t border-[var(--c-linea)] py-8"><Loader2 className="h-6 w-6 animate-spin" aria-label="Cargando" /></div>
                        )}
                        {carga === 'lista' && visibles.length === 0 && (
                            <p className="border-t border-[var(--c-linea)] px-4 py-8 text-center text-sm text-[var(--c-apagado)]">
                                {soloSinLeer ? 'Estás al día: no tienes notificaciones sin leer.' : 'Aquí verás lo que pase con tus servicios y radicados.'}
                            </p>
                        )}
                        <ul>{visibles.map(n => <Fila key={n.id} n={n} />)}</ul>
                        {hayMas && (
                            <button type="button" onClick={verAnteriores} className="w-full border-t border-[var(--c-linea)] py-3 text-xs font-bold text-[var(--c-oliva-texto)] hover:bg-[var(--c-suave)]">Ver anteriores</button>
                        )}
                    </div>
                </div>
            </dialog>
        </>
    );
}
