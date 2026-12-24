'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { esRutaPublica } from '@/components/GuardaSesion';
import { enlaceDe, escucharNotificaciones, marcarLeida, quitarAviso, useNotificaciones } from '@/lib/notificaciones';

/** Escucha las notificaciones en cualquier pantalla y muestra las nuevas en una esquina. */
export default function AvisosNotificaciones() {
    const publica = esRutaPublica(usePathname() || '/');
    const [usuario, setUsuario] = useState<string | null>(null);
    const { avisos } = useNotificaciones();

    useEffect(() => {
        let activo = true;
        supabase.auth.getSession().then(({ data }) => { if (activo) setUsuario(data.session?.user.id ?? null); });
        const { data: sub } = supabase.auth.onAuthStateChange((_evento, sesion) => {
            if (activo) setUsuario(sesion?.user.id ?? null);
        });
        return () => { activo = false; sub.subscription.unsubscribe(); };
    }, []);

    const escucha = publica ? null : usuario;
    useEffect(() => (escucha ? escucharNotificaciones(escucha) : undefined), [escucha]);

    return (
        <div role="status" className="fixed right-3 top-[calc(env(safe-area-inset-top)+3.75rem)] z-[290] flex w-[min(22rem,calc(100vw-1.5rem))] flex-col gap-2 pointer-events-none">
            {avisos.map(({ clave, titulo, mensaje, notificacion: n }) => {
                const enlace = n && enlaceDe(n);
                const texto = (
                    <>
                        <span className="block text-sm font-bold leading-snug break-words">{titulo}</span>
                        {mensaje && <span className="mt-0.5 block text-xs leading-snug text-[var(--c-apagado)] line-clamp-2 break-words">{mensaje}</span>}
                        {enlace && <span className="mt-1.5 block text-xs font-bold text-[var(--c-oliva-texto)] underline underline-offset-2">Abrir {n.modulo}</span>}
                    </>
                );
                return (
                    <div key={clave} className="pointer-events-auto flex items-start gap-1 rounded-2xl border border-[var(--c-linea)] bg-[rgb(var(--sup))] p-3 pr-1.5 text-[var(--c-tinta)] shadow-xl">
                        {enlace ? (
                            <a href={enlace} target="_blank" rel="noopener" onClick={() => { marcarLeida(n.id); quitarAviso(clave); }} className="min-w-0 flex-1">{texto}</a>
                        ) : (
                            <div className="min-w-0 flex-1">{texto}</div>
                        )}
                        <button type="button" onClick={() => quitarAviso(clave)} aria-label="Cerrar aviso" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--c-apagado)] hover:text-[var(--luz-viva)]">
                            <X className="h-4 w-4" aria-hidden />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
