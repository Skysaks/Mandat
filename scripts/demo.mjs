// Filme la démonstration du README, dans la vraie page : docs/captures/demo.webp, demo-en.webp et carte-animee.webp.
//   npm run demo        (demande ffmpeg avec libwebp_anim)
// Les étapes sont dans build.config.json, « demo ». Une image fixe dure autant qu'il faut et ne pèse qu'une fois.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, config } from './lib.mjs';

const L = 1200, H = 600, PAS = 60;
const CURSEUR = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="34" viewBox="0 0 28 34"><path d="M4 2l19 17.500h-10.500l5.800 10.900-4.300 2.200-5.700-11L4 27z" fill="#111" stroke="#fff" stroke-width="2.200" stroke-linejoin="round"/></svg>')}`;
const doux = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

async function filmer(navigateur, langue) {
  const dossier = mkdtempSync(join(tmpdir(), 'demo-')), images = [];
  const ctx = await navigateur.newContext({ viewport: { width: L, height: H }, deviceScaleFactor: 1, colorScheme: 'light', locale: langue === 'en' ? 'en-GB' : 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  await page.route(/^https?:\/\//, (r) => r.abort());
  const { page: fichier, query = '', etapes } = config.demo;
  await page.goto(pathToFileURL(join(ROOT, 'dist', fichier)).href + `?lang=${langue}` + query);
  await page.addStyleTag({ content: '::-webkit-scrollbar{display:none}#toast,#annonce{display:none!important}*{caret-color:transparent!important}' });
  await page.evaluate((src) => { const i = new Image(); i.src = src; i.id = 'film-curseur'; i.alt = ''; i.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;margin:0;max-width:none'; i.setAttribute('popover', 'manual'); i.style.cssText += ';border:0;padding:0;background:none;inset:0 auto auto 0'; document.documentElement.append(i); i.showPopover(); }, CURSEUR);
  let x = L * .62, y = H * .7;
  const poser = () => page.evaluate(([x, y]) => { const c = document.getElementById('film-curseur'); c.hidePopover(); c.showPopover(); c.style.transform = `translate(${x - 4}px,${y - 2}px)`; }, [x, y]);
  const image = async (duree) => { const f = join(dossier, `${String(images.length).padStart(4, '0')}.png`); await page.screenshot({ path: f }); images.push([f, duree]); };
  const aller = async (sel) => {
    const b = await page.locator(sel).first().boundingBox(); if (!b) throw new Error(`Introuvable : ${sel}`);
    const [x0, y0, x1, y1] = [x, y, b.x + Math.min(b.width * .5, 160), b.y + b.height * .55], n = Math.max(5, Math.min(11, Math.round(Math.hypot(x1 - x0, y1 - y0) / 70)));
    for (let i = 1; i <= n; i++) { x = x0 + (x1 - x0) * doux(i / n); y = y0 + (y1 - y0) * doux(i / n); await poser(); await image(PAS); }
    await page.mouse.move(x, y);
  };
  await poser(); await page.waitForTimeout(500); await image(1300);
  for (const e of etapes) {
    if (e.defiler !== undefined) {
      const de = await page.evaluate(() => scrollY), a = typeof e.defiler === 'number' ? e.defiler : await page.locator(e.defiler).first().evaluate((n, m) => n.getBoundingClientRect().top + scrollY - m, e.marge ?? 90);
      for (let i = 1; i <= 9; i++) { await page.evaluate((v) => scrollTo({ top: v, behavior: 'instant' }), de + (a - de) * doux(i / 9)); await image(PAS); }
    }
    if (e.vers) await aller(e.vers);
    if (e.clic) { await aller(e.clic); await image(160); await page.locator(e.clic).first().click(); }
    if (e.choisir) { await aller(e.choisir[0]); await image(160); await page.selectOption(...e.choisir); }
    if (e.taper) {
      const [sel, textes] = e.taper, t = textes[langue], morceaux = t.match(/\S+\s*/g); let deja = '';
      await aller(sel); await page.locator(sel).first().click();
      for (let i = 0; i < morceaux.length; i += 2) { deja += morceaux.slice(i, i + 2).join(''); await page.locator(sel).first().fill(deja); await image(PAS + 20); }
    }
    if (e.haut) await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(450); await poser(); await image(e.pause ?? 900);
  }
  await ctx.close();
  const liste = join(dossier, 'liste.txt');
  writeFileSync(liste, `${images.map(([f, d]) => `file '${f}'\nduration ${d / 1000}`).join('\n')}\nfile '${images.at(-1)[0]}'\n`);
  const encoder = (sortie, filtre, qualite) => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', liste, '-fps_mode', 'vfr', ...(filtre ? ['-vf', filtre] : []), '-c:v', 'libwebp_anim', '-loop', '0', '-quality', String(qualite), '-compression_level', '6', join(ROOT, 'docs', 'captures', sortie)]); console.log(`✓ docs/captures/${sortie} (${images.length} images, ${(images.reduce((s, [, d]) => s + d, 0) / 1000).toFixed(1)} s)`); };
  encoder(langue === 'en' ? 'demo-en.webp' : 'demo.webp', '', 82);
  if (langue === 'fr') encoder('carte-animee.webp', 'scale=880:440:flags=lanczos', 78);
  rmSync(dossier, { recursive: true, force: true });
}
const navigateur = await chromium.launch();
for (const l of ['fr', 'en']) await filmer(navigateur, l);
await navigateur.close();
