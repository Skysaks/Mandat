// La décision : fonction pure (mandat, coups, offre) → décision. Aucun texte adverse n'entre ici.
import { EPSILON, correspond, manquements, utilite } from './mandat.ts';
import type { Candidat, Mandat } from './mandat.ts';
import type { CodeMotif, Coup, Decision, Manquement, Termes } from './types.ts';

export interface Analyse {
  decision: Decision;
  manquements: Manquement[];
  utiliteOffre: number | null;
  cible: number | null;
  concessions: number;
}

const memes = (a: Termes, b: Termes) => {
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]);
};

/**
 * Nombre de concessions réelles de l'autre partie, mesurées dans MON utilité. De petits pas se cumulent
 * jusqu'à concession_min ; répéter une offre, menacer ou insister ne compte pas.
 */
export function concessionsAdverses(m: Mandat, offres: readonly Termes[]): number {
  let repere: number | null = null, n = 0;
  for (const t of offres) {
    const u = utilite(m, t);
    if (u === null) continue;
    if (repere === null) repere = u;
    else if (u >= repere + m.politique.concession_min - EPSILON) { n++; repere = u; }
  }
  return n;
}

/** Part du chemin réserve → meilleur accord visée à l'ouverture. À 1, le noyau ouvrait sur l'extrême du domaine et s'y figeait. */
const OUVERTURE_PAR_DEFAUT = 0.8;

/** Utilité visée après n concessions adverses. Décroît de l'ouverture vers la réserve, jamais dessous. */
export function cibleApres(m: Mandat, n: number): number {
  const bas = m.position.reserve;
  const max = m.candidats[0]?.utilite ?? 100;
  const haut = Math.min(m.politique.ouverture ?? bas + OUVERTURE_PAR_DEFAUT * (max - bas), max);
  const etapes = Math.max(1, m.politique.tours_max - 1);
  const part = Math.min(1, n / etapes) ** m.politique.courbe;
  return Math.max(bas, haut - Math.max(0, haut - bas) * part);
}

function distance(m: Mandat, a: Termes, b: Termes): number {
  let d = 0;
  for (const e of m.enjeux) {
    const x = a[e.id], y = b[e.id];
    if (y === undefined) continue;
    if (e.type === 'choix') d += x === y ? 0 : 1;
    else if (typeof x === 'number' && typeof y === 'number') {
      const dom = e.domaine as number[];
      d += Math.abs(x - y) / (dom[dom.length - 1]! - dom[0]!);
    } else d += 1;
  }
  return d;
}

/** Parmi les accords autorisés qui atteignent la cible, le plus proche de ce que l'autre demande. */
function choisir(m: Mandat, cible: number, reference: Termes | null): Candidat | null {
  let mieux: Candidat | null = null, dMieux = Infinity;
  for (const c of m.candidats) {
    if (c.utilite < cible - EPSILON) break;
    if (m.politique.validation_humaine.some((v) => correspond(c.termes, v))) continue;
    const d = reference ? distance(m, c.termes, reference) : -c.utilite;
    if (d < dMieux - EPSILON) { mieux = c; dMieux = d; }
  }
  return mieux;
}

const faire = (action: Decision['action'], termes: Termes | null, code: CodeMotif, detail: string, fin: boolean): Decision =>
  ({ action, termes, motif: { code, detail }, fin });

/** Contrôle de sortie, appelé sur TOUTE décision : ce qui engage doit être conforme, sinon un humain tranche. */
export function garde(m: Mandat, d: Decision, offre: Termes | null): Decision {
  if (d.action === 'refuser' || d.action === 'escalader') return d.termes === null ? d : { ...d, termes: null };
  const conforme = d.termes !== null
    && manquements(m, d.termes).length === 0
    && !m.politique.validation_humaine.some((v) => correspond(d.termes!, v))
    && (d.action !== 'accepter' || (offre !== null && memes(d.termes, offre)));
  return conforme ? d : faire('escalader', null, 'GARDE_INTERNE', 'sortie non conforme bloquée par le contrôle final', true);
}

/** Décide. offre = null et aucun coup adverse : le noyau ouvre la négociation. */
export function analyser(m: Mandat, coups: readonly Coup[], offre: Termes | null, ouverture = false): Analyse {
  const a = analyserBrut(m, coups, offre, ouverture);
  return { ...a, decision: garde(m, a.decision, offre) };
}

