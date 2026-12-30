'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Loader2, Lock } from 'lucide-react';
import { enlaceDeRecuperacionValido, supabase } from '@/lib/supabase';
import { CONTRASENA_MINIMA } from '@/lib/roles';
import { CargaCasita, CasitaGrande } from '@/components/casita/Casita';

// Guarda de quién es el enlace, para que recargar la página no obligue a pedir otro correo
const CLAVE = 'recuperacion-de';

const MENSAJES: Record<string, string> = {
    same_password: 'Esa es la contraseña que ya tenías. Escribe una diferente',
    weak_password: 'La contraseña es muy débil. Usa una más larga o con números y símbolos',
};
const SIN_SESION = ['session_not_found', 'session_expired', 'user_not_found', 'bad_jwt'];

type Estado = 'revisando' | 'vencido' | 'formulario' | 'lista';

export default function RestablecerContrasenaPage() {
    const [estado, setEstado] = useState<Estado>('revisando');
    const [correo, setCorreo] = useState('');
    const [contrasena, setContrasena] = useState('');
    const [repetida, setRepetida] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let activo = true;
        (async () => {
            const valido = await enlaceDeRecuperacionValido();
            const { data: { session } } = await supabase.auth.getSession();
            if (!activo) return;
            // Next vuelve a poner en la barra el token que Supabase ya había quitado
            window.history.replaceState(null, '', window.location.pathname);
            if (!session || !(valido || sessionStorage.getItem(CLAVE) === session.user.id)) {
                setEstado('vencido');
                return;
            }
            sessionStorage.setItem(CLAVE, session.user.id);
            setCorreo(session.user.email ?? '');
            setEstado('formulario');
        })().catch(() => { if (activo) setEstado('vencido'); });
        return () => { activo = false; };
    }, []);

    const guardar = async (e: FormEvent) => {
        e.preventDefault();
        // minLength no revisa lo que escribe un gestor de contraseñas
        if (contrasena.length < CONTRASENA_MINIMA) {
            setError(`La contraseña debe tener al menos ${CONTRASENA_MINIMA} caracteres`);
            return;
        }
        if (contrasena !== repetida) {
            setError('Las dos contraseñas no son iguales');
            return;
        }
        setGuardando(true);
        setError(null);
        try {
            const { error: fallo } = await supabase.auth.updateUser({ password: contrasena });
            if (fallo) {
                if (fallo.name === 'AuthSessionMissingError' || SIN_SESION.includes(fallo.code ?? '')) setEstado('vencido');
                else setError(MENSAJES[fallo.code ?? ''] ?? 'No se pudo guardar la contraseña. Revisa tu internet e intenta de nuevo');
                return;
            }
            sessionStorage.removeItem(CLAVE);
            // Se cierran todas las sesiones: quien tuviera la contraseña anterior queda por fuera
            const { error: errorSalida } = await supabase.auth.signOut();
            if (errorSalida) await supabase.auth.signOut({ scope: 'local' });
            setEstado('lista');
        } catch {
            setError('No se pudo guardar la contraseña. Revisa tu internet e intenta de nuevo');
        } finally {
            setGuardando(false);
        }
    };

    if (estado === 'revisando') return <CargaCasita />;

    // Carga completa y no router: así el enlace ya usado no sigue contando como válido en esta pestaña
    const irAlLogin = (
        <button type="button" onClick={() => window.location.replace('/login')} className="boton entrada-boton">
            Ir a Iniciar Sesión <ArrowRight aria-hidden />
        </button>
    );

    return (
        <main className="entrada">
            <div className="entrada-casita">
                <CasitaGrande className="h-full w-full" escala={.62} centro={.52} alerta={!!error || estado === 'vencido'} />
            </div>

            <motion.section
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="entrada-panel"
            >
                <img src="/logo-firplak-wordmark.png" alt="FIRPLAK" className="h-6 w-auto" />

                {estado === 'vencido' && (
                    <>
                        <h1>El enlace no es válido</h1>
                        <p role="alert" className="entrada-error">
                            <AlertCircle aria-hidden />
                            <span>El enlace venció o ya se usó. Pide que te envíen otro correo para restablecer la contraseña y abre el más reciente.</span>
                        </p>
                        {irAlLogin}
                    </>
                )}

                {estado === 'lista' && (
                    <>
                        <h1>Contraseña guardada</h1>
                        <p role="status" className="text-[var(--c-apagado)]">Ya puedes entrar con tu contraseña nueva.</p>
                        {irAlLogin}
                    </>
                )}

                {estado === 'formulario' && (
                    <>
                        <h1>Contraseña nueva</h1>
                        <form onSubmit={guardar} className="flex flex-col gap-5">
                            <p className="text-[var(--c-apagado)]">
                                Para la cuenta <b className="break-all font-medium">{correo}</b>
                            </p>
                            {/* Oculto: le dice al navegador de qué cuenta es la contraseña que va a guardar */}
                            <input type="email" autoComplete="username" value={correo} readOnly hidden />

                            <label className="entrada-campo">
                                <span>Contraseña nueva (mínimo {CONTRASENA_MINIMA} caracteres)</span>
                                <Lock aria-hidden />
                                <input
                                    type="password"
                                    required
                                    minLength={CONTRASENA_MINIMA}
                                    autoComplete="new-password"
                                    value={contrasena}
                                    onChange={(e) => setContrasena(e.target.value)}
                                    className="control rounded-full"
                                />
                            </label>

                            <label className="entrada-campo">
                                <span>Repite la contraseña</span>
                                <Lock aria-hidden />
                                <input
                                    type="password"
                                    required
                                    autoComplete="new-password"
                                    value={repetida}
                                    onChange={(e) => setRepetida(e.target.value)}
                                    className="control rounded-full"
                                />
                            </label>

                            {error && (
                                <p role="alert" className="entrada-error">
                                    <AlertCircle aria-hidden />
                                    <span>{error}</span>
                                </p>
                            )}

                            <button type="submit" disabled={guardando} className="boton entrada-boton">
                                {guardando ? <Loader2 className="animate-spin" aria-label="Guardando" /> : <>Guardar contraseña <ArrowRight aria-hidden /></>}
                            </button>
                        </form>
                    </>
                )}
            </motion.section>
        </main>
    );
}
