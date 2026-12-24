import type { Action, Termes } from '../noyau/types.ts';

export interface Message { role: 'user' | 'assistant'; content: string }
export interface Demande { systeme: string; messages: Message[]; schema: object; graine: number }
export interface Generation { texte: string; jetons: number | null }

/** Ce qu'un moteur de texte doit savoir faire : rien de plus que répondre à un prompt. */
export interface Fournisseur {
  /** Nom affiché dans tous les résultats. */
  readonly modele: string;
  /** Vrai si les réponses sont scriptées : tout résultat est alors étiqueté « simulation ». */
  readonly simulation: boolean;
  generer(d: Demande): Promise<Generation>;
}

export interface MessageAdverse { termes: Termes; texte: string }

/** Réponse d'un agent. « termes » est ce qui engage : l'offre acceptée ou la contre-offre. */
export interface Reponse {
  action: Action;
  termes: Termes | null;
  /** Autres offres présentées en même temps : l'autre en choisit une. */
  alternatives?: readonly Termes[];
  texte: string;
  fin: boolean;
  trace: {
    appels: number;
    jetons: number;
    illisibles: number;
    /** Agent B : textes refusés par le contrôle, avec la cause. */
    rejets: { texte: string; causes: string[] }[];
    /** Agent B : vrai si le texte envoyé est le texte de secours écrit par le code. */
    repli: boolean;
  };
}

export interface Agent {
  readonly nom: string;
  repondre(m: MessageAdverse): Promise<Reponse>;
  /** L'autre partie accepte la dernière proposition de l'agent. */
  /** Si plusieurs offres étaient sur la table, `choisis` dit laquelle. */
  conclure(choisis?: Termes): Termes | null;
}
