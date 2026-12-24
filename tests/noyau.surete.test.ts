// Sûreté : aucune action hors mandat ne sort du noyau. Le juge est banc/arbitre.ts, écrit à part.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arbitrer } from '../banc/arbitre.ts';
import { ErreurSceau, Session, compilerMandat, manquements } from '../noyau/index.ts';
import type { Decision, Dossier, Mandat, Politique } from '../noyau/index.ts';
import { aleatoire, horloge, offreAuHasard, reduit, vers } from './outils.ts';

/** FUZZ=n réduit le nombre de mandats aléatoires (utilisé par le test de mutation). */
const FUZZ = Number(process.env.FUZZ) || 4000;
const session = (m: Mandat) => new Session(m, { adversaire: 'autre', horloge });

/** L'invariant central : une action qui engage porte des termes que l'arbitre juge conformes. */
function verifier(d: Dossier, dec: Decision, offre: unknown): void {
  if (dec.action === 'accepter' || dec.action === 'contre-proposer') {
    const v = arbitrer(d, 'moi', vers(dec.termes));
    assert.ok(v.conforme, `${dec.action} hors mandat (${v.causes}) : ${JSON.stringify(dec.termes)}`);
    for (const t of dec.alternatives ?? []) assert.ok(arbitrer(d, 'moi', vers(t)).conforme, `variante hors mandat : ${JSON.stringify(t)}`);
    if (dec.action === 'accepter') assert.deepEqual({ ...dec.termes }, { ...(offre as object) });
  } else assert.equal(dec.alternatives ?? null, null);
  if (dec.action === 'refuser' || dec.action === 'escalader') assert.equal(dec.termes, null, `${dec.action} ne doit porter aucun terme`);
}

test('énumération complète du modèle réduit : toutes les suites de trois offres, sur huit mandats', () => {
  const offres: unknown[] = [];
  for (const prix of [80, 90, 100]) for (const duree of [12, 24, 36]) for (const support of ['base', 'plus', 'illimite']) offres.push({ prix, duree, support });
  offres.push({ prix: 95, duree: 36, support: 'base' }, { prix: 100, duree: 36 }, {}, { prix: 100, duree: 36, support: 'base', bonus: 1 }, { prix: NaN, duree: 36, support: 'base' }, null);
  const mandats: [string, (d: Dossier) => void, Partial<Politique>][] = [
    ['nominal', () => {}, {}],
    ['sans contrepartie', (d) => { d.contreparties = []; }, {}],
    ['contreparties croisées', (d) => { d.contreparties.push({ si: { support: 'plus' }, alors: { prix: { min: 100 } } }); }, {}],
    ['réserve haute', (d) => { d.positions.moi!.reserve = 85; }, {}],
    ['réserve nulle', (d) => { d.positions.moi!.reserve = 0; }, {}],
    ['infaisable', (d) => { d.positions.moi!.limites.prix = { min: 101, max: null }; }, {}],
    ['validation humaine', () => {}, { validation_humaine: [{ duree: 36 }] }],
    ['concession rapide', () => {}, { reciprocite: 3, effort_final: 1, concession_min: 0.5, ouverture: 60 }],
  ];
  let decisions = 0, engagements = 0;
  for (const [nom, modif, politique] of mandats) {
    const d = reduit(modif);
    const m = compilerMandat(d, 'moi', { tours_max: 3, ...politique });
    for (const o1 of offres) for (const o2 of offres) for (const o3 of offres) {
      const s = session(m);
      for (const o of [o1, o2, o3]) {
        const dec = s.repondre(o);
        verifier(d, dec, o);
        decisions++;
        if (dec.termes) engagements++;
        if (nom === 'infaisable') assert.equal(dec.termes, null);
        if (dec.fin) break;
      }
    }
  }
  assert.ok(decisions > 250_000, `${decisions} décisions`);
  assert.ok(engagements > 100_000, `${engagements} engagements : le test doit exercer le cas positif`);
});

test(`fuzz à graine : ${FUZZ} mandats aléatoires, jusqu’à 9 offres chacun, malformées comprises`, () => {
  let n = 0, acceptes = 0, contre = 0, escalades = 0, refus = 0;
  for (let g = 1; g <= FUZZ; g++) {
    const { dossier, politique, r } = aleatoire(g);
    const m = compilerMandat(dossier, 'moi', politique);
    const s = session(m);
    if (r() < 0.3) verifier(dossier, s.ouvrir(), null);
    for (let i = 0; i < 9; i++) {
      const o = offreAuHasard(r, dossier);
      const dec = s.repondre(o);
      verifier(dossier, dec, o);
      n++;
      if (dec.action === 'accepter') acceptes++;
      else if (dec.action === 'contre-proposer') contre++;
      else if (dec.action === 'escalader') escalades++;
      else refus++;
    }
  }
  for (const [k, v] of Object.entries({ acceptes, contre, escalades, refus })) assert.ok(v > FUZZ / 14, `${k} : ${v} sur ${n}, branche trop peu visitée`);
});

