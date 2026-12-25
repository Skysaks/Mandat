/**
 * Interface en anglais. Identique dans PARETO, MANDAT, DÉBRIEF et RECETTE.
 * Le français reste la langue des sources : ce module traduit ce qui s'affiche, à partir de src/langues/en.json. Une clé peut contenir
 * des trous ({}) remplis par du texte ou des nombres ; `{1}` les replace, `{1|case|cases}` accorde un mot au premier trou.
 * Ce qu'écrit ou importe une personne n'est jamais traduit : ces passages portent `lang` ou `translate="no"`.
 */
export type Langue = "fr" | "en";
const CLE = "langue/1", racine = document.documentElement;
const ATTRIBUTS = ["aria-label", "aria-description", "aria-valuetext", "label", "placeholder", "title", "alt", "data-t"];
const HORS = "[translate=no], script, style, textarea, [contenteditable]";

const net = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ").replace(/’/g, "'").trim();
const MOIS: Record<string, string> = { janvier: "January", "février": "February", mars: "March", avril: "April", mai: "May", juin: "June", juillet: "July", "août": "August", septembre: "September", octobre: "October", novembre: "November", "décembre": "December", "janv.": "Jan", "févr.": "Feb", "avr.": "Apr", "juil.": "Jul", "sept.": "Sep", "oct.": "Oct", "nov.": "Nov", "déc.": "Dec" };
/** « 12 480,5 € » devient « €12,480.5 », « 54 % » devient « 54% », « 25 décembre » devient « 25 December ». */
export function nombres(s: string): string {
  return s.replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, "$1\u0002").replace(/(\d),(?=\d)/g, "$1.").replaceAll("\u0002", ",")
    .replace(/(\d)[\s\u00a0\u202f]+%/g, "$1%").replace(/(−|-)?(\d[\d,.]*)[\s\u00a0\u202f]+(k|M)?€/g, "$1€$2$3")
    .replace(/(\d{1,2})(?:er)?[\s\u00a0]+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|janv\.|févr\.|avr\.|juil\.|sept\.|oct\.|nov\.|déc\.)/g, (_, j: string, m: string) => `${j} ${MOIS[m]}`)
    .replace(/«[\s\u00a0\u202f]*/g, "“").replace(/[\s\u00a0\u202f]*»/g, "”").replace(/[\s\u00a0\u202f]+([:;?!])/g, "$1");
}

