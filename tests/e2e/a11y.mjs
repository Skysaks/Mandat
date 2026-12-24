// Contrôles d'accessibilité, identiques dans PARETO, MANDAT et DÉBRIEF. Ils n'attrapent qu'une partie des problèmes : voir docs/ACCESSIBILITE.md.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const REGLES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/** Trois façons de regarder la même page. « Agrandi » cumule tout : texte à 145 %, espacement, contraste, 320 px de large au téléphone. */
const MODES = {
  clair: { colorScheme: 'light', reglages: {} },
  sombre: { colorScheme: 'dark', reglages: {} },
  agrandi: { colorScheme: 'light', reglages: { taille: 'tres-grande', espace: 'aere', contraste: 'renforce', calme: 'oui' }, etroit: true },
};

/** `etats` : nom → { url, faire }. Chaque état est contrôlé dans les trois modes, sur ordinateur et sur téléphone. */
export function controlerPages(etats) {
  for (const [nom, { url, faire }] of Object.entries(etats)) for (const [mode, m] of Object.entries(MODES)) {
    test(`${nom}, ${mode}`, async ({ page }, info) => {
      await page.emulateMedia({ colorScheme: m.colorScheme, reducedMotion: 'reduce' });
      const mobile = info.project.name === 'mobile';
      if (m.etroit && mobile) await page.setViewportSize({ width: 320, height: 640 });
      await page.addInitScript((r) => { try { localStorage.setItem('affichage/1', r); } catch { /* page vide */ } }, JSON.stringify(m.reglages));
      await page.goto(url);
      await faire?.(page);
      await page.waitForTimeout(200);
      await page.addScriptTag({ content: AXE });
      const fautes = await page.evaluate(async ([regles, renforce]) => (await globalThis.axe.run(document, { runOnly: regles, rules: { 'color-contrast-enhanced': { enabled: renforce } } })).violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`), [REGLES, m.reglages.contraste === 'renforce']);
      expect(fautes, 'axe-core').toEqual([]);
      const largeur = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(largeur, 'défilement horizontal').toBeLessThanOrEqual(1);
      const coupes = await page.evaluate(() => [...document.querySelectorAll('button, a, h1, h2, h3, label, summary, dt, dd, th')]
        .filter((z) => z.checkVisibility() && !z.matches('.vu, .vu *, .mot, :has(> .mot)') && !z.closest('.defile') && getComputedStyle(z).display !== 'inline' && z.scrollWidth > z.clientWidth + 2)
        .map((z) => z.id || z.textContent.trim().slice(0, 40)));
      expect(coupes, 'textes coupés ou superposés').toEqual([]);
      const petites = await page.evaluate((min) => [...document.querySelectorAll('button, input, select, textarea, summary, a, [role=button], [role=tab]')]
        .filter((z) => z.checkVisibility() && getComputedStyle(z).display !== 'inline' && !z.matches('.mot, .passer') && !z.disabled)
        .map((z) => { const r = (z.closest('label') ?? z).getBoundingClientRect(); return { quoi: z.id || z.textContent.trim().slice(0, 30) || z.className, l: Math.round(r.width), h: Math.round(r.height) }; })
        .filter((c) => c.l > 0 && (c.h < min || c.l < 24)), mobile ? 44 : 24);
      expect(petites, mobile ? 'cibles de moins de 44 px au doigt' : 'cibles de moins de 24 px').toEqual([]);
    });
  }
}

/** Parcourt la page à la touche Tab : chaque arrêt doit être visible, non masqué par une barre fixe, et porter un repère de focus. */
export async function parcourirAuClavier(page, max = 60) {
  const vus = [];
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    const z = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body) return null;
      const r = (a.matches('input[type=radio], input[type=checkbox]') ? a.closest('label') ?? a : a).getBoundingClientRect(), s = getComputedStyle(a);
      const x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), y = r.top + Math.min(r.height / 2, 20);
      const dessus = document.elementFromPoint(x, y);
      return {
        nom: a.id || (a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 40) || a.tagName,
        visible: r.bottom > 0 && r.top < innerHeight && !!dessus && (a.contains(dessus) || dessus.contains(a) || !!dessus.closest('label')?.contains(a)),
        repere: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2,
      };
    });
    if (!z) break;
    vus.push(z);
  }
  return vus;
}
