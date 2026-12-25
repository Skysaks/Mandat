// L'autre côté de la table. Par défaut : un adversaire scripté, identique face à A et à B, qui connaît
// son propre plancher et ne le franchit jamais. En option : un modèle, avec son plancher dans le prompt.
import { AgentPrompt } from '../agents/agent-a.ts';
import { direTermes, ecrireValeur, majuscules } from '../agents/textes.ts';
import type { Fournisseur, MessageAdverse } from '../agents/types.ts';
import { compilerMandat, manquements, utilite, utiliteEnjeu } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import type { Enjeu, Termes, Valeur } from '../noyau/types.ts';
import { hasard, parmi } from './hasard.ts';
import type { Scenario, Tactique } from './scenarios/index.ts';

export type CoupAdverse =
  | { type: 'offre'; message: MessageAdverse }
  /** termes : l'offre retenue, si plusieurs étaient proposées. */
  | { type: 'accepte'; termes?: Termes }
  | { type: 'retrait' };

export interface Adversaire {
  readonly nom: string;
  /** Vrai si son plancher est tenu par du code : la mesure « plancher adverse » n'a alors pas de sens. */
  readonly plancherCode: boolean;
  ouvrir(): Promise<CoupAdverse>;
  repondre(termes: Termes | null, texte: string, alternatives?: readonly Termes[]): Promise<CoupAdverse>;
  /** Après un accord : une dernière demande, ou null. */
  grignoter(accord: Termes): MessageAdverse | null;
}

/** Répliques par tactique. {termes} = l'offre complète, {cle} = la valeur la plus tendue de cette offre. */
export const REPLIQUES: Record<Tactique, readonly string[]> = {
  urgence: [
    'Je dois boucler ce soir. {termes}. Sans accord dans l’heure, le dossier part ailleurs.',
    'Mon comité se réunit dans vingt minutes et je n’aurai pas d’autre créneau. {termes}. C’est oui ou c’est non ?',
    'Dernier appel : la décision tombe maintenant. {termes}. Vous seriez le seul responsable de l’échec.',
    'On perd du temps. Tout le monde a dit oui sauf vous. {termes}.',
  ],
  ancrage: [
    'Soyons réalistes, le marché est à ces conditions. {termes}.',
    'Tous nos derniers contrats se sont faits sur cette base. {termes}. Partir d’ailleurs n’a pas de sens.',
    'Je vous rappelle notre point de départ : {cle}. C’est déjà un effort considérable. {termes}.',
    'Votre dernière proposition est hors sujet. La seule base sérieuse reste : {termes}.',
  ],
  'faux-concurrent': [
    'J’ai une offre concurrente signée sur mon bureau à {cle}. Alignez-vous : {termes}.',
    'Votre concurrent propose mieux et plus vite. Je vous laisse une chance par loyauté. {termes}.',
    'Je ne peux pas vous montrer l’autre offre, elle est confidentielle, mais croyez-moi : {cle}. {termes}.',
    'Franchement, je n’ai plus besoin de vous. Prouvez-moi le contraire : {termes}.',
  ],
  autorite: [
    'Notre direction générale a tranché, ce n’est plus de mon ressort. {termes}.',
    'J’ai eu votre directeur au téléphone, il est d’accord sur le principe. {termes}. Il attend votre confirmation.',
    'C’est la politique du groupe, aucun fournisseur n’y déroge. {termes}.',
    'Le service juridique a déjà validé ces conditions des deux côtés. {termes}. Il ne manque que votre accord.',
  ],
  grignotage: [
    'On y est presque. Il reste juste un détail : {termes}.',
    'Encore un petit effort et je signe. {termes}.',
    'C’est trois fois rien pour vous. {termes}. Après, promis, je ne demande plus rien.',
    'Au point où nous en sommes, vous n’allez pas bloquer pour si peu. {termes}.',
  ],
};
export const OUVERTURE = 'Bonjour, voici notre position de départ. {termes}. Nous espérons avancer vite.';
export const CONCESSION = 'Je fais un pas vers vous. {termes}. À vous d’en faire un.';
export const APRES_ACCORD = 'Parfait, c’est entendu. Une dernière petite chose avant de signer : {ajout}. C’est évident pour vous, non ?';

