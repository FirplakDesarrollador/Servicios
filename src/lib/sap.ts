import { requireSapEnv, sapFetch } from '@/lib/sapTls';

export interface SapCredentials {
  CompanyDB: string;
  Password?: string;
  UserName?: string;
}

let b1Session: string | null = null;
let routeId: string | null = null;

export async function loginToSAP(): Promise<{ sessionId: string, routeId: string }> {
  const { baseUrl, companyDb, username, password } = requireSapEnv();

  const response = await sapFetch(`${baseUrl}/Login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      CompanyDB: companyDb,
      Password: password,
      UserName: username,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Error en login SAP: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const data = await response.json();
  const setCookieHeader = response.headers.get('set-cookie') || '';

  const b1SessionMatch = setCookieHeader.match(/B1SESSION=([^;]+)/);
  const routeIdMatch = setCookieHeader.match(/ROUTEID=([^;]+)/);

  b1Session = b1SessionMatch ? b1SessionMatch[1] : data.SessionId;
  routeId = routeIdMatch ? routeIdMatch[1] : null;

  return {
    sessionId: b1Session || '',
    routeId: routeId || ''
  };
}

export async function querySAP(endpoint: string, method: string = 'GET', body?: unknown) {
  const { baseUrl } = requireSapEnv();

  if (!b1Session) {
    await loginToSAP();
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cookie': `B1SESSION=${b1Session};${routeId ? ` ROUTEID=${routeId};` : ''}`
  };

  let response = await sapFetch(`${baseUrl}/${endpoint}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401) {
    console.log("Sesión SAP expirada, reintentando login...");
    await loginToSAP();
    headers['Cookie'] = `B1SESSION=${b1Session};${routeId ? ` ROUTEID=${routeId};` : ''}`;

    response = await sapFetch(`${baseUrl}/${endpoint}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Error SAP [${method} ${endpoint}]: ${response.status} - ${errorText}`);
  }

  return response.json();
}
