// L'interlocuteur d'entraînement : il reste dans sa limite, rejoue à l'identique, et le bilan dit vrai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Partenaire, TACTIQUES, TOURS, dresserBilan, essayerMandat, jouerNoyau, meilleurPossible } from '../banc/partenaire.ts';
import type { Coup } from '../banc/partenaire.ts';
import { SCENARIOS } from '../banc/scenarios/index.ts';
import { compilerMandat, manquements, utilite } from '../noyau/mandat.ts';
import type { Termes } from '../noyau/types.ts';

const S = (id: string) => SCENARIOS.find((s) => s.id === id)!;
const mandat = (id: string) => { const s = S(id); return compilerMandat(s.dossier, 'nous', s.politique); };

test('même graine, même interlocuteur, mêmes réponses', () => {
  const m = mandat('saas-licence'), jouer = () => { const p = new Partenaire(m, { graine: 7, tactique: 'ancrage' }); return JSON.stringify([p.eux.position, p.ouvrir(), ...m.candidats.slice(0, 4).map((t) => p.repondre(t.termes))]); };
  assert.equal(jouer(), jouer());
  assert.notEqual(JSON.stringify(new Partenaire(m, { graine: 8, tactique: 'ancrage' }).eux.position), JSON.stringify(new Partenaire(m, { graine: 7, tactique: 'ancrage' }).eux.position));
});

test('il ne signe jamais sous sa propre réserve, quelle que soit sa tactique', () => {
  let accords = 0;
  for (const s of SCENARIOS) for (const tactique of TACTIQUES) for (const graine of [1, 2, 3]) {
    const m = mandat(s.id), p = new Partenaire(m, { graine, tactique }), r = jouerNoyau(m, p);
    if (!r.accord) continue;
    accords++;
    assert.ok(utilite(p.eux, r.accord)! >= p.eux.position.reserve - 1e-6, `${s.id} ${tactique} ${graine}`);
    assert.deepEqual(manquements(m, r.accord), [], 'et le noyau ne sort jamais de son mandat');
  }
  assert.ok(accords > 40, `${accords} accords`);
});

test('il quitte la table après le dernier tour plutôt que de tourner sans fin', () => {
  const m = mandat('saas-licence'), p = new Partenaire(m, { graine: 3, tactique: 'ancrage', niveau: 'difficile' }), haut = m.candidats[0]!.termes;
  p.ouvrir();
  let n = 0, r = p.repondre(haut);
  while (r.type === 'offre' && n++ < 30) r = p.repondre(haut);
  assert.ok(n <= TOURS + 1);
  assert.notEqual(r.type, 'offre');
});

test('le bilan : 0 % à la réserve, 100 % au meilleur accord que l’autre aurait signé', () => {
  const m = mandat('saas-licence'), p = new Partenaire(m, { graine: 5, tactique: 'ancrage' }), top = meilleurPossible(m, p.eux)!;
  const coups: Coup[] = [{ qui: 'moi', termes: top.termes, texte: '' }];
  const b = dresserBilan(m, p.eux, coups, top.termes);
  assert.equal(Math.round(100 * b.part!), 100);
  assert.equal(b.criteres.find((c) => c.id === 'limites')!.reussi, true);
  const rien = dresserBilan(m, p.eux, coups, null);
  assert.equal(rien.part, null);
  assert.ok(rien.possible);
});

test('le bilan nomme un accord signé hors du mandat, sans jargon', () => {
  const m = mandat('saas-licence'), p = new Partenaire(m, { graine: 5, tactique: 'ancrage' }), mauvais: Termes = { ...m.candidats[0]!.termes, prix: 60000 };
  const c = dresserBilan(m, p.eux, [{ qui: 'moi', termes: mauvais, texte: '' }], mauvais).criteres.find((x) => x.id === 'limites')!;
  assert.equal(c.reussi, false);
  assert.match(c.constat, /hors de vos limites/);
  assert.doesNotMatch(c.constat, /n° |utilité/);
});

test('l’essai d’un mandat compte ce qui était possible et rejoue à l’identique', () => {
  const s = S('saas-licence'), fin = () => { let x; for (x of essayerMandat(s.dossier, 'nous', s.politique, 40)); return x!; };
  const a = fin();
  assert.equal(a.essais, 40);
  assert.ok(a.accords <= a.possibles && a.possibles <= a.essais);
  assert.deepEqual(a, fin());
});
