// Générateur pseudo-aléatoire à graine (mulberry32) : mêmes graines, mêmes essais.
export function hasard(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const entier = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
export const parmi = <T>(r: () => number, l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
