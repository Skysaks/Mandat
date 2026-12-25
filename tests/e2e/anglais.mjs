// Chaque écran, passé en anglais, ne garde aucun texte français ; revenu en français, il retrouve exactement son texte.
import { expect, test } from '@playwright/test';

export const FRANCAIS = /(?:^|[^\p{L}])(?:le|la|les|des|du|une|est|sont|pour|avec|sans|dans|sur|votre|vos|vous|cette|qui|que|pas|par|aux|ou|et|aucun|aucune|tour|mois|jours|semaines|prix|délai|accord|sous|entre|plus|moins)(?![\p{L}])|(?<!\p{L})[lLdDnNsScCjJ]['’]\p{L}|[àâçèêîôùûœ]/iu;
// `saisi` : ce que le test a lui-même écrit dans la page.
const NOMS = /DÉBRIEF|ÉGIDE|Orvane|Distrimode|© \d{4}|Florian Iglesias/gu;

const releve = (page) => page.evaluate(() => {
  const l = [], w = document.createTreeWalker(document.body, 5), racine = document.documentElement;
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const e = n.nodeType === 3 ? n.parentElement : n, langue = e.closest('[lang]');
    if (e.closest('script, style, textarea, [translate=no]') || (langue && langue !== racine) || !e.checkVisibility()) continue;
    if (n.nodeType === 3) { const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) l.push(t); }
    else for (const a of ['aria-label', 'placeholder', 'title', 'alt']) if (e.getAttribute(a)) l.push(`${e.getAttribute(a)}`);
  }
  return l;
});
const basculer = (page) => page.evaluate(() => { document.querySelector('[data-langue]').click(); return new Promise((r) => setTimeout(r, 60)); });

export function controlerAnglais(etats) {
  test.describe('en anglais', () => {
    for (const [nom, e] of Object.entries(etats)) {
      if (e.sansAnglais) continue;
      test(nom, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('about:blank');
        await page.goto(e.url);
        await e.faire?.(page);
        // Un écran sans bouton de langue (le rendez-vous) s'ouvre en anglais dès le départ.
        const bouton = await page.locator('[data-langue]').count();
        if (!bouton) { await page.goto('about:blank'); await page.goto(e.url.replace(/(#.*)?$/, '?lang=en$1')); await e.faire?.(page); }
        const avant = bouton ? await releve(page) : [];
        if (bouton) await basculer(page);
        await expect(page.locator('html')).toHaveAttribute('lang', 'en');
        const reste = [...new Set(await releve(page))].filter((t) => FRANCAIS.test((e.saisi ?? []).reduce((x, y) => x.replaceAll(y, ''), t.replace(NOMS, ''))));
        // IDENTIQUES=1 liste ce qui n'a pas bougé, pour repérer un mot isolé qui aurait échappé au dictionnaire.
        if (process.env.IDENTIQUES && bouton) { const fr = new Set(avant); for (const t of new Set(await releve(page))) if (fr.has(t) && /\p{L}{3}/u.test(t)) console.log(`= ${t}`); }
        expect(reste, 'textes restés en français').toEqual([]);
        if (!bouton || e.sansRetour) return; // sansRetour : l'écran se redessine avec ce qui vient d'être saisi
        await basculer(page);
        expect(await releve(page), 'retour au français').toEqual(avant);
      });
    }
  });
}
