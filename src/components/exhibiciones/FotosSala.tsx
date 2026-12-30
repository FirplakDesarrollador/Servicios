'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, Image as ImageIcon, Loader2, Trash2, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { eliminarFotoSala, esVideoSala, subirFotosSala } from '@/lib/fotosSala';

interface Props {
    salaId: number;
    fotos: string[];
    onCambio: (fotos: string[]) => void;
}

export default function FotosSala({ salaId, fotos, onCambio }: Props) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [galeriaAbierta, setGaleriaAbierta] = useState(false);
    const [indice, setIndice] = useState(0);
    const [subiendo, setSubiendo] = useState(false);
    const [borrando, setBorrando] = useState(false);

    const abrirSelector = () => {
        if (subiendo) return;
        inputRef.current?.click();
    };

    const abrirGaleria = () => {
        setIndice(0);
        setGaleriaAbierta(true);
    };

    const handleArchivos = async (e: ChangeEvent<HTMLInputElement>) => {
        const archivos = Array.from(e.target.files || []);
        e.target.value = '';
        if (archivos.length === 0) return;

        setSubiendo(true);
        try {
            const siguientes = await subirFotosSala(salaId, archivos);
            onCambio(siguientes);
        } catch (err: unknown) {
            const mensaje = err instanceof Error ? err.message : String(err);
            alert('No se pudieron cargar las fotos o videos: ' + mensaje);
            // Si alguna sí quedó guardada, refrescar el conteo con lo que haya en la sala
            try {
                const { data } = await supabase.from('Ubicaciones').select('fotos').eq('id', salaId).maybeSingle();
                if (Array.isArray(data?.fotos)) onCambio(data.fotos);
            } catch {
                /* el aviso ya se mostró */
            }
        } finally {
            setSubiendo(false);
        }
    };

    const handleEliminar = async (url: string) => {
        if (!confirm('¿Eliminar esta foto o video de la sala?')) return;
        setBorrando(true);
        try {
            const siguientes = await eliminarFotoSala(salaId, url);
            onCambio(siguientes);
            if (siguientes.length === 0) {
                setGaleriaAbierta(false);
                setIndice(0);
            } else {
                setIndice(i => Math.min(i, siguientes.length - 1));
            }
        } catch (err: unknown) {
            const mensaje = err instanceof Error ? err.message : String(err);
            alert('No se pudo eliminar: ' + mensaje);
        } finally {
            setBorrando(false);
        }
    };

    const actual = fotos[indice] || null;

    return (
        <>
            <div className="flex items-center gap-3">
                <span className="text-sm text-gray-600">Fotos o videos cargados: {fotos.length}</span>
                <button
                    type="button"
                    onClick={abrirSelector}
                    disabled={subiendo}
                    aria-label="Cargar fotos o videos"
                    title="Cargar fotos o videos"
                    className="p-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-600 transition-colors disabled:opacity-60"
                >
                    {subiendo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
                </button>
                <button
                    type="button"
                    onClick={abrirGaleria}
                    aria-label="Ver fotos o videos"
                    title="Ver fotos o videos"
                    className="p-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-gray-600 transition-colors"
                >
                    <ImageIcon className="w-5 h-5" />
                </button>
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="sr-only"
                    onChange={handleArchivos}
                />
            </div>

            {galeriaAbierta && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                    <button
                        type="button"
                        aria-label="Cerrar galería"
                        className="absolute inset-0 bg-slate-900/70"
                        onClick={() => setGaleriaAbierta(false)}
                    />
                    <div className="relative bg-white w-full max-w-3xl rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
                        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                            <p className="text-sm font-medium text-gray-700">
                                {fotos.length === 0
                                    ? 'Sin fotos ni videos'
                                    : `${indice + 1} de ${fotos.length}`}
                            </p>
                            <div className="flex items-center gap-2">
                                {actual && (
                                    <button
                                        type="button"
                                        onClick={() => handleEliminar(actual)}
                                        disabled={borrando}
                                        aria-label="Eliminar archivo"
                                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg disabled:opacity-60"
                                    >
                                        {borrando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setGaleriaAbierta(false)}
                                    aria-label="Cerrar"
                                    className="p-2 text-gray-500 hover:bg-gray-100 rounded-lg"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="relative flex-1 min-h-[240px] bg-slate-950 flex items-center justify-center">
                            {fotos.length === 0 ? (
                                <p className="text-sm text-slate-300 px-6 text-center">
                                    Esta sala todavía no tiene fotos ni videos. Usa la cámara para cargar.
                                </p>
                            ) : actual && esVideoSala(actual) ? (
                                <video key={actual} src={actual} controls className="max-h-[70vh] w-full" />
                            ) : actual ? (
                                <img src={actual} alt={`Foto ${indice + 1} de la sala`} className="max-h-[70vh] w-full object-contain" />
                            ) : null}

                            {fotos.length > 1 && (
                                <>
                                    <button
                                        type="button"
                                        aria-label="Anterior"
                                        onClick={() => setIndice(i => (i - 1 + fotos.length) % fotos.length)}
                                        className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-gray-700"
                                    >
                                        <ChevronLeft className="w-5 h-5" />
                                    </button>
                                    <button
                                        type="button"
                                        aria-label="Siguiente"
                                        onClick={() => setIndice(i => (i + 1) % fotos.length)}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 text-gray-700"
                                    >
                                        <ChevronRight className="w-5 h-5" />
                                    </button>
                                </>
                            )}
                        </div>

                        {fotos.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto p-3 bg-gray-50">
                                {fotos.map((url, i) => (
                                    <button
                                        key={`${url}-${i}`}
                                        type="button"
                                        onClick={() => setIndice(i)}
                                        className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 ${i === indice ? 'border-[var(--c-navy)]' : 'border-transparent'}`}
                                    >
                                        {esVideoSala(url) ? (
                                            <video src={url} className="w-full h-full object-cover" muted />
                                        ) : (
                                            <img src={url} alt="" className="w-full h-full object-cover" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
