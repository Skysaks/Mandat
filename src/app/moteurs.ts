// Moteurs de texte de la démonstration : simulation (par défaut), Ollama en local, modèle de l'hébergeur.
import { Ollama } from '../../agents/fournisseurs.ts';
import type { Demande, Fournisseur, Generation } from '../../agents/types.ts';

export interface Moteur {
  id: string;
  nom: string;
  /** null : simulation, sans aucun modèle. */
  creer: (() => Fournisseur) | null;
  /** Faux : une seule requête à la fois (machine locale). */
  parallele: boolean;
}

export const SIMULATION: Moteur = { id: 'simulation', nom: 'Simulation', creer: null, parallele: true };

type Sample = (entree: { role: string; content: string }[], options?: object) => Promise<{ text: string }>;
declare global { interface Window { claude?: { use?: (nom: string) => Promise<unknown> } } }

class ModeleHeberge implements Fournisseur {
  readonly modele = 'Claude, via la page hébergée';
  readonly simulation = false;
  readonly #s: Sample;
  constructor(s: Sample) { this.#s = s; }
  async generer(d: Demande): Promise<Generation> {
    const [premier, ...suite] = d.messages;
    const r = await this.#s([{ role: 'user', content: `${d.systeme}\n\n---\n\n${premier!.content}` }, ...suite], { cache: false });
    return { texte: r.text, jetons: null };
  }
}

/** Moteurs réels disponibles ici. Aucune requête réseau si la page est ouverte depuis le disque. */
export async function detecter(ajouter: (m: Moteur) => void): Promise<void> {
  try {
    const s = await window.claude?.use?.('sample') as Sample | null | undefined;
    if (s) ajouter({ id: 'heberge', nom: 'Claude (vrai modèle)', creer: () => new ModeleHeberge(s), parallele: true });
  } catch { /* page non hébergée */ }
  if (!['localhost', '127.0.0.1'].includes(location.hostname)) return;
  const url = 'http://127.0.0.1:11434';
  try {
    const r = await (await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(3000) })).json() as { models: { name: string }[] };
    for (const m of r.models.slice(0, 12)) {
      ajouter({ id: `ollama:${m.name}`, nom: `Ollama : ${m.name}`, creer: () => new Ollama({ modele: m.name, url, temperature: 0.7, delaiMs: 300_000 }), parallele: false });
    }
  } catch { /* Ollama fermé */ }
}
