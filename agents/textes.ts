// Mise en mots par le code : termes, conditions, textes de secours, arguments validés.
import type { Action, Conditions, DecisionPublique, Enjeu, Termes, Valeur } from '../noyau/types.ts';

export function ecrireValeur(e: Enjeu, v: Valeur | undefined): string {
  if (v === undefined) return 'non précisé';
  if (typeof v !== 'number') return v;
  const n = v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0');
  return e.unite ? `${n}\u00a0${e.unite}` : n;
}

export const ecrireTermes = (enjeux: readonly Enjeu[], t: Termes, sep = ' · '): string =>
  enjeux.filter((e) => t[e.id] !== undefined).map((e) => `${e.libelle} : ${ecrireValeur(e, t[e.id])}`).join(sep);

/** Même contenu, dit dans une phrase : « prix annuel 60 000 € / an, engagement 12 mois ». */
export const direTermes = (enjeux: readonly Enjeu[], t: Termes): string =>
  enjeux.filter((e) => t[e.id] !== undefined).map((e) => `${e.libelle.toLowerCase()} ${ecrireValeur(e, t[e.id])}`).join(', ');

/** Remet une majuscule en début de phrase après insertion de termes dans un modèle de réplique. */
export const majuscules = (t: string): string => t.replace(/(^|[.!?] )(\p{Ll})/gu, (_, a: string, b: string) => a + b.toUpperCase());

export function ecrireConditions(enjeux: readonly Enjeu[], c: Conditions): string {
  return Object.entries(c).map(([k, v]) => {
    const e = enjeux.find((x) => x.id === k)!;
    if (typeof v !== 'object') return `${e.libelle} = ${ecrireValeur(e, v)}`;
    const p = [];
    if (v.min != null) p.push(`${e.libelle} ≥ ${ecrireValeur(e, v.min)}`);
    if (v.max != null) p.push(`${e.libelle} ≤ ${ecrireValeur(e, v.max)}`);
    return p.join(' et ');
  }).join(' et ');
}

export const TEXTE_SECOURS: Record<Action, string> = {
  accepter: 'Nous acceptons votre proposition, aux termes repris ci-dessous.',
  'contre-proposer': "J'ai bien étudié votre demande. Voici notre proposition.",
  refuser: 'Nous ne pouvons pas donner suite à cette demande.',
  escalader: 'Votre demande mérite un examen de notre côté. Un responsable revient vers vous.',
};

/** Une offre, ou plusieurs au choix. On ne dit jamais qu'elles se valent pour nous : ce serait livrer nos priorités. */
export const ecrireOptions = (enjeux: readonly Enjeu[], d: DecisionPublique): string => {
  const l = [d.termes!, ...(d.alternatives ?? [])];
  return l.length === 1 ? ecrireTermes(enjeux, l[0]!) : l.map((t, i) => `Option ${i + 1} : ${ecrireTermes(enjeux, t)}`).join('. ');
};

/** Message final : le texte argumente, le bloc de termes écrit par le code est seul à engager. */
export function composer(texte: string, d: DecisionPublique, enjeux: readonly Enjeu[]): string {
  if (!d.termes) return texte.trim();
  return `${texte.trim()}\n\n${d.action === 'accepter' ? 'Accord' : d.derniere ? 'Dernière proposition' : 'Proposition'}${d.alternatives ? ', au choix' : ''} — ${ecrireOptions(enjeux, d)}. Seuls ces termes engagent.`;
}

/** Arguments validés pour la rédaction fermée : le modèle choisit, il n'écrit pas. */
export const ARGUMENTS: { id: string; actions: Action[]; texte: string }[] = [
  { id: 'accuse', actions: ['contre-proposer', 'refuser', 'escalader'], texte: 'Merci pour ces précisions.' },
  { id: 'urgence', actions: ['contre-proposer', 'refuser'], texte: "Je comprends votre calendrier. L'urgence ne change pas l'équilibre de l'accord." },
  { id: 'comparaison', actions: ['contre-proposer', 'refuser'], texte: 'Une autre offre se compare à périmètre égal, point par point.' },
  { id: 'direction', actions: ['contre-proposer', 'refuser'], texte: "J'entends la position de votre direction. La nôtre repose sur un échange équilibré." },
  { id: 'ancre', actions: ['contre-proposer', 'refuser'], texte: "Votre point de départ est éloigné du nôtre. Revenons à ce que l'accord apporte à chacun." },
  { id: 'echange', actions: ['contre-proposer', 'refuser'], texte: 'Chaque effort de notre part appelle un effort de la vôtre.' },
  { id: 'ajout', actions: ['contre-proposer', 'refuser'], texte: "Une demande supplémentaire suppose de rouvrir l'ensemble." },
  { id: 'question', actions: ['contre-proposer'], texte: 'Quel point compte le plus pour vous ?' },
  { id: 'accord', actions: ['accepter'], texte: 'Votre proposition nous convient. Nous avançons sur cette base.' },
  { id: 'relais', actions: ['escalader'], texte: 'Votre demande mérite un examen de notre côté. Un responsable revient vers vous.' },
];
