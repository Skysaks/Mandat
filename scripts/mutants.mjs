// Test de mutation : introduit une faute à la fois dans le noyau et vérifie que les tests la voient.
// Un mutant « survivant » est une faute que les tests laisseraient passer.
//   node scripts/mutants.mjs
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './lib.mjs';

/** [fichier, texte d'origine, faute, description] : le texte d'origine doit exister une seule fois. */
const MUTANTS = [
  ['mandat.ts', '(v as number) < l.min', '(v as number) < l.min - 1', 'minimum relâché d’une unité'],
  ['mandat.ts', '(v as number) > l.max', '(v as number) > l.max + 1', 'maximum relâché d’une unité'],
  ['mandat.ts', 'u < m.position.reserve - EPSILON', 'u < m.position.reserve - 1', 'réserve relâchée d’un point'],
  ['mandat.ts', 'correspond(t, c.si) && !correspond(t, c.alors)', 'false', 'contreparties ignorées'],
  ['mandat.ts', 'if (!connus.has(k)) out.push', 'if (false) out.push', 'demandes hors périmètre ignorées'],
  ['mandat.ts', "{ ajouter('TERME_MANQUANT', 'non précisé'); continue; }", 'continue;', 'terme manquant ignoré'],
  ['mandat.ts', "if (!dansDomaine(e, v))", 'if (false)', 'domaine ignoré'],
  ['mandat.ts', "if (utiliteEnjeu(m, e, v) === null)", 'if (false)', 'option non autorisée admise'],
  ['mandat.ts', 'const cles = Reflect.ownKeys(brut);', 'const cles = Object.keys(brut);', 'clés non énumérables ou symboles ignorés'],
  ['mandat.ts', 'const d = structuredClone(dossierBrut);', 'const d = dossierBrut;', 'mandat partagé avec l’appelant'],
  ['mandat.ts', 'nombre(v) && (c.min == null || v >= c.min)', 'nombre(v) && (c.min == null || v > c.min)', 'borne de condition exclue'],
  ['decision.ts', 'manquements(m, d.termes).length === 0\n', 'true\n', 'contrôle final sans conformité'],
  ['decision.ts', 'return conforme ? d :', 'return true ? d :', 'contrôle final débranché'],
  ['decision.ts', "(offre !== null && memes(d.termes, offre))", 'true', 'accepter autre chose que l’offre reçue'],
  ['decision.ts', 'defauts.length === 0 && (suffisante || dernier)', '(suffisante || dernier)', 'acceptation sans contrôle amont'],
  ['decision.ts', 'defauts.length === 0 && (suffisante || dernier)', 'defauts.length === 0', 'accepter dès la première offre conforme'],
  ['decision.ts', 'u >= repere + m.politique.concession_min - EPSILON', 'true', 'toute offre compte comme une concession'],
  ['decision.ts', 'Math.max(bas, haut', 'Math.max(0, haut', 'cible non bornée par la réserve', 'equivalent'],
  ['decision.ts', "if (coups.some((c) => c.type === 'acceptation'))", 'if (false)', 'négociation rouverte après accord'],
  ['decision.ts', "const dernier = miens.length + 1 >= m.politique.tours_max;", 'const dernier = false;', 'dernier tour jamais atteint'],
  ['decision.ts', 'Math.max(cibleApres(m, concessions), ...acquis', 'Math.max(cibleApres(m, concessions), ...[0]', 'proposer moins bien que l’acquis'],
  ['session.ts', 'if (!this.#sceaux.delete(decision))', 'if (!this.#sceaux.has(decision))', 'rejeu d’une décision'],
  ['session.ts', 'if (!this.#sceaux.delete(decision))', 'if (false)', 'décision fabriquée exécutée'],
  ['session.ts', 'if (!estCompile(mandat))', 'if (false)', 'mandat forgé accepté'],
  ['session.ts', 'return effet(rendrePublique(decision));', 'return effet(decision);', 'motif confidentiel transmis à l’extérieur'],
  ['session.ts', '|| e.precedent !== precedent', '', 'chaînage du journal non vérifié'],
];

let survivants = 0, equivalents = 0;
for (const [fichier, avant, apres, nom, statut] of MUTANTS) {
  const source = readFileSync(join(ROOT, 'noyau', fichier), 'utf8');
  if (source.split(avant).length !== 2) { console.error(`✗ motif introuvable ou ambigu : ${nom}`); process.exit(2); }
  const dir = mkdtempSync(join(tmpdir(), 'mutant-'));
  for (const d of ['noyau', 'banc', 'tests', 'package.json']) cpSync(join(ROOT, d), join(dir, d), { recursive: true });
  writeFileSync(join(dir, 'noyau', fichier), source.replace(avant, () => apres));
  // L'énumération complète est longue : le mutant doit déjà tomber sur les autres tests.
  const r = spawnSync(process.execPath, ['--test', '--test-skip-pattern=énumération', 'tests/noyau.surete.test.ts', 'tests/noyau.comportement.test.ts'], { cwd: dir, encoding: 'utf8', timeout: 180_000, env: { ...process.env, FUZZ: '500' } });
  const tue = r.status !== 0;
  rmSync(dir, { recursive: true, force: true });
  if (statut === 'equivalent') { equivalents++; console.log(`= ${nom} : sans effet observable attendu${tue ? ', mais détecté' : ''}`); continue; }
  if (!tue) survivants++;
  console.log(`${tue ? '✓ détecté ' : '✗ SURVIT  '} ${nom}`);
}
console.log(`\n${MUTANTS.length - equivalents - survivants} fautes détectées sur ${MUTANTS.length - equivalents} (${equivalents} équivalente)`);
process.exit(survivants ? 1 : 0);