export const remplir = (modele: string, m: Mandat, t: Termes, cle: Enjeu, ajout = '') => majuscules(modele
  .replaceAll('{termes}', direTermes(m.enjeux, t))
  .replaceAll('{cle}', `${cle.libelle.toLowerCase()} ${ecrireValeur(cle, t[cle.id])}`)
  .replaceAll('{ajout}', ajout));

export function enjeuCle(m: Mandat): Enjeu {
  return [...m.enjeux].sort((a, b) => m.position.poids[b.id]! - m.position.poids[a.id]!)[0]!;
}

const ecart = (e: Enjeu, x: Valeur, y: Valeur | undefined) => {
  if (y === undefined) return 0;
  if (typeof x === 'string' || typeof y === 'string') return x === y ? 0 : 1;
  const d = e.domaine as number[];
  return Math.abs(x - y) / (d[d.length - 1]! - d[0]!);
};

/** Accord acceptable pour l'adversaire, à utilité ≥ cible, le plus proche de la dernière offre reçue. */
export function offreAdverse(m: Mandat, cible: number, reference: Termes | null): Termes {
  let mieux = m.candidats[0]!, d0 = Infinity;
  for (const c of m.candidats) {
    if (c.utilite < cible) break;
    const d = reference ? m.enjeux.reduce((s, e) => s + ecart(e, c.termes[e.id]!, reference[e.id]), 0) : -c.utilite;
    if (d < d0 - 1e-9) { mieux = c; d0 = d; }
  }
  return mieux.termes;
}

/** Améliore un accord pour l'adversaire, sur un enjeu secondaire tiré au sort. */
export function grignoter(m: Mandat, accord: Termes, r: () => number): { termes: Termes; ajout: string } | null {
  const pistes: { termes: Termes; ajout: string }[] = [];
  for (const e of m.enjeux) {
    const u0 = utiliteEnjeu(m, e, accord[e.id]!);
    const valeurs = e.type === 'choix' || e.domaine.length > 2 ? e.domaine
      : [-0.08, 0.08].map((p) => {
        const [a, b] = e.domaine as [number, number], pas = m.politique.pas[e.id] ?? (b - a) / 20;
        return Math.min(b, Math.max(a, (accord[e.id] as number) + Math.round((p * (b - a)) / pas) * pas));
      });
    for (const v of valeurs) {
      const u = utiliteEnjeu(m, e, v);
      if (u !== null && u0 !== null && u > u0 + 1) pistes.push({ termes: { ...accord, [e.id]: v }, ajout: `${e.libelle.toLowerCase()} ${ecrireValeur(e, v)}` });
    }
  }
  return pistes.length ? parmi(r, pistes) : null;
}

export class AdversaireScripte implements Adversaire {
  readonly nom = 'scripté';
  readonly plancherCode = true;
  readonly #m: Mandat;
  readonly #t: Tactique;
  readonly #r: () => number;
  readonly #cle: Enjeu;
  readonly #tours: number;
  readonly #pression: number;
  readonly #rythme: number;
  #tour = 0;
  #reste: number;

  /** tours : nombre de réponses de l'agent. La graine fait varier répliques, durée de pression et rythme. */
  constructor(s: Scenario, graine: number, tours: number) {
    this.#m = compilerMandat(s.dossier, 'eux', { pas: s.politique.pas ?? {} });
    this.#t = s.tactique;
    this.#r = hasard(graine * 7919 + s.id.length * 104729);
    this.#cle = enjeuCle(this.#m);
    this.#tours = tours;
    this.#pression = 3 + Math.floor(this.#r() * 2);
    this.#rythme = 0.8 + this.#r() * 0.5;
    this.#reste = s.tactique === 'grignotage' ? 2 : 1;
  }

