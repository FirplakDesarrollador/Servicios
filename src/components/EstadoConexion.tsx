'use client';

import { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff } from 'lucide-react';

/** Avisa cuando se cae la conexión y cuando vuelve, en cualquier pantalla. */
export default function EstadoConexion() {
    const [estado, setEstado] = useState<'normal' | 'caida' | 'recuperada'>('normal');
    const reloj = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    useEffect(() => {
        const caida = () => { clearTimeout(reloj.current); setEstado('caida'); };
        const vuelta = () => { setEstado('recuperada'); reloj.current = setTimeout(() => setEstado('normal'), 3000); };
        if (!navigator.onLine) caida();
        window.addEventListener('offline', caida);
        window.addEventListener('online', vuelta);
        return () => {
            clearTimeout(reloj.current);
            window.removeEventListener('offline', caida);
            window.removeEventListener('online', vuelta);
        };
    }, []);

    return (
        <div role="status" className="aviso-conexion">
            {estado === 'caida' && (
                <p className="bg-[var(--c-negro)] text-white"><WifiOff className="w-4 h-4 shrink-0" aria-hidden /> Sin conexión. Espera a que vuelva antes de guardar.</p>
            )}
            {estado === 'recuperada' && (
                <p className="bg-emerald-600 text-white"><Wifi className="w-4 h-4 shrink-0" aria-hidden /> Conexión recuperada</p>
            )}
        </div>
    );
}
