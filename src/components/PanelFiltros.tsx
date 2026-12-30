'use client';

import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';

interface Props {
    children: ReactNode;
    /** Cuántos filtros hay puestos: se ve aunque el panel esté cerrado */
    activos?: number;
    className?: string;
    /** Clases del contenedor de los filtros. Con `md:contents` conservan su lugar en la cuadrícula del escritorio */
    interior?: string;
}

/**
 * En el celular guarda los filtros detrás de un botón para que los resultados se vean de entrada.
 * Desde 768 px los filtros quedan siempre a la vista, como antes.
 */
export default function PanelFiltros({ children, activos = 0, className = '', interior = 'md:block' }: Props) {
    const [abierto, setAbierto] = useState(false);
    const id = useId();
    return (
        <div className={className}>
            <button
                type="button"
                onClick={() => setAbierto(a => !a)}
                aria-expanded={abierto}
                aria-controls={id}
                className="md:hidden w-full min-h-[48px] flex items-center gap-2 px-4 rounded-xl border border-border bg-white text-sm font-semibold text-brand"
            >
                <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden />
                Filtros
                {activos > 0 && <span className="min-w-[22px] px-1.5 py-0.5 rounded-full bg-brand text-white text-xs tabular-nums text-center">{activos}</span>}
                <ChevronDown className={`w-4 h-4 ml-auto transition-transform ${abierto ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            <div id={id} className={`${abierto ? 'mt-4 md:mt-0' : 'max-md:hidden'} ${interior}`}>{children}</div>
        </div>
    );
}
