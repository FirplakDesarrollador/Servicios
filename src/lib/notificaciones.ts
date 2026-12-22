import { useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Notificaciones del usuario. Las crean los triggers de supabase/create_notificaciones.sql;
 * aquí solo se leen, se marcan como leídas y se escuchan en tiempo real.
 */
export interface Notificacion {
    id: number;
    created_at: string;
    tipo: string;
    titulo: string;
    mensaje: string;
    modulo: 'servicio' | 'radicado';
    /** null cuando el servicio se eliminó: no hay nada que abrir */
    referencia_id: number | null;
    consecutivo: string | null;
    leida_at: string | null;
}

export interface Aviso { clave: string; titulo: string; mensaje: string; notificacion?: Notificacion }

interface Estado {
    lista: Notificacion[];
    sinLeer: number;
    hayMas: boolean;
    carga: 'cargando' | 'lista' | 'error';
    avisos: Aviso[];
    /** Avisos del sistema operativo activados en este navegador */
    enEquipo: boolean;
}

const COLUMNAS = 'id, created_at, tipo, titulo, mensaje, modulo, referencia_id, consecutivo, leida_at';
const POR_PAGINA = 30;
const MAX_AVISOS = 3;
const DURACION_AVISO_MS = 9000;
const CLAVE_EQUIPO = 'notificaciones-equipo';

const INICIAL: Estado = { lista: [], sinLeer: 0, hayMas: false, carga: 'cargando', avisos: [], enEquipo: false };
let estado: Estado = INICIAL;
let usuario: string | null = null;
let limite = POR_PAGINA;
const oyentes = new Set<() => void>();

const cambiar = (parcial: Partial<Estado>) => {
    estado = { ...estado, ...parcial };
    oyentes.forEach(f => f());
};
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

export const useNotificaciones = () => useSyncExternalStore(suscribir, () => estado, () => INICIAL);

export const enlaceDe = (n: Notificacion): string | null =>
    n.referencia_id === null ? null : `/${n.modulo === 'servicio' ? 'ver-servicio' : 'ver-registro'}/${n.referencia_id}`;

export async function cargarNotificaciones() {
    const de = usuario;
    if (!de) return;
    const [filas, conteo] = await Promise.all([
        supabase.from('notificaciones').select(COLUMNAS).eq('destinatario', de).order('id', { ascending: false }).limit(limite + 1),
        supabase.from('notificaciones').select('id', { count: 'exact', head: true }).eq('destinatario', de).is('leida_at', null),
    ]);
    if (usuario !== de) return; // cambió la sesión mientras cargaba
    if (filas.error || conteo.error) {
        console.error('Error cargando notificaciones:', filas.error || conteo.error);
        cambiar({ carga: 'error' });
        return;
    }
    const lista = (filas.data || []) as Notificacion[];
    cambiar({ lista: lista.slice(0, limite), hayMas: lista.length > limite, sinLeer: conteo.count ?? 0, carga: 'lista' });
}

export function verAnteriores() {
    limite += POR_PAGINA;
    return cargarNotificaciones();
}

/** Marca una como leída; sin id, todas. */
export async function marcarLeida(id?: number) {
    if (!usuario) return;
    const ahora = new Date().toISOString();
    const toca = (n: Notificacion) => !n.leida_at && (id === undefined || n.id === id);
    cambiar({
        lista: estado.lista.map(n => toca(n) ? { ...n, leida_at: ahora } : n),
        sinLeer: id === undefined ? 0 : Math.max(0, estado.sinLeer - estado.lista.filter(toca).length),
    });
    let consulta = supabase.from('notificaciones').update({ leida_at: ahora }).eq('destinatario', usuario).is('leida_at', null);
    if (id !== undefined) consulta = consulta.eq('id', id);
    const { error } = await consulta;
    if (error) {
        console.error('Error marcando la notificación como leída:', error);
        cargarNotificaciones();
    }
}

export const quitarAviso = (clave: string) => cambiar({ avisos: estado.avisos.filter(a => a.clave !== clave) });

function avisar(aviso: Aviso) {
    cambiar({ avisos: [aviso, ...estado.avisos.filter(a => a.clave !== aviso.clave)].slice(0, MAX_AVISOS) });
    setTimeout(() => quitarAviso(aviso.clave), DURACION_AVISO_MS);
}

const equipoSoportado = () => typeof window !== 'undefined' && 'Notification' in window;

function avisarEnEquipo(n: Notificacion) {
    if (!estado.enEquipo || !equipoSoportado() || document.visibilityState === 'visible') return;
    try {
        // El tag evita que se repita si hay varias pestañas abiertas
        const aviso = new Notification(n.titulo, { body: n.mensaje, tag: `firplak-${n.id}`, icon: '/favicon.ico' });
        aviso.onclick = () => {
            const enlace = enlaceDe(n);
            window.focus();
            if (enlace) { window.open(enlace, '_blank'); marcarLeida(n.id); }
            aviso.close();
        };
    } catch {
        // Si el navegador deja de permitirlo, queda el de la campana
    }
}

/** Activa o desactiva los avisos del sistema operativo en este navegador. */
export async function alternarAvisosEquipo() {
    const decir = (titulo: string, mensaje: string) => avisar({ clave: 'equipo', titulo, mensaje });
    if (!equipoSoportado()) {
        decir('Este navegador no permite avisos en el equipo', 'Las notificaciones te siguen llegando a la campana.');
        return;
    }
    if (estado.enEquipo) {
        localStorage.removeItem(CLAVE_EQUIPO);
        cambiar({ enEquipo: false });
        decir('Avisos en este equipo desactivados', 'Las notificaciones te siguen llegando a la campana.');
        return;
    }
    if (await Notification.requestPermission() !== 'granted') {
        decir('El navegador tiene bloqueados los avisos', 'Para activarlos, permite las notificaciones de este sitio desde el icono junto a la dirección web.');
        return;
    }
    try {
        // Android da el permiso pero no deja mostrar el aviso desde la página: se comprueba antes de decir que quedó
        new Notification('Así te llegarán los avisos', { body: 'Firplak Servicios', tag: 'firplak-prueba', icon: '/favicon.ico' });
    } catch {
        decir('Este navegador no permite avisos en el equipo', 'Las notificaciones te siguen llegando a la campana.');
        return;
    }
    localStorage.setItem(CLAVE_EQUIPO, '1');
    cambiar({ enEquipo: true });
    decir('Avisos en este equipo activados', 'Te avisará aunque estés en otra ventana, mientras tengas la aplicación abierta.');
}

/** Empieza a escuchar las notificaciones del usuario. Devuelve la función para dejar de hacerlo. */
export function escucharNotificaciones(idUsuario: string) {
    usuario = idUsuario;
    limite = POR_PAGINA;
    cambiar({ ...INICIAL, enEquipo: equipoSoportado() && Notification.permission === 'granted' && localStorage.getItem(CLAVE_EQUIPO) === '1' });

    let espera: ReturnType<typeof setTimeout> | undefined;
    const recargarPronto = () => { clearTimeout(espera); espera = setTimeout(cargarNotificaciones, 400); };
    const filtro = { schema: 'public', table: 'notificaciones', filter: `destinatario=eq.${idUsuario}` };
    const canal = supabase
        .channel(`notificaciones-${idUsuario}`)
        .on('postgres_changes', { event: 'INSERT', ...filtro }, ({ new: fila }) => {
            const n = fila as Notificacion;
            avisar({ clave: String(n.id), titulo: n.titulo, mensaje: n.mensaje, notificacion: n });
            avisarEnEquipo(n);
            recargarPronto();
        })
        // Se leyó en otra pestaña o equipo
        .on('postgres_changes', { event: 'UPDATE', ...filtro }, recargarPronto)
        // Al conectar (y al reconectar) trae lo que haya llegado sin conexión
        .subscribe(s => { if (s === 'SUBSCRIBED') recargarPronto(); });

    const alVolver = () => { if (document.visibilityState === 'visible') recargarPronto(); };
    document.addEventListener('visibilitychange', alVolver);
    cargarNotificaciones();

    return () => {
        clearTimeout(espera);
        document.removeEventListener('visibilitychange', alVolver);
        supabase.removeChannel(canal);
        usuario = null;
        cambiar(INICIAL);
    };
}
