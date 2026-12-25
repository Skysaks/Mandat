// Lit les termes d'un message reçu (e-mail, compte rendu), sans modèle. C'est une aide à la saisie : chaque terme
// est rendu avec le passage qui le justifie, et une personne confirme avant que le noyau ne décide.
import type { Enjeu, Valeur } from '../noyau/types.ts';
import { lireNombres, normaliser } from './nombres.ts';
import type { NombreLu, Unite } from './nombres.ts';

export interface TermeLu {
  enjeu: string;
  valeur: Valeur;
  /** Passage du message normalisé, pour vérifier d'un coup d'œil. */
  extrait: string;
  /** Vrai si l'unité ou le nom de l'enjeu a été reconnu à côté, sans autre candidat proche. */
  sur: boolean;
}

const UNITE: [RegExp, Unite][] = [[/€|\beur|\$|£/, 'euro'], [/%|pourcent|per ?cent/, 'pourcent'], [/semaine|week/, 'semaine'], [/mois|month/, 'mois'], [/jour|\bday/, 'jour'], [/heure|hour|^ ?h ?$/, 'heure'], [/\ban(?:s|nees?)?\b|year/, 'an']];
/** Unité principale et période d'un enjeu : « € / an » → euro par an. */
function uniteEnjeu(e: Enjeu): { unite: Unite | null; periode: Unite | null; mot: string } {
  const [tete = '', ...reste] = normaliser(e.unite).split(/\/| par | per /);
  const lire = (s: string) => UNITE.find(([rx]) => rx.test(s))?.[1] ?? null;
  return { unite: lire(tete), periode: lire(reste.join(' ')), mot: tete.trim().replace(/s$/, '') };
}

/** Combien d'unités de l'enjeu dans une unité lue. null : sans rapport. */
function conversion(de: Unite, vers: Unite): number | null {
  if (de === vers) return 1;
  const t: Partial<Record<`${Unite}>${Unite}`, number>> = { 'an>mois': 12, 'mois>an': 1 / 12, 'semaine>jour': 7, 'jour>semaine': 1 / 7, 'mois>jour': 30, 'jour>mois': 1 / 30 };
  return t[`${de}>${vers}`] ?? null;
}

const ECARTE = /(?:au lieu d\w*|plutot que|pas|jamais|contre|que vos|que les|votre offre (?:de|a)|vous (?:proposez|demandez)|actuellement|aujourd'hui|avant c'etait|instead of|rather than|not|never|against|than your|your offer (?:of|at)|you (?:propose|offer|ask(?:ed)? for)|currently|today|it was)\s*(?:de|a|les|vos|la|le|of|at|to|the|your)?\s*$/;
const racines = (s: string) => normaliser(s).split(/[^a-z0-9]+/).filter((m) => m.length > 3).map((m) => m.replace(/(?:es|s|x|e)$/, ''));

interface Piste { score: number; valeur: number; extrait: string; n: NombreLu; proche: boolean }

