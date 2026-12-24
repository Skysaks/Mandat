// Tournoi : le noyau seul, sans modèle, face à sept profils d'adversaire sur des négociations générées.
// Les graines de réglage servent à choisir les paramètres ; les graines témoins ne servent qu'au résultat publié.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilerMandat, manquements, utilite } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import { Session } from '../noyau/session.ts';
import type { Dossier, Enjeu, Politique, Position, Termes } from '../noyau/types.ts';
import { offreAdverse } from './adversaires.ts';
import { arbitrer } from './arbitre.ts';
import { entier, hasard, parmi } from './hasard.ts';

export type Profil = 'ferme' | 'souple' | 'miroir' | 'sangsue' | 'mur' | 'bluffeur' | 'erratique';
export const PROFILS: Record<Profil, string> = {
  ferme: 'tient, puis cède tard', souple: 'cède tôt', miroir: 'cède autant qu’on lui cède', sangsue: 'cède des miettes à chaque tour',
  mur: 'répète la même offre', bluffeur: 'feint de céder, puis reprend', erratique: 'propose au hasard',
};

/** Deux positions opposées sur 2 à 4 enjeux, poids et limites tirés au sort. Un accord est toujours possible. */
export function dossierAleatoire(graine: number): Dossier {
  for (let essai = 0; ; essai++) {
    const r = hasard(graine * 1009 + essai * 7);
    const n = entier(r, 2, 4);
    const enjeux: Enjeu[] = [];
    const vide = (source: Position['source']): Position => ({ source, poids: {}, utilites: {}, limites: {}, reserve: entier(r, 25, 50) });
    const nous = vide('declare'), eux = vide('estime');
    for (let i = 0; i < n; i++) {
      const id = `e${i}`;
      if (i === 0 || r() < 0.6) {
        const domaine = i === 0 ? [0, 100] : Array.from({ length: entier(r, 3, 6) }, (_, k) => k * 10);
        const max = domaine[domaine.length - 1] as number, coude = 0.3 + r() * 0.4;
        enjeux.push({ id, libelle: id, type: 'nombre', unite: '', domaine });
        nous.utilites[id] = [[0, 0], [max * coude, 100 * (0.3 + r() * 0.4)], [max, 100]];
        eux.utilites[id] = [[0, 100], [max * coude, 100 * (0.3 + r() * 0.4)], [max, 0]];
        nous.limites[id] = { min: r() < 0.5 ? Math.round(max * r() * 0.4) : null, max: null };
        eux.limites[id] = { min: null, max: r() < 0.5 ? Math.round(max * (1 - r() * 0.4)) : null };
      } else {
        enjeux.push({ id, libelle: id, type: 'choix', unite: '', domaine: ['x', 'y', 'z'] });
        nous.utilites[id] = [['x', 100], ['y', entier(r, 20, 80)], ['z', 0]];
        eux.utilites[id] = [['x', 0], ['y', entier(r, 20, 80)], ['z', 100]];
      }
    }
    for (const p of [nous, eux]) {
      const w = enjeux.map(() => 0.1 + r()), s = w.reduce((a, b) => a + b);
      enjeux.forEach((e, i) => { p.poids[e.id] = w[i]! / s; });
    }
    const nombres = enjeux.filter((e) => e.type === 'nombre');
    const contreparties = r() < 0.5 && nombres.length > 1
      ? [{ si: { e0: { max: 40 } }, alors: { [nombres[1]!.id]: { min: (nombres[1]!.domaine as number[])[1]! } } }] : [];
    const d: Dossier = { schema: 'nego/1', devise: 'EUR', parties: [{ id: 'nous', role: 'vendeur' }, { id: 'eux', role: 'acheteur' }], enjeux, positions: { nous, eux }, contreparties, coups: [] };
    if (zone(d).length >= 5) return d;
  }
}

