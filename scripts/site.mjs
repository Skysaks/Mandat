// Prépare le site statique publié sur GitHub Pages (branche gh-pages) dans _site/.
//   node scripts/site.mjs
import { mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, config } from './lib.mjs';

// Politique de sécurité ajoutée à la version publiée : la page ne charge rien et n'envoie rien.
// Même en cas d'injection, aucune donnée locale ne peut partir vers un serveur.
const CSP = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'media-src data: blob:', 'font-src data:', 'worker-src blob:',
  'connect-src data: blob:', "base-uri 'none'", "form-action 'none'",
].join('; ');

function withCsp(html, name) {
  if (/http-equiv="Content-Security-Policy"/i.test(html.slice(0, 5000))) return html;
  const out = html.replace(/<meta charset="?utf-8"?\s*\/?>/i, (m) => `${m}\n<meta http-equiv="Content-Security-Policy" content="${CSP}">`);
  if (out === html) throw new Error(`${name} : balise <meta charset> introuvable, politique de sécurité non posée`);
  return out;
}

const site = join(ROOT, '_site');
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
for (const p of config.pages) {
  writeFileSync(join(site, p.site), withCsp(readFileSync(join(ROOT, p.out), 'utf8'), p.out));
  console.log(`✓ ${p.out} → _site/${p.site}`);
}
writeFileSync(join(site, '.nojekyll'), '');
writeFileSync(join(site, 'robots.txt'), 'User-agent: *\nAllow: /\n');