function noter(e: Enjeu, n: NombreLu, t: string): Piste | null {
  if (n.valeur === null) return null;
  const u = uniteEnjeu(e);
  let score = 0, valeur = n.valeur, proche = false;
  if (n.unite && u.unite) {
    const k = conversion(n.unite, u.unite);
    if (k === null) return null;
    valeur *= k;
    score += k === 1 ? 3 : 2;
    if (n.periode && u.periode && n.periode !== u.periode) {
      const p = conversion(u.periode, n.periode); // 1 000 € par mois, enjeu en € / an : × 12
      if (p === null) return null;
      valeur *= p;
    }
  } else if (n.unite && n.unite !== 'euro') return null; // « 24 mois » ne peut pas être un prix ni un nombre de postes
  else if (!n.unite && u.mot.length > 2 && new RegExp(`^ ?${u.mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(t.slice(n.fin))) score += 3;
  else if (!n.unite && u.unite === 'euro' && n.valeur >= 1000) score += 2; // « ce sera 82 000 »
  const avant = t.slice(Math.max(0, n.debut - 45), n.debut).split(/[.;!?\n]/).at(-1)!, apres = t.slice(n.fin, n.fin + 28).split(/[.;!?\n,]/)[0]!;
  const mots = racines(e.libelle);
  const place = Math.max(...mots.map((m) => avant.lastIndexOf(m)), -1);
  if (place >= 0) { score += 3 - Math.min(1.5, (avant.length - place) / 40); proche = true; } else if (mots.some((m) => apres.includes(m))) { score += 2; proche = true; }
  valeur = Number(valeur.toPrecision(8));
  const d = e.domaine as number[], a = d[0]!, b = d[d.length - 1]!, large = b - a;
  if (valeur >= a && valeur <= b) score += 1;
  else if (valeur < a - large || valeur > b + large) score -= 3;
  if (ECARTE.test(avant)) score -= 2.5;
  return { score, valeur, extrait: t.slice(Math.max(0, n.debut - 28), Math.min(t.length, n.fin + 14)).trim(), n, proche };
}

const NEGATION = /(?:pas|sans|jamais|ni|au lieu d\w*|plutot que|\bnot|\bno|without|never|nor|instead of|rather than)\s*(?:de|d'|la|le|l'|du|un|une|the|an?|any)?\s*(?:[a-z]+ )?$/;

export function lireMessage(enjeux: readonly Enjeu[], texte: string): TermeLu[] {
  const t = normaliser(texte.slice(0, 20_000));
  const nombres = lireNombres(texte.slice(0, 20_000));
  const lus: TermeLu[] = [];
  const pistes = enjeux.filter((e) => e.type === 'nombre').flatMap((e) => nombres.map((n) => ({ e, p: noter(e, n, t) })))
    .filter((x): x is { e: Enjeu; p: Piste } => x.p !== null && x.p.score >= 3)
    // À note égale, la dernière mention l'emporte : on conclut rarement sur le premier chiffre cité.
    .sort((x, y) => y.p.score - x.p.score || y.p.n.debut - x.p.n.debut);
  const pris = new Set<NombreLu>();
  for (const { e, p } of pistes) {
    if (pris.has(p.n) || lus.some((l) => l.enjeu === e.id)) continue;
    pris.add(p.n);
    const rival = pistes.some((x) => (x.e === e) !== (x.p.n === p.n) && x.p.valeur !== p.valeur && p.score - x.p.score < 1);
    lus.push({ enjeu: e.id, valeur: p.valeur, extrait: p.extrait, sur: !rival && (p.proche || p.score >= 4) });
  }
  for (const e of enjeux) {
    if (e.type !== 'choix') continue;
    const mots = racines(e.libelle);
    const vus = (e.domaine as string[]).flatMap((o) => {
      const cle = normaliser(o).trim();
      const l: { o: string; i: number; pres: boolean }[] = [];
      for (let i = t.indexOf(cle); i >= 0 && cle; i = t.indexOf(cle, i + 1)) {
        if (/[a-z0-9]/.test(t[i - 1] ?? '') || /[a-z0-9]/.test(t[i + cle.length] ?? '') || NEGATION.test(t.slice(Math.max(0, i - 24), i))) continue;
        const autour = t.slice(Math.max(0, i - 40), i + cle.length + 24);
        l.push({ o, i, pres: mots.some((m) => autour.includes(m)) });
      }
      return l;
    }).filter((v) => v.pres || v.o.length > 3).sort((a, b) => Number(b.pres) - Number(a.pres) || b.o.length - a.o.length || b.i - a.i);
    const v = vus[0];
    if (v) lus.push({ enjeu: e.id, valeur: v.o, extrait: t.slice(Math.max(0, v.i - 28), v.i + v.o.length + 14).trim(), sur: v.pres && new Set(vus.filter((x) => x.pres).map((x) => x.o)).size === 1 });
  }
  return enjeux.flatMap((e) => lus.filter((l) => l.enjeu === e.id));
}
