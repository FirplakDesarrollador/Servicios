'use client';

import { useEffect, useRef, type CSSProperties } from 'react';
import type { Casita } from './motor';

const CONTORNO = 'M390 22.5H610L965.5 977.5H783.5L500 215.5L216.5 977.5H34.5ZM500 696L605.5 977.5H394.5Z';

/** Logo plano: es lo que se ve mientras carga el 3D, o si el equipo no lo soporta. */
export function CasitaPlana({ className = '' }: { className?: string }) {
    return (
        <svg viewBox="0 0 1000 1000" width="40" height="40" className={className} fill="currentColor" role="img" aria-label="FIRPLAK">
            <path d={CONTORNO} />
        </svg>
    );
}

interface PropsLienzo {
    className?: string;
    style?: CSSProperties;
    escala: number;
    centro?: number;
    armar?: boolean;
    reflejo?: boolean;
    girar?: boolean;
    alerta?: boolean;
    fps?: 30 | 60;
    /** Sigue donde iba la pantalla de carga anterior */
    continua?: boolean;
    /** Recibe el lienzo ya montado; la función que devuelva se llama al quitarlo */
    alMontar?: (cv: HTMLCanvasElement, casita: Casita) => (() => void) | void;
}

/** El lienzo se crea dentro del efecto: al desmontar se libera su contexto y no se puede reutilizar. */
function Lienzo({ className, style, escala, centro, armar = false, reflejo = false, girar = false, alerta = false, fps = 60, continua = false, alMontar }: PropsLienzo) {
    const nido = useRef<HTMLSpanElement>(null);
    const casita = useRef<Casita | null>(null);
    const montar = useRef(alMontar);

    useEffect(() => {
        const caja = nido.current;
        if (!caja) return;
        let quitar: (() => void) | void;
        let vivo = true;
        import('./motor').then(({ crearCasita }) => {
            if (!vivo) return;
            const cv = document.createElement('canvas');
            cv.setAttribute('aria-hidden', 'true');
            caja.append(cv);
            casita.current = crearCasita(cv, { escala, centro, armar, reflejo, girar, fps, desde: continua && reciente() ? salida?.avance : 0 });
            if (!casita.current) { cv.remove(); return; }
            caja.dataset.lista = '';
            quitar = montar.current?.(cv, casita.current);
        });
        return () => {
            vivo = false;
            quitar?.();
            casita.current?.destruir();
            casita.current = null;
            caja.querySelector('canvas')?.remove();
            delete caja.dataset.lista;
        };
    }, [escala, centro, armar, reflejo, girar, fps, continua]);

    useEffect(() => { casita.current?.alerta(alerta); }, [alerta]);

    return (
        <span ref={nido} className={`casita ${className ?? ''}`} style={style}>
            <CasitaPlana />
        </span>
    );
}

/** La casita grande del menú y de los indicadores. Se arma con puntos de luz y se puede girar. */
export function CasitaGrande({ className = '', alerta, escala = .6, centro = .56 }: { className?: string; alerta?: boolean; escala?: number; centro?: number }) {
    return <Lienzo className={`casita-grande ${className}`} escala={escala} centro={centro} armar reflejo girar alerta={alerta} />;
}

// Dónde y cómo quedó la casita de la última pantalla de carga: la del encabezado sale volando desde ahí,
// y si sigue otra carga (primero la sesión, luego los datos) continúa armándose sin empezar de nuevo
let salida: { x: number; y: number; lado: number; hora: number; avance: number } | null = null;
const reciente = () => !!salida && performance.now() - salida.hora < 700;

const vuela = (cv: HTMLCanvasElement, casita: Casita) => {
    const s = salida;
    salida = null;
    if (!s || performance.now() - s.hora > 700 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = cv.getBoundingClientRect();
    if (!r.width) return;
    const veces = s.lado / r.width;
    casita.resolucion(Math.min(veces, 6));
    const viaje = cv.animate(
        [{ transform: `translate(${s.x - r.left - r.width / 2}px, ${s.y - r.top - r.height / 2}px) scale(${veces})` }, { transform: 'none' }],
        { duration: 950, easing: 'cubic-bezier(.65, 0, .2, 1)' },
    );
    const llega = () => casita.resolucion(1);
    viaje.onfinish = llega;
    viaje.oncancel = llega;
    return () => { viaje.onfinish = viaje.oncancel = null; viaje.cancel(); };
};

/** La casita del encabezado de cada módulo. */
export function CasitaMini({ className = '' }: { className?: string }) {
    return <Lienzo className={`casita-mini ${className}`} escala={.72} fps={30} alMontar={vuela} />;
}

const recuerda = (cv: HTMLCanvasElement, casita: Casita) => () => {
    const r = cv.getBoundingClientRect();
    if (r.width) salida = { x: r.left + r.width / 2, y: r.top + r.height / 2, lado: Math.min(r.width, r.height), hora: performance.now(), avance: casita.avance() };
};

/** Pantalla de carga: la casita se arma mientras llegan los datos. */
export function CargaCasita({ texto }: { texto?: string }) {
    return (
        <div className="carga-casita" role="status">
            <Lienzo className="casita-carga" escala={.62} armar continua alMontar={recuerda} />
            <p>{texto ?? <span className="sr-only">Cargando</span>}</p>
        </div>
    );
}

/** Carga dentro de una sección: el logo plano con un destello que lo recorre. */
export function CargaEnLinea({ texto }: { texto?: string }) {
    return (
        <div className="carga-linea" role="status">
            <span className="carga-logo"><CasitaPlana /></span>
            <p>{texto ?? <span className="sr-only">Cargando</span>}</p>
        </div>
    );
}
