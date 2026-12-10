// Revisa que `dist/` no lleve secretos (Story 7.3b): solo pueden ir la URL de Supabase, la publishable key y el ID del
// cliente Web de Google. Falla si encuentra `service_role`, un JWT con rol `service_role`, una secret key de Supabase
// (`sb_secret_…` con forma de clave real; el literal `sb_secret_` del propio supabase-js no cuenta) o un secreto de
// cliente de Google (`GOCSPX-…`). Uso: `node scripts/check-bundle.mjs [carpeta]` (por defecto `dist`).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.argv[2] ?? 'dist';
const TEXT = /\.(js|mjs|css|html|json|map|txt|svg)$/i;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (TEXT.test(name)) yield path;
  }
}

function jwtRole(token) {
  const payload = token.split('.')[1];
  try {
    return JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).role ?? null;
  } catch {
    return null;
  }
}

const problems = [];
for (const path of files(root)) {
  const text = readFileSync(path, 'utf8');
  if (/service_role/.test(text)) problems.push(`${path}: contiene «service_role»`);
  for (const [key] of text.matchAll(/sb_secret_[A-Za-z0-9_-]{16,}/g)) problems.push(`${path}: secret key de Supabase (${key.slice(0, 14)}…)`);
  for (const [secret] of text.matchAll(/GOCSPX-[A-Za-z0-9_-]{10,}/g)) problems.push(`${path}: secreto de cliente de Google (${secret.slice(0, 10)}…)`);
  for (const [jwt] of text.matchAll(/eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/g)) {
    if (jwtRole(jwt) === 'service_role') problems.push(`${path}: JWT con rol service_role`);
  }
}

if (problems.length) {
  console.error(`check:bundle — ${problems.length} problema(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`check:bundle — sin secretos en ${root}/`);
