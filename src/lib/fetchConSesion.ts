import { supabase } from '@/lib/supabase';

/** Lleva al inicio de sesión y, al entrar, de vuelta a la página donde estaba. */
function irAlLogin(): void {
  if (typeof window === 'undefined' || window.location.pathname.startsWith('/login')) return;
  const aqui = window.location.pathname + window.location.search;
  window.location.assign(`/login?next=${encodeURIComponent(aqui)}`);
}

/**
 * `fetch` del navegador que envía la sesión actual a las rutas protegidas con `exigirSesion`.
 * Si no hay sesión o ya venció, manda al inicio de sesión en vez de mostrar un error.
 */
export async function fetchConSesion(url: string, init: RequestInit = {}): Promise<Response> {
  const { data: { session } } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (session) headers.set('Authorization', `Bearer ${session.access_token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    // El token pudo vencer mientras la página estaba abierta: se intenta renovar una vez.
    const { data: renovada } = await supabase.auth.refreshSession();
    if (renovada.session) {
      headers.set('Authorization', `Bearer ${renovada.session.access_token}`);
      const reintento = await fetch(url, { ...init, headers });
      if (reintento.status !== 401) return reintento;
    }
    irAlLogin();
  }
  return res;
}
