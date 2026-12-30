'use client';

import { useState, Suspense } from 'react';
import { supabase } from '@/lib/supabase';
import { destinoSeguro } from '@/components/GuardaSesion';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Mail, Lock, AlertCircle, Loader2, ArrowRight, UserCircle } from 'lucide-react';
import { CargaCasita, CasitaGrande } from '@/components/casita/Casita';

export default function LoginPage() {
    return (
        <Suspense fallback={
            <CargaCasita />
        }>
            <LoginContent />
        </Suspense>
    );
}

function LoginContent() {
    const searchParams = useSearchParams();
    const isCliente = searchParams.get('type') === 'cliente';
    
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const router = useRouter();

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        try {
            const { error } = await supabase.auth.signInWithPassword({
                email,
                password,
            });

            if (error) throw error;

            // Persistir el tipo de portal en localStorage
            if (isCliente) {
                localStorage.setItem('portalType', 'cliente');
            } else {
                localStorage.setItem('portalType', 'interno');
            }

            // replace: que el login no quede en el historial y "atrás" no regrese a él
            router.replace(destinoSeguro(searchParams.get('next')));
            router.refresh();
        } catch (err: any) {
            setError(err.code === 'user_banned' ? 'Este usuario está inactivo. Comunícate con el administrador' : err.message || 'Ocurrió un error al iniciar sesión');
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="entrada">
            <div className="entrada-casita">
                {/* La casita se enciende en naranja si el ingreso falla */}
                <CasitaGrande className="h-full w-full" escala={.62} centro={.52} alerta={!!error} />
            </div>

            <motion.section
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="entrada-panel"
            >
                <img src="/logo-firplak-wordmark.png" alt="FIRPLAK" className="h-6 w-auto" />
                <h1>{isCliente ? 'Ingreso Zona Clientes' : 'Portal de Servicios'}</h1>

                <form onSubmit={handleLogin} className="flex flex-col gap-5">
                    <label className="entrada-campo">
                        <span>Correo Electrónico</span>
                        <Mail aria-hidden />
                        <input
                            type="email"
                            required
                            autoComplete="username"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="control rounded-full"
                            placeholder="tu@email.com"
                        />
                    </label>

                    <label className="entrada-campo">
                        <span>Contraseña</span>
                        <Lock aria-hidden />
                        <input
                            type="password"
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="control rounded-full"
                            placeholder="••••••••"
                        />
                    </label>

                    {error && (
                        <motion.p
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            role="alert"
                            className="entrada-error"
                        >
                            <AlertCircle aria-hidden />
                            <span>{error}</span>
                        </motion.p>
                    )}

                    <button type="submit" disabled={loading} className="boton entrada-boton">
                        {loading ? <Loader2 className="animate-spin" aria-label="Ingresando" /> : <>Iniciar Sesión <ArrowRight aria-hidden /></>}
                    </button>
                </form>

                {!isCliente && (
                    <button type="button" onClick={() => router.push('/login?type=cliente')} className="boton-2 entrada-boton">
                        <UserCircle aria-hidden /> Zona Clientes
                    </button>
                )}

                <p className="entrada-pie">
                    ¿No tienes una cuenta? <span>Soporte IT</span>
                </p>
            </motion.section>
        </main>
    );
}