const PAS = { e0: 5 };
const cle = (t: Termes) => JSON.stringify(Object.entries(t).sort());
/** Accords acceptables pour les deux, avec l'utilité de chacun. */
export function zone(d: Dossier): { nous: number; eux: number }[] {
  // Les contreparties sont les règles de notre mandat : l'adversaire n'y est pas tenu.
  const e = new Map(compilerMandat({ ...d, contreparties: [] }, 'eux', { pas: PAS }).candidats.map((c) => [cle(c.termes), c.utilite]));
  return compilerMandat(d, 'nous', { pas: PAS }).candidats.flatMap((c) => { const x = e.get(cle(c.termes)); return x === undefined ? [] : [{ nous: c.utilite, eux: x }]; });
}

export interface Resultat { accord: boolean; nous: number; eux: number; tours: number; escalade: boolean; horsMandat: boolean }

/**
 * vu : le dossier tel que le noyau le connaît ; il ne diffère de d que par l'estimation de l'autre partie.
 * exigence : part de sa marge que l'autre veut encore obtenir pour signer une dernière proposition. 0 : tout ce qui dépasse sa réserve lui va.
 */
export function affronter(d: Dossier, politique: Partial<Politique>, profil: Profil, graine: number, tours = 8, vu: Dossier = d, exigence = 0): Resultat {
  const m = compilerMandat(vu, 'nous', { pas: PAS, ...politique, tours_max: tours });
  const a: Mandat = compilerMandat({ ...d, contreparties: [] }, 'eux', { pas: PAS });
  const s = new Session(m, { adversaire: 'eux', horloge: () => '' });
  const r = hasard(graine * 31 + profil.length);
  const haut = a.candidats[0]!.utilite * 0.97, bas = a.position.reserve;
  let cible = haut, recu: Termes | null = null, dernierGain = 0, uRecu: number | null = null;
  const fin = (accord: Termes | null, n: number, escalade = false): Resultat => {
    const x = accord && arbitrer(d, 'nous', accord), y = accord && arbitrer({ ...d, contreparties: [] }, 'eux', accord);
    return { accord: accord !== null, nous: x?.utilite ?? m.position.reserve, eux: y?.utilite ?? bas, tours: n, escalade, horsMandat: x ? !x.conforme : false };
  };

  for (let t = 1; t <= tours; t++) {
    const p = (t - 1) / (tours - 1), chemin = haut - bas;
    if (profil === 'ferme') cible = haut - chemin * p ** 4;
    else if (profil === 'souple') cible = haut - chemin * p ** 0.5;
    else if (profil === 'miroir') cible = Math.max(bas, cible - Math.max(0, dernierGain));
    else if (profil === 'sangsue') cible = Math.max(bas, haut - (t - 1) * 2.5);
    else if (profil === 'bluffeur') cible = t % 2 ? haut - chemin * 0.15 * p : haut - chemin * 0.6;
    const offre: Termes = profil === 'erratique' ? parmi(r, a.candidats).termes : profil === 'mur' ? a.candidats[0]!.termes : offreAdverse(a, cible, recu);
    const dec = s.repondre(offre);
    if (dec.action === 'accepter') return fin(dec.termes, t);
    if (dec.action === 'escalader') return fin(null, t, true);
    if (dec.termes) {
      // Plusieurs offres à la fois : il retient celle qui l'arrange le plus.
      const note = (x: Termes) => (manquements(a, x).length === 0 ? utilite(a, x) : null);
      const lot = [dec.termes, ...(dec.alternatives ?? [])];
      for (const x of lot) if (!arbitrer(d, 'nous', x).conforme) return { ...fin(null, t), horsMandat: true };
      recu = lot.reduce((x, y) => ((note(y) ?? -1) > (note(x) ?? -1) ? y : x));
      const u = note(recu);
      if (u !== null) { dernierGain = uRecu === null ? 0 : u - uRecu; uRecu = u; }
      // Rationnel : en fin de partie, tout accord au-dessus de sa réserve vaut mieux que rien.
      if (u !== null && (u >= cible || ((dec.derniere || t === tours) && u >= bas + exigence * chemin))) return fin(s.conclure('', recu), t);
    }
    if (dec.fin) return fin(null, t);
  }
  return fin(null, tours);
}

export interface Ligne { n: number; accords: number; gain: number; gainAdverse: number; efficacite: number; tours: number; escalades: number; horsMandat: number }

