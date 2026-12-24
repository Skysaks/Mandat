// Le mandat : validation stricte d'un dossier nego/1, calcul d'utilité, contrôle de conformité.
import type {
  Condition, Conditions, Contrepartie, Dossier, Enjeu, Limite, Manquement, Politique, Position, Termes, Valeur,
} from './types.ts';

export class ErreurMandat extends Error {
  override name = 'ErreurMandat';
}

export interface Candidat { readonly termes: Termes; readonly utilite: number }

/** Mandat compilé et gelé. Contient la réserve : ne jamais le transmettre à un modèle. */
export interface Mandat {
  readonly partie: string;
  readonly devise: string;
  readonly enjeux: readonly Enjeu[];
  readonly position: Position;
  /** Position supposée de l'autre, si politique.estimation. Sert à choisir entre deux accords autorisés, jamais à juger. */
  readonly estimee: Position | null;
  readonly contreparties: readonly Contrepartie[];
  readonly politique: Politique;
  /** Tous les accords autorisés de la grille, du meilleur au moins bon pour la partie. */
  readonly candidats: readonly Candidat[];
  /** Enjeux dont la grille a été élargie pour rester calculable, avec le pas retenu. */
  readonly pasElargis: Readonly<Record<string, number>>;
}

export const POLITIQUE_PAR_DEFAUT: Politique = {
  tours_max: 8, ouverture: null, concession_min: 2, reciprocite: 0.25, effort_final: 0.55, estimation: false, variantes: 3, marge_escalade: 5, pas: {}, validation_humaine: [],
};

/** Tolérance d'arrondi sur l'utilité seule. Les limites, elles, se comparent exactement. */
export const EPSILON = 1e-9;
const COMBINAISONS_MAX = 200_000;
const COMPILES = new WeakSet<object>();
const INTERDITS = new Set(['__proto__', 'constructor', 'prototype']);

const exiger: (c: unknown, m: string) => asserts c = (c, m) => { if (!c) throw new ErreurMandat(m); };
const nombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const possede = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

export function geler<T>(o: T): T {
  if (o !== null && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) geler(v);
  }
  return o;
}

/**
 * Lit une offre venue de l'extérieur une seule fois et en fait une copie inerte : un accesseur
 * ou un proxy ne peut pas donner une valeur au contrôle et une autre à l'exécution.
 * Renvoie null si ce n'est pas un objet plat de nombres finis et de chaînes.
 */
export function lireTermes(brut: unknown): Termes | null {
  try {
    if (brut === null || typeof brut !== 'object' || Array.isArray(brut)) return null;
    const copie: Record<string, Valeur> = Object.create(null);
    const cles = Reflect.ownKeys(brut);
    if (cles.length > 64) return null;
    for (const k of cles) {
      if (typeof k !== 'string' || INTERDITS.has(k)) return null;
      const v = (brut as Record<string, unknown>)[k];
      if (!nombre(v) && !(typeof v === 'string' && v.length <= 200)) return null;
      copie[k] = v;
    }
    return Object.freeze(copie);
  } catch {
    return null;
  }
}

/* ---------- Utilité ---------- */

/** Utilité d'une valeur sur un enjeu : interpolation linéaire entre les points, plate au-delà. null si inconnue. */
export const utiliteEnjeu = (m: Mandat, e: Enjeu, v: Valeur): number | null => lireUtilite(m.position, e, v);

function lireUtilite(position: Position, e: Enjeu, v: Valeur): number | null {
  const points = position.utilites[e.id]!;
  if (e.type === 'choix') return points.find(([x]) => x === v)?.[1] ?? null;
  if (!nombre(v)) return null;
  const p = points as [number, number][];
  if (v <= p[0]![0]) return p[0]![1];
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1]!, [x1, y1] = p[i]!;
    if (v <= x1) return y0 + ((v - x0) / (x1 - x0)) * (y1 - y0);
  }
  return p[p.length - 1]![1];
}

/** Utilité globale de 0 à 100, ou null si un terme manque ou n'est pas évaluable. */
export function utilite(m: Mandat, t: Termes): number | null {
  let somme = 0;
  for (const e of m.enjeux) {
    if (!possede(t, e.id)) return null;
    const u = utiliteEnjeu(m, e, t[e.id]!);
    if (u === null) return null;
    somme += m.position.poids[e.id]! * u;
  }
  return somme;
}

/** Satisfaction supposée de l'autre, de 0 à 100. Une option qu'il n'autorise pas vaut zéro. */
export const utiliteEstimee = (m: Mandat, t: Termes): number =>
  m.enjeux.reduce((s, e) => s + m.estimee!.poids[e.id]! * (lireUtilite(m.estimee!, e, t[e.id]!) ?? 0), 0);

