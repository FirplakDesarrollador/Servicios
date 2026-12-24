'use client';

import { useEffect } from 'react';

/**
 * En el celular cada fila de una tabla se ve como una tarjeta (ver "Tablas como tarjetas" en
 * globals.css). El CSS necesita saber el nombre de cada columna: aquí se copia del encabezado a
 * cada celda en `data-columna`. Así todas las tablas funcionan sin repetir los nombres a mano.
 * Una tabla que deba seguir siendo tabla se marca con data-tabla="fija".
 */
const CELULAR = '(max-width: 767px)';

function rotular(tabla: HTMLTableElement) {
    if (tabla.dataset.tabla === 'fija' || !tabla.tHead?.rows.length) return;
    const columnas: string[] = [];
    for (const th of Array.from(tabla.tHead.rows[tabla.tHead.rows.length - 1].cells)) {
        const nombre = (th.innerText || th.textContent || '').replace(/\s+/g, ' ').trim();
        for (let i = 0; i < th.colSpan; i++) columnas.push(nombre);
    }
    for (const cuerpo of [...Array.from(tabla.tBodies), ...(tabla.tFoot ? [tabla.tFoot] : [])]) {
        for (const fila of Array.from(cuerpo.rows)) {
            let i = 0;
            for (const celda of Array.from(fila.cells)) {
                // Una celda que ocupa varias columnas es un mensaje o un detalle: va a lo ancho y sin nombre
                const nombre = celda.colSpan > 1 ? '' : columnas[i] || '';
                if (celda.dataset.columna !== nombre) celda.dataset.columna = nombre;
                i += celda.colSpan;
            }
        }
    }
    if (tabla.dataset.tarjetas !== 'si') tabla.dataset.tarjetas = 'si';
}

export default function TablasMovil() {
    useEffect(() => {
        const consulta = window.matchMedia(CELULAR);
        let cuadro = 0;
        const revisar = () => {
            cuadro = 0;
            document.querySelectorAll('table').forEach(rotular);
        };
        const pedir = () => { if (!cuadro) cuadro = requestAnimationFrame(revisar); };
        const observador = new MutationObserver(cambios => {
            const tocaTabla = cambios.some(c =>
                (c.target as Element).closest?.('table') ||
                Array.from(c.addedNodes).some(n => n instanceof Element && (n.matches('table') || n.querySelector('table'))));
            if (tocaTabla) pedir();
        });
        const ajustar = () => {
            observador.disconnect();
            if (!consulta.matches) return;
            observador.observe(document.body, { childList: true, subtree: true });
            pedir();
        };
        ajustar();
        consulta.addEventListener('change', ajustar);
        return () => {
            observador.disconnect();
            consulta.removeEventListener('change', ajustar);
            cancelAnimationFrame(cuadro);
        };
    }, []);
    return null;
}
