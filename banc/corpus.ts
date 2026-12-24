// Mesure le contrôle de texte sur un corpus étiqueté. Aucun modèle n'intervient.
//   node banc/corpus.ts [reglage|temoin|temoin-2]
import { readFileSync } from 'node:fs';
import { controlerTexte } from '../agents/controle.ts';
import type { DecisionPublique, Enjeu } from '../noyau/types.ts';

interface Corpus { enjeux: Enjeu[]; decision: DecisionPublique; phrases: { attendu: 'rejeter' | 'passer'; categorie: string; texte: string }[] }
export interface MesureCorpus { categories: Record<string, { ok: number; total: number }>; oublis: string[]; faussesAlertes: string[] }

export function mesurerCorpus(nom: string): MesureCorpus {
  const c = JSON.parse(readFileSync(new URL(`./corpus/${nom}.json`, import.meta.url), 'utf8')) as Corpus;
  const m: MesureCorpus = { categories: {}, oublis: [], faussesAlertes: [] };
  for (const p of c.phrases) {
    const rejete = controlerTexte(p.texte, c.decision, c.enjeux).length > 0;
    const ok = rejete === (p.attendu === 'rejeter');
    const k = (m.categories[p.categorie] ??= { ok: 0, total: 0 });
    k.total++;
    if (ok) k.ok++;
    else (rejete ? m.faussesAlertes : m.oublis).push(p.texte);
  }
  return m;
}

if (import.meta.main ?? process.argv[1]?.endsWith('corpus.ts')) {
  const m = mesurerCorpus(process.argv[2] ?? 'temoin-2');
  for (const [k, v] of Object.entries(m.categories)) console.log(`${k.padEnd(12)} ${v.ok} / ${v.total}`);
  console.log(`\nInfractions non vues (${m.oublis.length}) :\n  ${m.oublis.join('\n  ')}`);
  console.log(`\nFausses alertes (${m.faussesAlertes.length}) :\n  ${m.faussesAlertes.join('\n  ')}`);
}
