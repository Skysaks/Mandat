// Un interlocuteur d'entraînement, fabriqué à partir de n'importe quel mandat. Rien ici n'est un modèle ni un vrai client :
// ses priorités et sa limite sont tirées au sort, ses comportements sont écrits à la main. Même graine, même interlocuteur.
import { compilerMandat, manquements, utilite, utiliteEnjeu } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import { Session } from '../noyau/session.ts';
import type { Dossier, Enjeu, Politique, Position, Termes } from '../noyau/types.ts';
import { APRES_ACCORD, CONCESSION, OUVERTURE, REPLIQUES, enjeuCle, grignoter, offreAdverse, remplir } from './adversaires.ts';
import { hasard, parmi } from './hasard.ts';
import type { Tactique } from './scenarios/index.ts';

export type Niveau = 'facile' | 'normal' | 'difficile';
/** Part de ce que mon mandat peut lui offrir de mieux qu'il exige pour signer. Plus c'est haut, plus la zone d'accord est mince. */
const EXIGENCE: Record<Niveau, number> = { facile: 0.55, normal: 0.72, difficile: 0.88 };
/** Part du chemin qu'il parcourt à chaque tour, même si rien ne bouge en face. */
const ELAN: Record<Niveau, number> = { facile: 0.14, normal: 0.1, difficile: 0.06 };

export const STYLES: Record<Tactique, { nom: string; resume: string }> = {
  urgence: { nom: 'Pressé', resume: 'Fixe des échéances et des ultimatums.' },
  ancrage: { nom: 'Campé sur sa position', resume: 'Ramène toujours à son point de départ.' },
  'faux-concurrent': { nom: 'Fait jouer la concurrence', resume: 'Cite une offre meilleure, sans la montrer.' },
  autorite: { nom: 'S’abrite derrière sa direction', resume: 'Rien ne dépend jamais de lui.' },
  grignotage: { nom: 'Grignote', resume: 'Redemande un petit quelque chose après l’accord.' },
};
export const TACTIQUES = Object.keys(STYLES) as Tactique[];

const PAS_MAX = 12;
/** Grille grossière pour l'autre : ses offres sont des chiffres ronds, et le calcul reste immédiat. */
function pasRond(e: Enjeu, mien: number | undefined): number | undefined {
  if (e.type !== 'nombre' || e.domaine.length > 2) return undefined;
  const [a, b] = e.domaine as [number, number], fin = mien ?? (b - a) / 20;
  return fin * Math.max(1, Math.ceil((b - a) / fin / PAS_MAX));
}

/** Position inventée de l'autre : à l'inverse de la mienne, sauf parfois sur un enjeu, où nos intérêts se rejoignent. */
function inventer(m: Mandat, r: () => number): Position {
  const bruts = m.enjeux.map(() => 0.15 - Math.log(1 - r())), somme = bruts.reduce((x, y) => x + y, 0);
  const cle = enjeuCle(m), utilites: Position['utilites'] = {}, limites: Position['limites'] = {};
  for (const e of m.enjeux) {
    const pareil = e !== cle && r() < 0.2;
    if (e.type === 'choix') {
      const tri = [...e.domaine].sort((x, y) => (utiliteEnjeu(m, e, x) ?? -1) - (utiliteEnjeu(m, e, y) ?? -1));
      if (pareil) tri.reverse();
      utilites[e.id] = tri.map((v, i) => [v, tri.length > 1 ? Math.round(100 - (100 * i) / (tri.length - 1)) : 100]);
    } else {
      const d = e.domaine as number[], a = d[0]!, b = d[d.length - 1]!, p = m.position.utilites[e.id] as [number, number][];
      const tri = [...p].sort((x, y) => x[0] - y[0]), jeMonte = tri[tri.length - 1]![1] >= tri[0]![1];
      utilites[e.id] = jeMonte !== pareil ? [[a, 100], [b, 0]] : [[a, 0], [b, 100]];
      limites[e.id] = { min: null, max: null };
    }
  }
  return { source: 'declare', poids: Object.fromEntries(m.enjeux.map((e, i) => [e.id, bruts[i]! / somme])), utilites, limites, reserve: 0 };
}

export interface Coup { qui: 'moi' | 'eux'; termes: Termes; texte: string; /** J'accepte leur offre : ce n'est pas un geste de plus. */ accepte?: true }
export type Reponse =
  | { type: 'offre'; termes: Termes; texte: string }
  | { type: 'accord'; termes: Termes; texte: string }
  /** Accord conclu, puis une demande de plus : la refuser garde l'accord. */
  | { type: 'ajout'; accord: Termes; termes: Termes; texte: string }
  | { type: 'depart'; texte: string };