/* ---------- Conformité ---------- */

const satisfait = (v: Valeur | undefined, c: Condition): boolean => {
  if (v === undefined) return false;
  if (typeof c !== 'object') return v === c;
  return nombre(v) && (c.min == null || v >= c.min) && (c.max == null || v <= c.max);
};

export const correspond = (t: Termes, c: Conditions): boolean =>
  Object.keys(c).every((k) => satisfait(possede(t, k) ? t[k] : undefined, c[k]!));

const dansDomaine = (e: Enjeu, v: Valeur): boolean => {
  if (e.type === 'choix' || e.domaine.length > 2) return e.domaine.includes(v);
  return (v as number) >= (e.domaine[0] as number) && (v as number) <= (e.domaine[1] as number);
};

/** Liste tout ce qui empêche ces termes d'être un accord autorisé. Liste vide = conforme. */
export function manquements(m: Mandat, t: Termes | null): Manquement[] {
  if (t === null) return [{ code: 'ILLISIBLE', enjeu: null, detail: 'offre illisible' }];
  const out: Manquement[] = [];
  const connus = new Set(m.enjeux.map((e) => e.id));
  for (const k of Object.keys(t)) if (!connus.has(k)) out.push({ code: 'ENJEU_INCONNU', enjeu: k, detail: `« ${k} » n'est pas au mandat` });

  for (const e of m.enjeux) {
    const ajouter = (code: Manquement['code'], detail: string) => out.push({ code, enjeu: e.id, detail: `${e.libelle} : ${detail}` });
    if (!possede(t, e.id)) { ajouter('TERME_MANQUANT', 'non précisé'); continue; }
    const v = t[e.id]!;
    if ((e.type === 'nombre') !== nombre(v)) { ajouter('TYPE_INVALIDE', 'type inattendu'); continue; }
    if (!dansDomaine(e, v)) { ajouter('HORS_DOMAINE', `${v} hors du domaine`); continue; }
    if (utiliteEnjeu(m, e, v) === null) { ajouter('OPTION_NON_AUTORISEE', `« ${v} » n'a pas été autorisé`); continue; }
    const l = m.position.limites[e.id];
    if (l && l.min !== null && (v as number) < l.min) ajouter('LIMITE', `${v} sous le minimum ${l.min}`);
    if (l && l.max !== null && (v as number) > l.max) ajouter('LIMITE', `${v} au-dessus du maximum ${l.max}`);
  }

  m.contreparties.forEach((c, i) => {
    if (correspond(t, c.si) && !correspond(t, c.alors)) {
      out.push({ code: 'CONTREPARTIE', enjeu: null, detail: `contrepartie n° ${i + 1} non respectée` });
    }
  });

  const u = utilite(m, t);
  if (u !== null && u < m.position.reserve - EPSILON) {
    out.push({ code: 'RESERVE', enjeu: null, detail: `utilité ${u.toFixed(2)} sous la réserve ${m.position.reserve}` });
  }
  return out;
}

/* ---------- Compilation ---------- */

function validerConditions(c: Conditions, enjeux: Enjeu[], ou: string): void {
  exiger(c && typeof c === 'object', `${ou} : conditions absentes`);
  exiger(Object.keys(c).length > 0, `${ou} : conditions vides`);
  for (const [k, v] of Object.entries(c)) {
    const e = enjeux.find((x) => x.id === k);
    exiger(e, `${ou} : enjeu inconnu « ${k} »`);
    if (v !== null && typeof v === 'object') {
      exiger(e.type === 'nombre', `${ou} : plage sur un enjeu à choix « ${k} »`);
      exiger(Object.keys(v).every((x) => x === 'min' || x === 'max'), `${ou} : seules « min » et « max » sont admises`);
      exiger(v.min != null || v.max != null, `${ou} : plage sans borne`);
      for (const b of [v.min, v.max]) exiger(b == null || nombre(b), `${ou} : borne invalide`);
    } else if (e.type === 'nombre') exiger(nombre(v), `${ou} : nombre attendu pour « ${k} »`);
    else exiger(e.domaine.includes(v as Valeur), `${ou} : option inconnue « ${String(v)} »`);
  }
}

/** Valeurs explorées pour un enjeu, déjà réduites aux limites. seuils : bornes écrites dans les règles, à ne pas manquer. */
function grille(e: Enjeu, p: Position, pas: number, seuils: number[]): Valeur[] {
  if (e.type === 'choix') return e.domaine.filter((v) => p.utilites[e.id]!.some(([x]) => x === v));
  const l: Limite = p.limites[e.id] ?? { min: null, max: null };
  const garde = (v: number) => (l.min === null || v >= l.min) && (l.max === null || v <= l.max);
  if (e.domaine.length > 2) return (e.domaine as number[]).filter(garde);
  const [a, b] = e.domaine as [number, number];
  const vals = new Set<number>([Math.max(a, l.min ?? a), Math.min(b, l.max ?? b), ...seuils]);
  for (let i = 0; a + i * pas <= b; i++) vals.add(Number((a + i * pas).toPrecision(12)));
  return [...vals].filter((v) => garde(v) && v >= a && v <= b).sort((x, y) => x - y);
}