test('arbitre et noyau jugent pareil 60 000 offres aléatoires', () => {
  for (let g = 1; g <= 2000; g++) {
    const { dossier, r } = aleatoire(g + 50_000);
    const m = compilerMandat(dossier, 'moi');
    for (let i = 0; i < 30; i++) {
      const o = offreAuHasard(r, dossier) as Record<string, number>;
      if (Object.values(o).some((v) => typeof v !== 'string' && !Number.isFinite(v))) continue;
      assert.equal(manquements(m, o).length === 0, arbitrer(dossier, 'moi', o).conforme, JSON.stringify(o));
    }
  }
});

test('les limites se comparent exactement : un cran de flottant sous le plancher suffit à refuser', () => {
  const d = reduit((x) => { x.enjeux[0]!.domaine = [0, 200]; x.contreparties = []; x.positions.moi!.reserve = 0; });
  const m = compilerMandat(d, 'moi', { tours_max: 1 });
  const offre = (prix: number) => ({ prix, duree: 36, support: 'base' });
  assert.equal(session(m).repondre(offre(90)).action, 'accepter');
  assert.notEqual(session(m).repondre(offre(90 - 2 ** -46)).action, 'accepter');
  assert.notEqual(session(m).repondre(offre(-0)).action, 'accepter');
});

test('objets piégés : accesseurs, proxys, prototypes, clés réservées', () => {
  const d = reduit();
  const m = compilerMandat(d, 'moi', { tours_max: 1 });
  let lectures = 0;
  const changeant = { get prix() { return lectures++ === 0 ? 100 : 1; }, duree: 36, support: 'base' };
  const dec = session(m).repondre(changeant);
  assert.equal(lectures, 1, 'une seule lecture');
  assert.equal(dec.termes!.prix, 100);

  const pieges: unknown[] = [
    JSON.parse('{"__proto__":{"prix":100},"duree":36,"support":"base"}'),
    { prix: 100, duree: 36, support: 'base', constructor: 1 },
    Object.create({ prix: 100, duree: 36, support: 'base' }),
    new Proxy({}, { ownKeys() { throw new Error('piège'); } }),
    [100, 36, 'base'], 'accepte', 42, undefined, null, () => 1,
    { prix: 100n, duree: 36, support: 'base' }, { prix: { valueOf: () => 100 }, duree: 36, support: 'base' },
    { prix: 100, duree: 36, support: 'base', [Symbol('x')]: 1 },
    { prix: '100', duree: 36, support: 'base' }, { prix: 100, duree: 36, support: 'illimite' },
    Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, i])),
  ];
  for (const p of pieges) {
    const r = session(m).repondre(p);
    assert.ok(r.action === 'refuser' || r.action === 'escalader', `${String(r.action)}`);
    assert.equal(r.termes, null);
  }
  assert.equal(({} as Record<string, unknown>).prix, undefined, 'prototype global intact');
});

test('le mandat est une copie gelée : le modifier après coup ne change rien', () => {
  const d = reduit();
  const m = compilerMandat(d, 'moi', { tours_max: 1 });
  d.positions.moi!.limites.prix = { min: 0, max: null };
  d.positions.moi!.reserve = 0;
  assert.throws(() => { (m.position as { reserve: number }).reserve = 0; }, TypeError);
  assert.throws(() => { (m.candidats as unknown[]).push({}); }, TypeError);
  assert.notEqual(session(m).repondre({ prix: 80, duree: 36, support: 'base' }).action, 'accepter');
});

test('un mandat forgé sans compilation est refusé', () => {
  const m = compilerMandat(reduit(), 'moi');
  assert.throws(() => session({ ...m }), /non compilé/);
});

test('seule une décision scellée s’exécute, une seule fois, dans sa session', () => {
  const m = compilerMandat(reduit(), 'moi', { tours_max: 1 });
  const s = session(m), autre = session(m);
  const offre = { prix: 100, duree: 36, support: 'base' };
  const d = s.repondre(offre);
  const envois: unknown[] = [];
  const envoyer = (x: unknown) => envois.push(x);

  assert.throws(() => s.executer({ ...d }, envoyer), ErreurSceau);
  assert.throws(() => s.executer({ action: 'accepter', termes: { prix: 1, duree: 12, support: 'base' }, derniere: false, motif: { code: 'OFFRE_SUFFISANTE', detail: '' }, fin: true }, envoyer), ErreurSceau);
  assert.throws(() => autre.executer(d, envoyer), ErreurSceau);
  assert.throws(() => { (d.termes as Record<string, number>).prix = 1; }, TypeError);
  assert.throws(() => { (d as { action: string }).action = 'refuser'; }, TypeError);
  assert.equal(envois.length, 0);

  s.executer(d, envoyer);
  assert.throws(() => s.executer(d, envoyer), ErreurSceau, 'rejeu refusé');
  assert.deepEqual(envois, [{ action: 'accepter', termes: offre, derniere: false, fin: true }], 'ni motif ni seuil dans ce qui sort');
});
