import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

// El cliente borra del enlace los datos del correo apenas los lee: se guarda antes de crearlo
// si la página se abrió desde un correo de "restablecer contraseña".
const abiertoDesdeRecuperacion = typeof window !== 'undefined'
    && new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

/**
 * Dice si la página se abrió con un enlace de recuperación que Supabase aceptó.
 * No basta con que haya sesión: si el enlace venció, sigue activa la de quien ya estaba dentro.
 */
export async function enlaceDeRecuperacionValido(): Promise<boolean> {
    const { error } = await supabase.auth.initialize();
    return abiertoDesdeRecuperacion && !error;
}
