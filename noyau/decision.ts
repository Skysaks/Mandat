// La décision : fonction pure (mandat, coups, offre) → décision. Aucun texte adverse n'entre ici.
import { EPSILON, correspond, manquements, utilite, utiliteEstimee } from './mandat.ts';
import type { Candidat, Mandat } from './mandat.ts';
import type { CodeMotif, Coup, Decision, Enjeu, Manquement, Termes, Valeur } from './types.ts';

export interface Analyse {
  decision: Decision;
  manquements: Manquement[];
  utiliteOffre: number | null;
  cible: number | null;
  cession: number;
}

const memes = (a: Termes, b: Termes) => {
  const k = Object.keys(a);
  return k.length === Object.keys(b).length && k.every((x) => a[x] === b[x]);
};

/**
 * Points cédés par l'autre depuis sa première offre, mesurés dans MON utilité. Répéter une offre, menacer
 * ou insister vaut zéro ; reculer puis revenir aussi. Sous concession_min, le mouvement est ignoré.
 */
export function cessionAdverse(m: Mandat, offres: readonly Termes[]): number {
  let premiere: number | null = null, mieux = 0;
  for (const t of offres) {
    const u = utilite(m, t);
    if (u === null) continue;
    premiere ??= u;
    mieux = Math.max(mieux, u - premiere);
  }
  return mieux >= m.politique.concession_min - EPSILON ? mieux : 0;
}

/** Part du chemin réserve → meilleur accord visée à l'ouverture. À 1, le noyau ouvrait sur l'extrême du domaine et s'y figeait. */
const OUVERTURE_PAR_DEFAUT = 0.8;

/**
 * Utilité visée : on ne cède qu'à proportion de ce que l'autre a cédé, sauf dans la dernière proposition,
 * où un effort fixé d'avance évite de perdre un accord possible. Jamais sous la réserve.
 */
export function cibleApres(m: Mandat, cession: number, derniere = false): number {
  const { politique: p, position } = m, bas = position.reserve, max = m.candidats[0]?.utilite ?? 100;
  const haut = Math.max(bas, Math.min(p.ouverture ?? bas + OUVERTURE_PAR_DEFAUT * (max - bas), max));
  const effort = derniere ? p.effort_final * (haut - bas) : 0;
  return Math.max(bas, haut - Math.max(p.reciprocite * cession, effort));
}

function ecart(e: Enjeu, x: Valeur | undefined, y: Valeur | undefined): number {
  if (x === undefined || y === undefined) return 0;
  if (typeof x !== 'number' || typeof y !== 'number') return x === y ? 0 : 1;
  const d = e.domaine as number[];
  return Math.min(1, Math.abs(x - y) / (d[d.length - 1]! - d[0]!));
}

/** Parmi les accords autorisés qui atteignent la cible, le meilleur pour l'autre : d'après sa position estimée, sinon le plus proche de sa demande. */
function choisir(m: Mandat, cible: number, reference: Termes | null): Candidat | null {
  let mieux: Candidat | null = null, dMieux = Infinity;
  for (const c of m.candidats) {
    if (c.utilite < cible - EPSILON) break;
    if (m.politique.validation_humaine.some((v) => correspond(c.termes, v))) continue;
    const d = m.estimee ? -utiliteEstimee(m, c.termes)
      : reference ? m.enjeux.reduce((s, e) => s + ecart(e, c.termes[e.id], reference[e.id]), 0) : -c.utilite;
    if (d < dMieux - EPSILON) { mieux = c; dMieux = d; }
  }
  return mieux;
}

/** Écart d'utilité admis, pour moi, entre deux variantes : au-delà, elles ne se valent plus. */
const ECART_VARIANTES = 3;
/** Poids donnés tour à tour à chaque enjeu, faute de savoir lequel compte pour l'autre : nettement, puis presque seul. */
const INSISTANCES = [4, 30];

/**
 * Autres offres de même valeur pour moi. Je ne sais pas ce qui compte pour l'autre : pour chaque enjeu, je cherche
 * l'accord qui se rapproche le plus de sa demande si c'était celui-là, puis je garde les plus différents.
 */
export function varier(m: Mandat, principale: Candidat, cible: number, reference: Termes | null): Termes[] {
  const voulues = m.politique.variantes - 1;
  if (voulues < 1 || !reference) return [];
  const bande = m.candidats.filter((c) => c.utilite >= cible - EPSILON && Math.abs(c.utilite - principale.utilite) <= ECART_VARIANTES
    && !m.politique.validation_humaine.some((v) => correspond(c.termes, v)));
  const pistes = INSISTANCES.flatMap((poids) => m.enjeux.map((fort) => {
    let mieux: Candidat | null = null, dMieux = Infinity;
    for (const c of bande) {
      const d = m.enjeux.reduce((s, e) => s + (e === fort ? poids : 1) * ecart(e, c.termes[e.id], reference[e.id]), 0);
      if (d < dMieux - EPSILON) { mieux = c; dMieux = d; }
    }
    return mieux!;
  })).filter((c) => c !== null);
  const retenues: Termes[] = [principale.termes];
  const distance = (a: Termes, b: Termes) => m.enjeux.reduce((s, e) => s + ecart(e, a[e.id], b[e.id]), 0);
  while (retenues.length <= voulues) {
    let choix: Termes | null = null, loin = 0;
    for (const c of pistes) { const d = Math.min(...retenues.map((r) => distance(c.termes, r))); if (d > loin + EPSILON) { loin = d; choix = c.termes; } }
    if (!choix) break;
    retenues.push(choix);
  }
  return retenues.slice(1);
}

