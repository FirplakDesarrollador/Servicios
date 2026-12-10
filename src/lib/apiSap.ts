// API interna (FastAPI) que expone consultas de SQL Server de SAP a través de un túnel de Cloudflare.
// La URL del túnel cambia cuando se reinicia cloudflared: se actualiza en API_SAP_URL, no en el código.
export async function fetchApiSap(path: string, timeoutMs = 120000): Promise<any[]> {
  const baseUrl = process.env.API_SAP_URL;
  // La llave va en CONEXION_CON_SAP (con "Bearer " delante). API_SAP_KEY queda como respaldo
  // mientras se cambia el nombre en Vercel.
  const apiKey = process.env.CONEXION_CON_SAP || process.env.API_SAP_KEY;
  if (!baseUrl || !apiKey) {
    throw new Error('Faltan las variables API_SAP_URL o CONEXION_CON_SAP');
  }

  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}${path}`, {
    headers: { 'api-key': apiKey },
    signal: AbortSignal.timeout(timeoutMs),
  });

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
