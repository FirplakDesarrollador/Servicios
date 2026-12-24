'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import DatosAcceso from '@/components/usuarios/DatosAcceso';
import { generarContrasena } from '@/lib/contrasena';
import { fetchConSesion } from '@/lib/fetchConSesion';
import { CONTRASENA_MINIMA } from '@/lib/roles';

export interface PerfilUsuario {
    id: number;
    user_id: string | null;
    nombres: string | null;
    apellidos: string | null;
    display_name: string | null;
    correo: string;
    cedula: string | null;
    rol: string | null;
}

interface Props {
    usuario: PerfilUsuario;
    onCerrar: () => void;
    /** Se llama al guardar, para refrescar la lista */
    onGuardado: () => void;
}

export default function ModalEditarUsuario({ usuario, onCerrar, onGuardado }: Props) {
    const [datos, setDatos] = useState({
        nombres: usuario.nombres?.trim() ?? '',
        apellidos: usuario.apellidos?.trim() ?? '',
        display_name: usuario.display_name?.trim() ?? '',
        correo: usuario.correo.trim(),
        cedula: usuario.cedula ?? '',
        contrasena: '',
    });
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [acceso, setAcceso] = useState<string | null>(null);

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onCerrar(); };
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [guardando, onCerrar]);

    const cambia = (campo: keyof typeof datos) => (e: { target: { value: string } }) =>
        setDatos(d => ({ ...d, [campo]: e.target.value }));

    const cambioCorreo = datos.correo.trim().toLowerCase() !== usuario.correo.trim().toLowerCase();
    const cambioNombreVisible = datos.display_name.trim() !== (usuario.display_name?.trim() ?? '');

    const guardar = async (e: FormEvent) => {
        e.preventDefault();
        setGuardando(true);
        setError(null);
        try {
            const res = await fetchConSesion('/api/usuarios', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: usuario.id, ...datos }),
            });
            const respuesta = await res.json();
            if (!res.ok) {
                setError(respuesta.error || 'No se pudo guardar el perfil');
                return;
            }
            onGuardado();
            if (datos.contrasena) setAcceso(respuesta.correo);
            else onCerrar();
        } catch {
            setError('No hay conexión. Revisa tu internet e intenta de nuevo');
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!guardando && !acceso) onCerrar(); }} />
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="eu-titulo"
                className="relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl md:p-7"
            >
                {acceso ? (
                    <div className="flex flex-col gap-4">
                        <div className="flex items-center gap-3">
                            <CheckCircle2 className="h-7 w-7 text-emerald-600" />
                            <h3 id="eu-titulo" className="text-xl font-medium">Perfil guardado</h3>
                        </div>
                        <DatosAcceso correo={acceso} contrasena={datos.contrasena} onCerrar={onCerrar} />
                    </div>
                ) : (
                    <form onSubmit={guardar} className="flex flex-col gap-4">
                        <div>
                            <h3 id="eu-titulo" className="text-xl font-medium">Editar perfil</h3>
                            <p className="text-sm text-slate-600">Los servicios y radicados anteriores de este perfil también mostrarán el nombre nuevo.</p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="campo">
                                <label htmlFor="eu-nombres">Nombres *</label>
                                <input id="eu-nombres" required autoComplete="off" value={datos.nombres} onChange={cambia('nombres')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="eu-apellidos">Apellidos *</label>
                                <input id="eu-apellidos" required autoComplete="off" value={datos.apellidos} onChange={cambia('apellidos')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="eu-visible">Nombre que se muestra *</label>
                                <input id="eu-visible" required autoComplete="off" value={datos.display_name} onChange={cambia('display_name')} />
                            </div>
                            <div className="campo">
                                <label htmlFor="eu-cedula">Cédula</label>
                                <input id="eu-cedula" inputMode="numeric" autoComplete="off" value={datos.cedula} onChange={cambia('cedula')} />
                            </div>
                            {usuario.rol === 'mac' && cambioNombreVisible && (
                                <p className="text-sm text-amber-700 sm:col-span-2">
                                    Los chats de WhatsApp que ya tiene asignados conservan el nombre anterior.
                                </p>
                            )}
                            <div className="campo sm:col-span-2">
                                <label htmlFor="eu-correo">Correo *</label>
                                <input id="eu-correo" type="email" required autoComplete="off" value={datos.correo} onChange={cambia('correo')} />
                            </div>
                            {usuario.user_id ? (
                                <div className="campo sm:col-span-2">
                                    <label htmlFor="eu-contrasena">Contraseña nueva (vacía: sigue la misma)</label>
                                    <div className="flex items-center gap-2">
                                        <input id="eu-contrasena" className="min-w-0 flex-1" minLength={CONTRASENA_MINIMA} autoComplete="off" spellCheck={false} value={datos.contrasena} onChange={cambia('contrasena')} />
                                        <button type="button" onClick={() => setDatos(d => ({ ...d, contrasena: generarContrasena() }))} className="boton-2 shrink-0">
                                            <RefreshCw /> Generar
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-slate-600 sm:col-span-2">Este perfil no tiene cuenta para iniciar sesión.</p>
                            )}
                            {usuario.user_id && cambioCorreo && (
                                <p className="text-sm text-amber-700 sm:col-span-2">
                                    Desde ahora entrará con el correo nuevo, también en las demás apps de FIRPLAK.
                                    {!datos.contrasena && ' Si el perfil pasa a otra persona, pon una contraseña nueva: quien lo usaba conoce la actual.'}
                                </p>
                            )}
                        </div>
                        {error && (
                            <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                                <AlertCircle className="h-4 w-4" /> {error}
                            </p>
                        )}
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={onCerrar} disabled={guardando} className="boton-2">Cancelar</button>
                            <button type="submit" disabled={guardando} className="boton">
                                {guardando ? <Loader2 className="animate-spin" /> : <Check />}
                                {guardando ? 'Guardando...' : 'Guardar cambios'}
                            </button>
                        </div>
                    </form>
                )}
            </motion.div>
        </div>
    );
}
