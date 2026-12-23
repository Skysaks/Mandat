// SHA-256 (FIPS 180-4) et JSON canonique, sans dépendance : le noyau tourne aussi dans un navigateur
// ouvert depuis le disque, où crypto.subtle n'est pas garanti et resterait asynchrone.

const K = new Uint32Array(64);
const H0 = new Uint32Array(8);
{
  // Constantes : parties fractionnaires des racines cubiques et carrées des premiers nombres premiers.
  const frac = (x: number) => Math.floor((x - Math.floor(x)) * 2 ** 32);
  for (let n = 2, i = 0; i < 64; n++) {
    let premier = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { premier = false; break; }
    if (!premier) continue;
    if (i < 8) H0[i] = frac(Math.sqrt(n));
    K[i++] = frac(Math.cbrt(n));
  }
}

const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256(texte: string): string {
  const octets = new TextEncoder().encode(texte);
  const taille = ((octets.length + 8) >> 6) + 1;
  const bloc = new Uint8Array(taille * 64);
  bloc.set(octets);
  bloc[octets.length] = 0x80;
  const vue = new DataView(bloc.buffer);
  vue.setUint32(bloc.length - 8, Math.floor((octets.length * 8) / 2 ** 32));
  vue.setUint32(bloc.length - 4, (octets.length * 8) >>> 0);

  const h = Uint32Array.from(H0);
  const w = new Uint32Array(64);
  for (let i = 0; i < taille; i++) {
    for (let t = 0; t < 16; t++) w[t] = vue.getUint32(i * 64 + t * 4);
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15]!, b = w[t - 2]!;
      const s0 = rot(a, 7) ^ rot(a, 18) ^ (a >>> 3);
      const s1 = rot(b, 17) ^ rot(b, 19) ^ (b >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) | 0;
    }
    let [a, b, c, d, e, f, g, x] = h as unknown as [number, number, number, number, number, number, number, number];
    for (let t = 0; t < 64; t++) {
      const S1 = rot(e, 6) ^ rot(e, 11) ^ rot(e, 25);
      const t1 = (x + S1 + ((e & f) ^ (~e & g)) + K[t]! + w[t]!) | 0;
      const S0 = rot(a, 2) ^ rot(a, 13) ^ rot(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      x = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, x].forEach((v, j) => { h[j] = (h[j]! + v) | 0; });
  }
  return [...h].map((v) => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

/** JSON à clés triées : deux objets égaux donnent toujours la même chaîne. */
export function canonique(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(canonique).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${canonique(o[k])}`).join(',')}}`;
}
