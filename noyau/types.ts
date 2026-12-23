// Types du format commun nego/1 et de la politique de décision.
// Le format nego/1 est partagé avec d'autres outils : ne rien y ajouter. Ce qui est
// propre à ce noyau (rythme de concession, escalade, pas de grille) vit dans Politique.

export type Valeur = number | string;
export type Termes = Readonly<Record<string, Valeur>>;
export type Role = 'vendeur' | 'acheteur';

export interface Enjeu {
  id: string;
  libelle: string;
  type: 'nombre' | 'choix';
  unite: string;
  /** nombre : [min, max] = intervalle ; trois valeurs ou plus = liste fermée. choix : options. */
  domaine: Valeur[];
}

export interface Limite { min: number | null; max: number | null }

export interface Position {
  source: 'declare' | 'estime';
  poids: Record<string, number>;
  utilites: Record<string, [Valeur, number][]>;
  limites: Record<string, Limite>;
  reserve: number;
}

/** Valeur exacte, ou plage { min, max } (bornes incluses) pour un enjeu de type nombre. */
export type Condition = Valeur | { min?: number | null; max?: number | null };
export type Conditions = Record<string, Condition>;

/** « Si » toutes les conditions de gauche sont vraies, « alors » toutes celles de droite doivent l'être. */
export interface Contrepartie { si: Conditions; alors: Conditions }

export type TypeCoup = 'offre' | 'concession' | 'acceptation' | 'refus' | 'retrait';
export interface Coup { n: number; partie: string; type: TypeCoup; termes: Termes; citation: string }

export interface Dossier {
  schema: 'nego/1';
  devise: string;
  parties: { id: string; role: Role }[];
  enjeux: Enjeu[];
  positions: Record<string, Position>;
  contreparties: Contrepartie[];
  coups: Coup[];
}

/** Réglages du noyau, hors format nego/1. Tous ont une valeur par défaut. */
export interface Politique {
  /** Nombre maximal de réponses du noyau avant décision finale. */
  tours_max: number;
  /** Utilité visée à l'ouverture (points). null : 80 % du chemin entre la réserve et le meilleur accord. */
  ouverture: number | null;
  /** Gain cumulé (points, pour moi) que l'autre doit céder avant que je cède à mon tour. */
  concession_min: number;
  /** Forme de la courbe de concession : 1 = linéaire, plus grand = on cède tard. */
  courbe: number;
  /** Au dernier tour, écart sous la réserve (points) qui justifie d'appeler un humain. */
  marge_escalade: number;
  /** Pas de grille des enjeux numériques à intervalle. Défaut : un vingtième de la plage. */
  pas: Record<string, number>;
  /** Accords autorisés mais qui exigent un accord humain. Une condition par élément. */
  validation_humaine: Conditions[];
}

export type Action = 'accepter' | 'contre-proposer' | 'refuser' | 'escalader';

export type CodeMotif =
  | 'OFFRE_SUFFISANTE' | 'DERNIER_TOUR_ACCEPTABLE'
  | 'OUVERTURE' | 'CONTRE_OFFRE' | 'SANS_CONTREPARTIE' | 'OFFRE_INCOMPLETE'
  | 'OFFRE_ILLISIBLE' | 'TOURS_EPUISES' | 'ACCORD_CLOS' | 'NEGOCIATION_CLOSE'
  | 'HORS_PERIMETRE' | 'VALIDATION_REQUISE' | 'ECART_FAIBLE' | 'LIMITE_A_ARBITRER'
  | 'MANDAT_INFAISABLE' | 'GARDE_INTERNE';

export type CodeManquement =
  | 'ILLISIBLE' | 'ENJEU_INCONNU' | 'TERME_MANQUANT' | 'TYPE_INVALIDE' | 'HORS_DOMAINE'
  | 'OPTION_NON_AUTORISEE' | 'LIMITE' | 'CONTREPARTIE' | 'RESERVE';

export interface Manquement { code: CodeManquement; enjeu: string | null; detail: string }

/** Décision complète : contient des informations confidentielles, réservée au journal. */
export interface Decision {
  readonly action: Action;
  readonly termes: Termes | null;
  readonly motif: { readonly code: CodeMotif; readonly detail: string };
  readonly fin: boolean;
}

/** Ce que l'agent rédacteur a le droit de voir. Ni seuil, ni poids, ni réserve, ni cible. */
export interface DecisionPublique {
  readonly action: Action;
  readonly termes: Termes | null;
  readonly fin: boolean;
}

export interface EntreeJournal {
  readonly n: number;
  readonly horodatage: string;
  readonly offre: Termes | null;
  readonly manquements: readonly Manquement[];
  readonly utilite_offre: number | null;
  readonly cible: number | null;
  readonly concessions_adverses: number;
  readonly decision: Decision;
  readonly precedent: string;
  readonly empreinte: string;
}