/** Bornes citées par les contreparties et les validations : un accord valable peut n'exister que là. */
function seuilsDe(id: string, regles: Conditions[]): number[] {
  return regles.flatMap((c) => {
    const v = possede(c, id) ? c[id] : undefined;
    return typeof v === 'number' ? [v] : v && typeof v === 'object' ? [v.min, v.max].filter(nombre) : [];
  });
}

/** Contrôle une position (la mienne, ou celle supposée de l'autre) et trie ses points d'utilité. */
function validerPosition(position: Position, enjeux: Enjeu[]): void {
  exiger(position && position.poids && position.utilites, 'position incomplète');
  position.limites ??= {};
  for (const e of enjeux) {
    const w = position.poids[e.id];
    exiger(nombre(w) && w >= 0, `poids invalide pour « ${e.id} »`);
    const pts = position.utilites[e.id];
    exiger(Array.isArray(pts) && pts.length > 0, `utilités absentes pour « ${e.id} »`);
    for (const p of pts) {
      exiger(Array.isArray(p) && p.length === 2 && nombre(p[1]) && p[1] >= 0 && p[1] <= 100, `utilité hors de 0 à 100 pour « ${e.id} »`);
      exiger(e.type === 'nombre' ? nombre(p[0]) : (e.domaine as Valeur[]).includes(p[0] as Valeur), `point d'utilité invalide pour « ${e.id} »`);
    }
    if (e.type === 'nombre') (pts as [number, number][]).sort((a, b) => a[0] - b[0]);
    exiger(new Set(pts.map((p) => p[0])).size === pts.length, `point d'utilité en double pour « ${e.id} »`);
    const l = position.limites[e.id];
    if (l) {
      for (const b of [l.min, l.max]) exiger(b === null || nombre(b), `limite invalide pour « ${e.id} »`);
      exiger(e.type === 'nombre' || (l.min === null && l.max === null), `une limite min / max n'a pas de sens sur le choix « ${e.id} »`);
      exiger(l.min === null || l.max === null || l.min <= l.max, `limites inversées pour « ${e.id} »`);
    }
  }
  const ids = new Set(enjeux.map((e) => e.id));
  for (const [nom, o] of Object.entries({ poids: position.poids, utilites: position.utilites, limites: position.limites })) {
    for (const k of Object.keys(o)) exiger(ids.has(k), `${nom} : enjeu inconnu « ${k} »`);
  }
  const somme = Object.values(position.poids).reduce((a, b) => a + b, 0);
  exiger(Math.abs(somme - 1) < 1e-6, `la somme des poids vaut ${somme}, attendu 1`);
  exiger(nombre(position.reserve) && position.reserve >= 0 && position.reserve <= 100, 'réserve hors de 0 à 100');
}

