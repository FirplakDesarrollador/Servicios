'use client';

import { motion } from 'framer-motion';
import { Search, Database } from 'lucide-react';
import Encabezado from '@/components/Encabezado';
import { useRouter } from 'next/navigation';

export default function VerTicketsPage() {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-[var(--c-suave)] text-slate-800 font-sans pb-20">
      <Encabezado titulo="Ver Tickets" detalle="Listado y gestión de tickets existentes" volver={() => router.push('/')} interior="max-w-7xl mx-auto px-3 md:px-8">
        <div className="campo busca w-64 max-md:hidden!">
          <Search aria-hidden />
          <input type="text" aria-label="Buscar tickets" placeholder="Buscar tickets..." />
        </div>
      </Encabezado>

      <main className="px-4 pt-4 md:px-8 md:pt-6 max-w-7xl mx-auto">
        <div className="campo busca md:hidden!">
          <Search aria-hidden />
          <input type="text" aria-label="Buscar tickets" placeholder="Buscar tickets..." />
        </div>
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white rounded-[2rem] p-8 md:p-16 shadow-xl shadow-slate-200/50 border border-white flex flex-col items-center justify-center text-center mt-4"
        >
          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
            <Database className="w-10 h-10 text-slate-300" />
          </div>
          <h3 className="text-xl font-bold text-slate-800 mb-2">No hay tickets registrados</h3>
          <p className="text-slate-500 max-w-md">
            El listado de tickets se mostrará aquí una vez que se implemente la conexión con la base de datos.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