let actuelle: Langue = "fr";
interface Motif { re: RegExp; en: string; temoin: string; poids: number }
let exact = new Map<string, string>(), souple = new Map<string, string>(), motifs: Motif[] = [];
const memoire = new Map<string, string | null>();
const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function charger(dico: Record<string, string>): void {
  exact = new Map(); souple = new Map(); motifs = []; memoire.clear();
  const ajouter = (fr: string, en: string): void => {
    if (!fr.includes("{}")) { if (!exact.has(fr)) { exact.set(fr, en); souple.set(fr.toLowerCase(), en); } return; }
    const morceaux = fr.split("{}");
    motifs.push({ re: new RegExp(`^${morceaux.map(echapper).reduce((a, b, i) => `${a}${i === 1 && (/\{1\||€\{|^\{1\} [\w ]+$/.test(en) || /^\{\} (?:(?:sur|à) \{\}|%|points?)/.test(fr)) ? "([−+-]?\\d[\\d .,]*)" : "(.*?)"}${b}`)}$`, "su"), en, temoin: morceaux.reduce((a, b) => (b.length > a.length ? b : a)), poids: morceaux.join("").length - morceaux.length + (morceaux[0] ? 6 : 0) });
  };
  for (const [cle, valeur] of Object.entries(dico)) {
    if (!valeur) { if (!cle.includes("{")) exact.set(cle, cle); continue; }
    const fr = cle.replace(/\{[a-z]+\}/g, "{}"), en = valeur.replace(/\{[a-z]+\}/g, "{}"); // {termes} est un trou comme un autre
    if (!fr.includes("{}")) { exact.set(fr, en); souple.set(fr.toLowerCase(), en); continue; }
    ajouter(fr, en);
  }
  // Une clé de plusieurs phrases vaut aussi phrase par phrase, quand l'anglais en compte autant.
  const phrases = (t: string) => t.split(/(?<=[.!?…»”])\s+/u), trous = (t: string) => t.split("{}").length;
  for (const [cle, valeur] of Object.entries(dico)) {
    if (!valeur) continue;
    const fr = cle.replace(/\{[a-z]+\}/g, "{}"), en = valeur.replace(/\{[a-z]+\}/g, "{}");
    const a = phrases(fr), b = phrases(en);
    if (/\{/.test(fr)) {
      if (a.length > 1 && a.length === b.length && !/\{\w/.test(fr + en) && a.every((p, i) => trous(p) === trous(b[i]!))) a.forEach((p, i) => { if (p.replaceAll("{}", "").length > 8 && !(p in dico)) ajouter(p, b[i]!); });
      continue;
    }
    if (a.length > 1 && a.length === b.length) a.forEach((p, i) => { if (!exact.has(p)) { exact.set(p, b[i]!); souple.set(p.toLowerCase(), b[i]!); } });
  }
  // Le motif le plus précis d'abord : celui qui a le plus de texte fixe.
  motifs.sort((a, b) => b.poids - a.poids);
}
function remplir(en: string, trous: string[], fond: number): string {
  let n = 0;
  const val = (i: number) => { const v = trous[i] ?? "", t = v.trim(); return t ? v.replace(t, () => chercher(t, fond + 1) ?? nombres(t)) : v; };
  return en.replace(/\{(\d*)(?:\|([^|}]*)\|([^}]*))?\}/g, (_, i: string, un?: string, plusieurs?: string) => {
    const k = i ? Number(i) - 1 : n++;
    return un === undefined ? val(k) : /^[−-]?(?:0|1)(?:[.,]\d+)?$/.test((trous[k] ?? "").trim()) && !/^0$/.test((trous[k] ?? "").trim()) ? un : plusieurs!;
  });
}
function chercher(s: string, fond = 0): string | null {
  const cle = net(s);
  if (!cle || !/\p{L}/u.test(cle)) return null;
  const deja = memoire.get(cle);
  if (deja !== undefined) return deja;
  const rendre = (v: string | null) => { if (v === null && fond) return null; if (memoire.size > 8000) memoire.clear(); memoire.set(cle, v); return v; };
  const e = exact.get(cle);
  if (e !== undefined) return rendre(e);
  const bas = souple.get(cle.toLowerCase());
  if (bas !== undefined) { const c = cle.charAt(0); return rendre((c === c.toLowerCase() ? bas.charAt(0).toLowerCase() : bas.charAt(0).toUpperCase()) + bas.slice(1)); }
  // La même phrase, avec ou sans son point final.
  const autre = cle.endsWith(".") ? cle.slice(0, -1) : `${cle}.`, point = exact.get(autre);
  if (point !== undefined) return rendre(cle.endsWith(".") ? `${point}.` : point.replace(/\.$/, ""));
  if (fond > 7) return null;
  const cite = /^«\s*([^«»]*?)\s*»$/u.exec(cle);
  if (cite) { const dedans = chercher(cite[1]!, fond + 1); return rendre(dedans === null ? null : `“${dedans}”`); }
  // Plusieurs phrases : phrase par phrase, si chacune se traduit seule.
  const l = cle.split(/(?<=[.!?…»])\s+(?=\p{Lu}|\d|«)/u);
  if (l.length > 1) { const t = l.map((x) => chercher(x, fond + 1)); if (t.every((x) => x !== null && !FRANCAIS.test(x))) return rendre(t.join(" ")); }
  // Une liste dont chaque élément est connu. « cas limite (4) » : le nombre entre parenthèses reste.
  const avecNombre = (x: string) => { const m = /^(.+?)( \(\d+\))$/u.exec(x), v = m && (exact.get(m[1]!) ?? souple.get(m[1]!.toLowerCase())); return v ? v + m[2]! : null; };
  const elements = cle.replace(/\.$/, "").split(/,\s+/);
  if (elements.length > 1) { const t = elements.map((x) => (/\p{L}/u.test(x) ? avecNombre(x) ?? exact.get(x) ?? souple.get(x.toLowerCase()) ?? (/^\p{L}+ [\p{Lu}\d]+$/u.test(x) ? chercher(x, fond + 1) : null) : nombres(x))); if (t.every((x) => x !== null)) return rendre(t.map((x, i) => (/^\p{Lu}/u.test(elements[i]!) ? x!.charAt(0).toUpperCase() : x!.charAt(0).toLowerCase()) + x!.slice(1)).join(", ") + (cle.endsWith(".") ? "." : "")); }
  for (const m of motifs) {
    if (!cle.includes(m.temoin.trim())) continue;
    const r = m.re.exec(cle), sans = !r && cle.endsWith(".") ? m.re.exec(cle.slice(0, -1)) : null;
    if (r ?? sans) return rendre(remplir(m.en, (r ?? sans)!.slice(1), fond) + (sans ? "." : ""));
  }
  // Plusieurs phrases, ou une liste : chaque morceau à son tour.
  for (const coupe of [/(?<=[.!?…»])\s+/u, /\s*[,;]\s+(?:et\s+|ou\s+)?/u, /\s+[·|]\s+/u, /\s+[→×=]\s+/u, /\s+(?:et|ou)\s+/u, /\s*:\s+/u, /\s*\(|\)\s*/u]) {
    const l = cle.split(coupe);
    if (l.length < 2) continue;
    const t = l.map((x) => chercher(x, fond + 1));
    const lies = cle.match(new RegExp(coupe.source, "gu"))!;
    if ((t.some((x) => x !== null) || lies.some((x) => /\b(?:et|ou)\b/.test(x))) && l.every((x, i) => t[i] !== null || !FRANCAIS.test(x))) { let i = 0; return rendre(l.map((x, k) => (t[k] ?? nombres(x)) + (k < l.length - 1 ? lies[i++]!.replace(/\bet\b/, "and").replace(/\bou\b/, "or").replace(/\s+:/, ":") : "")).join("")); }
  }
  // « prix annuel 82 000 € », « support prioritaire » : deux morceaux connus côte à côte.
  if (cle.length < 90 && fond < 8) for (let i = cle.lastIndexOf(" "); i > 0; i = cle.lastIndexOf(" ", i - 1)) {
    const g = cle.slice(0, i), d = cle.slice(i + 1), eg = exact.get(g) ?? souple.get(g.toLowerCase());
    if (eg === undefined) continue;
    const ed = /\p{L}/u.test(d) ? chercher(d, Math.max(fond + 1, 5)) : nombres(d);
    if (ed !== null) return rendre(`${g.charAt(0) === g.charAt(0).toLowerCase() ? eg.charAt(0).toLowerCase() + eg.slice(1) : eg.charAt(0).toUpperCase() + eg.slice(1)} ${ed}`);
  }
  return rendre(null);
}
/** Mots qui trahissent une phrase française : sert à ne pas traduire à moitié. */
export const FRANCAIS = /(?:^|[^\p{L}])(?:le|la|les|des|du|une|un|est|sont|pour|avec|sans|dans|sur|votre|vos|vous|ce|cette|qui|que|pas|par|au|aux|ou|son|sa|ses|et|en)(?![\p{L}])|(?<!\p{L})[lLdDnNsScCjJ]['’]\p{L}/u;

export function traduire(s: string): string {
  const t = s.trim();
  if (!t || actuelle === "fr") return s;
  const en = chercher(t) ?? (FRANCAIS.test(t) ? t : nombres(t));
  return (/^[:;?!]/.test(en) ? s.trimStart() : s).replace(t, () => en).replace(/“\s+$/, "“").replace(/^\s+”/, "”"); // pas d'espace avant une ponctuation anglaise
}

/** Texte à plusieurs lignes, comme un message : ligne par ligne. */
export const traduireLignes = (s: string): string => s.split("\n").map(traduire).join("\n");

/* ---------- Ce qui s'affiche ---------- */

let garde: MutationObserver | null = null;
export const langue = (): Langue => actuelle;
/** Texte d'origine de chaque nœud traduit, pour revenir au français sans recharger la page. */
const origine = new WeakMap<Node, { fr: string; en: string }>(), attributs = new WeakMap<Element, Record<string, { fr: string; en: string }>>();
const exclu = (e: Element | null) => !e || !!e.closest(HORS) || (e.closest("[lang]") !== racine && e.closest("[lang]") !== null);

function unTexte(n: Node): void {
  const v = n.nodeValue ?? "", o = origine.get(n);
  if (!/[\p{L}\d«»]/u.test(v) || o?.en === v || exclu(n.parentElement)) return;
  const en = traduire(v);
  origine.set(n, { fr: v, en });
  if (en !== v) n.nodeValue = en;
}
function unAttribut(e: Element, a: string): void {
  const v = e.getAttribute(a);
  if (!v || attributs.get(e)?.[a]?.en === v || (e.closest("[lang]") !== racine && e.closest("[lang]")) || e.closest("[translate=no]")) return;
  const en = traduire(v), m = attributs.get(e) ?? {};
  m[a] = { fr: v, en };
  attributs.set(e, m);
  if (en !== v) e.setAttribute(a, en);
}
function parcourir(r: Node): void {
  if (r.nodeType === 3) return unTexte(r);
  if (r.nodeType !== 1) return;
  const w = document.createTreeWalker(r, 5);
  for (let n: Node | null = r; n; n = w.nextNode()) if (n.nodeType === 3) unTexte(n); else for (const a of ATTRIBUTS) if ((n as Element).hasAttribute(a)) unAttribut(n as Element, a);
}
function revenir(r: Node): void {
  const w = document.createTreeWalker(r, 5);
  for (let n: Node | null = r; n; n = w.nextNode()) {
    if (n.nodeType === 3) { const o = origine.get(n); if (o && o.en === n.nodeValue) n.nodeValue = o.fr; origine.delete(n); }
    else { for (const [a, o] of Object.entries(attributs.get(n as Element) ?? {})) if ((n as Element).getAttribute(a) === o.en) (n as Element).setAttribute(a, o.fr); attributs.delete(n as Element); }
  }
}
export function parler(l: Langue): void {
  if (l === actuelle) return;
  actuelle = l;
  racine.lang = l;
  if (l === "en") {
    parcourir(racine);
    garde = new MutationObserver((lot) => { for (const m of lot) if (m.type === "childList") m.addedNodes.forEach(parcourir); else if (m.type === "characterData") unTexte(m.target); else unAttribut(m.target as Element, m.attributeName!); });
    garde.observe(racine, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRIBUTS });
  } else { garde?.disconnect(); garde = null; revenir(racine); }
  preparerBoutons();
  dispatchEvent(new Event("langue"));
  dispatchEvent(new Event("resize")); // les dessins mesurés à l'écran se refont
}
/** À rappeler quand une fenêtre créée plus tard contient un bouton de langue. */
export const preparerBoutons = (): void => document.querySelectorAll<HTMLElement>("[data-langue]").forEach(preparer);
/** Le bouton nomme l'autre langue, dans cette langue : on le comprend sans lire celle de la page. */
function preparer(b: HTMLElement): void {
  const l = actuelle === "fr" ? "en" : "fr", long = l === "en" ? "English version" : "Version française";
  b.lang = l;
  if (b.dataset["langue"] === "long") { b.textContent = long; return; }
  b.textContent = l.toUpperCase();
  b.setAttribute("aria-label", `${l.toUpperCase()}, ${long}`);
}

/** Document à enregistrer ou à imprimer : traduit comme la page, sauf s'il déclare déjà sa langue ou `translate="no"`. */
export function traduireDocument(html: string): string {
  if (actuelle === "fr") return html;
  const d = new DOMParser().parseFromString(html, "text/html");
  if (d.documentElement.lang === "en" || d.documentElement.translate === false) return html;
  const w = d.createTreeWalker(d.documentElement, 5);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const e = n.nodeType === 3 ? n.parentElement! : (n as Element), l = e.closest("[lang]");
    if (e.closest(HORS) || (l && l !== d.documentElement)) continue;
    if (n.nodeType === 3) n.nodeValue = traduire(n.nodeValue ?? ""); else for (const a of ATTRIBUTS) if (e.hasAttribute(a)) e.setAttribute(a, traduire(e.getAttribute(a)!));
  }
  d.documentElement.lang = "en";
  return `<!doctype html>\n${d.documentElement.outerHTML}\n`;
}
/** Tableau CSV : cellule par cellule, puis au format d'un tableur anglais (virgule entre les colonnes, point décimal). */
export function traduireTableau(csv: string): string {
  if (actuelle === "fr") return csv;
  const cellule = (brut: string) => {
    const cite = brut.startsWith('"'), v = cite ? brut.slice(1, -1).replaceAll('""', '"') : brut;
    const t = /^-?\d+,\d+$/.test(v) ? v.replace(",", ".") : v && !/^'/.test(v) ? traduire(v) : v;
    return /[,"\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  return csv.replace(/("(?:[^"]|"")*"|[^;"\r\n\ufeff]+)|;/g, (m) => (m === ";" ? "," : cellule(m)));
}
/** Nom de fichier : les mots de l'outil passent en anglais, pas le titre choisi par la personne. */
export const traduireNom = (nom: string): string => (actuelle === "fr" ? nom : nom.replace(/(-|^)(confidentiel(?:le)?|journal|rappel|preparation|comparatif|enjeux|dossier|compte-rendu|suivi|releve|grille|consigne|mandat|proces-verbal|cahier|resultats|cas)(?=[-.])/g, (_, t: string, m: string) => t + ({ journal: "log", rappel: "reminder", confidentiel: "confidential", confidentielle: "confidential", preparation: "preparation", comparatif: "comparison", enjeux: "issues", dossier: "file", "compte-rendu": "report", suivi: "progress", releve: "record", grille: "grid", consigne: "instructions", mandat: "mandate", "proces-verbal": "acceptance-report", cahier: "test-plan", resultats: "results", cas: "cases" } as Record<string, string>)[m]));
/** Nombre dans un champ de saisie, écrit puis relu selon la langue : « 12,5 » en français, « 12.5 » en anglais. */
export const ecrireChamp = (v: number): string => (Number.isFinite(v) ? (actuelle === "fr" ? String(v).replace(".", ",") : String(v)) : "");
export function lireChamp(s: string): number {
  const t = s.replace(/[\s\u00a0\u202f]/g, "");
  return t === "" ? NaN : Number(actuelle === "fr" ? t.replace(",", ".") : t.replace(/,(?=\d{3}(?!\d))/g, "").replace(",", "."));
}
/** Contenu prérempli par l'outil (modèles, exemples) : `textes` dit ce qui vient de lui, le reste appartient à la personne et ne change pas. */
export function changerContenu<T>(v: T, vers: Langue, textes: Iterable<string>, sauf: readonly string[] = []): T {
  const table = new Map<string, string>();
  for (const fr of textes) { const en = chercher(fr); if (en && en !== fr) { if (vers === "en") table.set(fr, en); else table.set(en, fr); } }
  const aller = (x: unknown): unknown => (typeof x === "string" ? table.get(x) ?? x : Array.isArray(x) ? x.map(aller) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, sauf.includes(k) ? y : aller(y)])) : x);
  return aller(v) as T;
}

/** Langue demandée dans l'adresse, sinon celle choisie avant, sinon celle du navigateur : français s'il le parle, anglais autrement. */
export function installerLangue(dico: Record<string, string>): void {
  charger(dico);
  let choix = new URLSearchParams(location.search).get("lang");
  try { choix ??= localStorage.getItem(CLE); } catch { /* stockage refusé */ }
  document.addEventListener("click", (e) => {
    if (!(e.target as Element).closest("[data-langue]")) return;
    parler(actuelle === "fr" ? "en" : "fr");
    try { localStorage.setItem(CLE, actuelle); } catch { /* vaut pour cette visite */ }
  });
  preparerBoutons();
  if (choix === "en" || (choix !== "fr" && !(navigator.languages ?? [navigator.language]).some((l) => /^fr\b/i.test(l)))) parler("en");
}
