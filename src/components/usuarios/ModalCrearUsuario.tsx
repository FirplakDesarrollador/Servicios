'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, UserPlus } from 'lucide-react';
import DatosAcceso from '@/components/usuarios/DatosAcceso';
import { generarContrasena } from '@/lib/contrasena';
import { fetchConSesion } from '@/lib/fetchConSesion';
import { CONTRASENA_MINIMA, ROLES } from '@/lib/roles';

interface Props {
    onCerrar: () => void;
    /** Se llama al crearlo, para refrescar la lista */
    onCreado: () => void;
}

const VACIO = { nombres: '', apellidos: '', correo: '', cedula: '', rol: '', contrasena: '' };

const nombreRol = (rol: string) => (rol === 'mac' ? 'MAC' : rol.charAt(0).toUpperCase() + rol.slice(1).replace(/_/g, ' '));

export default function ModalCrearUsuario({ onCerrar, onCreado }: Props) {
    const [datos, setDatos] = useState(VACIO);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [creado, setCreado] = useState<{ correo: string; cuentaNueva: boolean } | null>(null);

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onCerrar(); };
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [guardando, onCerrar]);

    const cambia = (campo: keyof typeof VACIO) => (e: { target: { value: string } }) =>
        setDatos(d => ({ ...d, [campo]: e.target.value }));

    const crear = async (e: FormEvent) => {
        e.preventDefault();
        setGuardando(true);
        setError(null);
        try {
            const res = await fetchConSesion('/api/usuarios', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datos),
            });
            const respuesta = await res.json();
            if (!res.ok) {
                setError(respuesta.error || 'No se pudo crear el usuario');
                return;
            }
            setCreado(respuesta);
            onCreado();
        } catch {
            setError('No hay conexión. Revisa tu internet e intenta de nuevo');
        } finally {
            setGuardando(false);
        }
    };

    const aviso = error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" /> {error}
        </p>
    );

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!guardando && !creado) onCerrar(); }} />
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="cu-titulo"
                className="relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl md:p-7"
            >
                {creado ? (
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                            <h3 id="cu-titulo" className="text-xl font-medium">Usuario creado</h3>
                        </div>
                        {creado.cuentaNueva ? (
                            <DatosAcceso correo={creado.correo} contrasena={datos.contrasena} onCerrar={onCerrar} />
                        ) : (
                            <>
                                <p className="text-sm text-slate-600">
                                    <b className="font-medium">{creado.correo}</b> ya tenía una cuenta de FIRPLAK. Entra con la contraseña que ya usaba; la que escribiste aquí no se aplicó.
                                </p>
                                <div className="flex justify-end">
                                    <button type="button" onClick={onCerrar} className="boton">Listo</button>
                                </div>
                            </>
                        )}
                    </div>
                ) : (
                    <form onSubmit={crear} className="flex flex-col gap-4">
                        <div>
                            <h3 id="cu-titulo" className="text-xl font-medium">Nuevo usuario</h3>
                            <p className="text-sm text-slate-600">Los módulos que verá dependen del rol.</p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="campo">
                                <label htmlFor="cu-nombres">Nombres *</label>
                                <input id="cu-nombres" required autoFocus autoComplete="off" value={datos.nombres} onChange={cambia('nombres')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="cu-apellidos">Apellidos *</label>
                                <input id="cu-apellidos" required autoComplete="off" value={datos.apellidos} onChange={cambia('apellidos')} />
                            </div>
                            <div className="campo sm:col-span-2">
                                <label htmlFor="cu-correo">Correo *</label>
                                <input id="cu-correo" type="email" required autoComplete="off" value={datos.correo} onChange={cambia('correo')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="cu-cedula">Cédula</label>
                                <input id="cu-cedula" inputMode="numeric" autoComplete="off" value={datos.cedula} onChange={cambia('cedula')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="cu-rol">Rol *</label>
                                <select id="cu-rol" required value={datos.rol} onChange={cambia('rol')}>
                                    <option value="" disabled>Escoge un rol</option>
                                    {ROLES.map(r => <option key={r} value={r}>{nombreRol(r)}</option>)}
                                </select>
                            </div>
                            <div className="campo sm:col-span-2">
                                <label htmlFor="cu-contrasena">Contraseña inicial * (mínimo {CONTRASENA_MINIMA} caracteres)</label>
                                <div className="flex items-center gap-2">
                                    <input id="cu-contrasena" className="min-w-0 flex-1" required minLength={CONTRASENA_MINIMA} autoComplete="off" spellCheck={false} value={datos.contrasena} onChange={cambia('contrasena')} />
                                    <button type="button" onClick={() => setDatos(d => ({ ...d, contrasena: generarContrasena() }))} className="boton-2 shrink-0">
                                        <RefreshCw /> Generar
                                    </button>
                                </div>
                            </div>
                        </div>
                        {aviso}
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={onCerrar} disabled={guardando} className="boton-2">Cancelar</button>
                            <button type="submit" disabled={guardando} className="boton">
                                {guardando ? <Loader2 className="animate-spin" /> : <UserPlus />}
                                {guardando ? 'Creando...' : 'Crear usuario'}
                            </button>
                        </div>
                    </form>
                )}
            </motion.div>
        </div>
    );
}
