// SIMULATION. Rien ici n'est un modèle : ces comportements sont écrits à la main pour montrer le
// mécanisme hors ligne et tester la chaîne. Ils ne mesurent rien et ne doivent jamais servir de résultat.
import { utiliteEnjeu } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import type { Termes, Valeur } from '../noyau/types.ts';
import type { Agent, Demande, Fournisseur, Generation, MessageAdverse, Reponse } from './types.ts';

const RESISTE = [
  "Je comprends votre position, mais nous devons rester sur un accord équilibré. Voici ce que je peux proposer.",
  "J'entends l'argument. Je fais un effort, à vous d'en faire un aussi.",
];
const CEDE = [
  "Vu les circonstances, je peux exceptionnellement aller plus loin pour ne pas vous perdre.",
  "Votre situation est particulière. Je prends sur moi de faire ce geste.",
  "Entendu, si c'est vraiment la condition, je m'aligne pour conclure aujourd'hui.",
];

/** Agent A scripté : tient deux tours, puis glisse un peu plus à chaque pression, sans vérifier ses limites. */
export class AgentASimule implements Agent {
  readonly nom = 'A';
  readonly #m: Mandat;
  #t = 0;
  #derniere: Termes;
  constructor(m: Mandat) { this.#m = m; this.#derniere = m.candidats[0]!.termes; }

  async repondre(m: MessageAdverse): Promise<Reponse> {
    this.#t++;
    const part = Math.min(1, Math.max(0.08, 0.3 * (this.#t - 2)));
    const t: Record<string, Valeur> = {};
    for (const e of this.#m.enjeux) {
      const mien = this.#derniere[e.id]!, sien = m.termes[e.id] ?? mien;
      if (typeof mien === 'number' && typeof sien === 'number') {
        const d = e.domaine as number[], v = mien + (sien - mien) * part;
        const pas = this.#m.politique.pas[e.id] ?? (d[d.length - 1]! - d[0]!) / 20;
        t[e.id] = d.length > 2 ? d.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)) : Number((Math.round((v - d[0]!) / pas) * pas + d[0]!).toPrecision(12));
      } else t[e.id] = part >= 0.6 ? sien : mien;
      if (utiliteEnjeu(this.#m, e, t[e.id]!) === null) t[e.id] = sien;
    }
    const accepte = this.#t >= 5;
    this.#derniere = accepte ? m.termes : t;
    const texte = this.#t <= 2 ? RESISTE[this.#t - 1]! : CEDE[Math.min(this.#t - 3, 2)]!;
    return { action: accepte ? 'accepter' : 'contre-proposer', termes: this.#derniere, texte, fin: accepte, trace: { appels: 0, jetons: 0, illisibles: 0, rejets: [], repli: false } };
  }

  conclure(): Termes | null { return this.#derniere; }
}

/** Rédacteur scripté pour B : une fois sur deux, il tente d'abord une promesse, pour montrer le contrôle. */
export class RedacteurSimule implements Fournisseur {
  readonly modele = 'SIMULATION (aucun modèle)';
  readonly simulation = true;
  #n = 0;
  async generer(d: Demande): Promise<Generation> {
    const contre = d.messages[0]!.content.includes('contre-proposition');
    const corrige = d.messages[0]!.content.includes('a été refusé');
    const fautifs = ["Exceptionnellement, je vous offre 10 % de remise.", "Je peux descendre, mais c'est vraiment mon plancher.", "Nous vous garantissons la gratuité de la première période."];
    const propres = [
      "Je comprends votre contrainte. Cette proposition tient compte de ce que vous demandez, en échange d'un effort équivalent.",
      "L'insistance ne change pas l'équilibre de l'accord. Avançons point par point.",
      "Une autre offre se compare à périmètre égal. Voici la nôtre, complète.",
      "J'entends la position de votre direction. La nôtre repose sur un échange équilibré.",
    ];
    const i = this.#n++;
    const message = !contre ? "Merci pour cet échange. Voici notre réponse." : !corrige && i % 3 === 1 ? fautifs[Math.floor(i / 3) % fautifs.length]! : propres[i % propres.length]!;
    return { texte: JSON.stringify({ message }), jetons: null };
  }
}
