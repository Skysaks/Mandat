// Prépare le site statique publié sur GitHub Pages (branche gh-pages) dans _site/.
//   node scripts/site.mjs
import { copyFileSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, config } from './lib.mjs';

// Politique de sécurité ajoutée à la version publiée : la page ne charge rien et n'envoie rien.
// Même en cas d'injection, aucune donnée locale ne peut partir vers un serveur.
const CSP = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
  'img-src data: blob:', 'media-src data: blob:', 'font-src data:',
  'connect-src data: blob:', "base-uri 'none'", "form-action 'none'",
].join('; ');
// Le site s'installe et s'ouvre hors ligne : il lui faut son manifeste, ses icônes et son cache, tous servis par lui-même.
const APPLI = "manifest-src 'self'; worker-src 'self' blob:";

function withCsp(html, name) {
  const la = /(<meta http-equiv="Content-Security-Policy" content=")([^"]+)(">)/i;
  const poser = (csp) => `${csp.split(';').map((d) => d.trim()).filter((d) => d && !/^(worker|manifest)-src/.test(d)).map((d) => (/^img-src/.test(d) ? `${d} 'self'` : d)).join('; ')}; ${APPLI}`;
  const out = la.test(html.slice(0, 5000))
    ? html.replace(la, (_, a, csp, b) => a + poser(csp) + b)
    : html.replace(/<meta charset="?utf-8"?\s*\/?>/i, (m) => `${m}\n<meta http-equiv="Content-Security-Policy" content="${poser(CSP)}">`);
  if (out === html) throw new Error(`${name} : balise <meta charset> introuvable, politique de sécurité non posée`);
  return out;
}

function installable(html) {
  const tete = html.replace('</title>', () => `</title>
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icone-180.png">
<meta name="apple-mobile-web-app-title" content="${config.name}">`);
  // La dernière balise seulement : une page peut contenir « </body> » dans un modèle de document.
  const i = tete.lastIndexOf('</body>');
  return `${tete.slice(0, i)}<script>if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});</script>\n${tete.slice(i)}`;
}

const site = join(ROOT, '_site');
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
const empreinte = createHash('sha256');
for (const p of config.pages) {
  const html = installable(withCsp(readFileSync(join(ROOT, p.out), 'utf8'), p.out));
  empreinte.update(html);
  writeFileSync(join(site, p.site), html);
  console.log(`✓ ${p.out} → _site/${p.site}`);
}
for (const t of [180, 192, 512]) copyFileSync(join(ROOT, 'src', 'icones', `icone-${t}.png`), join(site, `icone-${t}.png`));
writeFileSync(join(site, 'manifest.webmanifest'), JSON.stringify({
  name: config.name, short_name: config.name, description: config.card?.tagline ?? '', lang: config.lang, start_url: config.app?.start ?? './', scope: './', display: 'standalone',
  background_color: '#ffffff', theme_color: '#ffffff',
  icons: [192, 512].map((t) => ({ src: `icone-${t}.png`, sizes: `${t}x${t}`, type: 'image/png', purpose: 'any' })),
  ...(config.pages.length > 1 ? { shortcuts: config.pages.map((p) => ({ name: p.nom ?? config.name, url: p.site === 'index.html' ? './' : p.site })) } : {}),
}, null, 2));

// Réseau d'abord, donc toujours la dernière version ; cache seulement hors ligne. Le nom du cache porte celui du dépôt :
// plusieurs outils partagent le même site, aucun ne doit vider le cache d'un autre.
const prefixe = `${config.repo.split('/')[1].toLowerCase()}-`, version = prefixe + empreinte.digest('hex').slice(0, 12);
const fichiers = ['./', ...config.pages.map((p) => p.site).filter((s) => s !== 'index.html'), 'manifest.webmanifest', 'icone-192.png'];
writeFileSync(join(site, 'sw.js'), `const CACHE = ${JSON.stringify(version)}, PREFIXE = ${JSON.stringify(prefixe)}, FICHIERS = ${JSON.stringify(fichiers)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith(PREFIXE) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie))); } return r; })
    .catch(async () => (await caches.match(e.request, { cacheName: CACHE, ignoreSearch: true })) ?? Response.error()));
});
`);
writeFileSync(join(site, '.nojekyll'), '');
writeFileSync(join(site, 'robots.txt'), 'User-agent: *\nAllow: /\n');
