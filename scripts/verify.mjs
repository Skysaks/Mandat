// Contrôles avant publication : fichiers autonomes, confidentialité, et une traduction anglaise pour chaque texte visible.
//   node scripts/verify.mjs
import { buildAll, externalResources, privacyFindings, config } from './lib.mjs';
import { ecarts } from './textes.mjs';

let problems = 0;
for (const page of buildAll()) {
  const kb = Buffer.byteLength(page.html) / 1024;
  const ext = externalResources(page.html);
  const budget = page.budgetKo ?? config.budgetKo ?? 1024;
  if (ext.length) { problems += ext.length; console.error(`✗ ${page.out} : ${ext.length} ressource(s) externe(s)\n  ${ext.join('\n  ')}`); }
  else console.log(`✓ ${page.out} : autonome, aucune ressource externe`);
  if (kb > budget) { problems++; console.error(`✗ ${page.out} : ${kb.toFixed(0)} Ko, budget ${budget} Ko`); }
  else console.log(`✓ ${page.out} : ${kb.toFixed(0)} Ko (budget ${budget} Ko)`);
}
const priv = privacyFindings();
if (priv.length) { problems += priv.length; console.error(`✗ confidentialité :\n  ${priv.join('\n  ')}`); }
else console.log('✓ confidentialité : aucune adresse, aucun jeton, aucun lien privé');
const { total, manque, trop } = ecarts();
if (manque.length || trop.length) { problems += manque.length + trop.length; console.error(`✗ anglais : ${manque.length} texte(s) sans traduction, ${trop.length} traduction(s) inutile(s). Détail : node scripts/textes.mjs --check`); }
else console.log(`✓ anglais : ${total} textes, tous traduits`);
process.exit(problems ? 1 : 0);
