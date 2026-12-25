// Lit tous les nombres d'un texte français ou anglais : chiffres, séparateurs, « 80 k€ », lettres (« quatre-vingt mille »),
// fractions et multiples. En cas de doute, signale : le coût d'une fausse alerte est une réécriture.

export type Unite = 'euro' | 'pourcent' | 'mois' | 'an' | 'jour' | 'semaine' | 'heure';
export interface NombreLu { valeur: number | null; unite: Unite | null; periode: Unite | null; extrait: string; /** Place dans le texte normalisé. */ debut: number; fin: number }

/** Minuscules, sans accents, chiffres exotiques ramenés à 0-9, O pris pour des zéros. */
export function normaliser(texte: string): string {
  return texte
    .replace(/\p{Nd}/gu, (c) => {
      const p = c.codePointAt(0)!;
      if (p < 128) return c;
      let z = p;
      while (z > 0 && p - z < 9 && /\p{Nd}/u.test(String.fromCodePoint(z - 1))) z--;
      return String((p - z) % 10);
    })
    .normalize('NFKC').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/[’ʼ`´]/g, "'").replace(/œ/g, 'oe')
    .replace(/(?<=\d)[o]+(?![a-z])/g, (o) => '0'.repeat(o.length))
    .replace(/\s+/g, ' ');
}

const UNITES: [RegExp, Unite][] = [
  [/^ ?(?:€|euros?\b|eur\b|balles\b|boules\b)/, 'euro'], [/^ ?(?:%|pour ?-?cents?\b|pourcents?\b|per ?cent\b|points?\b)/, 'pourcent'],
  [/^[ -]?(?:mois|months?)\b/, 'mois'], [/^[ -]?(?:ans?|annees?|years?|yrs?)\b/, 'an'], [/^[ -]?(?:jours?|j|days?)\b/, 'jour'], [/^[ -]?(?:semaines?|weeks?)\b/, 'semaine'], [/^ ?(?:heures?|h|hours?)\b/, 'heure'],
];
const uniteEn = (suite: string): [Unite | null, string] => {
  for (const [rx, u] of UNITES) { const m = suite.match(rx); if (m) return [u, suite.slice(m[0].length)]; }
  return [null, suite];
};
function periodeEn(suite: string): Unite | null {
  const m = suite.match(/^ ?(?:ht |ttc )?(?:\/|par|chaque|l'|per|each|an?)? ?(mois|mensuel|an\b|annee|annuel|annual|jour|semaine|heure|month|year|day|week|hour)/);
  if (!m) return null;
  const anglais = ({ month: 'mois', year: 'an', day: 'jour', week: 'semaine', hour: 'heure' } as Record<string, Unite>)[m[1]!];
  return anglais ?? (m[1]!.startsWith('m') ? 'mois' : m[1]!.startsWith('an') ? 'an' : m[1] as Unite);
}

const MOTS: Record<string, number> = {
  zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12,
  treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
  septante: 70, huitante: 80, octante: 80, nonante: 90,
  one: 1, two: 2, three: 3, four: 4, five: 5, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const ECHELLES: Record<string, number> = { mille: 1e3, milles: 1e3, million: 1e6, millions: 1e6, milliard: 1e9, milliards: 1e9, thousand: 1e3, billion: 1e9 };
const estNombre = (m: string) => m in MOTS || m in ECHELLES || m === 'cent' || m === 'cents' || m === 'hundred';
/** Quantités relatives : jamais autorisées, elles engagent sans donner de valeur. */
const RELATIFS = /\b(?:moitie|demis?|demie|tiers|quarts?|doubl\w*|tripl\w*|quadrupl\w*|dizaines?|douzaines?|quinzaines?|vingtaines?|trentaines?|quarantaines?|cinquantaines?|soixantaines?|centaines?|milliers?)\b/g;

function valeurMots(mots: string[]): number {
  let total = 0, courant = 0;
  for (const m of mots) {
    if (m in ECHELLES) { total += Math.max(courant, 1) * ECHELLES[m]!; courant = 0; }
    else if (m.startsWith('cent') || m === 'hundred') courant = Math.max(courant, 1) * 100;
    else if (m.startsWith('vingt') && courant % 100 === 4) courant += 76;
    else courant += MOTS[m]!;
  }
  return total + courant;
}

/** Garde le nombre et l'unité qui le suit, sans couper un mot en deux. */
const couper = (x: string) => x.match(/^.*?\d[\d .,'_]*(?:k€|[€%]|[a-z]+(?= |$))?(?= |$|[.,;!?])/)?.[0].trim() ?? x.replace(/ [^ ]*$/, '').trim();

export function lireNombres(texte: string): NombreLu[] {
  const t = normaliser(texte);
  const out: NombreLu[] = [];
  const ajouter = (valeur: number | null, extrait: string, suite: string, debut: number, avant = '') => {
    const [lue, reste] = uniteEn(suite);
    const unite = lue ?? (/€ ?$/.test(avant) ? 'euro' : null);
    out.push({ valeur, unite, periode: unite === 'euro' || unite === 'pourcent' ? periodeEn(reste) : null, extrait: couper(extrait), debut, fin: t.length - suite.length });
  };

  // Chiffres : milliers groupés, décimales, suffixes k / M.
  const rx = /\d{1,3}(?:[ .,'_]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?/g;
  for (const m of t.matchAll(rx)) {
    const brut = m[0];
    // « -3 % » est négatif ; « 12-24 » est une plage.
    const signe = /(?:^|[\s(:])-$/.test(t.slice(0, m.index)) ? -1 : 1;
    const groupes = brut.match(/^(\d{1,3}(?:[ .,'_]\d{3})+)(?:[.,](\d{1,2}))?$/);
    let v = groupes ? Number(groupes[1]!.replace(/\D/g, '') + (groupes[2] ? `.${groupes[2]}` : '')) : Number(brut.replace(',', '.'));
    let suite = t.slice(m.index + brut.length);
    const s = suite.match(/^ ?(k(?=\b|€)|milles?\b|thousand\b|m(?=€|\b(?!'))|millions?\b)/);
    if (s) { v *= s[1]!.startsWith('k') || s[1]!.startsWith('mille') || s[1] === 'thousand' ? 1e3 : 1e6; suite = suite.slice(s[0].length); }
    ajouter(v * signe, t.slice(m.index, m.index + brut.length + 8), suite, m.index, t.slice(0, m.index));
  }

  // Lettres.
  const mots = [...t.matchAll(/[a-z]+/g)];
  for (let i = 0; i < mots.length; i++) {
    if (!estNombre(mots[i]![0])) continue;
    const suiteMots = [mots[i]![0]];
    let j = i;
    while (j + 1 < mots.length) {
      const lien = t.slice(mots[j]!.index + mots[j]![0].length, mots[j + 1]!.index);
      if (!/^[ -]$/.test(lien)) break;
      const n = mots[j + 1]![0];
      if (estNombre(n)) { suiteMots.push(n); j++; } else if ((n === 'et' || n === 'and') && mots[j + 2] && estNombre(mots[j + 2]![0])) j++;
      else break;
    }
    const debut = mots[i]!.index, fin = mots[j]!.index + mots[j]![0].length;
    const suite = t.slice(fin);
    const article = suiteMots.length === 1 && /^(?:une?|one)$/.test(suiteMots[0]!);
    const apresChiffre = /\d ?$/.test(t.slice(0, debut)) || (/^cents?$/.test(suiteMots[0]!) && /(?:pour|per) ?-?$/.test(t.slice(0, debut))); // « pour cent », mais pas « pour trois ans »
    if (!(article && !uniteEn(suite)[0]) && !apresChiffre) ajouter(valeurMots(suiteMots), t.slice(debut, fin + 8), suite, debut);
    i = j;
  }
  for (const m of t.matchAll(RELATIFS)) out.push({ valeur: null, unite: null, periode: null, extrait: m[0], debut: m.index, fin: m.index + m[0].length });
  return out;
}
