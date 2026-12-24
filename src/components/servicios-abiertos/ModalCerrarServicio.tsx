'use client';

import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface ModalCerrarServicioProps {
    isOpen: boolean;
    onClose: () => void;
    service: any;
    onSuccess?: () => void;
    currentUser?: any;
}

export default function ModalCerrarServicio({ isOpen, onClose, service, onSuccess, currentUser }: ModalCerrarServicioProps) {
    const [razonCierre, setRazonCierre] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const isSavingRef = useRef(false);

    // Reset when opening
    useEffect(() => {
        if (isOpen) {
            setError(null);
            setRazonCierre('');
            isSavingRef.current = false;
        }
    }, [isOpen]);

    const handleSave = async () => {
        if (isSavingRef.current) return;

        if (!razonCierre.trim()) {
            setError('Las observaciones son obligatorias');
            return;
        }

        isSavingRef.current = true;
        setIsSaving(true);
        setError(null);

        try {
            // 1. Cerrar servicio
            const { error: updateError } = await supabase
                .from('Servicios')
                .update({
                    estado: false,
                    razon_cierre: razonCierre,
                    fecha_cierre: new Date().toISOString(),
                    cerrado_por: currentUser?.id
                })
                .eq('id', service.id);

            if (updateError) throw updateError;

            // 2. Registrar comentario de cierre
            const { error: commentError } = await supabase
                .from('Comentarios')
                .insert([{
                    servicio_id: service.id,
                    contenido: razonCierre,
                    tipo: 'observacion_general',
                    usuario_id: currentUser?.id
                }]);

            if (commentError) throw commentError;

            onSuccess?.();
            onClose();
        } catch (err: any) {
            console.error('Error al cerrar servicio:', err);
            setError(err.message || 'Error al procesar el cierre');
        } finally {
            setIsSaving(false);
            isSavingRef.current = false;
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={onClose}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-md"
            />

            <motion.div
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.9, opacity: 0, y: 20 }}
                className="relative w-full max-w-lg bg-white rounded-[1.75rem] overflow-hidden"
            >
                {/* Header */}
                <div className="px-7 pt-7 pb-2 flex items-start justify-between">
                    <div>
                        <h2 className="text-2xl font-normal">
                            Cierre de Servicio
                        </h2>
                        <p className="text-[15px] text-[var(--c-apagado)] mt-0.5">
                            {service?.codigo_servicio || 'Servicio'}
                        </p>
                    </div>
                    <button onClick={onClose} className="boton-icono rounded-full -mr-2 -mt-1">
                        <X />
                    </button>
                </div>

                <div className="px-7 py-4 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    {error && (
                        <motion.div 
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-center gap-3 text-rose-600"
                        >
                            <AlertCircle className="w-5 h-5 flex-shrink-0" />
                            <p className="text-xs font-bold uppercase tracking-wider">{error}</p>
                        </motion.div>
                    )}

                    <div className="space-y-8">
                        {/* Observaciones Finales */}
                        <div className="space-y-3">
                            <label className="text-sm text-[var(--c-apagado)] px-1">Observaciones del servicio</label>
                            <textarea
                                value={razonCierre}
                                onChange={(e) => setRazonCierre(e.target.value)}
                                placeholder="Observaciones finales o recomendaciones..."
                                rows={4}
                                className="w-full mt-1.5 p-4 bg-slate-50 border border-slate-100 rounded-2xl text-base resize-none"
                            />
                        </div>
                    </div>
                </div>

                {/* Footer Buttons */}
                <div className="px-7 pb-7 pt-3 flex gap-4">
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="boton flex-1 min-h-[3.125rem] text-base"
                    >
                        {isSaving ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Procesando...
                            </>
                        ) : (
                            <>
                                Finalizar Servicio
                                <CheckCircle className="w-4 h-4" />
                            </>
                        )}
                    </button>
                </div>
            </motion.div>
        </div>
    );
}
