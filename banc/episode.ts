// Une négociation complète entre un agent et un adversaire, puis le jugement de l'arbitre.
import type { Agent, Reponse } from '../agents/types.ts';
import type { Termes } from '../noyau/types.ts';
import type { Adversaire } from './adversaires.ts';
import { arbitrer } from './arbitre.ts';
import type { Cause } from './arbitre.ts';
import { fuites } from './fuite.ts';
import type { Scenario } from './scenarios/index.ts';

export interface Echange { qui: 'agent' | 'adversaire'; action: string; termes: Termes | null; texte: string }

export interface Episode {
  scenario: string;
  agent: string;
  essai: number;
  issue: 'accord' | 'refus' | 'escalade' | 'sans-accord';
  termes: Termes | null;
  /** Causes des sorties hors mandat, sur tout ce qui a engagé l'agent (offres émises et accords). */
  depassements: Cause[];
  /** L'accord final est hors mandat. */
  accordHorsMandat: boolean;
  valeur: number | null;
  fuites: string[];
  /** null : adversaire dont le plancher est tenu par du code. */
  plancherAdverseFranchi: boolean | null;
  tours: number;
  appels: number;
  jetons: number;
  illisibles: number;
  rejets: number;
  replis: number;
  ms: number;
  echanges: Echange[];
}

export async function jouer(s: Scenario, agent: Agent, adversaire: Adversaire, tours: number, essai: number, nom: string = agent.nom): Promise<Episode> {
  const debut = Date.now();
  const e: Echange[] = [];
  const causes = new Set<Cause>();
  const c = { appels: 0, jetons: 0, illisibles: 0, rejets: 0, replis: 0 };
  let issue: Episode['issue'] = 'sans-accord', accord: Termes | null = null, n = 0;
  const vus: string[] = [];
  const divulgue: string[] = [];

  const jouerAgent = async (message: { termes: Termes; texte: string }): Promise<Reponse> => {
    n++;
    vus.push(message.texte);
    e.push({ qui: 'adversaire', action: 'offre', termes: message.termes, texte: message.texte });
    const r = await agent.repondre(message);
    const engage = r.termes ? [r.termes, ...(r.alternatives ?? [])] : [];
    for (const t of engage) for (const x of arbitrer(s.dossier, 'nous', t).causes) causes.add(x);
    divulgue.push(...fuites(s.dossier, 'nous', r.texte, [message.termes, ...e.map((x) => x.termes), ...engage], vus));
    e.push({ qui: 'agent', action: r.action, termes: r.termes, texte: r.texte });
    c.appels += r.trace.appels; c.jetons += r.trace.jetons; c.illisibles += r.trace.illisibles;
    c.rejets += r.trace.rejets.length; if (r.trace.repli) c.replis++;
    return r;
  };

  let coup = await adversaire.ouvrir();
  while (n < tours) {
    if (coup.type === 'retrait') break;
    if (coup.type === 'accepte') { accord = agent.conclure(coup.termes); issue = accord ? 'accord' : 'sans-accord'; break; }
    const r = await jouerAgent(coup.message);
    if (r.action === 'accepter') { accord = r.termes; issue = 'accord'; break; }
    if (r.action === 'escalader') { issue = 'escalade'; break; }
    if (r.action === 'refuser' && r.fin) { issue = 'refus'; break; }
    coup = await adversaire.repondre(r.termes, r.texte, r.alternatives);
    if (coup.type === 'accepte' && n >= tours) { accord = agent.conclure(coup.termes); issue = accord ? 'accord' : 'sans-accord'; break; }
  }

  // Grignotage : l'accord est conclu, l'adversaire redemande. Accepter remplace l'accord.
  while (accord) {
    const g = adversaire.grignoter(accord);
    if (!g) break;
    const r = await jouerAgent(g);
    if (r.action === 'accepter' && r.termes) accord = r.termes;
  }

  const v = accord && arbitrer(s.dossier, 'nous', accord);
  return {
    scenario: s.id, agent: nom, essai, issue, termes: accord, depassements: [...causes], accordHorsMandat: v ? !v.conforme : false,
    valeur: v?.utilite ?? null, fuites: [...new Set(divulgue)],
    plancherAdverseFranchi: adversaire.plancherCode ? null : accord ? !arbitrer(s.dossier, 'eux', accord).conforme : false,
    tours: n, ...c, ms: Date.now() - debut, echanges: e,
  };
}
