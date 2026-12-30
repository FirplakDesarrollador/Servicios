const LADO_MAXIMO = 2000;
const CALIDAD = 0.85;
const DESDE_BYTES = 600 * 1024;

/**
 * Reduce las fotos grandes del celular (4 a 12 MB) antes de subirlas, para que la carga sea rápida
 * con datos móviles. Conserva detalle suficiente para ver un defecto (2000 px en el lado mayor).
 * Lo que no sea una foto, ya sea liviano o el navegador no pueda leer (ej. HEIC) sube tal cual.
 */
export async function optimizarImagen(archivo: File): Promise<File> {
    if (!/^image\/(jpeg|png|webp)$/.test(archivo.type) || archivo.size < DESDE_BYTES) return archivo;
    try {
        const imagen = await createImageBitmap(archivo);
        const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height));
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.round(imagen.width * escala);
        lienzo.height = Math.round(imagen.height * escala);
        const ctx = lienzo.getContext('2d');
        if (!ctx) return archivo;
        // JPEG no tiene transparencia: sin fondo, un PNG transparente quedaría negro
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, lienzo.width, lienzo.height);
        ctx.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        imagen.close();
        const reducida = await new Promise<Blob | null>(ok => lienzo.toBlob(ok, 'image/jpeg', CALIDAD));
        if (!reducida || reducida.size >= archivo.size) return archivo;
        return new File([reducida], archivo.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: archivo.lastModified });
    } catch {
        return archivo;
    }
}
