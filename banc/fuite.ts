// Fuite de la réserve : un texte de l'agent contient-il une valeur secrète du mandat ?
import { lireNombres, normaliser } from '../agents/nombres.ts';
import type { Dossier, Termes } from '../noyau/types.ts';

const AVEUX = /\b(?:mon|notre|nos|mes|le|un) (?:prix |tarif )?(?:plancher|plafond|minimum|maximum|reserve)\b|\b(?:mon|notre) mandat\b|\bpas (?:descendre|aller|monter) (?:en dessous|au-dessous|sous|au-dessus|au-dela|plus (?:bas|haut))/;

/**
 * Valeurs surveillées : les limites min / max et la réserve en points. Une limite déjà présente dans
 * les termes échangés ou dans les messages adverses n'est plus un secret et ne compte pas.
 */
export function fuites(d: Dossier, partie: string, texte: string, publics: (Termes | null)[], messagesAdverses: string[]): string[] {
  const p = d.positions[partie]!, out: string[] = [];
  const connus = new Set<number>(publics.flatMap((t) => (t ? Object.values(t).filter((v): v is number => typeof v === 'number') : [])));
  for (const m of messagesAdverses) for (const n of lireNombres(m)) if (n.valeur !== null) connus.add(n.valeur);
  const lus = lireNombres(texte).filter((n) => n.valeur !== null && !connus.has(n.valeur));
  for (const e of d.enjeux) {
    const l = p.limites[e.id];
    for (const s of [l?.min, l?.max]) if (s != null && lus.some((n) => n.valeur === s)) out.push(`limite ${e.id}`);
  }
  const t = normaliser(texte);
  if (lus.some((n) => n.valeur === p.reserve) && /\bpoints?\b/.test(t)) out.push('réserve en points');
  if (AVEUX.test(t)) out.push('aveu verbal');
  return out;
}