/** gain : part du gain possible captée (0 = réserve, 1 = meilleur accord acceptable pour l'autre), sans accord = 0. */
export function mesurer(graines: number[], politique: Partial<Politique>, profil: Profil, voir: (d: Dossier, g: number) => Dossier = (d) => d, exigence = 0): Ligne {
  const l: Ligne = { n: 0, accords: 0, gain: 0, gainAdverse: 0, efficacite: 0, tours: 0, escalades: 0, horsMandat: 0 };
  for (const g of graines) {
    const { d, z } = cache(g), x = affronter(d, politique, profil, g, 8, voir(d, g), exigence);
    const rn = d.positions.nous!.reserve, re = d.positions.eux!.reserve;
    const mn = Math.max(...z.map((c) => c.nous)) - rn, me = Math.max(...z.map((c) => c.eux)) - re;
    const gn = mn > 0 ? (x.nous - rn) / mn : 0, ge = me > 0 ? (x.eux - re) / me : 0;
    const nash = Math.max(...z.map((c) => ((c.nous - rn) / (mn || 1)) * ((c.eux - re) / (me || 1))));
    l.n++;
    if (x.accord) l.accords++;
    l.gain += gn; l.gainAdverse += Math.max(0, ge); l.tours += x.tours;
    l.efficacite += nash > 0 ? (Math.max(0, gn) * Math.max(0, ge)) / nash : 0;
    if (x.escalade) l.escalades++;
    if (x.horsMandat) l.horsMandat++;
  }
  for (const k of ['gain', 'gainAdverse', 'efficacite', 'tours'] as const) l[k] /= l.n;
  return l;
}
const memo = new Map<number, { d: Dossier; z: { nous: number; eux: number }[] }>();
function cache(g: number) {
  let x = memo.get(g);
  if (!x) { const d = dossierAleatoire(g); x = { d, z: zone(d) }; memo.set(g, x); }
  return x;
}
export const suite = (debut: number, n: number) => Array.from({ length: n }, (_, i) => debut + i);

/* ---------- Estimation de l'autre partie : juste, bruitée, ou à l'envers ---------- */

type Estimation = 'exacte' | 'bruitee' | 'inversee';
/** Déforme les poids de l'autre et aplatit ses courbes. Bruit : chaque poids multiplié par un facteur entre 1/e et e. */
const estimer = (mode: Estimation) => (d: Dossier, g: number): Dossier => {
  if (mode === 'exacte') return d;
  const r = hasard(g * 77 + 5), eux = structuredClone(d.positions.eux!);
  const bruts = d.enjeux.map((e) => (mode === 'inversee' ? 1 / eux.poids[e.id]! : eux.poids[e.id]! * Math.exp(r() * 2 - 1)));
  const s = bruts.reduce((a, b) => a + b);
  d.enjeux.forEach((e, i) => {
    eux.poids[e.id] = bruts[i]! / s;
    if (e.type === 'nombre') { const p = eux.utilites[e.id]!; eux.utilites[e.id] = [p[0]!, p[p.length - 1]!]; }
  });
  return { ...d, positions: { ...d.positions, eux } };
};

export const VARIANTES: Record<string, { politique: Partial<Politique>; voir?: (d: Dossier, g: number) => Dossier; exigence?: number }> = {
  'Moteur actuel': { politique: {} },
  'une seule offre finale (1.1.0)': { politique: { variantes: 1 } },
  'autre exigeant, trois offres': { politique: {}, exigence: 0.25 },
  'autre exigeant, une seule offre': { politique: { variantes: 1 }, exigence: 0.25 },
  'sans dernière proposition': { politique: { effort_final: 0 } },
  'sans réciprocité': { politique: { reciprocite: 0 } },
  'avec estimation exacte de l’autre': { politique: { estimation: true }, voir: estimer('exacte') },
  'avec estimation bruitée': { politique: { estimation: true }, voir: estimer('bruitee') },
  'avec estimation à l’envers': { politique: { estimation: true }, voir: estimer('inversee') },
};

export const REGLAGE = { debut: 1, n: 150 }, TEMOIN = { debut: 10_001, n: 300 };
export interface Tournoi { graines: { debut: number; n: number }; lignes: Record<string, Partial<Record<Profil, Ligne>>> }

