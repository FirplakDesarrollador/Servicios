import { NextResponse } from 'next/server';

// Versión publicada ahora: la del último despliegue, que es el que responde esta ruta.
// Las pestañas abiertas la comparan con la suya (componente VersionNueva).
export const dynamic = 'force-dynamic';

export function GET() {
    return NextResponse.json(
        { version: process.env.NEXT_PUBLIC_VERSION_APP || 'local' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    );
}
