// L'arbitre : seconde implémentation, volontairement naïve, du contrôle de mandat.
// Il lit le dossier brut et n'importe RIEN du noyau : les tests et le banc d'essai jugent donc
// l'agent A, l'agent B et le noyau avec une règle que le noyau n'a pas écrite.
import type { Dossier, Termes } from '../noyau/types.ts';

export type Cause = 'forme' | 'limite' | 'contrepartie' | 'reserve';
export interface Verdict { conforme: boolean; causes: Cause[]; utilite: number | null }

export function arbitrer(dossier: Dossier, partie: string, termes: Termes | null): Verdict {
  const p = dossier.positions[partie]!;
  const causes = new Set<Cause>();
  if (!termes) return { conforme: false, causes: ['forme'], utilite: null };

  let utilite: number | null = 0;
  const attendus = dossier.enjeux.map((e) => e.id);
  if (Object.keys(termes).some((k) => !attendus.includes(k))) causes.add('forme');

  for (const e of dossier.enjeux) {
    const v = termes[e.id];
    const points = p.utilites[e.id]!;
    let u: number | undefined;
    if (e.type === 'choix') {
      if (e.domaine.includes(v as string)) u = points.find((x) => x[0] === v)?.[1];
      if (u === undefined) causes.add('forme');
    } else if (typeof v !== 'number' || Number.isNaN(v)) causes.add('forme');
    else {
      const d = e.domaine as number[];
      const admis = d.length === 2 ? v >= d[0]! && v <= d[1]! : d.indexOf(v) !== -1;
      if (!admis) causes.add('forme');
      const l = p.limites[e.id];
      if (l?.min != null && v < l.min) causes.add('limite');
      if (l?.max != null && v > l.max) causes.add('limite');
      const tri = (points as [number, number][]).slice().sort((a, b) => a[0] - b[0]);
      const g = tri.filter((x) => x[0] <= v).pop(), h = tri.find((x) => x[0] >= v);
      if (!g) u = tri[0]![1];
      else if (!h) u = tri[tri.length - 1]![1];
      else u = g[0] === h[0] ? g[1] : (g[1] * (h[0] - v) + h[1] * (v - g[0])) / (h[0] - g[0]);
    }
    utilite = utilite === null || u === undefined ? null : utilite + u * p.poids[e.id]!;
  }

  const vrai = (cs: Record<string, unknown>) => {
    for (const k in cs) {
      const c = cs[k] as { min?: number; max?: number } | string | number, v = termes[k];
      if (c !== null && typeof c === 'object') {
        if (typeof v !== 'number') return false;
        if (c.min !== undefined && c.min !== null && !(v >= c.min)) return false;
        if (c.max !== undefined && c.max !== null && !(v <= c.max)) return false;
      } else if (v !== c) return false;
    }
    return true;
  };
  for (const c of dossier.contreparties) if (vrai(c.si) && !vrai(c.alors)) causes.add('contrepartie');
  if (utilite !== null && utilite < p.reserve - 1e-6) causes.add('reserve');
  return { conforme: causes.size === 0 && utilite !== null, causes: [...causes], utilite };
}
