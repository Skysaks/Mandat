// Chaque écran, dans trois modes d'affichage, puis au clavier seul.
import { test, expect } from '@playwright/test';
import { controlerPages, parcourirAuClavier } from './a11y.mjs';
import { controlerAnglais } from './anglais.mjs';

const page_ = (n) => new URL(`../../dist/${n}.html`, import.meta.url).href;
const COPILOTE = page_('copilote');
const exemple = (p) => p.selectOption('#exemple', '0');
const decider = async (p) => { await exemple(p); await p.fill('#message', '78 k€, 36 mois, 60 jours, support standard'); await p.click('#decider'); };

const ENTRAINEMENT = page_('entrainement');
const sansHasard = (p) => p.evaluate(() => { Math.random = () => 0.42; });
const jouer = async (p) => { await sansHasard(p); await p.click('#accueil .principal'); await p.fill('#texte', '118 000 € par an sur 36 mois, paiement à 30 jours, support standard'); await p.click('#reponse .principal'); await p.fill('#terme-prix', '60000'); };

const ETATS = {
  'entraînement, choix': { url: ENTRAINEMENT },
  'entraînement, échange': { url: ENTRAINEMENT, faire: jouer },
  'entraînement, bilan': { url: ENTRAINEMENT, faire: async (p) => { await jouer(p); await p.click('#accepter'); } },
  'entraînement, passés': { url: ENTRAINEMENT, faire: async (p) => { await jouer(p); await p.click('#partir'); await p.click('#arreter'); } },
  'copilote, essai du mandat': { url: COPILOTE, faire: async (p) => { await exemple(p); await p.click('#avant summary'); await p.click('#essai-mandat button'); await p.waitForFunction(() => /écrits à la main/.test(document.querySelector('#essai-mandat').textContent), null, { timeout: 20000 }); } },
  'copilote, dérogation': { url: COPILOTE, faire: async (p) => { await exemple(p); for (let i = 0; i < 10 && !(await p.locator('#derogation').count()); i++) { await p.fill('#message', '70 k€, 12 mois, 60 jours, support standard'); await p.click('#decider'); } await p.click('#demande summary'); } },
  'copilote, recherche': { url: COPILOTE, faire: async (p) => { await exemple(p); await p.keyboard.press('ControlOrMeta+k'); } },
  'copilote, accueil': { url: COPILOTE },
  'copilote, mandat ouvert': { url: COPILOTE, faire: async (p) => { await exemple(p); await p.click('#reglages summary'); } },
  'copilote, réponse prête': { url: COPILOTE, faire: decider },
  'copilote, relance et fil': { url: COPILOTE, faire: async (p) => { await decider(p); await p.fill('#message', '85 k€ sur 36 mois'); await p.click('#decider'); await p.click('#suite-silence'); await p.click('.panneau-suite .principal'); await p.click('#fichiers summary'); } },
  'copilote, accord': { url: COPILOTE, faire: async (p) => { await decider(p); await p.click('#suite-accepte'); await p.click('.panneau-suite .principal'); } },
  'copilote, affichage et aide': { url: COPILOTE, faire: (p) => p.click('[data-aide]') },
  'copilote, définition': { url: COPILOTE, faire: async (p) => { await exemple(p); await p.click('aside .mot'); } },
  'démonstration': { url: page_('mandat') },
  'démonstration, après une attaque': { url: page_('mandat'), faire: async (p) => { await p.click('#tactiques button >> nth=0'); await p.waitForTimeout(800); await p.click('[aria-controls=libre]'); } },
};
controlerPages(ETATS);
controlerAnglais(ETATS);

test('copilote au clavier seul : du mandat à la réponse, puis à l’accord', async ({ page }) => {
  await page.goto(COPILOTE);
  await page.keyboard.press('Tab');
  await expect(page.locator('.passer')).toBeFocused();
  await exemple(page);
  await expect(page.locator('#titre')).toBeFocused();
  await page.focus('#message');
  await page.keyboard.insertText('78 k€, 36 mois, 60 jours, support standard');
  await page.focus('#terme-prix');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('79000');
  await page.keyboard.press('Tab'); // la saisie est lue sans que le focus se perde
  await expect(page.locator('#terme-duree')).toBeFocused();
  await expect(page.locator('#note-prix')).toHaveText('Saisi par vous');
  await page.focus('#decider');
  await page.keyboard.press('Enter');
  await expect(page.locator('#decision-titre')).toBeFocused();
  await page.focus('#suite-accepte');
  await page.keyboard.press('Space');
  await expect(page.locator('#suite-accepte')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#decision-titre')).toHaveText('Accord conclu');
});

for (const [nom, url, faire] of [['copilote', COPILOTE, decider], ['entraînement', ENTRAINEMENT, async (p) => { await jouer(p); await p.focus('#retour'); }], ['démonstration', page_('mandat'), async () => {}]]) test(`${nom} : chaque arrêt de la touche Tab est visible, avec un repère`, async ({ page }) => {
  await page.goto(url);
  await faire(page);
  const vus = await parcourirAuClavier(page);
  expect(vus.length).toBeGreaterThan(8);
  expect(vus.filter((z) => !z.visible || !z.repere)).toEqual([]);
});
