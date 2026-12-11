'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeftIcon, Loader2Icon, SearchIcon } from 'lucide-react';
import { fetchConSesion } from '@/lib/fetchConSesion';

// Prueba: historial de cambios de una oferta en SAP (tabla AQUT) para saber cuándo pasó a Confirmada.

const ESTADOS: Record<string, string> = { '01': 'Confirmada', '1': 'Confirmada', '02': 'Pendiente', '2': 'Pendiente' };
const estadoTexto = (v: unknown) => {
    const s = String(v ?? '').trim();
    return s === '' ? '(vacío)' : ESTADOS[s] ? `${ESTADOS[s]} (${s})` : s;
};
// UpdateTS de SAP es la hora como número HHMMSS (p. ej. 153012 = 3:30:12 p. m.)
const hora = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return '—';
    const s = String(Math.trunc(n)).padStart(6, '0');
    return `${s.slice(0, 2)}:${s.slice(2, 4)}:${s.slice(4, 6)}`;
};
const fecha = (v: unknown) => (v ? String(v).slice(0, 10).split('-').reverse().join('/') : '—');

export default function HistorialOfertaPage() {
    const [of, setOf] = useState('');
    const [cargando, setCargando] = useState(false);
    const [resultado, setResultado] = useState<any>(null);

    const consultar = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!of.trim()) return;
        setCargando(true);
        setResultado(null);
        try {
            const res = await fetchConSesion(`/api/sap/ofertas-historial?of=${encodeURIComponent(of.trim())}`);
            setResultado(await res.json());
        } catch (err: any) {
            setResultado({ success: false, error: err.message });
        } finally {
            setCargando(false);
        }
    };

    const versiones: any[] = resultado?.versiones || [];

    return (
        <div className="max-w-5xl mx-auto p-6 space-y-6">
            <Link href="/indicadores-mac" className="inline-flex items-center gap-2 text-sm text-stone-600 hover:text-brand-dark">
                <ArrowLeftIcon className="w-4 h-4" /> Indicadores MAC
            </Link>
            <div>
                <h1 className="text-xl font-bold text-brand-dark">Historial de una oferta en SAP</h1>
                <p className="text-sm text-stone-500">Prueba: cada versión que guardó el registro de cambios de SAP, con su estado. Así se ve cuándo pasó a Confirmada.</p>
            </div>

            <form onSubmit={consultar} className="flex items-end gap-3">
                <label className="text-xs text-stone-500 flex flex-col gap-1">
                    Número de la oferta
                    <input value={of} onChange={(e) => setOf(e.target.value)} inputMode="numeric" placeholder="7924" className="h-10 px-3 rounded-lg border border-border text-sm bg-white w-48" />
                </label>
                <button type="submit" disabled={cargando} className="h-10 px-4 rounded-lg bg-[var(--c-navy)] text-white text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer">
                    {cargando ? <Loader2Icon className="w-4 h-4 animate-spin" /> : <SearchIcon className="w-4 h-4" />} Consultar
                </button>
            </form>

            {resultado && (
                <div className="space-y-4">
                    {resultado.error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{resultado.error}</p>}
                    {resultado.consultaCreada && (
                        <p className="text-xs text-stone-500">
                            Consulta guardada en SAP: {resultado.consultaCreada.error ? `no se pudo crear (${resultado.consultaCreada.status}: ${resultado.consultaCreada.error})` : 'creada'}
                        </p>
                    )}
                    {resultado.oferta && (
                        <div className="rounded-xl border border-border bg-white p-4 text-sm grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div><p className="text-xs text-stone-500">Oferta</p><p className="font-bold">{resultado.oferta.DocNum}</p></div>
                            <div><p className="text-xs text-stone-500">Creada</p><p>{fecha(resultado.oferta.CreationDate)}</p></div>
                            <div><p className="text-xs text-stone-500">Última modificación</p><p>{fecha(resultado.oferta.UpdateDate)}</p></div>
                            <div><p className="text-xs text-stone-500">Estado actual</p><p>{estadoTexto(resultado.oferta.U_Estado_Oferta_Venta)} · {resultado.oferta.DocumentStatus === 'bost_Close' ? 'Cerrada' : 'Abierta'}</p></div>
                        </div>
                    )}
                    {resultado.success && (
                        <div className="rounded-xl border border-border bg-white overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-cream-light text-[10px] uppercase tracking-wider text-stone-500">
                                    <tr><th className="px-3 py-2">Versión</th><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Hora</th><th className="px-3 py-2">Usuario SAP</th><th className="px-3 py-2">Estado</th><th className="px-3 py-2">Documento</th></tr>
                                </thead>
                                <tbody>
                                    {versiones.map((v, i) => {
                                        const cambio = i > 0 && String(v.U_Estado_Oferta_Venta ?? '') !== String(versiones[i - 1].U_Estado_Oferta_Venta ?? '');
                                        return (
                                            <tr key={v.LogInstanc ?? i} className={`border-t border-border ${cambio ? 'bg-amber-50 font-bold' : ''}`}>
                                                <td className="px-3 py-2 tabular-nums">{v.LogInstanc}</td>
                                                <td className="px-3 py-2 tabular-nums">{fecha(v.UpdateDate)}</td>
                                                <td className="px-3 py-2 tabular-nums">{hora(v.UpdateTS)}</td>
                                                <td className="px-3 py-2 tabular-nums">{v.UserSign2 ?? '—'}</td>
                                                <td className="px-3 py-2">{estadoTexto(v.U_Estado_Oferta_Venta)}{cambio ? ' ← cambió' : ''}</td>
                                                <td className="px-3 py-2">{v.DocStatus === 'C' ? 'Cerrado' : 'Abierto'}{v.CANCELED === 'Y' ? ' · Cancelado' : ''}</td>
                                            </tr>
                                        );
                                    })}
                                    {versiones.length === 0 && (
                                        <tr><td colSpan={6} className="px-3 py-6 text-center text-stone-400">SAP no tiene versiones guardadas de esta oferta (el registro de cambios podría no estar activo).</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
