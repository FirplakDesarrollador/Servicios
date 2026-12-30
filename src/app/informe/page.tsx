'use client';

import { motion } from 'framer-motion';
import { BarChart3, TrendingUp, PieChart } from 'lucide-react';
import Encabezado from '@/components/Encabezado';
import { useRouter } from 'next/navigation';

export default function InformePage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[var(--c-suave)] text-slate-800 font-sans pb-20">
      <Encabezado titulo="Informe General" detalle="Métricas y estadísticas de gestión" volver={() => router.push('/')} interior="max-w-7xl mx-auto px-3 md:px-8" />

      <main className="px-4 pt-4 md:px-8 md:pt-6 max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white rounded-3xl p-6 shadow-xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center text-center"
        >
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-4 text-blue-500">
            <PieChart className="w-8 h-8" />
          </div>
          <h3 className="text-3xl font-black text-slate-800">0</h3>
          <p className="text-sm font-medium text-slate-500 uppercase tracking-wider mt-1">Total Tickets</p>
        </motion.div>
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white rounded-3xl p-6 shadow-xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center text-center"
        >
          <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mb-4 text-emerald-500">
            <TrendingUp className="w-8 h-8" />
          </div>
          <h3 className="text-3xl font-black text-slate-800">0%</h3>
          <p className="text-sm font-medium text-slate-500 uppercase tracking-wider mt-1">Resolución</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white rounded-3xl p-6 shadow-xl shadow-slate-200/50 border border-slate-100 flex flex-col items-center text-center md:col-span-3 min-h-[300px] justify-center"
        >
          <BarChart3 className="w-12 h-12 text-slate-200 mb-4" />
          <h4 className="text-lg font-bold text-slate-700">Gráficos en construcción</h4>
          <p className="text-slate-500 text-sm max-w-sm mt-2">
            El panel interactivo de estadísticas estará disponible próximamente.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
