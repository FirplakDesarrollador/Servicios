import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

function isForbiddenEnv(file) {
  const base = path.basename(file);
  if (base === '.env.example') return false;
  if (base === '.env' || base.startsWith('.env.') || base.endsWith('.env')) return true;
  return false;
}

function unquote(raw) {
  const value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

function isPlaceholder(raw) {
  const value = unquote(raw);
  if (value === '') return true;
  if (/<[^>\r\n]+>/.test(value)) return true;
  if (/example/i.test(value)) return true;
  if (/\bHOST\b/.test(value) || /\bPUERTO\b/.test(value)) return true;
  if (/^(?:xxx+|changeme|placeholder|your[-_][\w.-]+|tu[-_][\w.-]+)$/i.test(value)) return true;
  return false;
}

const errors = [];
for (const file of tracked) {
  if (isForbiddenEnv(file)) {
    errors.push(`Archivo de entorno versionado, que no está permitido: ${file}`);
  }
}

const example = '.env.example';
if (!tracked.includes(example)) {
  errors.push('Falta .env.example en el repositorio.');
} else {
  const lines = readFileSync(example, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) return;
    const body = trimmed.startsWith('export ') ? trimmed.slice(7) : trimmed;
    const eq = body.indexOf('=');
    if (eq === -1) return;
    const key = body.slice(0, eq).trim();
    const value = body.slice(eq + 1);
    if (!key || isPlaceholder(value)) return;
    errors.push(
      `.env.example:${index + 1} la variable ${key} tiene un valor que no es un placeholder. Déjala vacía o usa un placeholder obvio (https://HOST, <...>, example).`,
    );
  });
}

if (errors.length > 0) {
  console.error('env-files falló:');
  for (const error of errors) console.error(`- ${error}`);
  console.error('Solo se admite .env.example. El resto de archivos .env, .env.* y *.env no pueden estar en git.');
  process.exit(1);
}

console.log('env-files: no hay archivos de entorno versionados y .env.example solo tiene placeholders.');
