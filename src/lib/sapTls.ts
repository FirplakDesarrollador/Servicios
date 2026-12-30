import https from 'node:https';
import tls from 'node:tls';

/**
 * TLS hacia SAP Business One Service Layer.
 *
 * - Con SAP_SL_CERT_SHA256: se fija el certificado por su huella SHA-256.
 *   `rejectUnauthorized: false` solo existe en ese camino, y la conexión se
 *   corta en `secureConnect` si `cert.fingerprint256` no coincide. Node no
 *   llama a `checkServerIdentity` cuando `rejectUnauthorized` es false; por
 *   eso la comparación que vale es la del evento `secureConnect`. La función
 *   `checkServerIdentity` queda además, por si el runtime sí la invoca.
 * - Sin SAP_SL_CERT_SHA256: `fetch` con la verificación TLS del sistema.
 *   No se desactiva la comprobación del certificado. Un Service Layer con
 *   certificado autofirmado falla hasta que se configure la huella.
 */

const FINGERPRINT_RE = /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/;

const UNPINNED_WARNING =
  'SAP_SL_CERT_SHA256 no está definida: la conexión a SAP usa la verificación TLS del sistema. Si el Service Layer presenta un certificado autofirmado, la conexión fallará hasta configurar la huella.';

let warnedUnpinned = false;

export function normalizeSha256Fingerprint(value: string): string {
  const compact = value
    .trim()
    .replace(/^SHA-?256\s+Fingerprint=/i, '')
    .replace(/[^0-9a-fA-F]/g, '');
  if (compact.length !== 64) {
    throw new Error('SAP_SL_CERT_SHA256 debe ser una huella SHA-256 en formato AA:BB:...');
  }
  const fingerprint = compact.match(/.{2}/g)!.join(':').toUpperCase();
  if (!FINGERPRINT_RE.test(fingerprint)) {
    throw new Error('SAP_SL_CERT_SHA256 debe ser una huella SHA-256 en formato AA:BB:...');
  }
  return fingerprint;
}

/** null si la variable no está definida: en ese caso se usa la verificación TLS del sistema. */
export function readSapCertFingerprint(): string | null {
  const raw = process.env.SAP_SL_CERT_SHA256;
  if (raw == null || raw.trim() === '') return null;
  return normalizeSha256Fingerprint(raw);
}

export interface SapEnv {
  baseUrl: string;
  companyDb: string;
  username: string;
  password: string;
}

export function requireSapEnv(): SapEnv {
  const baseUrl = process.env.SAP_BASE_URL?.trim() ?? '';
  const companyDb = process.env.SAP_COMPANY_DB?.trim() ?? '';
  const username = process.env.SAP_USERNAME?.trim() ?? '';
  const password = process.env.SAP_PASSWORD ?? '';
  const missing: string[] = [];
  if (!baseUrl) missing.push('SAP_BASE_URL');
  if (!companyDb) missing.push('SAP_COMPANY_DB');
  if (!username) missing.push('SAP_USERNAME');
  if (password === '') missing.push('SAP_PASSWORD');
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno de SAP: ${missing.join(', ')}`);
  }

  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error('SAP_BASE_URL no es una URL válida');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('SAP_BASE_URL debe usar https. No se consulta el Service Layer por HTTP.');
  }

  readSapCertFingerprint();
  return {
    baseUrl: baseUrl.replace(/\/$/, ''),
    companyDb,
    username,
    password,
  };
}

export function getSapBaseUrl(): string {
  return requireSapEnv().baseUrl;
}

function warnIfUnpinned(): void {
  if (warnedUnpinned) return;
  warnedUnpinned = true;
  console.warn(UNPINNED_WARNING);
}

function fingerprintsMatch(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  try {
    return normalizeSha256Fingerprint(actual) === expected;
  } catch {
    return false;
  }
}

function pinCertificate(socket: tls.TLSSocket, expected: string): void {
  const cert = socket.getPeerCertificate();
  if (!fingerprintsMatch(cert?.fingerprint256, expected)) {
    socket.destroy(new Error('El certificado de SAP no coincide con SAP_SL_CERT_SHA256'));
  }
}

const agents = new Map<string, https.Agent>();

function pinnedAgent(expected: string): https.Agent {
  const existing = agents.get(expected);
  if (existing) return existing;

  const agent = new https.Agent({
    keepAlive: true,
    rejectUnauthorized: false,
    checkServerIdentity(_hostname, cert) {
      if (!fingerprintsMatch(cert.fingerprint256, expected)) {
        return new Error('El certificado de SAP no coincide con SAP_SL_CERT_SHA256');
      }
      return undefined;
    },
  });
  agents.set(expected, agent);
  return agent;
}

function outgoingHeaders(headers: HeadersInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  new Headers(headers).forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

function bodyToBuffer(body: BodyInit | null | undefined): Buffer | undefined {
  if (body == null) return undefined;
  if (typeof body === 'string') return Buffer.from(body);
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (body instanceof ArrayBuffer) return Buffer.from(new Uint8Array(body));
  throw new Error('La petición a SAP solo admite un cuerpo de texto o binario');
}

function pinnedFetch(url: string, init: RequestInit, expected: string): Promise<Response> {
  const parsed = new URL(url);
  const method = init.method ?? 'GET';
  const headers = outgoingHeaders(init.headers);
  const body = bodyToBuffer(init.body);
  if (body && headers['content-length'] == null) {
    headers['content-length'] = String(body.length);
  }

  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers,
        agent: pinnedAgent(expected),
        servername: parsed.hostname,
        rejectUnauthorized: false,
        signal: init.signal ?? undefined,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('end', () => {
          const responseHeaders = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (value == null) continue;
            if (Array.isArray(value)) {
              for (const item of value) responseHeaders.append(key, item);
            } else {
              responseHeaders.set(key, value);
            }
          }
          resolve(new Response(Buffer.concat(chunks), {
            status: res.statusCode ?? 0,
            headers: responseHeaders,
          }));
        });
        res.on('error', reject);
      },
    );

    req.on('socket', (socket) => {
      const tlsSocket = socket as tls.TLSSocket;
      const early = tlsSocket.encrypted ? tlsSocket.getPeerCertificate()?.fingerprint256 : undefined;
      if (early) pinCertificate(tlsSocket, expected);
      else tlsSocket.once('secureConnect', () => pinCertificate(tlsSocket, expected));
    });

    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

export function sapFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const fingerprint = readSapCertFingerprint();
  if (!fingerprint) {
    warnIfUnpinned();
    return fetch(url, init);
  }
  return pinnedFetch(url, init, fingerprint);
}
