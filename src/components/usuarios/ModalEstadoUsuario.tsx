'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Loader2, UserCheck, UserX } from 'lucide-react';
import { fetchConSesion } from '@/lib/fetchConSesion';

interface Props {
    usuario: { id: number; nombres: string | null; apellidos: string | null; activo: boolean };
    onCerrar: () => void;
    /** Se llama al guardar, para refrescar la lista */
    onGuardado: () => void;
}

const A_CARGO = [
    ['servicios', 'servicio abierto', 'servicios abiertos'],
    ['radicados', 'radicado abierto', 'radicados abiertos'],
    ['visitas', 'visita pendiente', 'visitas pendientes'],
    ['zonas', 'zona a cargo', 'zonas a cargo'],
    ['salas', 'sala u obra como asesor', 'salas u obras como asesor'],
] as const;

type Pendientes = Record<(typeof A_CARGO)[number][0], number>;

/** Confirma inactivar o reactivar un perfil; al inactivar muestra lo que tiene a cargo. */
export default function ModalEstadoUsuario({ usuario, onCerrar, onGuardado }: Props) {
    const inactivar = usuario.activo;
    const [pendientes, setPendientes] = useState<Pendientes | 'cargando' | 'fallo'>('cargando');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!inactivar) return;
        let vigente = true;
        fetchConSesion(`/api/usuarios/estado?id=${usuario.id}`)
            .then(async res => {
                const datos = res.ok ? await res.json() : 'fallo';
                if (vigente) setPendientes(datos);
            })
            .catch(() => { if (vigente) setPendientes('fallo'); });
        return () => { vigente = false; };
    }, [inactivar, usuario.id]);

    useEffect(() => {
        const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !guardando) onCerrar(); };
        document.addEventListener('keydown', tecla);
        return () => document.removeEventListener('keydown', tecla);
    }, [guardando, onCerrar]);

    const guardar = async () => {
        setGuardando(true);
        setError(null);
        try {
            const res = await fetchConSesion('/api/usuarios/estado', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: usuario.id, activo: !usuario.activo }),
            });
            if (!res.ok) {
                const datos = await res.json().catch(() => null);
                setError(datos?.error || 'No se pudo guardar el cambio');
                return;
            }
            onGuardado();
            onCerrar();
        } catch {
            setError('No hay conexión. Revisa tu internet e intenta de nuevo');
        } finally {
            setGuardando(false);
        }
    };

    const lista = typeof pendientes === 'object' ? A_CARGO.filter(([campo]) => pendientes[campo] > 0) : [];

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => { if (!guardando) onCerrar(); }} />
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                role="dialog"
                aria-modal="true"
                aria-labelledby="es-titulo"
                className="relative flex max-h-[90dvh] w-full max-w-md flex-col gap-4 overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl md:p-7"
            >
                <h3 id="es-titulo" className="text-xl font-medium">
                    ¿{inactivar ? 'Inactivar' : 'Reactivar'} a {usuario.nombres} {usuario.apellidos}?
                </h3>
                <p className="text-sm text-slate-600">
                    {inactivar
                        ? 'No podrá entrar a esta app ni a las demás de FIRPLAK que usen esta cuenta, y dejará de salir en las listas para asignar. Su historial se conserva y puedes reactivarlo cuando quieras.'
                        : 'Podrá volver a entrar con su misma contraseña y su mismo rol, y saldrá otra vez en las listas para asignar.'}
                </p>
                {inactivar && pendientes === 'cargando' && (
                    <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Revisando qué tiene a cargo...</p>
                )}
                {inactivar && pendientes === 'fallo' && (
                    <p className="text-sm text-amber-700">No se pudo revisar si tiene servicios o radicados abiertos. Revísalo antes de inactivarlo.</p>
                )}
                {lista.length > 0 && typeof pendientes === 'object' && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                        <p className="font-medium">Todavía tiene a cargo:</p>
                        <ul className="my-1 list-disc pl-5">
                            {lista.map(([campo, uno, varios]) => (
                                <li key={campo}>{pendientes[campo]} {pendientes[campo] === 1 ? uno : varios}</li>
                            ))}
                        </ul>
                        <p>Seguirán a su nombre hasta que los reasignes.</p>
                    </div>
                )}
                {error && (
                    <p role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        <AlertCircle className="h-4 w-4" /> {error}
                    </p>
                )}
                <div className="flex justify-end gap-2">
                    <button type="button" onClick={onCerrar} disabled={guardando} className="boton-2">Cancelar</button>
                    <button type="button" onClick={guardar} disabled={guardando || (inactivar && pendientes === 'cargando')} className="boton">
                        {guardando ? <Loader2 className="animate-spin" /> : inactivar ? <UserX /> : <UserCheck />}
                        {inactivar ? 'Inactivar' : 'Reactivar'}
                    </button>
                </div>
            </motion.div>
        </div>
    );
}
