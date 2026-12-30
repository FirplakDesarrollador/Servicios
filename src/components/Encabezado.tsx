'use client';

import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CasitaMini } from '@/components/casita/Casita';

interface Props {
    titulo: ReactNode;
    /** Línea corta debajo del título */
    detalle?: ReactNode;
    volver?: () => void;
    etiquetaVolver?: string;
    /** Acciones de la derecha */
    children?: ReactNode;
    /** Pestañas debajo de la fila principal */
    pestanas?: ReactNode;
    /** Clases del encabezado: posición y capa */
    className?: string;
    /** Ancho del contenido, para que quede alineado con la página */
    interior?: string;
}

/** Encabezado de los módulos: volver, la casita en 3D y el título. */
export default function Encabezado({ titulo, detalle, volver, etiquetaVolver = 'Volver al inicio', children, pestanas, className = 'sticky top-0 z-40', interior = 'max-w-7xl mx-auto px-3 md:px-8' }: Props) {
    return (
        <header className={`encabezado ${className}`}>
            <div className={`encabezado-fila ${interior}`}>
                {volver && (
                    <button type="button" onClick={volver} aria-label={etiquetaVolver} title={etiquetaVolver} className="regresar rounded-full">
                        <ArrowLeft />
                    </button>
                )}
                <CasitaMini />
                <div className="min-w-0 flex-1">
                    <h1>{titulo}</h1>
                    {detalle && <p>{detalle}</p>}
                </div>
                {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
            </div>
            {pestanas}
        </header>
    );
}
