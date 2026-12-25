// S'entraîner, tester un mandat, demander une dérogation, chercher une action : les parcours ajoutés autour du copilote.
import { test, expect } from '@playwright/test';

const page_ = (n) => new URL(`../../dist/${n}.html`, import.meta.url).href;
test.beforeEach(async ({ page }) => {
  page.erreurs = [];
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  page.on('request', (r) => { if (/^https?:/.test(r.url())) page.erreurs.push(r.url()); });
  await page.addInitScript(() => { Math.random = () => 0.42; });
});
test.afterEach(({ page }) => { expect(page.erreurs).toEqual([]); });
const commencer = async (page, style = 'ancrage', situation = 'saas-licence') => {
  await page.goto(page_('entrainement'));
  await page.selectOption('#situation', situation);
  await page.check(`input[name=style][value="${style}"]`, { force: true });
  await page.click('#accueil .principal');
};

test('une négociation simulée : la phrase remplit les champs, la valeur s’affiche, le bilan juge la méthode', async ({ page }) => {
  await commencer(page);
  await expect(page.locator('#titre')).toHaveText('Licence SaaS annuelle, tour 1 sur 7');
  await expect(page.locator('#titre')).toBeFocused();
  await page.fill('#texte', 'Je vous propose 118 000 € par an sur 36 mois, paiement à 30 jours, support standard.');
  await expect(page.locator('#terme-prix')).toHaveValue(/^118\s000$/);
  await expect(page.locator('#terme-duree')).toHaveValue('36');
  await expect(page.locator('#valeur')).toContainText('sur 100 pour vous');
  await page.click('#reponse .principal');
  await expect(page.locator('#echange li')).toHaveCount(3);
  await page.fill('#terme-prix', '60000');
  await expect(page.locator('#valeur')).toContainText('Hors mandat');
  await page.click('#accepter');
  await expect(page.locator('#bilan-titre')).toHaveText('Un accord que votre mandat interdisait');
  await expect(page.locator('#bilan-titre')).toBeFocused();
  await expect(page.locator('.criteres li')).toHaveCount(5);
  await expect(page.locator('#bilan')).toContainText('Ce qui comptait pour lui');
  await page.click('text=Rejouer la même');
  await expect(page.locator('#echange li')).toHaveCount(1);
  await page.click('#arreter');
  await expect(page.locator('#passes li')).toHaveCount(1); // la partie abandonnée ne compte pas
});

test('le grignoteur tente un ajout : refuser garde l’accord', async ({ page }) => {
  await commencer(page, 'grignotage');
  for (const prix of ['115 000', '105 000']) { await page.fill('#texte', `${prix} € par an, 24 mois, paiement à 45 jours, support standard.`); await page.click('#reponse .principal'); }
  await page.click('#accepter');
  await expect(page.locator('#reponse')).toHaveClass(/ajout/);
  await expect(page.locator('#texte')).toBeHidden();
  await page.click('text=Refuser, garder l’accord');
  await expect(page.locator('#bilan')).toBeVisible();
});

test('quitter la table donne aussi un bilan, et l’échange part dans DÉBRIEF', async ({ page }) => {
  await commencer(page);
  await page.click('#partir');
  await expect(page.locator('#bilan-titre')).toHaveText(/Pas d’accord/);
  const [f] = await Promise.all([page.waitForEvent('download'), page.click('text=Analyser dans DÉBRIEF')]);
  expect(f.suggestedFilename()).toBe('entrainement.nego.json');
});

test('depuis le copilote : s’entraîner avec son propre mandat', async ({ page }) => {
  await page.goto(page_('copilote'));
  await page.selectOption('#exemple', '0');
  await page.click('#avant summary');
  await page.click('text=M’entraîner avec ce mandat');
  await expect(page.locator('#situation')).toHaveValue(/.+/);
  await expect(page.locator('#situation optgroup').first()).toHaveAttribute('label', 'Mes mandats');
  await expect(page.locator('#situation option:checked')).toContainText('(exemple)');
});

test('tester un mandat : quatre réglages, le nombre d’essais, et un réglage applicable', async ({ page }) => {
  await page.goto(page_('copilote'));
  await page.selectOption('#exemple', '0');
  await page.click('#avant summary');
  await page.click('#essai-mandat button');
  await expect(page.locator('#essai-mandat tbody tr')).toHaveCount(4, { timeout: 20000 });
  await expect(page.locator('#essai-mandat')).toContainText('écrits à la main', { timeout: 20000 });
  await expect(page.locator('#essai-mandat')).toContainText('120 négociations simulées');
});

test('offre hors mandat : la demande au responsable, puis son accord, conclut et garde la trace', async ({ page }) => {
  await page.goto(page_('copilote'));
  await page.selectOption('#exemple', '0');
  await page.click('#reglages summary');
  await page.selectOption('#politique select >> nth=0', { index: 0 });
  for (let i = 0; i < 10 && !(await page.locator('#derogation').count()); i++) { await page.fill('#message', '70 k€, 12 mois, 60 jours, support standard'); await page.click('#decider'); }
  if (!(await page.locator('#derogation').isVisible())) await page.click('#demande summary');
  await expect(page.locator('#derogation')).toHaveValue(/70\s000\s€[\s\S]+sur 100 pour nous/);
  await page.fill('.derogation input', 'Claire, directrice commerciale');
  await page.click('.derogation >> text=Accordée');
  await expect(page.locator('#decision-titre')).toHaveText('Accord par dérogation');
  await expect(page.locator('#verdict')).toContainText('autorisé par Claire, directrice commerciale');
  await expect(page.locator('#reponse')).toHaveValue(/70\s000/);
  await expect(page.locator('#reponse')).not.toHaveValue(/sur 100/);
  await page.click('#changer');
  await expect(page.locator('#reprise')).toContainText('Accord par dérogation de Claire');
});

test('Cmd ou Ctrl + K : chercher, choisir au clavier, fermer', async ({ page }) => {
  await page.goto(page_('copilote'));
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.locator('#palette-saisie')).toBeFocused();
  await page.keyboard.type('zzz');
  await expect(page.locator('#palette-vide')).toContainText('Rien ne correspond');
  await page.fill('#palette-saisie', 'licence saas');
  await expect(page.locator('#palette [aria-selected=true]')).toContainText('Licence SaaS annuelle');
  await page.keyboard.press('Enter');
  await expect(page.locator('#palette')).toBeHidden();
  await expect(page.locator('#titre')).toContainText('Licence SaaS annuelle');
  await page.click('[data-aide]');
  await page.click('#aide-affichage [data-palette]');
  await expect(page.locator('#palette-saisie')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#palette')).toBeHidden();
});