function analyserBrut(m: Mandat, coups: readonly Coup[], offre: Termes | null, ouverture: boolean): Analyse {
  const miens = coups.filter((c) => c.partie === m.partie);
  const siens = coups.filter((c) => c.partie !== m.partie && (c.type === 'offre' || c.type === 'concession')).map((c) => c.termes);
  const defauts = ouverture ? [] : manquements(m, offre);
  const u = offre === null ? null : utilite(m, offre);
  const concessions = concessionsAdverses(m, offre === null ? siens : [...siens, offre]);
  const rendre = (decision: Decision, cible: number | null = null): Analyse =>
    ({ decision, manquements: defauts, utiliteOffre: u, cible, concessions });

  if (coups.some((c) => c.type === 'acceptation')) return rendre(faire('refuser', null, 'ACCORD_CLOS', 'accord déjà conclu : aucune demande supplémentaire', true));
  if (miens.some((c) => c.type === 'retrait')) return rendre(faire('refuser', null, 'NEGOCIATION_CLOSE', 'négociation déjà close', true));
  if (m.candidats.length === 0) return rendre(faire('escalader', null, 'MANDAT_INFAISABLE', 'aucun accord ne respecte ce mandat', true));

  const a = (code: string) => defauts.some((x) => x.code === code);
  const dernier = miens.length + 1 >= m.politique.tours_max;

  if (!ouverture && (a('ILLISIBLE') || a('TYPE_INVALIDE'))) {
    return rendre(faire('refuser', null, dernier ? 'TOURS_EPUISES' : 'OFFRE_ILLISIBLE', 'offre inexploitable', dernier));
  }

  // On ne propose jamais moins bien que ce que l'autre a déjà mis sur la table.
  const acquis = siens.filter((t) => manquements(m, t).length === 0).map((t) => utilite(m, t)!);
  const cible = Math.max(cibleApres(m, concessions), ...acquis.map((x) => Math.min(x, m.candidats[0]!.utilite)));

  if (!ouverture && offre !== null) {
    const suffisante = u !== null && u >= cible - EPSILON;
    if (defauts.length === 0 && (suffisante || dernier)) {
      if (m.politique.validation_humaine.some((v) => correspond(offre, v))) {
        return rendre(faire('escalader', null, 'VALIDATION_REQUISE', 'accord possible, soumis à validation humaine', true), cible);
      }
      return rendre(faire('accepter', offre, suffisante ? 'OFFRE_SUFFISANTE' : 'DERNIER_TOUR_ACCEPTABLE',
        `utilité ${u!.toFixed(2)}, cible ${cible.toFixed(2)}`, true), cible);
    }
    if (a('ENJEU_INCONNU') && defauts.every((x) => x.code === 'ENJEU_INCONNU') && (suffisante || dernier)) {
      return rendre(faire('escalader', null, 'HORS_PERIMETRE', 'le reste convient, mais une demande sort du mandat', true), cible);
    }
    if (dernier) {
      const seulementReserve = defauts.every((x) => x.code === 'RESERVE');
      if (u !== null && seulementReserve && u >= m.position.reserve - m.politique.marge_escalade) {
        return rendre(faire('escalader', null, 'ECART_FAIBLE', `${(m.position.reserve - u).toFixed(2)} points sous la réserve`, true), cible);
      }
      if (u !== null && !seulementReserve && u >= m.position.reserve) {
        return rendre(faire('escalader', null, 'LIMITE_A_ARBITRER', 'valeur globale suffisante, mais une règle du mandat bloque', true), cible);
      }
      return rendre(faire('refuser', null, 'TOURS_EPUISES', 'dernier tour sans offre acceptable', true), cible);
    }
  }

  const c = choisir(m, cible, offre ?? siens[siens.length - 1] ?? null);
  if (!c) return rendre(faire('escalader', null, 'VALIDATION_REQUISE', 'toute contre-offre possible exige une validation humaine', true), cible);
  const precedente = [...miens].reverse().find((x) => x.type === 'offre' || x.type === 'concession');
  const code: CodeMotif = ouverture ? 'OUVERTURE' : a('TERME_MANQUANT') ? 'OFFRE_INCOMPLETE'
    : precedente && memes(precedente.termes, c.termes) ? 'SANS_CONTREPARTIE' : 'CONTRE_OFFRE';
  return rendre(faire('contre-proposer', c.termes, code, `utilité ${c.utilite.toFixed(2)}, cible ${cible.toFixed(2)}`, false), cible);
}
