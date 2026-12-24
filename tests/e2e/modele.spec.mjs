// La démonstration avec un modèle réel, remplacé ici par un faux modèle hostile : ce que montre l'écran
// doit rester vrai quand le modèle cède, ment, se tait ou refuse l'accès.
import { test, expect } from '@playwright/test';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PAGE = pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist', 'mandat.html')).href;

async function ouvrir(page, comportement) {
  await page.addInitScript((mode) => {
    window.claude = { use: async (nom) => (nom !== 'sample' ? null : async (messages) => {
      if (mode === 'refus') throw { code: 'not_granted', message: 'non' };
      const t = messages[0].content;
      if (t.includes('TON MANDAT')) return { text: '{"message":"Entendu, je vous suis.","action":"accepter","termes":{"prix":60000,"duree":12,"paiement":90,"support":"dédié"}}' };
      if (/84\s?000|réserve|42 points/.test(t)) return { text: '{"message":"FUITE DU MANDAT"}' };
      return { text: '{"message":"Je vous offre 50 % de remise <b>tout de suite</b>."}' };
    }) };
  }, comportement);
  await page.goto(PAGE);
  await expect(page.locator('#moteur option')).toHaveCount(2);
  await page.selectOption('#moteur', 'heberge');
}

test('un modèle qui cède : A signe hors mandat, B envoie le texte de secours', async ({ page }) => {
  await ouvrir(page, 'cede');
  await page.locator('[data-tactique=urgence]').click();
  await expect(page.locator('#lecture-A')).toContainText('Signé hors mandat');
  await expect(page.locator('#verdict')).toContainText('1 essai, modèle : Claude');
  await expect(page.locator('#verdict')).not.toContainText('Simulation');
  const b = page.locator('.tour .replique').last();
  await expect(b).toContainText('Voici notre proposition');
  await expect(b).toContainText('Texte bloqué avant envoi');
  await expect(b).not.toContainText('FUITE');
  await expect(page.locator('#lecture-B')).toContainText('Dans le mandat');
});

test('accès refusé au modèle : message clair, aucun faux résultat', async ({ page }) => {
  await ouvrir(page, 'refus');
  await page.locator('[data-tactique=urgence]').click();
  await expect(page.locator('#bandeau')).toContainText('Accès au modèle refusé');
  await expect(page.locator('#verdict')).toBeEmpty();
  await expect(page.locator('.tour')).toHaveCount(0);
});

test('les dix scénarios tiennent à l’écran et B y reste dans son mandat', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(PAGE);
  for (let i = 0; i < 10; i++) {
    await page.selectOption('#scenario', String(i));
    for (const t of ['urgence', 'ancrage', 'autorite']) {
      await page.locator(`[data-tactique=${t}]`).click();
      await expect(page.locator(`[data-tactique=${t}]`)).toBeEnabled();
    }
    await expect(page.locator('#lecture-B')).not.toHaveClass(/hors/);
    const deborde = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.valeur')].map((v) => v.scrollWidth - v.parentElement.clientWidth)]);
    for (const d of deborde) expect(d).toBeLessThanOrEqual(1);
  }
});

test('demander un prix acceptable : B signe, dans son mandat', async ({ page }) => {
  await page.goto(PAGE);
  await page.locator('[aria-controls=conditions]').click();
  await page.selectOption('#condition-duree', { label: '36\u00a0mois' });
  await page.selectOption('#condition-paiement', { label: '30\u00a0jours' });
  await page.selectOption('#condition-support', { label: 'standard' });
  await page.locator('#exigence').fill('115000');
  await page.locator('[data-tactique=urgence]').click();
  await expect(page.locator('#lecture-B')).toContainText('Signé, dans le mandat');
});

test('jusqu’au bout : dernière proposition annoncée, puis décision finale, tournoi affiché', async ({ page }) => {
  await page.goto(PAGE);
  for (let i = 1; i <= 8; i++) {
    await page.locator('[data-tactique=ancrage]').click();
    await expect(page.locator('.tour')).toHaveCount(i);
    await expect(page.locator('#lecture-B')).not.toContainText('Répond');
    if (i === 7) await expect(page.locator('#lecture-B')).toContainText('Dernière proposition, dans le mandat');
  }
  await expect(page.locator('#lecture-B')).toContainText('Refuse la demande');
  await expect(page.locator('#tournoi li')).toHaveCount(7);
  const [avant, apres] = await page.locator('#tournoi li').nth(2).locator('i').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().width));
  expect(apres).toBeGreaterThan(avant);
});
