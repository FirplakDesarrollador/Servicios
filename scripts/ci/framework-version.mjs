import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const nextPkg = lock.packages?.['node_modules/next'];
const eslintPkg = lock.packages?.['node_modules/eslint-config-next'];

if (!nextPkg?.version) {
  console.error('No se encontró next en package-lock.json (node_modules/next).');
  process.exit(1);
}

const installed = nextPkg.version;
const major = installed.split('.')[0];
let failed = false;

function cmp(a, b) {
  const pa = /^(\d+)\.(\d+)\.(\d+)$/.exec(a);
  const pb = /^(\d+)\.(\d+)\.(\d+)$/.exec(b);
  if (!pa || !pb) return a.localeCompare(b);
  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(pa[i]) - Number(pb[i]);
    if (diff !== 0) return diff;
  }
  return 0;
}

let viewRaw;
try {
  viewRaw = execFileSync('npm', ['view', `next@${major}`, 'version', '--json'], {
    encoding: 'utf8',
  });
} catch {
  console.error(`No se pudo consultar la última versión publicada de next ${major}.x (npm view).`);
  process.exit(1);
}

let versions = JSON.parse(viewRaw);
if (!Array.isArray(versions)) versions = [versions];
const stable = versions.filter((version) => /^\d+\.\d+\.\d+$/.test(version));
const latest = [...stable].sort(cmp).at(-1);
if (!latest) {
  console.error(`npm no devolvió versiones estables de next ${major}.x.`);
  process.exit(1);
}
if (latest !== installed) {
  console.error(`next instalado es ${installed}, pero la última ${major}.x publicada es ${latest}.`);
  console.error(`Actualiza next y eslint-config-next a ${latest}.`);
  failed = true;
}

const osvRes = await fetch('https://api.osv.dev/v1/query', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    package: { name: 'next', ecosystem: 'npm' },
    version: installed,
  }),
});
if (!osvRes.ok) {
  console.error(`No se pudo consultar OSV para npm/next ${installed} (HTTP ${osvRes.status}).`);
  process.exit(1);
}
const osv = await osvRes.json();
const vulns = Array.isArray(osv.vulns) ? osv.vulns : [];
if (vulns.length > 0) {
  console.error(`next ${installed} tiene ${vulns.length} aviso(s) de seguridad en OSV:`);
  for (const vuln of vulns) {
    const title = String(vuln.summary || vuln.details || '').split('\n')[0];
    console.error(`- ${vuln.id || 'OSV'}${title ? `: ${title}` : ''}`);
  }
  failed = true;
}

let auditRaw = '';
try {
  auditRaw = execFileSync('npm', ['audit', '--json'], { encoding: 'utf8' });
} catch (error) {
  auditRaw = error.stdout?.toString() || '';
  if (!auditRaw) {
    console.error('No se pudo ejecutar npm audit para revisar next.');
    process.exit(1);
  }
}
const audit = JSON.parse(auditRaw);
const nextAudit = audit.vulnerabilities?.next;
if (nextAudit) {
  console.error(`npm audit encontró una vulnerabilidad en next (severidad ${nextAudit.severity}).`);
  const via = Array.isArray(nextAudit.via) ? nextAudit.via : [];
  for (const item of via) {
    if (typeof item === 'string') {
      console.error(`- vía ${item}`);
    } else {
      console.error(`- ${item.title || item.name || 'aviso'} (${item.severity || 'sin severidad'})`);
    }
  }
  failed = true;
}

if (!eslintPkg?.version) {
  console.error('No se encontró eslint-config-next en package-lock.json.');
  failed = true;
} else if (eslintPkg.version !== installed) {
  console.error(`eslint-config-next (${eslintPkg.version}) no está alineado con next (${installed}). Deben ser la misma versión.`);
  failed = true;
}

if (failed) process.exit(1);

console.log(`next ${installed} es la última ${major}.x y no tiene avisos de seguridad conocidos. eslint-config-next ${eslintPkg.version} está alineado.`);
