'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Correo y contraseña para entregarle a la persona, con botones para copiarlos y cerrar. */
export default function DatosAcceso({ correo, contrasena, onCerrar }: { correo: string; contrasena: string; onCerrar: () => void }) {
    const [copia, setCopia] = useState<'copiado' | 'fallo' | null>(null);

    const copiar = async () => {
        try {
            await navigator.clipboard.writeText(`Portal de Servicios FIRPLAK\n${window.location.origin}\nCorreo: ${correo}\nContraseña: ${contrasena}`);
            setCopia('copiado');
        } catch {
            setCopia('fallo');
        }
    };

    return (
        <>
            <p className="text-sm text-slate-600">Entrégale estos datos. La contraseña no se vuelve a mostrar.</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl bg-slate-50 p-4 text-sm">
                <dt className="text-slate-500">Correo</dt>
                <dd className="break-all font-medium">{correo}</dd>
                <dt className="text-slate-500">Contraseña</dt>
                <dd className="break-all font-medium">{contrasena}</dd>
            </dl>
            {copia === 'fallo' && <p role="alert" className="text-sm text-red-700">No se pudo copiar. Selecciona los datos y cópialos a mano.</p>}
            <div className="flex justify-end gap-2">
                <button type="button" onClick={copiar} className="boton-2">
                    {copia === 'copiado' ? <Check /> : <Copy />} {copia === 'copiado' ? 'Copiado' : 'Copiar datos'}
                </button>
                <button type="button" onClick={onCerrar} className="boton">Listo</button>
            </div>
        </>
    );
}