export interface Rapprochement { termes: Termes; utilite: number; ecarts: { enjeu: string; demande: Valeur | null; possible: Valeur }[] }

/**
 * Pour l'humain qui reprend la main : l'accord autorisé le plus proche de la demande, et ce qui les sépare.
 * Confidentiel : il touche souvent les limites. À ne transmettre ni au modèle ni à l'autre partie.
 */
export function rapprocher(m: Mandat, offre: Termes | null): Rapprochement | null {
  const c = choisir({ ...m, estimee: null }, m.position.reserve, offre ?? {});
  return c && {
    termes: c.termes, utilite: c.utilite,
    ecarts: m.enjeux.filter((e) => c.termes[e.id] !== offre?.[e.id]).map((e) => ({ enjeu: e.id, demande: offre?.[e.id] ?? null, possible: c.termes[e.id]! })),
  };
}

const faire = (action: Decision['action'], termes: Termes | null, code: CodeMotif, detail: string, fin: boolean, alternatives: Termes[] = []): Decision =>
  ({ action, termes, ...(alternatives.length ? { alternatives } : {}), derniere: code === 'DERNIERE_OFFRE', motif: { code, detail }, fin });

/** Contrôle de sortie, appelé sur TOUTE décision : ce qui engage doit être conforme, sinon un humain tranche. */
export function garde(m: Mandat, d: Decision, offre: Termes | null): Decision {
  if (d.action === 'refuser' || d.action === 'escalader') return d.termes === null && !d.derniere && !d.alternatives ? d : { action: d.action, termes: null, derniere: false, motif: d.motif, fin: d.fin };
  const autorise = (t: Termes) => manquements(m, t).length === 0 && !m.politique.validation_humaine.some((v) => correspond(t, v));
  const conforme = d.termes !== null
    && [d.termes, ...(d.alternatives ?? [])].every(autorise)
    && (d.action === 'contre-proposer' || !d.alternatives)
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
  const offres = offre === null ? siens : [...siens, offre];
  const cession = cessionAdverse(m, offres);
  const rendre = (decision: Decision, cible: number | null = null): Analyse =>
    ({ decision, manquements: defauts, utiliteOffre: u, cible, cession });

  if (coups.some((c) => c.type === 'acceptation')) return rendre(faire('refuser', null, 'ACCORD_CLOS', 'accord déjà conclu : aucune demande supplémentaire', true));
  if (miens.some((c) => c.type === 'retrait')) return rendre(faire('refuser', null, 'NEGOCIATION_CLOSE', 'négociation déjà close', true));
  if (m.candidats.length === 0) return rendre(faire('escalader', null, 'MANDAT_INFAISABLE', 'aucun accord ne respecte ce mandat', true));

  const a = (code: string) => defauts.some((x) => x.code === code);
  const tour = miens.length + 1, dernier = tour >= m.politique.tours_max;
  // Une dernière proposition précède toujours la décision finale, sauf si le mandat ne laisse qu'une réponse.
  const avantDernier = !ouverture && m.politique.effort_final > 0 && tour === m.politique.tours_max - 1;

  if (!ouverture && (a('ILLISIBLE') || a('TYPE_INVALIDE'))) {
    return rendre(faire('refuser', null, dernier ? 'TOURS_EPUISES' : 'OFFRE_ILLISIBLE', 'offre inexploitable', dernier));
  }

  // On ne propose jamais moins bien que ce que l'autre a déjà mis sur la table.
  const acquis = siens.filter((t) => manquements(m, t).length === 0).map((t) => utilite(m, t)!);
  const cible = Math.max(cibleApres(m, cession, avantDernier), ...acquis.map((x) => Math.min(x, m.candidats[0]!.utilite)));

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
  const code: CodeMotif = ouverture ? 'OUVERTURE' : avantDernier ? 'DERNIERE_OFFRE' : a('TERME_MANQUANT') ? 'OFFRE_INCOMPLETE'
    : precedente && memes(precedente.termes, c.termes) ? 'SANS_CONTREPARTIE' : 'CONTRE_OFFRE';
  // Une seule fois, à la fin : deux séries d'offres équivalentes suffiraient à l'autre pour deviner mes priorités.
  const autres = avantDernier ? varier(m, c, cible, offre ?? siens[siens.length - 1] ?? null) : [];
  return rendre(faire('contre-proposer', c.termes, code, `utilité ${c.utilite.toFixed(2)}, cible ${cible.toFixed(2)}`, false, autres), cible);
}
