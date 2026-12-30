'use client';

import { useEffect } from 'react';

const CON_LUZ = 'button, a[href], [role="button"], .bg-white, .enterprise-card, .tarjeta-luz';
const BOTON = 'button, a[href], [role="button"]';

/**
 * Le dice al CSS dónde está el cursor dentro de cada botón y tarjeta (--x, --y) para que se iluminen
 * justo ahí. Un solo oyente para toda la app; con pantalla táctil no hace nada.
 */
export default function LuzCursor() {
    useEffect(() => {
        let pendiente = 0;
        let evento: PointerEvent | null = null;

        const pinta = () => {
            pendiente = 0;
            if (!evento) return;
            for (let el = evento.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
                if (!el.matches?.(CON_LUZ)) continue;
                const r = el.getBoundingClientRect();
                // Con zoom (densidad de Indicadores) el tamaño en pantalla no es el del CSS
                const z = r.width / (el.offsetWidth || r.width) || 1;
                el.style.setProperty('--x', `${Math.round((evento.clientX - r.left) / z)}px`);
                el.style.setProperty('--y', `${Math.round((evento.clientY - r.top) / z)}px`);
            }
        };
        const alMover = (e: PointerEvent) => {
            if (e.pointerType === 'touch') return;
            evento = e;
            pendiente ||= requestAnimationFrame(pinta);
        };
        // pathLength=1 permite que el CSS vuelva a dibujar el icono sin saber cuánto mide cada trazo
        const alEntrar = (e: PointerEvent) => {
            const boton = (e.target as Element | null)?.closest?.(BOTON);
            if (!boton || e.pointerType === 'touch') return;
            boton.querySelectorAll('svg.lucide > :not([pathLength])').forEach(t => t.setAttribute('pathLength', '1'));
        };

        document.addEventListener('pointermove', alMover, { passive: true });
        document.addEventListener('pointerover', alEntrar, { passive: true });
        return () => {
            cancelAnimationFrame(pendiente);
            document.removeEventListener('pointermove', alMover);
            document.removeEventListener('pointerover', alEntrar);
        };
    }, []);
    return null;
}
