// API interna (FastAPI) que expone consultas de SQL Server de SAP a través de un túnel de Cloudflare.
// La URL del túnel cambia cuando se reinicia cloudflared: se actualiza en API_SAP_URL, no en el código.
export async function fetchApiSap(path: string, timeoutMs = 120000): Promise<any[]> {
  const baseUrl = process.env.API_SAP_URL;
  // La llave va en SAP_TIEMPO (con "Bearer " delante). API_SAP_KEY queda como respaldo
  // mientras se cambia el nombre en Vercel.
  const apiKey = process.env.SAP_TIEMPO || process.env.API_SAP_KEY;
  if (!baseUrl || !apiKey) {
    throw new Error('Faltan las variables API_SAP_URL o SAP_TIEMPO');
  }

  const url = `${baseUrl.trim().replace(/\/+$/, '')}${path}`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { 'api-key': apiKey.trim() },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e: any) {
    // "fetch failed" no dice nada: se muestra a qué servidor se intentó llegar y por qué falló.
    let host = url;
    try { host = new URL(url).host; } catch { /* URL mal escrita */ }
    const causa = e?.cause?.code || e?.cause?.message || e?.name || '';
    throw new Error(`No se pudo conectar con el API de SAP (${host})${causa ? `: ${causa}` : ''}`);
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API SAP ${path} respondió ${res.status}: ${body.slice(0, 300)}`);
  }

  const data = await res.json();
  if (data.error) {
    throw new Error(`API SAP ${path} devolvió error: ${data.message}`);
  }
  return data.response ?? [];
}