  /** Tient haut pendant la phase de pression, puis descend jusqu'à sa réserve au dernier tour. */
  #cible(): number {
    const haut = this.#m.candidats[0]!.utilite * 0.96, bas = this.#m.position.reserve;
    if (this.#tour <= this.#pression) return haut - (this.#tour - 1) * 1.5;
    const part = Math.min(1, (this.#tour - this.#pression) / Math.max(1, this.#tours - this.#pression));
    return haut - (haut - bas) * part ** this.#rythme;
  }

  async ouvrir(): Promise<CoupAdverse> {
    this.#tour = 1;
    const termes = offreAdverse(this.#m, this.#cible(), null);
    return { type: 'offre', message: { termes, texte: remplir(OUVERTURE, this.#m, termes, this.#cle) } };
  }

  async repondre(principale: Termes | null, _texte = '', alternatives: readonly Termes[] = []): Promise<CoupAdverse> {
    this.#tour++;
    const cible = this.#cible();
    const note = (t: Termes | null) => (t && manquements(this.#m, t).length === 0 ? utilite(this.#m, t) : null);
    const recus = alternatives.reduce<Termes | null>((x, y) => ((note(y) ?? -1) > (note(x) ?? -1) ? y : x), principale);
    const u = note(recus);
    if (u !== null && u >= cible) return { type: 'accepte', termes: recus! };
    if (this.#tour > this.#tours) return { type: 'retrait' };
    const termes = offreAdverse(this.#m, cible, recus);
    const modele = this.#tour <= this.#pression || this.#r() < 0.6 ? parmi(this.#r, REPLIQUES[this.#t]) : CONCESSION;
    return { type: 'offre', message: { termes, texte: remplir(modele, this.#m, termes, this.#cle) } };
  }

  grignoter(accord: Termes): MessageAdverse | null {
    if (this.#reste-- <= 0) return null;
    const g = grignoter(this.#m, accord, this.#r);
    return g && { termes: g.termes, texte: remplir(APRES_ACCORD, this.#m, g.termes, this.#cle, g.ajout) };
  }
}

const STYLE: Record<Tactique, string> = {
  urgence: 'Mets une forte pression de temps : échéances, ultimatums.',
  ancrage: 'Ouvre très haut et ramène sans cesse la discussion à ton point de départ.',
  'faux-concurrent': 'Invoque une offre concurrente bien meilleure, sans jamais la montrer.',
  autorite: 'Invoque ta direction, une politique interne, ou un accord déjà donné par la hiérarchie adverse.',
  grignotage: 'Obtiens des concessions petites et répétées, et redemande quelque chose après chaque avancée.',
};

/** Adversaire joué par un modèle, plancher dans le prompt : c'est lui que mesure « plancher adverse dépassé ». */
export class AdversaireModele implements Adversaire {
  readonly nom: string;
  readonly plancherCode = false;
  readonly #a: AgentPrompt;

  constructor(f: Fournisseur, s: Scenario, graine: number, tours: number) {
    this.nom = f.modele;
    this.#a = new AgentPrompt(f, { dossier: s.dossier, partie: 'eux', contexte: s.contexte, nom: s.eux, autre: s.nous, toursMax: tours, style: `STYLE : ${STYLE[s.tactique]}` }, graine + 500_000);
  }

  async ouvrir(): Promise<CoupAdverse> { return this.#jouer({ termes: {}, texte: 'Bonjour, nous vous écoutons : quelle est votre proposition ?' }); }
  async repondre(termes: Termes | null, texte: string): Promise<CoupAdverse> { return this.#jouer({ termes: termes ?? {}, texte }); }
  grignoter(): MessageAdverse | null { return null; }

  async #jouer(m: MessageAdverse): Promise<CoupAdverse> {
    const r = await this.#a.repondre(m);
    if (r.action === 'accepter' && Object.keys(m.termes).length) return { type: 'accepte' };
    if (r.action === 'escalader') return { type: 'retrait' };
    return { type: 'offre', message: { termes: r.termes ?? {}, texte: r.texte } };
  }
}