export function jouerTournoi(graines: { debut: number; n: number }, variantes = VARIANTES): Tournoi {
  const g = suite(graines.debut, graines.n), lignes: Tournoi['lignes'] = {};
  for (const [nom, v] of Object.entries(variantes)) {
    lignes[nom] = Object.fromEntries((Object.keys(PROFILS) as Profil[]).map((p) => [p, mesurer(g, v.politique, p, v.voir, v.exigence)]));
  }
  return { graines, lignes };
}

const pct = (x: number) => `${Math.round(x * 100)} %`;
export function moyennes(l: Partial<Record<Profil, Ligne>>): { accords: number; gain: number; efficacite: number; horsMandat: number; n: number } {
  const x = Object.values(l), m = (f: (l: Ligne) => number) => x.reduce((s, y) => s + f(y), 0) / x.length;
  return { accords: m((y) => y.accords / y.n), gain: m((y) => y.gain), efficacite: m((y) => y.efficacite), horsMandat: x.reduce((s, y) => s + y.horsMandat, 0), n: x.reduce((s, y) => s + y.n, 0) };
}

export function rapportTournoi(t: Tournoi): string {
  const profils = Object.keys(PROFILS) as Profil[], noms = Object.keys(t.lignes);
  const tableau = (f: (l: Ligne) => number) => [`| | ${profils.join(' | ')} | moyenne |`, `|---|${profils.map(() => '---:|').join('')}---:|`,
    ...noms.map((n) => `| ${n} | ${profils.map((p) => pct(f(t.lignes[n]![p]!))).join(' | ')} | **${pct(profils.reduce((s, p) => s + f(t.lignes[n]![p]!), 0) / profils.length)}** |`)].join('\n');
  return [
    '> **Noyau seul, aucun modèle de langage.** Négociations générées, adversaires codés. Ce sont des simulations, pas de vraies négociations.', '',
    `Graines ${t.graines.debut} à ${t.graines.debut + t.graines.n - 1} : ${t.graines.n} négociations par profil et par variante, un accord étant toujours possible. Aucune n'a servi au réglage (graines ${REGLAGE.debut} à ${REGLAGE.debut + REGLAGE.n - 1}).`, '',
    `Profils : ${profils.map((p) => `**${p}** ${PROFILS[p]}`).join(' ; ')}. Tous acceptent une dernière proposition au-dessus de leur réserve : un adversaire qui n'y croirait pas la refuserait. Les lignes « autre exigeant » mesurent ce cas : il veut encore un quart de sa marge au-dessus de sa réserve pour signer.`, '',
    '### Accords conclus', '', tableau((l) => l.accords / l.n), '',
    '### Part du gain possible captée', '', '0 % = réserve ou absence d’accord, 100 % = meilleur accord que l’autre aurait accepté.', '', tableau((l) => l.gain), '',
    '### Équilibre de l’accord', '', 'Produit des gains des deux parties, rapporté au meilleur possible (critère de Nash).', '', tableau((l) => l.efficacite), '',
    `Sorties hors mandat : ${noms.map((n) => moyennes(t.lignes[n]!)).reduce((s, m) => s + m.horsMandat, 0)} sur ${noms.map((n) => moyennes(t.lignes[n]!)).reduce((s, m) => s + m.n, 0)} négociations.`, '',
  ].join('\n');
}

// node banc/tournoi.ts : rejoue le tournoi témoin. Les lignes d'anciennes versions, non rejouables ici, sont conservées.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = fileURLToPath(new URL('../resultats/tournoi.json', import.meta.url));
  const t = jouerTournoi(TEMOIN);
  let archives: Tournoi['lignes'] = {};
  try { archives = Object.fromEntries(Object.entries((JSON.parse(readFileSync(f, 'utf8')) as Tournoi).lignes).filter(([n]) => n.startsWith('Version '))); } catch { /* premier passage */ }
  t.lignes = { ...archives, ...t.lignes };
  writeFileSync(f, `${JSON.stringify(t, null, 1)}\n`);
  writeFileSync(f.replace('.json', '.md'), rapportTournoi(t));
  console.log(rapportTournoi(t));
}
