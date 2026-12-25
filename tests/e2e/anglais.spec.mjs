// Ce que l'anglais change au-delà de l'écran : la lecture du message reçu, la réponse, le rappel, le journal.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { FRANCAIS } from './anglais.mjs';

const page_ = (n) => new URL(`../../dist/${n}.html`, import.meta.url).href;
test.use({ locale: 'en-GB' });

test('un e-mail anglais est lu, la réponse part en anglais', async ({ page }) => {
  await page.goto(page_('copilote'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.selectOption('#exemple', '0');
  await expect(page.locator('#titre')).toHaveText('Annual SaaS licence (example)');
  await page.fill('#message', "Thanks for your proposal. We can sign at €78k per year for three years, with payment at 60 days and standard support.");
  await expect(page.locator('#terme-prix')).toHaveValue('78,000');
  await expect(page.locator('#terme-duree')).toHaveValue('36');
  await expect(page.locator('#terme-paiement')).toHaveValue('60');
  await page.click('#decider');
  const reponse = await page.inputValue('#reponse');
  expect(reponse).toContain('Hello,');
  expect(reponse.split('\n').filter((l) => FRANCAIS.test(l))).toEqual([]);
  await page.click('#suite-silence'); await page.click('.panneau-suite .principal');
  const [rappel] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Remind me/ }).click()]);
  expect(readFileSync(await rappel.path(), 'utf8')).toMatch(/SUMMARY:Follow up: Annual SaaS licence/);
  await page.click('#fichiers summary');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('#rapport, [data-sortie=rapport]')]);
  expect(readFileSync(await csv.path(), 'utf8')).toContain('Their offer,Value');
});

test("changer de langue ne touche pas à une négociation commencée : son journal reste valide", async ({ page }) => {
  await page.goto(`${page_('copilote')}?lang=fr`);
  await page.selectOption('#exemple', '0');
  await page.fill('#message', '78 k€, 36 mois, 60 jours, support standard'); await page.click('#decider');
  const avant = await page.evaluate(() => JSON.parse(localStorage.getItem('mandat/copilote'))[0].journal);
  await page.locator('[data-langue]').first().evaluate((b) => b.click()); // caché dans la fenêtre Aa sur un téléphone
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('mandat/copilote'))[0].journal)).toEqual(avant);
});
