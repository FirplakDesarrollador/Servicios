'use client';

import { RotateCcw } from 'lucide-react';

/** Le dice al usuario que recuperamos lo que tenía escrito y le deja empezar de nuevo. */
export default function AvisoBorrador({ visible, onDescartar, onCerrar }: { visible: boolean; onDescartar: () => void; onCerrar: () => void }) {
    if (!visible) return null;
    return (
        <div role="status" className="mb-4 rounded-2xl border border-border bg-white p-4 text-sm text-slate-700">
            <p className="flex items-start gap-2">
                <RotateCcw className="w-4 h-4 mt-0.5 shrink-0 text-brand" aria-hidden />
                <span><strong className="text-slate-900">Recuperamos lo que llevabas escrito.</strong> Si habías adjuntado archivos, vuelve a elegirlos.</span>
            </p>
            <div className="mt-3 flex gap-2">
                <button type="button" onClick={onCerrar} className="flex-1 min-h-[44px] px-4 rounded-xl bg-brand text-white font-semibold">Continuar</button>
                <button type="button" onClick={onDescartar} className="flex-1 min-h-[44px] px-4 rounded-xl border border-border font-semibold text-slate-700">Empezar de nuevo</button>
            </div>
        </div>
    );
}
