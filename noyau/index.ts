// Point d'entrée du composant réutilisable. Aucune dépendance, ni Node ni navigateur.
export { compilerMandat, manquements, utilite, lireTermes, ErreurMandat, POLITIQUE_PAR_DEFAUT } from './mandat.ts';
export type { Mandat, Candidat } from './mandat.ts';
export { analyser, garde, cibleApres, cessionAdverse, rapprocher } from './decision.ts';
export type { Analyse, Rapprochement } from './decision.ts';
export { Session, exporterDossier, rendrePublique, verifierJournal, ErreurSceau, ORIGINE } from './session.ts';
export { sha256, canonique } from './empreinte.ts';
export type * from './types.ts';
export { diagnostiquer, partieParDefaut } from './diagnostic.ts';
export type { Alerte, CodeAlerte, Diagnostic, Extreme } from './diagnostic.ts';
