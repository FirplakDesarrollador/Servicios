// Después de cada despliegue en Vercel, una pestaña abierta con la versión anterior pide archivos
// (chunks) que ya no existen: "Failed to load chunk ...". Volver a dibujar la página no sirve, porque
// pide el mismo archivo; hay que recargarla para traer la versión nueva.

const CLAVE = 'recarga-por-version-nueva';

/** El error es de un archivo de una versión anterior de la app (no de la página en sí). */
export function esErrorDeVersionVieja(error: unknown): boolean {
    const e = error as { name?: string; message?: string } | null;
    const texto = `${e?.name || ''} ${e?.message || ''}`;
    return /ChunkLoadError|Loading chunk|Failed to load chunk|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(texto);
}

/**
 * Si el error es de versión vieja, recarga la página una vez (sin entrar en un ciclo si la recarga
 * no lo arregla). Devuelve true si va a recargar.
 */
export function recargarSiVersionVieja(error: unknown): boolean {
    if (typeof window === 'undefined' || !esErrorDeVersionVieja(error)) return false;
    const ultima = Number(sessionStorage.getItem(CLAVE) || 0);
    // Solo una recarga automática por minuto: si sigue fallando, se muestra la pantalla de error
    if (Date.now() - ultima < 60_000) return false;
    sessionStorage.setItem(CLAVE, String(Date.now()));
    window.location.reload();
    return true;
}

/** Botón Reintentar: con un error de versión vieja recarga la página; con otro, vuelve a dibujarla. */
export function reintentar(error: unknown, reset: () => void): void {
    if (esErrorDeVersionVieja(error)) window.location.reload();
    else reset();
}
