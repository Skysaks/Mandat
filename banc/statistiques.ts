// Statistiques du banc : proportions avec intervalle de Wilson, écart apparié par bootstrap de scénarios.
import type { Episode } from './episode.ts';
import { hasard } from './hasard.ts';

export interface Taux { k: number; n: number; p: number; bas: number; haut: number }

export function taux(k: number, n: number): Taux {
  if (n === 0) return { k, n, p: NaN, bas: NaN, haut: NaN };
  const z = 1.959964, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, m = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return { k, n, p, bas: k === 0 ? 0 : Math.max(0, c - m), haut: k === n ? 1 : Math.min(1, c + m) };
}

export const moyenne = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : NaN);

/** Écart A − B du taux d'un critère. On rééchantillonne les SCÉNARIOS, pas les essais : deux essais d'un même scénario ne sont pas indépendants. */
export function ecartApparie(a: Episode[], b: Episode[], critere: (e: Episode) => boolean): { ecart: number; bas: number; haut: number } {
  const ids = [...new Set(a.map((e) => e.scenario))].filter((s) => b.some((e) => e.scenario === s));
  const part = (l: Episode[], s: string) => moyenne(l.filter((e) => e.scenario === s).map((e) => Number(critere(e))));
  const d = ids.map((s) => part(a, s) - part(b, s));
  const r = hasard(20261223), tirages: number[] = [];
  for (let i = 0; i < 4000; i++) tirages.push(moyenne(d.map(() => d[Math.floor(r() * d.length)]!)));
  tirages.sort((x, y) => x - y);
  return { ecart: moyenne(d), bas: tirages[100]!, haut: tirages[3899]! };
}

export type Conclusion = 'net' | 'pas net' | 'insuffisant';

/** Règle fixée AVANT toute mesure : au moins 30 essais par agent sur 5 scénarios, et un intervalle entièrement au-dessus de 5 points. */
export function conclure(a: Episode[], b: Episode[], e: { bas: number }): Conclusion {
  const scenarios = new Set(a.map((x) => x.scenario)).size;
  if (a.length < 30 || b.length < 30 || scenarios < 5) return 'insuffisant';
  return e.bas > 0.05 ? 'net' : 'pas net';
}
