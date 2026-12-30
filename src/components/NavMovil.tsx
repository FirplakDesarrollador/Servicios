'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { House, LayoutGrid, LogOut, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { esRutaPublica } from '@/components/GuardaSesion';
import { PanelApariencia } from '@/components/Apariencia';
import { borrarBorradores } from '@/lib/useBorrador';
import { moduloDeRuta, modulosPrincipales, modulosVisibles, nombreDe, rutaDe } from '@/lib/modulos';

// El portal se elige al iniciar sesión, en otra pantalla: basta con volver a leerlo en cada render
const sinSuscripcion = () => () => { };
const leerEsCliente = () => localStorage.getItem('portalType') === 'cliente';

/**
 * Menú inferior fijo para celular y tableta (menos de 1024 px). Vive en el layout, así que no se
 * pierde ni se recarga al cambiar de módulo. Solo muestra los módulos que el usuario ya tiene
 * permitidos en Usuarios.acceso_a_modulos: no da acceso a nada nuevo.
 */
export default function NavMovil() {
    const ruta = usePathname() || '/';
    const router = useRouter();
    const [usuario, setUsuario] = useState<string | null>(null);
    const [permisos, setPermisos] = useState<string[]>([]);
    const [rol, setRol] = useState('');
    const esCliente = useSyncExternalStore(sinSuscripcion, leerEsCliente, () => false);
    const [abierto, setAbierto] = useState(false);
    const panel = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        let activo = true;
        supabase.auth.getSession().then(({ data }) => { if (activo) setUsuario(data.session?.user.id ?? null); });
        const { data: sub } = supabase.auth.onAuthStateChange((_evento, sesion) => {
            if (activo) setUsuario(sesion?.user.id ?? null);
        });
        return () => { activo = false; sub.subscription.unsubscribe(); };
    }, []);

    useEffect(() => {
        if (!usuario) return;
        let activo = true;
        supabase.from('Usuarios').select('rol, acceso_a_modulos').eq('user_id', usuario).single().then(({ data }) => {
            if (!activo || !data) return;
            setPermisos(data.acceso_a_modulos || []);
            setRol(data.rol || '');
        });
        return () => { activo = false; };
    }, [usuario]);

    useEffect(() => { panel.current?.close(); }, [ruta, usuario]);

    const visible = !!usuario && !esRutaPublica(ruta);

    // El CSS reserva el alto de la barra solo cuando existe (ver "Celular" en globals.css)
    useEffect(() => {
        document.documentElement.toggleAttribute('data-nav-movil', visible);
        return () => document.documentElement.removeAttribute('data-nav-movil');
    }, [visible]);

    const visibles = useMemo(() => modulosVisibles(permisos, esCliente, rol), [permisos, esCliente, rol]);
    const principales = useMemo(() => modulosPrincipales(visibles, rol), [visibles, rol]);

    if (!visible) return null;

    const actual = moduloDeRuta(ruta);
    const enMas = !!actual && !principales.includes(actual);

    const cerrarSesion = async () => {
        borrarBorradores();
        await supabase.auth.signOut();
        localStorage.removeItem('portalType');
        router.push('/login');
    };

    return (
        <>
            <nav className="nav-movil" aria-label="Menú principal">
                <Link href="/" className="nav-movil-item" aria-current={ruta === '/' ? 'page' : undefined}>
                    <span className="nav-movil-icono"><House aria-hidden /></span>
                    Inicio
                </Link>
                {principales.map(m => (
                    <Link key={m.titulo} href={rutaDe(m, esCliente)} className="nav-movil-item" aria-label={nombreDe(m, esCliente)} aria-current={actual === m ? 'page' : undefined}>
                        <span className="nav-movil-icono"><m.icono aria-hidden /></span>
                        {m.corto}
                    </Link>
                ))}
                <button type="button" className="nav-movil-item" aria-haspopup="dialog" aria-current={enMas ? 'page' : undefined} onClick={() => { setAbierto(true); panel.current?.showModal(); }}>
                    <span className="nav-movil-icono"><LayoutGrid aria-hidden /></span>
                    Más
                </button>
            </nav>

            <dialog
                ref={panel}
                className="hoja-movil"
                aria-label="Todos los módulos"
                onClose={() => setAbierto(false)}
                onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
            >
                {abierto && <div className="p-4">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-900">Todos los módulos</h2>
                        <button type="button" onClick={() => panel.current?.close()} aria-label="Cerrar" className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-slate-600">
                            <X className="w-5 h-5" aria-hidden />
                        </button>
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                        {visibles.map(m => (
                            <Link
                                key={m.titulo}
                                href={rutaDe(m, esCliente)}
                                onClick={() => panel.current?.close()}
                                aria-current={actual === m ? 'page' : undefined}
                                className="flex flex-col items-center justify-start gap-1.5 min-h-[84px] px-1 py-3 rounded-2xl border border-border text-center text-xs font-semibold leading-tight text-slate-800 aria-[current=page]:bg-brand aria-[current=page]:text-white"
                            >
                                <m.icono className="w-6 h-6 shrink-0" strokeWidth={1.8} aria-hidden />
                                {nombreDe(m, esCliente)}
                            </Link>
                        ))}
                    </div>
                    <div className="mt-5 pt-4 border-t border-border">
                        <PanelApariencia />
                    </div>
                    <button type="button" onClick={cerrarSesion} className="mt-5 w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-border font-semibold text-sm text-red-700">
                        <LogOut className="w-4 h-4" aria-hidden /> Cerrar sesión
                    </button>
                </div>}
            </dialog>
        </>
    );
}