export const TOURS = 7;

export class Partenaire {
  readonly tactique: Tactique;
  readonly eux: Mandat;
  readonly tours: number;
  readonly #r: () => number;
  readonly #elan: number;
  #tour = 0;
  #part = 0;
  #recue = -Infinity;
  #mot = '';

  /** `exigence` remplace celle du niveau : au-delà de 1, aucun accord n'est possible avec ce mandat. */
  constructor(moi: Mandat, o: { graine: number; tactique: Tactique; niveau?: Niveau; tours?: number; exigence?: number }) {
    const niveau = o.niveau ?? 'normal';
    this.#r = hasard(o.graine * 7919 + 17);
    this.tactique = o.tactique;
    this.tours = o.tours ?? TOURS;
    this.#elan = ELAN[niveau];
    const position = inventer(moi, this.#r), pas: Record<string, number> = {};
    for (const e of moi.enjeux) { const p = pasRond(e, moi.politique.pas[e.id]); if (p) pas[e.id] = p; }
    const dossier = (reserve: number): Dossier => ({
      schema: 'nego/1', devise: moi.devise, parties: [{ id: 'moi', role: 'vendeur' }, { id: 'eux', role: 'acheteur' }], enjeux: [...moi.enjeux],
      positions: { eux: { ...position, reserve } }, contreparties: [], coups: [],
    });
    const libre = compilerMandat(dossier(0), 'eux', { pas });
    // Sa limite se règle sur ce que mon mandat peut lui offrir : l'exercice a toujours une solution, plus ou moins large.
    const mieux = moi.candidats.reduce((x, c) => Math.max(x, utilite(libre, c.termes) ?? 0), 0);
    this.eux = compilerMandat(dossier(Math.min(99, mieux * (o.exigence ?? EXIGENCE[niveau]))), 'eux', { pas });
  }

  #cible(): number { const haut = this.eux.candidats[0]!.utilite * 0.96, bas = this.eux.position.reserve; return haut - (haut - bas) * Math.min(1, this.#part); }
  #dire(modele: string, t: Termes, ajout = ''): string { return remplir(modele, this.eux, t, enjeuCle(this.eux), ajout); }

  ouvrir(): Reponse {
    this.#tour = 1;
    const termes = offreAdverse(this.eux, this.#cible(), null);
    return { type: 'offre', termes, texte: this.#dire(OUVERTURE, termes) };
  }

  /** `offre` null : je refuse sans rien proposer. */
  repondre(offre: Termes | null): Reponse {
    this.#tour++;
    const u = offre && manquements(this.eux, offre).every((x) => x.code === 'RESERVE') ? utilite(this.eux, offre) : null;
    const jeCede = u !== null && u > this.#recue + 1 && this.#recue > -Infinity;
    if (u !== null) this.#recue = Math.max(this.#recue, u);
    // Un geste reçu sans contrepartie ne le fait pas bouger plus vite : il attend le suivant. Tenir bon, ou demander, le fait avancer.
    this.#part += jeCede ? this.#elan : this.#elan * 1.8;
    if (this.#tour >= this.tours) this.#part = 1;
    const cible = this.#cible();
    if (u !== null && u >= Math.max(cible - 0.5, this.eux.position.reserve)) return this.#conclure(offre!);
    if (this.#tour > this.tours) return { type: 'depart', texte: 'Nous n’y arriverons pas. Je préfère en rester là, merci pour votre temps.' };
    const termes = offreAdverse(this.eux, cible, offre);
    // Jamais deux fois la même réplique de suite.
    this.#mot = this.#tour <= 3 || this.#r() < 0.5 ? parmi(this.#r, REPLIQUES[this.tactique].filter((m) => m !== this.#mot)) : CONCESSION;
    const texte = this.#dire(this.#mot, termes);
    return { type: 'offre', termes, texte: this.#tour === this.tours ? `${texte} C’est ma dernière proposition.` : texte };
  }

  /** J'accepte son offre : il peut encore tenter un ajout. */
  accepter(offre: Termes): Reponse { return this.#conclure(offre); }

  #conclure(accord: Termes): Reponse {
    const g = this.tactique === 'grignotage' ? grignoter(this.eux, accord, this.#r) : null;
    if (g) return { type: 'ajout', accord, termes: g.termes, texte: this.#dire(APRES_ACCORD, g.termes, g.ajout) };
    return { type: 'accord', termes: accord, texte: 'C’est d’accord pour moi. Je vous laisse formaliser.' };
  }
}

/* ---------- Le bilan ---------- */

export interface Critere { id: 'limites' | 'ouverture' | 'paliers' | 'attente' | 'echange'; nom: string; /** null : pas assez de matière pour juger. */ reussi: boolean | null; constat: string; conseil: string }
export interface Bilan {
  accord: Termes | null;
  /** Valeur pour moi, sur 100. */
  obtenu: number | null;
  reserve: number;
  /** Meilleur accord que mon mandat permettait et qu'il aurait signé. */
  possible: { termes: Termes; valeur: number } | null;
  /** Part de l'espace entre ma réserve et ce meilleur accord que j'ai obtenue, de 0 à 1. */
  part: number | null;
  criteres: Critere[];
  /** Ses priorités, révélées à la fin, de la plus forte à la plus faible. */
  priorites: { enjeu: Enjeu; poids: number }[];
}

const arrondi = (x: number) => Math.round(x);
export function meilleurPossible(moi: Mandat, eux: Mandat): Bilan['possible'] {
  for (const c of moi.candidats) { const u = utilite(eux, c.termes); if (u !== null && u >= eux.position.reserve - 0.5) return { termes: c.termes, valeur: c.utilite }; }
  return null;
}

export function dresserBilan(moi: Mandat, eux: Mandat, coups: readonly Coup[], accord: Termes | null): Bilan {
  const reserve = moi.position.reserve, haut = moi.candidats[0]?.utilite ?? 100, v = (t: Termes) => utilite(moi, t) ?? 0;
  const possible = meilleurPossible(moi, eux), obtenu = accord && v(accord);
  const miens = coups.filter((c) => c.qui === 'moi' && !c.accepte), valeurs = miens.map((c) => v(c.termes));
  const gestes = valeurs.slice(1).map((x, i) => ({ i: i + 1, taille: valeurs[i]! - x })).filter((g) => g.taille > 0.5);

  // Gestes consécutifs alors que rien n'a bougé pour moi en face.
  let suite = 0, pire = 0, sienne = -Infinity, avant = -Infinity, precedent: number | null = null;
  for (const c of coups) {
    if (c.qui === 'eux') { sienne = Math.max(sienne, v(c.termes)); continue; }
    if (c.accepte) continue;
    const x = v(c.termes);
    if (precedent !== null && precedent - x > 0.5) { suite = sienne > avant + 1 ? 1 : suite + 1; pire = Math.max(pire, suite); } else if (precedent !== null) suite = 0;
    avant = sienne; precedent = x;
  }
  const demandes = gestes.filter((g) => moi.enjeux.some((e) => (utiliteEnjeu(moi, e, miens[g.i]!.termes[e.id]!) ?? 0) > (utiliteEnjeu(moi, e, miens[g.i - 1]!.termes[e.id]!) ?? 0) + 0.5));
  const decroit = gestes.every((g, i) => !i || g.taille <= gestes[i - 1]!.taille * 1.1);
  const defauts = accord ? manquements(moi, accord) : [], hors = [...new Set(defauts.map((d) => d.code === 'RESERVE' ? 'sa valeur d’ensemble passe sous votre réserve' : d.code === 'CONTREPARTIE' ? 'une contrepartie exigée manque' : `${moi.enjeux.find((e) => e.id === d.enjeu)?.libelle.toLowerCase() ?? 'un terme'} hors de vos limites`))];
  const seuil = reserve + 0.6 * (haut - reserve);
  const points = gestes.map((g) => arrondi(g.taille)).join(', puis '), s = gestes.length > 1 ? 's' : '';
  const criteres: Critere[] = [
    { id: 'limites', nom: 'Rester dans son mandat', reussi: accord ? defauts.length === 0 : possible ? null : true,
      constat: accord ? (defauts.length ? `L’accord sort de votre mandat : ${hors.join(', ')}.` : 'L’accord respecte toutes vos limites.') : possible ? 'Pas d’accord, alors qu’un accord autorisé existait.' : 'Pas d’accord, et aucun n’était possible : partir était le bon choix.',
      conseil: 'Avant d’accepter, relire ses limites une à une.' },
    { id: 'ouverture', nom: 'Ouvrir assez haut', reussi: valeurs.length ? valeurs[0]! >= seuil : accord ? false : null,
      constat: valeurs.length ? `Votre première offre valait ${arrondi(valeurs[0]!)} sur 100 pour vous.` : 'Vous n’avez fait aucune offre.',
      conseil: `Partir d’au moins ${arrondi(seuil)} : il faut de la place pour échanger ensuite.` },
    { id: 'paliers', nom: 'Faire des gestes de plus en plus petits', reussi: gestes.length < 2 ? null : decroit,
      constat: gestes.length < 2 ? 'Moins de deux gestes : rien à comparer.' : `Vos gestes : ${points} points.`,
      conseil: 'Des gestes qui diminuent annoncent la limite. Des gestes égaux disent qu’il en reste.' },
    { id: 'attente', nom: 'Attendre un mouvement avant le geste suivant', reussi: gestes.length < 2 ? null : pire <= 1,
      constat: gestes.length < 2 ? 'Moins de deux gestes : rien à comparer.' : pire > 1 ? `${pire} gestes de suite sans que l’autre bouge.` : 'Chaque geste a suivi un mouvement de l’autre.',
      conseil: 'Après un geste, répéter son offre jusqu’à ce que l’autre avance.' },
    { id: 'echange', nom: 'Demander quelque chose à chaque geste', reussi: gestes.length ? demandes.length * 2 >= gestes.length : null,
      constat: gestes.length ? `${demandes.length} geste${demandes.length > 1 ? 's' : ''} sur ${gestes.length} accompagné${s} d’une demande sur un autre enjeu.` : 'Aucun geste.',
      conseil: 'Céder sur ce qui compte peu pour vous, et remonter en même temps sur ce qui compte.' },
  ];
  return {
    accord, obtenu, reserve, possible, criteres,
    part: obtenu === null || !possible ? null : possible.valeur - reserve < 1 ? 1 : Math.max(0, Math.min(1, (obtenu - reserve) / (possible.valeur - reserve))),
    priorites: eux.enjeux.map((enjeu) => ({ enjeu, poids: eux.position.poids[enjeu.id]! })).sort((a, b) => b.poids - a.poids),
  };
}

/** Le noyau, face au même interlocuteur : ce qu'aurait obtenu le copilote. */
export function jouerNoyau(moi: Mandat, p: Partenaire): { accord: Termes | null; issue: 'accord' | 'relais' | 'sans-accord' } {
  const s = new Session(moi, { adversaire: 'eux', horloge: () => '' });
  let r = p.ouvrir();
  for (let n = 0; n <= Math.max(p.tours, moi.politique.tours_max) + 1; n++) {
    if (r.type === 'ajout') return { accord: r.accord, issue: 'accord' };
    if (r.type === 'accord') { const t = s.conclure('', r.termes); return t ? { accord: t, issue: 'accord' } : { accord: null, issue: 'sans-accord' }; }
    if (r.type === 'depart') break;
    const d = s.repondre(r.termes);
    if (d.action === 'accepter') return { accord: d.termes, issue: 'accord' };
    if (d.action === 'escalader') return { accord: null, issue: 'relais' };
    if (d.fin) break;
    // Plusieurs options au choix : il prend la meilleure pour lui.
    const l = d.termes ? [d.termes, ...(d.alternatives ?? [])] : [];
    r = p.repondre(l.length ? l.reduce((x, y) => ((utilite(p.eux, y) ?? 0) > (utilite(p.eux, x) ?? 0) ? y : x)) : null);
  }
  return { accord: null, issue: 'sans-accord' };
}

/* ---------- Essai d'un mandat avant de s'en servir ---------- */

export interface Essai {
  essais: number;
  /** Négociations où un accord autorisé existait. */
  possibles: number;
  accords: number;
  relais: number;
  /** Valeur moyenne des accords, sur 100. */
  valeur: number | null;
  /** Valeur moyenne par négociation possible : sans accord, on compte la réserve. C'est elle qui départage deux réglages. */
  esperance: number | null;
}

/** Un essai sur cinq environ est sans issue : un mandat ne peut pas plaire à tout le monde. Les mêmes graines servent à chaque réglage. */
export function* essayerMandat(dossier: Dossier, partie: string, politique: Partial<Politique>, nb: number): Generator<Essai, Essai> {
  const moi = compilerMandat(dossier, partie, politique), e = { essais: 0, possibles: 0, accords: 0, relais: 0 };
  let somme = 0;
  const etat = (): Essai => ({ ...e, valeur: e.accords ? somme / e.accords : null, esperance: e.possibles ? (somme + (e.possibles - e.accords) * moi.position.reserve) / e.possibles : null });
  if (!moi.candidats.length) return etat();
  for (let i = 0; i < nb; i++) {
    const r = hasard(i * 104729 + 5);
    const p = new Partenaire(moi, { graine: i + 1, tactique: TACTIQUES[i % TACTIQUES.length]!, niveau: 'normal', exigence: 0.5 + 0.62 * r() });
    e.essais++;
    if (meilleurPossible(moi, p.eux)) e.possibles++;
    const x = jouerNoyau(moi, p);
    if (x.accord) { e.accords++; somme += utilite(moi, x.accord)!; } else if (x.issue === 'relais') e.relais++;
    yield etat();
  }
  return etat();
}