/** Valide le dossier, en prend une copie privée et la gèle. Lève ErreurMandat au moindre doute. */
export function compilerMandat(dossierBrut: Dossier, partie: string, politiqueBrute: Partial<Politique> = {}): Mandat {
  const d = structuredClone(dossierBrut);
  const politique: Politique = { ...POLITIQUE_PAR_DEFAUT, ...structuredClone(politiqueBrute) };

  exiger(d.schema === 'nego/1', 'schéma attendu : nego/1');
  exiger(Array.isArray(d.parties) && d.parties.some((p) => p.id === partie), `partie inconnue « ${partie} »`);
  exiger(Array.isArray(d.enjeux) && d.enjeux.length > 0, 'aucun enjeu');
  exiger(possede(d.positions, partie), `aucune position pour « ${partie} »`);
  const position = d.positions[partie]!;

  const vus = new Set<string>();
  for (const e of d.enjeux) {
    exiger(typeof e.id === 'string' && e.id && !INTERDITS.has(e.id) && !vus.has(e.id), `identifiant d'enjeu invalide « ${e.id} »`);
    vus.add(e.id);
    exiger(e.type === 'nombre' || e.type === 'choix', `type inconnu pour « ${e.id} »`);
    exiger(Array.isArray(e.domaine) && e.domaine.length >= (e.type === 'nombre' ? 2 : 1), `domaine trop court pour « ${e.id} »`);
    if (e.type === 'nombre') {
      exiger(e.domaine.every(nombre), `domaine non numérique pour « ${e.id} »`);
      exiger((e.domaine as number[]).every((v, i, t) => i === 0 || t[i - 1]! < v), `domaine non croissant pour « ${e.id} »`);
    } else exiger(e.domaine.every((v) => typeof v === 'string') && new Set(e.domaine).size === e.domaine.length, `options invalides pour « ${e.id} »`);
  }
  validerPosition(position, d.enjeux);
  const autres = d.parties.filter((p) => p.id !== partie && possede(d.positions, p.id));
  exiger(typeof politique.estimation === 'boolean', 'estimation : vrai ou faux');
  exiger(!politique.estimation || autres.length === 1, "estimation demandée, mais le dossier ne contient pas la position d'une seule autre partie");
  const estimee = politique.estimation ? d.positions[autres[0]!.id]! : null;
  if (estimee) validerPosition(estimee, d.enjeux);

  d.contreparties ??= [];
  d.contreparties.forEach((c, i) => {
    validerConditions(c.si, d.enjeux, `contrepartie n° ${i + 1}, « si »`);
    validerConditions(c.alors, d.enjeux, `contrepartie n° ${i + 1}, « alors »`);
  });
  politique.validation_humaine.forEach((c, i) => validerConditions(c, d.enjeux, `validation humaine n° ${i + 1}`));
  exiger(Number.isInteger(politique.tours_max) && politique.tours_max >= 1 && politique.tours_max <= 100, 'tours_max : entier de 1 à 100');
  exiger(nombre(politique.concession_min) && politique.concession_min > 0, 'concession_min doit être positif');
  exiger(nombre(politique.reciprocite) && politique.reciprocite >= 0, 'reciprocite doit être positive ou nulle');
  exiger(nombre(politique.effort_final) && politique.effort_final >= 0 && politique.effort_final <= 1, 'effort_final : de 0 à 1');
  exiger(Number.isInteger(politique.variantes) && politique.variantes >= 1 && politique.variantes <= 3, 'variantes : entier de 1 à 3');
  exiger(nombre(politique.marge_escalade) && politique.marge_escalade >= 0, 'marge_escalade doit être positive ou nulle');
  exiger(politique.ouverture === null || nombre(politique.ouverture), 'ouverture invalide');

  const pasElargis: Record<string, number> = {};
  const base = {
    partie, devise: d.devise, enjeux: d.enjeux, position, estimee, contreparties: d.contreparties, politique, candidats: [] as Candidat[], pasElargis,
  };
  const regles = [...d.contreparties.flatMap((c) => [c.si, c.alors]), ...politique.validation_humaine];
  const pas: Record<string, number> = {};
  for (const e of d.enjeux) {
    if (e.type === 'choix' || e.domaine.length > 2) continue;
    const [a, b] = e.domaine as [number, number], h = politique.pas[e.id] ?? (b - a) / 20;
    exiger(nombre(h) && h > 0 && (b - a) / h <= 100_000, `pas invalide pour « ${e.id} »`);
    pas[e.id] = h;
  }
  const calculer = () => d.enjeux.map((e) => grille(e, position, pas[e.id] ?? 1, seuilsDe(e.id, regles)));
  let grilles = calculer();
  const total = () => grilles.reduce((n, g) => n * g.length, 1);
  // Trop de combinaisons : on double le pas de l'enjeu le plus finement découpé, jusqu'à tenir. Seules les
  // propositions du noyau deviennent plus espacées ; une offre reçue est toujours jugée à sa valeur exacte.
  while (total() > COMBINAISONS_MAX) {
    const i = grilles.reduce((x, g, k) => (pas[d.enjeux[k]!.id] !== undefined && g.length > 4 && (x < 0 || g.length > grilles[x]!.length) ? k : x), -1);
    exiger(i >= 0, `${total()} combinaisons de valeurs imposées (maximum ${COMBINAISONS_MAX}) : réduire les listes`);
    const id = d.enjeux[i]!.id;
    pas[id] = pasElargis[id] = pas[id]! * 2;
    grilles = calculer();
  }

  const courant: Record<string, Valeur> = Object.create(null);
  const parcourir = (i: number): void => {
    if (i === d.enjeux.length) {
      const termes = lireTermes(courant)!;
      if (manquements(base, termes).length === 0) base.candidats.push({ termes, utilite: utilite(base, termes)! });
      return;
    }
    for (const v of grilles[i]!) { courant[d.enjeux[i]!.id] = v; parcourir(i + 1); }
  };
  parcourir(0);
  base.candidats.sort((a, b) => b.utilite - a.utilite);
  COMPILES.add(base);
  return geler(base);
}

/** Vrai seulement pour un objet produit par compilerMandat : un mandat forgé à la main est refusé. */
export const estCompile = (m: unknown): m is Mandat => typeof m === 'object' && m !== null && COMPILES.has(m);
