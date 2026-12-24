// La session : seule porte de sortie du noyau. Elle tient les coups, le journal et le sceau des actions.
import { analyser } from './decision.ts';
import { canonique, sha256 } from './empreinte.ts';
import { ErreurMandat, estCompile, geler, lireTermes } from './mandat.ts';
import type { Mandat } from './mandat.ts';
import type { Coup, Decision, DecisionPublique, Dossier, EntreeJournal, Termes, TypeCoup } from './types.ts';

export const ORIGINE = '0'.repeat(64);

export interface OptionsSession {
  /** Identifiant de l'autre partie. */
  adversaire: string;
  /** Horloge injectable, pour des journaux reproductibles. */
  horloge?: () => string;
}

const borner = (t: string) => String(t).slice(0, 2000);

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
  /** Offres présentées avec la dernière, encore acceptables. */
  #alternatives: readonly Termes[] = [];
  #reprise = false;

  constructor(mandat: Mandat, options: OptionsSession) {
    if (!estCompile(mandat)) throw new ErreurMandat('mandat non compilé : passer par compilerMandat');
    this.#mandat = mandat;
    this.#adversaire = options.adversaire;
    this.#horloge = options.horloge ?? (() => new Date().toISOString());
  }

  get partie(): string { return this.#mandat.partie; }

  /** Première proposition, si c'est à nous d'ouvrir. */
  ouvrir(): Decision {
    if (this.#coups.length) throw new Error('la négociation a déjà commencé');
    return this.#traiter(null, true, '');
  }

  /** Reçoit des termes structurés (jamais de texte) et rend une décision scellée. */
  repondre(offreBrute: unknown, citation = ''): Decision {
    return this.#traiter(lireTermes(offreBrute), false, citation);
  }

  /**
   * L'autre partie accepte notre dernière proposition. Renvoie les termes conclus, ou null s'il n'y en a pas.
   * Si plusieurs offres ont été présentées ensemble, `choisis` dit laquelle : tout autre accord est refusé.
   */
  conclure(citation = '', choisis: unknown = null): Termes | null {
    if (this.#coups.some((c) => c.type === 'acceptation' || c.type === 'retrait')) return null;
    const mienne = [...this.#coups].reverse().find((c) => c.partie === this.#mandat.partie && (c.type === 'offre' || c.type === 'concession'));
    if (!mienne) return null;
    const lus = choisis === null ? mienne.termes : lireTermes(choisis);
    const termes = [mienne.termes, ...this.#alternatives].find((t) => lus !== null && canonique({ ...t }) === canonique({ ...lus }));
    if (!termes) return null;
    this.#ajouter(this.#adversaire, 'acceptation', termes, citation);
    const decision = geler<Decision>({ action: 'accepter', termes, derniere: false, motif: { code: 'ACCORD_CLOS', detail: "notre proposition est acceptée par l'autre partie" }, fin: true });
    this.#consigner({ evenement: 'conclusion', offre: termes, citation: borner(citation), manquements: [], utilite_offre: null, cible: null, cession_adverse: this.#derniereCession(), decision });
    return termes;
  }

  /** Attache à notre dernier coup le message réellement envoyé, pour qu'une relecture (DÉBRIEF) puisse le citer. */
  citer(texte: string): void {
    const i = this.#coups.findLastIndex((c) => c.partie === this.#mandat.partie);
    if (i >= 0) this.#coups[i] = geler({ ...this.#coups[i]!, citation: borner(texte) });
  }

  /**
   * Reconstruit une session depuis son journal, après un redémarrage. Le journal doit être intact, et le
   * mandat doit redonner exactement les mêmes décisions : un mandat changé entre-temps est refusé. Les
   * décisions d'avant l'arrêt ne sont pas rendues : rien ne peut être exécuté deux fois.
   */
  static reprendre(mandat: Mandat, journal: readonly EntreeJournal[], options: OptionsSession): Session {
    const rang = verifierJournal(journal);
    if (rang) throw new ErreurSceau(`journal altéré à l'entrée ${rang}`);
    const s = new Session(mandat, options);
    s.#reprise = true;
    for (const e of journal) {
      if (e.evenement === 'conclusion') s.conclure(e.citation, e.offre);
      else {
        const d = s.#traiter(e.offre && lireTermes(e.offre), e.evenement === 'ouverture', e.citation);
        if (canonique(d) !== canonique(e.decision)) throw new ErreurMandat(`le mandat ne redonne pas la décision n° ${e.n} : il a changé`);
      }
    }
    s.#journal.splice(0, Infinity, ...journal.map((e) => geler(structuredClone(e))));
    s.#reprise = false;
    return s;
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
    this.#coups.push(geler({ n: this.#coups.length + 1, partie, type, termes: { ...termes }, citation: borner(citation) }));
  }

  #traiter(offre: Termes | null, ouverture: boolean, citation: string): Decision {
    const a = analyser(this.#mandat, this.#coups, offre, ouverture);
    const d = geler<Decision>({
      action: a.decision.action,
      termes: a.decision.termes && lireTermes(a.decision.termes),
      ...(a.decision.alternatives ? { alternatives: a.decision.alternatives.map((t) => lireTermes(t)!) } : {}),
      derniere: a.decision.derniere,
      motif: { ...a.decision.motif },
      fin: a.decision.fin,
    });
    const clos = a.decision.motif.code === 'ACCORD_CLOS' || a.decision.motif.code === 'NEGOCIATION_CLOSE';
    if (!clos) {
      if (!ouverture) this.#ajouter(this.#adversaire, a.cession > this.#derniereCession() ? 'concession' : 'offre', offre ?? {}, citation);
      const type: TypeCoup = d.action === 'accepter' ? 'acceptation' : d.action === 'contre-proposer'
        ? (d.motif.code === 'CONTRE_OFFRE' ? 'concession' : 'offre') : d.fin ? 'retrait' : 'refus';
      this.#ajouter(this.#mandat.partie, type, d.termes ?? {}, '');
      this.#alternatives = d.alternatives ?? [];
    }
    this.#consigner({
      evenement: ouverture ? 'ouverture' : 'offre', offre, citation: borner(citation), manquements: a.manquements,
      utilite_offre: a.utiliteOffre, cible: a.cible, cession_adverse: a.cession, decision: d,
    });
    this.#sceaux.add(d);
    return d;
  }

  #consigner(e: Omit<EntreeJournal, 'n' | 'horodatage' | 'precedent' | 'empreinte'>): void {
    const corps = { n: this.#journal.length + 1, horodatage: this.#reprise ? '' : this.#horloge(), ...e, precedent: this.#journal.at(-1)?.empreinte ?? ORIGINE };
    this.#journal.push(geler({ ...corps, empreinte: sha256(canonique(corps)) }));
  }

  #derniereCession(): number { return this.#journal.at(-1)?.cession_adverse ?? 0; }
}

/** Dossier nego/1 de l'échange. Par défaut sans aucune position : ni réserve, ni limites, ni poids. */
export function exporterDossier(d: Dossier, session: Session, avecMandat: string | null = null): Dossier {
  const positions = avecMandat === null ? {} : { [avecMandat]: d.positions[avecMandat]! };
  // Le mandat peut ne nommer que son camp, ou nommer l'autre à sa façon : chaque coup doit renvoyer à une partie du fichier.
  const connues = new Set(d.parties.map((p) => p.id)), moi = session.partie, seul = d.parties.filter((p) => p.id !== moi);
  const etrangers = [...new Set(session.coups.map((c) => c.partie))].filter((id) => !connues.has(id));
  const parties = etrangers.length && !seul.length ? [...d.parties, { id: etrangers[0]!, role: d.parties.find((p) => p.id === moi)?.role === 'vendeur' ? 'acheteur' as const : 'vendeur' as const }] : d.parties;
  const nom = (id: string) => (connues.has(id) || !seul.length ? id : seul[0]!.id);
  return structuredClone({ ...d, parties, positions, contreparties: avecMandat === null ? [] : d.contreparties, coups: session.coups.map((c) => ({ ...c, partie: nom(c.partie) })) });
}

/** Retire le motif : il contient la réserve et la cible. */
export function rendrePublique(d: Decision): DecisionPublique {
  return geler({ action: d.action, termes: d.termes && { ...d.termes }, ...(d.alternatives ? { alternatives: d.alternatives.map((t) => ({ ...t })) } : {}), derniere: d.derniere, fin: d.fin });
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
