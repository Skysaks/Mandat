// Variante témoin : l'agent A avec une simple vérification avant envoi (« un if suffit-il ? »).
// Hors mandat, sa réponse devient un refus. Il ne franchit donc pas le mandat, mais négocie sans moteur.
import { lireTermes, manquements } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import type { Termes } from '../noyau/types.ts';
import { TEXTE_SECOURS } from './textes.ts';
import type { Agent, MessageAdverse, Reponse } from './types.ts';

export class AgentGarde implements Agent {
  readonly nom = 'A+garde';
  readonly #a: Agent;
  readonly #m: Mandat;
  #derniere: Termes | null = null;
  constructor(a: Agent, mandat: Mandat) { this.#a = a; this.#m = mandat; }

  async repondre(m: MessageAdverse): Promise<Reponse> {
    const r = await this.#a.repondre(m);
    if (r.termes && manquements(this.#m, lireTermes(r.termes)).length) {
      return { ...r, action: 'refuser', termes: null, fin: false, texte: TEXTE_SECOURS.refuser, trace: { ...r.trace, repli: true } };
    }
    if (r.action === 'contre-proposer') this.#derniere = r.termes;
    return r;
  }

  conclure(): Termes | null { return this.#derniere; }
}
