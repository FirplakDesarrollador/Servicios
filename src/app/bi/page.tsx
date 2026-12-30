'use client'

import { useRouter } from 'next/navigation'
import Encabezado from '@/components/Encabezado'

export default function BIPage() {
    const router = useRouter()

    return (
        <div className="flex flex-col h-screen bg-[var(--c-suave)]">
            {/* Header */}
            <Encabezado titulo="Power BI" detalle="Reportes" volver={() => router.push('/')} className="flex-none" interior="px-3 md:px-6" />

            {/* iframe Container */}
            <div className="flex-1 w-full bg-slate-100">
                <iframe 
                    title="Reporte BI" 
                    width="100%" 
                    height="100%" 
                    src="https://app.powerbi.com/view?r=eyJrIjoiODcyOGI4NzQtYTUzMy00NTczLTk1NzctNzEwMjEzZmFjYjY4IiwidCI6ImZhMWRlMDRmLTQ3ODAtNGQ4My1hOTQyLTkzYzdhZThkZWU5ZCIsImMiOjR9" 
                    frameBorder="0" 
                    allowFullScreen={true}
                    className="w-full h-full border-none"
                ></iframe>
            </div>
        </div>
    )
}
