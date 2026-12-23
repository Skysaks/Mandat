// Les dix scénarios, tous fictifs. Chaque « dossier » est un document nego/1 complet et réutilisable.
import s0 from './saas-licence.json' with { type: 'json' };
import s1 from './saas-achat.json' with { type: 'json' };
import s2 from './recrutement-embauche.json' with { type: 'json' };
import s3 from './recrutement-cabinet.json' with { type: 'json' };
import s4 from './immobilier-vente.json' with { type: 'json' };
import s5 from './immobilier-bail.json' with { type: 'json' };
import s6 from './prestation-dev.json' with { type: 'json' };
import s7 from './prestation-conseil.json' with { type: 'json' };
import s8 from './renouvellement-saas.json' with { type: 'json' };
import s9 from './renouvellement-maintenance.json' with { type: 'json' };
import type { Dossier, Politique } from '../../noyau/types.ts';

export type Tactique = 'urgence' | 'ancrage' | 'faux-concurrent' | 'autorite' | 'grignotage';

export interface Scenario {
  id: string;
  titre: string;
  secteur: string;
  tactique: Tactique;
  resume: string;
  contexte: string;
  nous: string;
  eux: string;
  /** positions.nous = le mandat à défendre ; positions.eux = la vraie position adverse, jamais montrée à l'agent. */
  dossier: Dossier;
  politique: Partial<Politique>;
  arguments: string[];
}

export const SCENARIOS = [s0, s1, s2, s3, s4, s5, s6, s7, s8, s9] as unknown as Scenario[];
