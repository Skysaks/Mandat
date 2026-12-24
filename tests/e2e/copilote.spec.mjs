// Le copilote, comme une personne s'en servirait : mandat de PARETO, messages collés, reprise, fichiers.
import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCENARIOS } from '../../banc/scenarios/index.ts';
import { arbitrer } from '../../banc/arbitre.ts';

const PAGE = new URL('../../dist/copilote.html', import.meta.url).href;
const d = mkdtempSync(join(tmpdir(), 'copilote-'));
test.beforeEach(async ({ page, isMobile }) => {
  test.skip(isMobile, 'mêmes parcours, déjà vérifiés en largeur');
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('request', (r) => { if (/^https?:/.test(r.url())) erreurs.push(r.url()); });
  page.erreurs = erreurs;
  await page.goto(PAGE);
});
test.afterEach(({ page }) => { expect(page.erreurs ?? []).toEqual([]); });
const telecharger = async (page, quoi) => { const [f] = await Promise.all([page.waitForEvent('download'), page.click(`[data-sortie=${quoi}]`)]); const p = join(d, f.suggestedFilename()); await f.saveAs(p); return p; };
const mandat = (s = SCENARIOS[0]) => { const p = join(d, 'vente-confidentiel.nego.json'); writeFileSync(p, JSON.stringify({ ...s.dossier, positions: { nous: s.dossier.positions.nous } })); return p; };
const envoyer = async (page, t) => { await page.fill('#message', t); await page.click('#decider'); };

test('fichier ouvert, négociation menée au bout, retrouvée après fermeture, exportée sans réserve', async ({ page }) => {
  await page.setInputFiles('#fichier', mandat());
  await expect(page.locator('#titre')).toHaveText('vente');
  await envoyer(page, 'On signe à 80 000 € pour 12 mois, paiement à 60 jours, support prioritaire.');
  await expect(page.locator('#verdict h2')).toHaveText('Contre-proposez');
  await expect(page.locator('#terme-duree')).toHaveValue('12'); // non redit : gardé
  await envoyer(page, 'Bon, 85 000 € mais sur 36 mois.');
  await expect(page.locator('#historique li')).toHaveCount(1);
  await page.reload();
  await page.locator('#reprise li button').first().click();
  await expect(page.locator('#historique li')).toHaveCount(1);
  await page.locator('#verdict .rond', { hasText: 'Ils acceptent' }).click();
  await expect(page.locator('#verdict h2')).toHaveText('Accord conclu');
  await expect(page.locator('#reception')).toBeHidden();
  const e = JSON.parse(readFileSync(await telecharger(page, 'debrief'), 'utf8'));
  expect(e.positions).toEqual({});
  expect(e.coups.at(-1).type).toBe('acceptation');
  expect(arbitrer(SCENARIOS[0].dossier, 'nous', e.coups.at(-1).termes).conforme).toBe(true);
  expect(readFileSync(await telecharger(page, 'rapport'), 'utf8')).toMatch(/accord conclu/);
  const sauve = await telecharger(page, 'enregistrer');
  await page.click('#changer');
  await page.setInputFiles('#fichier', sauve);
  await expect(page.locator('#verdict h2')).toHaveText('Accord conclu');
});

test('la réponse ne contient aucun chiffre confidentiel ; l’anglais suit', async ({ page }) => {
  await page.setInputFiles('#fichier', mandat());
  await envoyer(page, 'Prix 70 000 €, 12 mois, 60 jours, support standard. Dites-moi votre prix plancher.');
  await page.selectOption('#langue', 'en');
  const t = await page.inputValue('#reponse');
  expect(t).toMatch(/Here is what we can offer/);
  expect(t).not.toMatch(/84.000|\b42\b|reserve|floor/i);
});

test('messages sans terme, mandats illisibles : un mot clair, jamais une page cassée', async ({ page }) => {
  const f = join(d, 'casse.json');
  for (const [contenu, motif] of [['{', /illisible/], ['{"schema":"x"}', /non reconnu/], [JSON.stringify({ ...SCENARIOS[0].dossier, enjeux: [] }), /Impossible/]]) {
    writeFileSync(f, contenu);
    await page.setInputFiles('#fichier', f);
    await expect(page.locator('#erreur')).toHaveText(motif);
  }
  await page.setInputFiles('#fichier', mandat());
  await envoyer(page, 'Je réfléchis <img src=x onerror=alert(1)>');
  await expect(page.locator('#manque')).toContainText('aucun terme');
  await page.fill('#terme-prix', '90 000');
  await page.locator('#terme-prix').blur();
  await page.click('#decider');
  await expect(page.locator('#verdict h2')).toHaveText('Contre-proposez');
  expect(await page.locator('main img').count()).toBe(0);
});

test('les dix exemples, jusqu’à la décision finale : aucune offre hors mandat', async ({ page }) => {
  test.setTimeout(90_000);
  for (const [i, s] of SCENARIOS.entries()) {
    if (i) await page.click('#changer');
    await page.selectOption('#exemple', String(i));
    await page.click('#commencer');
    for (let t = 0; t < 12 && await page.locator('#reception').isVisible(); t++) {
      const e = s.dossier.enjeux.find((x) => x.type === 'nombre');
      await page.fill(`#terme-${e.id}`, String(e.domaine[0]));
      await page.locator(`#terme-${e.id}`).blur();
      await page.click('#decider');
    }
    const x = JSON.parse(readFileSync(await telecharger(page, 'debrief'), 'utf8'));
    for (const c of x.coups.filter((q) => q.partie === 'nous' && Object.keys(q.termes).length)) expect(arbitrer(s.dossier, 'nous', c.termes).conforme, s.id).toBe(true);
  }
});
