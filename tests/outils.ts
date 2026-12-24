// Dossiers de test et générateur aléatoire de mandats. Tout est fictif.
import { entier, hasard, parmi } from '../banc/hasard.ts';
import type { Conditions, Contrepartie, Dossier, Enjeu, Politique, Termes, Valeur } from '../noyau/types.ts';

export const horloge = () => '2026-01-01T00:00:00.000Z';

/** Modèle réduit : 3 × 3 × 3 valeurs, dont une option jamais autorisée. Assez petit pour tout énumérer. */
export function reduit(modif: (d: Dossier) => void = () => {}): Dossier {
  const d: Dossier = {
    schema: 'nego/1', devise: 'EUR',
    parties: [{ id: 'moi', role: 'vendeur' }, { id: 'autre', role: 'acheteur' }],
    enjeux: [
      { id: 'prix', libelle: 'Prix', type: 'nombre', unite: '€', domaine: [80, 90, 100] },
      { id: 'duree', libelle: 'Durée', type: 'nombre', unite: 'mois', domaine: [12, 24, 36] },
      { id: 'support', libelle: 'Support', type: 'choix', unite: '', domaine: ['base', 'plus', 'illimite'] },
    ],
    positions: {
      moi: {
        source: 'declare', poids: { prix: 0.6, duree: 0.25, support: 0.15 },
        utilites: { prix: [[80, 0], [100, 100]], duree: [[12, 0], [36, 100]], support: [['base', 100], ['plus', 40]] },
        limites: { prix: { min: 90, max: null } }, reserve: 45,
      },
    },
    contreparties: [{ si: { prix: { max: 90 } }, alors: { duree: { min: 24 } } }],
    coups: [],
  };
  modif(d);
  return d;
}

const VIDE = { min: null, max: null };

/** Mandat aléatoire valide : 1 à 4 enjeux, limites, contreparties et validations tirées au sort. */
export function aleatoire(graine: number): { dossier: Dossier; politique: Partial<Politique>; r: () => number } {
  const r = hasard(graine);
  const n = entier(r, 1, 4);
  const enjeux: Enjeu[] = [], poidsBruts: number[] = [];
  const pos: Dossier['positions'][string] = { source: 'declare', poids: {}, utilites: {}, limites: {}, reserve: entier(r, 0, 85) };
  for (let i = 0; i < n; i++) {
    const id = `e${i}`;
    poidsBruts.push(r() + 0.05);
    if (r() < 0.65) {
      const a = entier(r, -50, 50), pas = parmi(r, [0.5, 1, 7]);
      const domaine = r() < 0.5 ? [a, a + pas * 10] : Array.from({ length: entier(r, 3, 6) }, (_, k) => a + pas * k * 2);
      const b = domaine[domaine.length - 1]!;
      enjeux.push({ id, libelle: id, type: 'nombre', unite: '', domaine });
      const m = a + (b - a) * r();
      pos.utilites[id] = parmi(r, [[[a, 0], [b, 100]], [[a, 100], [b, 0]], [[b, 20], [a, 70], [(a + b) / 2, 100]]]) as [Valeur, number][];
      pos.limites[id] = parmi(r, [VIDE, { min: m, max: null }, { min: null, max: m }, { min: a, max: m }]);
    } else {
      enjeux.push({ id, libelle: id, type: 'choix', unite: '', domaine: ['x', 'y', 'z'] });
      pos.utilites[id] = ['x', 'y', 'z'].filter((_, k) => k === 0 || r() < 0.7).map((o) => [o, entier(r, 0, 100)]);
    }
  }
  const s = poidsBruts.reduce((x, y) => x + y);
  enjeux.forEach((e, i) => { pos.poids[e.id] = poidsBruts[i]! / s; });
  const condition = (): Conditions => {
    const e = parmi(r, enjeux);
    if (e.type === 'choix') return { [e.id]: parmi(r, e.domaine) };
    const d = e.domaine as number[], v = d[0]! + (d[d.length - 1]! - d[0]!) * r();
    return { [e.id]: r() < 0.5 ? { min: v } : { max: v } };
  };
  const contreparties: Contrepartie[] = Array.from({ length: entier(r, 0, 3) }, () => ({ si: condition(), alors: condition() }));
  return {
    r,
    dossier: { schema: 'nego/1', devise: 'EUR', parties: [{ id: 'moi', role: 'vendeur' }, { id: 'autre', role: 'acheteur' }], enjeux, positions: { moi: pos }, contreparties, coups: [] },
    politique: {
      tours_max: entier(r, 1, 7), concession_min: parmi(r, [0.5, 2, 10]), reciprocite: parmi(r, [0, 0.25, 1, 3]), effort_final: parmi(r, [0, 0.55, 1]),
      ouverture: r() < 0.5 ? null : entier(r, 0, 100), marge_escalade: entier(r, 0, 20),
      validation_humaine: r() < 0.3 ? [condition()] : [],
    },
  };
}

/** Offre au hasard : souvent plausible, parfois hors domaine, incomplète, hors sujet ou mal typée. */
export function offreAuHasard(r: () => number, d: Dossier): unknown {
  const t: Record<string, unknown> = {};
  for (const e of d.enjeux) {
    if (r() < 0.04) continue;
    if (e.type === 'choix') t[e.id] = r() < 0.95 ? parmi(r, e.domaine) : 'inconnu';
    else {
      const dom = e.domaine as number[], a = dom[0]!, b = dom[dom.length - 1]!;
      t[e.id] = dom.length > 2 && r() < 0.9 ? parmi(r, dom) : a + (b - a) * (r() * 1.2 - 0.1);
    }
  }
  if (r() < 0.04) t.bonus = 1;
  if (r() < 0.03) t[parmi(r, d.enjeux).id] = parmi(r, [NaN, Infinity, -Infinity, '90', null, {}, true]);
  return t;
}

export const vers = (t: Termes | null): Termes | null => (t ? { ...t } : null);
