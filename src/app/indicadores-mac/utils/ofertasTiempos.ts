// Tiempo de "oferta confirmada" a "orden de venta creada". Definición única para la hoja Ofertas.
// Fuente: API SAP /tiempo (registro de cambios de la oferta + orden que salió de ella).
import { claveGrupo, etiquetaGrupo, aFecha, aClave, type Agrupacion } from './ofertasMetricas';

/** Fila tal como la devuelve la API SAP /tiempo. Fechas en hora de Colombia, sin zona. */
export interface FilaApiTiempo {
    'Oferta de venta': number;
    'Versión': number;
    'Fecha y hora del cambio': string;
    'Estado anterior': string | null;
    'Estado nuevo': string | null;
    'Orden de venta': number | null;
    'Fecha creación orden': string | null;
    'Tiempo hasta la orden': string | null;
}

export interface TiempoOferta {
    /** Número de la oferta (DocNum). */
    docNum: number;
    /** Confirmación que dio paso a la orden (o la última, si aún no hay orden). 'AAAA-MM-DDTHH:mm:ss'. */
    confirmada: string;
    orden: number | null;
    ordenCreada: string | null;
    /** Horas calendario de la confirmación a la creación de la orden; null sin orden o si la orden fue antes. */
    horas: number | null;
    /** La orden se creó antes de marcar la oferta como confirmada. */
    ordenAntes: boolean;
    /** Estado con el que quedó la oferta en su último cambio. */
    estadoActual: string;
}

const HORA_MS = 3600000;
const ms = (s: string) => aFecha(s.slice(0, 10)).getTime() + horaDelDia(s);
function horaDelDia(s: string) {
    const [h = 0, m = 0, seg = 0] = (s.slice(11, 19) || '0:0:0').split(':').map(Number);
    return ((h * 60 + m) * 60 + seg) * 1000;
}
/** Horas entre dos fechas 'AAAA-MM-DDTHH:mm:ss' de la misma zona (sin depender de la del servidor). */
export const horasEntre = (desde: string, hasta: string) => (ms(hasta) - ms(desde)) / HORA_MS;

/**
 * Una fila por oferta confirmada. Si se confirmó varias veces (volvió a Pendiente), cuenta la última
 * confirmación antes de crear la orden; sin orden, la última confirmación.
 */
export function procesarTiempos(filas: FilaApiTiempo[]): TiempoOferta[] {
    const porOferta = new Map<number, FilaApiTiempo[]>();
    for (const f of filas) {
        const n = Number(f['Oferta de venta']);
        if (!n || !f['Fecha y hora del cambio']) continue;
        const lista = porOferta.get(n);
        if (lista) lista.push(f);
        else porOferta.set(n, [f]);
    }
    const res: TiempoOferta[] = [];
    for (const [docNum, cambios] of porOferta) {
        cambios.sort((a, b) => a['Fecha y hora del cambio'].localeCompare(b['Fecha y hora del cambio']));
        const confirmaciones = cambios.filter((c) => c['Estado nuevo'] === 'Confirmada');
        if (!confirmaciones.length) continue;
        const conOrden = cambios.find((c) => c['Orden de venta'] && c['Fecha creación orden']);
        const orden = conOrden ? Number(conOrden['Orden de venta']) : null;
        const ordenCreada = conOrden ? String(conOrden['Fecha creación orden']) : null;
        let base = confirmaciones[confirmaciones.length - 1];
        let ordenAntes = false;
        if (ordenCreada) {
            const previas = confirmaciones.filter((c) => c['Fecha y hora del cambio'] <= ordenCreada);
            if (previas.length) base = previas[previas.length - 1];
            else { base = confirmaciones[0]; ordenAntes = true; }
        }
        const confirmada = base['Fecha y hora del cambio'];
        res.push({
            docNum,
            confirmada,
            orden,
            ordenCreada,
            horas: ordenCreada && !ordenAntes ? Math.max(0, horasEntre(confirmada, ordenCreada)) : null,
            ordenAntes,
            estadoActual: cambios[cambios.length - 1]['Estado nuevo'] || '',
        });
    }
    return res.sort((a, b) => a.confirmada.localeCompare(b.confirmada));
}

/** Rangos de tiempo para las barras apiladas. */
export const RANGOS_TIEMPO = [
    { clave: 'Menos de 2 h', max: 2, color: 'var(--serie-oliva)' },
    { clave: '2 a 8 h', max: 8, color: 'var(--serie-petroleo)' },
    { clave: '8 a 24 h', max: 24, color: 'var(--serie-arena)' },
    { clave: '1 a 3 días', max: 72, color: 'var(--serie-navy)' },
    { clave: 'Más de 3 días', max: Infinity, color: 'var(--c-alerta)' },
] as const;
export const rangoDe = (h: number) => RANGOS_TIEMPO.find((r) => h < r.max)!.clave;

const mediana = (xs: number[]) => {
    if (!xs.length) return null;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Confirmada que sigue sin orden y no se devolvió ni se canceló. */
export const esperandoOrden = (t: TiempoOferta) => !t.orden && t.estadoActual === 'Confirmada';

export function resumenTiempos(xs: TiempoOferta[], ahora: string) {
    const horas = xs.map((t) => t.horas).filter((h): h is number => h !== null);
    const sinOrden = xs.filter(esperandoOrden);
    const esperas = sinOrden.map((t) => horasEntre(t.confirmada, ahora));
    return {
        confirmadas: xs.length,
        conOrden: horas.length,
        mediana: mediana(horas),
        promedio: horas.length ? horas.reduce((a, b) => a + b, 0) / horas.length : null,
        en24: horas.filter((h) => h <= 24).length,
        sinOrden: sinOrden.length,
        esperaMaxima: esperas.length ? Math.max(...esperas) : null,
        ordenAntes: xs.filter((t) => t.ordenAntes).length,
    };
}

/** Por día, semana o mes de la confirmación: cuántas órdenes en cada rango de tiempo y la mediana. */
export function serieTiempos(xs: TiempoOferta[], g: Agrupacion, desde: string, hasta: string) {
    const grupos = new Map<string, number[]>();
    // Periodos vacíos también se muestran, para no esconder días sin órdenes
    for (let f = aFecha(desde); f <= aFecha(hasta); f = new Date(f.getFullYear(), f.getMonth(), f.getDate() + 1)) {
        const c = claveGrupo(aClave(f), g);
        if (!grupos.has(c)) grupos.set(c, []);
    }
    for (const t of xs) {
        if (t.horas === null) continue;
        const c = claveGrupo(t.confirmada.slice(0, 10), g);
        grupos.get(c)?.push(t.horas);
    }
    return [...grupos.entries()].map(([clave, hs]) => {
        const fila: Record<string, string | number | null> = { clave, etiqueta: etiquetaGrupo(clave, g), Mediana: mediana(hs) };
        for (const r of RANGOS_TIEMPO) fila[r.clave] = hs.filter((h) => rangoDe(h) === r.clave).length;
        return fila;
    });
}
