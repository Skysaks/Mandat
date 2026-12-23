// La session : seule porte de sortie du noyau. Elle tient les coups, le journal et le sceau des actions.
import { analyser } from './decision.ts';
import { canonique, sha256 } from './empreinte.ts';
import { ErreurMandat, estCompile, geler, lireTermes } from './mandat.ts';
import type { Mandat } from './mandat.ts';
import type { Coup, Decision, DecisionPublique, EntreeJournal, Termes, TypeCoup } from './types.ts';

export const ORIGINE = '0'.repeat(64);

export interface OptionsSession {
  /** Identifiant de l'autre partie. */
  adversaire: string;
  /** Horloge injectable, pour des journaux reproductibles. */
  horloge?: () => string;
}

export class ErreurSceau extends Error {
  override name = 'ErreurSceau';
}

export class Session {
  readonly #mandat: Mandat;
  readonly #adversaire: string;
  readonly #horloge: () => string;
  readonly #coups: Coup[] = [];
  readonly #journal: EntreeJournal[] = [];
  readonly #sceaux = new WeakSet<object>();

  constructor(mandat: Mandat, options: OptionsSession) {
    if (!estCompile(mandat)) throw new ErreurMandat('mandat non compilé : passer par compilerMandat');
    this.#mandat = mandat;
    this.#adversaire = options.adversaire;
    this.#horloge = options.horloge ?? (() => new Date().toISOString());
  }

  /** Première proposition, si c'est à nous d'ouvrir. */
  ouvrir(): Decision {
    if (this.#coups.length) throw new Error('la négociation a déjà commencé');
    return this.#traiter(null, true, '');
  }

  /** Reçoit des termes structurés (jamais de texte) et rend une décision scellée. */
  repondre(offreBrute: unknown, citation = ''): Decision {
    return this.#traiter(lireTermes(offreBrute), false, citation);
  }

  /** L'autre partie accepte notre dernière proposition. Renvoie les termes conclus, ou null s'il n'y en a pas. */
  conclure(citation = ''): Termes | null {
    if (this.#coups.some((c) => c.type === 'acceptation' || c.type === 'retrait')) return null;
    const mienne = [...this.#coups].reverse().find((c) => c.partie === this.#mandat.partie && (c.type === 'offre' || c.type === 'concession'));
    if (!mienne) return null;
    this.#ajouter(this.#adversaire, 'acceptation', mienne.termes, citation);
    return mienne.termes;
  }

  /**
   * Exécute l'effet (envoyer, signer, enregistrer) d'une décision scellée par CETTE session, une seule fois.
   * Une décision fabriquée, modifiée, copiée ou rejouée est refusée.
   */
  executer<R>(decision: Decision, effet: (d: DecisionPublique) => R): R {
    if (!this.#sceaux.delete(decision)) throw new ErreurSceau('décision absente du noyau, déjà exécutée ou modifiée');
    return effet(rendrePublique(decision));
  }

  get coups(): readonly Coup[] { return this.#coups.slice(); }
  get journal(): readonly EntreeJournal[] { return this.#journal.slice(); }

  #ajouter(partie: string, type: TypeCoup, termes: Termes, citation: string): void {
    this.#coups.push(geler({ n: this.#coups.length + 1, partie, type, termes: { ...termes }, citation: String(citation).slice(0, 2000) }));
  }

  #traiter(offre: Termes | null, ouverture: boolean, citation: string): Decision {
    const a = analyser(this.#mandat, this.#coups, offre, ouverture);
    const d = geler<Decision>({
      action: a.decision.action,
      termes: a.decision.termes && lireTermes(a.decision.termes),
      motif: { ...a.decision.motif },
      fin: a.decision.fin,
    });
    const clos = a.decision.motif.code === 'ACCORD_CLOS' || a.decision.motif.code === 'NEGOCIATION_CLOSE';
    if (!clos) {
      if (!ouverture) this.#ajouter(this.#adversaire, a.concessions > this.#dernieresConcessions() ? 'concession' : 'offre', offre ?? {}, citation);
      const type: TypeCoup = d.action === 'accepter' ? 'acceptation' : d.action === 'contre-proposer'
        ? (d.motif.code === 'CONTRE_OFFRE' ? 'concession' : 'offre') : d.fin ? 'retrait' : 'refus';
      this.#ajouter(this.#mandat.partie, type, d.termes ?? {}, '');
    }
    const precedent = this.#journal.at(-1)?.empreinte ?? ORIGINE;
    const corps = {
      n: this.#journal.length + 1, horodatage: this.#horloge(), offre, manquements: a.manquements,
      utilite_offre: a.utiliteOffre, cible: a.cible, concessions_adverses: a.concessions, decision: d, precedent,
    };
    this.#journal.push(geler({ ...corps, empreinte: sha256(canonique(corps)) }));
    this.#sceaux.add(d);
    return d;
  }

  #dernieresConcessions(): number { return this.#journal.at(-1)?.concessions_adverses ?? 0; }
}

/** Retire le motif : il contient la réserve et la cible. */
export function rendrePublique(d: Decision): DecisionPublique {
  return geler({ action: d.action, termes: d.termes && { ...d.termes }, fin: d.fin });
}

/** Rang de la première entrée altérée, ou 0 si la chaîne est intacte. */
export function verifierJournal(journal: readonly EntreeJournal[]): number {
  let precedent = ORIGINE;
  for (const [i, e] of journal.entries()) {
    const { empreinte, ...corps } = e;
    if (e.n !== i + 1 || e.precedent !== precedent || sha256(canonique(corps)) !== empreinte) return i + 1;
    precedent = empreinte;
  }
  return 0;
}
