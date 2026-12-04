'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

// Una pestaña abierta antes de un despliegue sigue usando la versión anterior al pasar de una página a
// otra (p. ej. no guarda datos nuevos como quién cerró el radicado, o falla con "Failed to load chunk").
// Este componente revisa si hay versión publicada nueva y, si la hay, recarga la página en el siguiente
// cambio de página: nunca en medio de lo que se esté escribiendo.

const VERSION_CARGADA = process.env.NEXT_PUBLIC_VERSION_APP || 'local';
const CADA_CUANTO_MS = 5 * 60 * 1000;

export default function VersionNueva() {
    const pathname = usePathname();
    const hayNueva = useRef(false);
    const primeraRuta = useRef(true);

    useEffect(() => {
        if (VERSION_CARGADA === 'local') return; // en desarrollo no aplica

        const revisar = async () => {
            if (hayNueva.current) return;
            try {
                const res = await fetch('/api/version', { cache: 'no-store' });
                if (!res.ok) return;
                const { version } = (await res.json()) as { version?: string };
                if (version && version !== 'local' && version !== VERSION_CARGADA) hayNueva.current = true;
            } catch {
                // Sin red: se revisa en el siguiente intento
            }
        };
        const alVolver = () => { if (document.visibilityState === 'visible') revisar(); };

        revisar();
        const intervalo = window.setInterval(revisar, CADA_CUANTO_MS);
        document.addEventListener('visibilitychange', alVolver);
        return () => {
            window.clearInterval(intervalo);
            document.removeEventListener('visibilitychange', alVolver);
        };
    }, []);

    // Cambio de página con versión nueva publicada: recargar trae la nueva
    useEffect(() => {
        if (primeraRuta.current) { primeraRuta.current = false; return; }
        if (hayNueva.current) window.location.reload();
    }, [pathname]);

    return null;
}
