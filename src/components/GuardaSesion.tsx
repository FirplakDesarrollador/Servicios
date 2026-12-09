'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

// Paginas que se abren sin iniciar sesion: el login, la vuelta de Microsoft y
// las que se le envian al cliente final (formulario y consulta de estado).
const RUTAS_PUBLICAS = ['/login', '/auth', '/formulario-cliente', '/consultar-estado'];

export function esRutaPublica(ruta: string): boolean {
    return RUTAS_PUBLICAS.some(p => ruta === p || ruta.startsWith(p + '/'));
}

/** Solo rutas internas de la app: evita que ?next= mande a otro sitio. */
export function destinoSeguro(next: string | null | undefined): string {
    if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
    if (next === '/login' || next.startsWith('/login?') || next.startsWith('/login/')) return '/';
    return next;
}

/**
 * No muestra ninguna pagina interna sin sesion: si alguien abre un enlace
 * (ej. /indicadores-mac) sin haber iniciado sesion, lo manda al login y,
 * al entrar, lo devuelve a la pagina del enlace.
 */
export default function GuardaSesion({ children }: { children: React.ReactNode }) {
    const ruta = usePathname() || '/';
    const router = useRouter();
    const publica = esRutaPublica(ruta);
    const [conSesion, setConSesion] = useState<boolean | null>(null);

    useEffect(() => {
        let activo = true;
        supabase.auth.getSession().then(({ data }) => {
            if (activo) setConSesion(!!data.session);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_evento, sesion) => {
            if (activo) setConSesion(!!sesion);
        });
        return () => { activo = false; sub.subscription.unsubscribe(); };
    }, []);

    useEffect(() => {
        if (publica || conSesion !== false) return;
        const destino = ruta + window.location.search;
        router.replace(destino === '/' ? '/login' : `/login?next=${encodeURIComponent(destino)}`);
    }, [publica, conSesion, ruta, router]);

    if (publica || conSesion) return <>{children}</>;

    return (
        <div className="min-h-screen flex items-center justify-center">
            <Loader2 className="w-10 h-10 animate-spin text-brand" aria-label="Verificando sesión" />
        </div>
    );
}
