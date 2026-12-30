'use client';

import type { ChangeEvent, ReactNode } from 'react';
import { Camera } from 'lucide-react';

interface Props {
    /** El mismo manejador del campo de archivos del formulario */
    onChange: (e: ChangeEvent<HTMLInputElement>) => void;
    disabled?: boolean;
    className?: string;
    children?: ReactNode;
}

/**
 * Abre directamente la cámara trasera. Solo aparece en pantallas táctiles: en Android, un campo que
 * también acepta PDF o video suele abrir los archivos sin ofrecer la cámara.
 */
export default function BotonCamara({ onChange, disabled = false, className = '', children = 'Tomar foto' }: Props) {
    return (
        <label className={`solo-tactil relative items-center justify-center gap-2 min-h-[48px] px-4 rounded-xl border border-border bg-white text-sm font-semibold text-brand ${disabled ? 'opacity-50 pointer-events-none' : 'cursor-pointer'} ${className}`}>
            <Camera className="w-5 h-5 shrink-0" aria-hidden />
            {children}
            <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={disabled}
                className="sr-only"
                // Permite tomar otra foto seguida: sin esto, el mismo nombre de archivo no avisa el cambio
                onClick={(e) => { e.currentTarget.value = ''; }}
                onChange={onChange}
            />
        </label>
    );
}
