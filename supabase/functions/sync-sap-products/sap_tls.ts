/**
 * TLS del Service Layer en la función de Supabase (Deno).
 *
 * `fetch` de Deno no expone la huella del certificado ni un equivalente de
 * `checkServerIdentity` (Deno.createHttpClient no tiene fijación por huella).
 * Por eso, si SAP_SL_CERT_SHA256 está definida, el PEM de SAP_SL_CA_PEM tiene
 * que ser el certificado que presenta el servidor y su SHA-256 debe coincidir
 * con esa huella. Ese PEM se instala como CA con Deno.createHttpClient
 * ({ caCerts }): la verificación TLS sigue activa y un certificado autofirmado
 * distinto no valida. No se usa ningún modo que ignore el certificado.
 *
 * Si SAP_SL_CERT_SHA256 no está definida, se usa fetch con la verificación TLS
 * del sistema y se deja un console.warn. Un certificado autofirmado falla
 * hasta configurar la huella y el PEM.
 */

const FINGERPRINT_RE = /^[0-9A-F]{2}(?::[0-9A-F]{2}){31}$/;

const UNPINNED_WARNING =
  "SAP_SL_CERT_SHA256 no está definida: la conexión a SAP usa la verificación TLS del sistema. Si el Service Layer presenta un certificado autofirmado, la conexión fallará hasta configurar la huella y SAP_SL_CA_PEM.";

let warnedUnpinned = false;
let httpClient: Deno.HttpClient | null = null;
let clientFingerprint: string | null = null;

export interface SapEnv {
  baseUrl: string;
  companyDb: string;
  username: string;
  password: string;
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (value == null || value === "") {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  if (name === "SAP_PASSWORD") return value;
  if (value.trim() === "") {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value.trim();
}

export function normalizeSha256Fingerprint(value: string): string {
  const compact = value
    .trim()
    .replace(/^SHA-?256\s+Fingerprint=/i, "")
    .replace(/[^0-9a-fA-F]/g, "");
  if (compact.length !== 64) {
    throw new Error("SAP_SL_CERT_SHA256 debe ser una huella SHA-256 en formato AA:BB:...");
  }
  const fingerprint = compact.match(/.{2}/g)!.join(":").toUpperCase();
  if (!FINGERPRINT_RE.test(fingerprint)) {
    throw new Error("SAP_SL_CERT_SHA256 debe ser una huella SHA-256 en formato AA:BB:...");
  }
  return fingerprint;
}

function pemToDer(pem: string): ArrayBuffer {
  const match = pem.match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/);
  if (!match) {
    throw new Error("SAP_SL_CA_PEM no contiene un certificado PEM");
  }
  const binary = atob(match[1].replace(/\s+/g, ""));
  const der = new ArrayBuffer(binary.length);
  const view = new Uint8Array(der);
  for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i);
  return der;
}

export async function fingerprintOfPem(pem: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", pemToDer(pem));
  return [...new Uint8Array(hash)]
    .map((byte) => byte.toString(16).toUpperCase().padStart(2, "0"))
    .join(":");
}

export function sapConfig(): SapEnv {
  const baseUrl = requireEnv("SAP_BASE_URL").replace(/\/$/, "");
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("SAP_BASE_URL no es una URL válida");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("SAP_BASE_URL debe usar https. No se consulta el Service Layer por HTTP.");
  }
  return {
    baseUrl,
    companyDb: requireEnv("SAP_COMPANY_DB"),
    username: requireEnv("SAP_USERNAME"),
    password: requireEnv("SAP_PASSWORD"),
  };
}

interface SapRequestInit extends RequestInit {
  client?: Deno.HttpClient;
}

async function pinnedClient(expected: string): Promise<Deno.HttpClient> {
  const pem = Deno.env.get("SAP_SL_CA_PEM");
  if (pem == null || !pem.includes("BEGIN CERTIFICATE")) {
    throw new Error(
      "SAP_SL_CERT_SHA256 está definida pero falta SAP_SL_CA_PEM con el PEM del certificado del Service Layer",
    );
  }
  const actual = await fingerprintOfPem(pem);
  if (actual !== expected) {
    throw new Error("La huella de SAP_SL_CA_PEM no coincide con SAP_SL_CERT_SHA256");
  }
  if (!httpClient || clientFingerprint !== expected) {
    httpClient?.close();
    httpClient = Deno.createHttpClient({ caCerts: [pem] });
    clientFingerprint = expected;
  }
  return httpClient;
}

export async function sapFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const raw = Deno.env.get("SAP_SL_CERT_SHA256");
  if (raw == null || raw.trim() === "") {
    if (!warnedUnpinned) {
      warnedUnpinned = true;
      console.warn(UNPINNED_WARNING);
    }
    return await fetch(url, init);
  }

  const expected = normalizeSha256Fingerprint(raw);
  const client = await pinnedClient(expected);
  const pinnedInit: SapRequestInit = { ...init, client };
  return await fetch(url, pinnedInit);
}
