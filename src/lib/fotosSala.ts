import { supabase } from '@/lib/supabase';
import { optimizarImagen } from '@/lib/optimizarImagen';

/** Bucket público y carpeta que ya usa la app anterior: `id_<sala>/fotos/`. */
export const BUCKET_EXHIBICIONES = 'exhibiciones';

const MARCA_PUBLICA = `/storage/v1/object/public/${BUCKET_EXHIBICIONES}/`;

export function carpetaFotosSala(salaId: number | string): string {
    return `id_${salaId}/fotos`;
}

export function esVideoSala(url: string): boolean {
    return /\.(mp4|webm|mov|m4v|avi|mkv|3gp)(\?|$)/i.test(url);
}

export function rutaStorageDesdeUrl(url: string): string | null {
    const i = url.indexOf(MARCA_PUBLICA);
    if (i < 0) return null;
    const ruta = url.slice(i + MARCA_PUBLICA.length).split('?')[0];
    try {
        return decodeURIComponent(ruta);
    } catch {
        return ruta;
    }
}

function extensionDe(archivo: File): string {
    const desdeNombre = archivo.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (desdeNombre) return desdeNombre;
    if (archivo.type === 'image/png') return 'png';
    if (archivo.type === 'image/webp') return 'webp';
    if (archivo.type === 'image/gif') return 'gif';
    if (archivo.type.startsWith('video/')) return 'mp4';
    return 'jpg';
}

async function idUsuarioActual(): Promise<number | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data } = await supabase
        .from('Usuarios')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();
    return data?.id ?? null;
}

async function leerFotosSala(salaId: number): Promise<string[]> {
    const { data, error } = await supabase
        .from('Ubicaciones')
        .select('fotos')
        .eq('id', salaId)
        .single();
    if (error) throw error;
    return Array.isArray(data?.fotos) ? data.fotos.filter((u: unknown): u is string => typeof u === 'string') : [];
}

async function guardarFotosSala(salaId: number, fotos: string[]): Promise<void> {
    const cambios: { fotos: string[]; modified_at: string; modified_by?: number } = {
        fotos,
        modified_at: new Date().toISOString(),
    };
    const usuarioId = await idUsuarioActual();
    if (usuarioId != null) cambios.modified_by = usuarioId;

    const { error } = await supabase
        .from('Ubicaciones')
        .update(cambios)
        .eq('id', salaId);
    if (error) throw error;
}

async function subirUnArchivo(salaId: number, original: File): Promise<string> {
    const archivo = original.type.startsWith('image/') ? await optimizarImagen(original) : original;
    const nombre = `${crypto.randomUUID()}.${extensionDe(archivo)}`;
    const ruta = `${carpetaFotosSala(salaId)}/${nombre}`;

    const { error } = await supabase.storage
        .from(BUCKET_EXHIBICIONES)
        .upload(ruta, archivo, { upsert: false, contentType: archivo.type || undefined });
    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage
        .from(BUCKET_EXHIBICIONES)
        .getPublicUrl(ruta);
    return publicUrl;
}

/** Sube fotos o videos y agrega sus URLs públicas a `Ubicaciones.fotos`. */
export async function subirFotosSala(salaId: number, archivos: File[]): Promise<string[]> {
    if (archivos.length === 0) return leerFotosSala(salaId);

    const urls: string[] = [];
    const fallos: string[] = [];
    for (const archivo of archivos) {
        try {
            urls.push(await subirUnArchivo(salaId, archivo));
        } catch (err: unknown) {
            const mensaje = err instanceof Error ? err.message : String(err);
            fallos.push(`${archivo.name}: ${mensaje}`);
        }
    }

    if (urls.length === 0) {
        throw new Error(fallos[0] || 'No se pudo cargar ningún archivo');
    }

    const actuales = await leerFotosSala(salaId);
    const siguientes = [...actuales, ...urls];
    await guardarFotosSala(salaId, siguientes);

    if (fallos.length > 0) {
        throw new Error(`Se cargaron ${urls.length} archivo(s), pero fallaron: ${fallos.join('; ')}`);
    }
    return siguientes;
}

/** Quita una URL de `Ubicaciones.fotos` y, si pertenece al bucket, borra el archivo. */
export async function eliminarFotoSala(salaId: number, url: string): Promise<string[]> {
    const actuales = await leerFotosSala(salaId);
    const siguientes = actuales.filter(f => f !== url);
    await guardarFotosSala(salaId, siguientes);

    const ruta = rutaStorageDesdeUrl(url);
    if (ruta) {
        const { error } = await supabase.storage.from(BUCKET_EXHIBICIONES).remove([ruta]);
        if (error) console.error('No se pudo borrar el archivo de storage:', error.message);
    }
    return siguientes;
}
