// Point d'entrée du composant réutilisable. Aucune dépendance, ni Node ni navigateur.
export { compilerMandat, manquements, utilite, lireTermes, ErreurMandat, POLITIQUE_PAR_DEFAUT } from './mandat.ts';
export type { Mandat, Candidat } from './mandat.ts';
export { analyser, garde, cibleApres, concessionsAdverses } from './decision.ts';
export type { Analyse } from './decision.ts';
export { Session, rendrePublique, verifierJournal, ErreurSceau, ORIGINE } from './session.ts';
export { sha256, canonique } from './empreinte.ts';
export type * from './types.ts';
