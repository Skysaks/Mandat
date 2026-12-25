// Relève les textes visibles des sources, et vérifie que chacun a sa traduction dans src/langues/en.json.
//   node scripts/textes.mjs            liste ce qui manque
//   node scripts/textes.mjs --check    échoue s'il manque quelque chose, ou si une traduction ne sert plus
// Une traduction vide ("") signale un texte qui n'est jamais affiché, ou qui reste volontairement en français.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, config } from './lib.mjs';

const TROU = '\u0001', ATTR = /\b(?:aria-label|aria-description|placeholder|title|alt|data-t)="([^"]*)"/g;
const entites = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&thinsp;': ' ' };
/** Même normalisation que src/…/langue.ts : espaces insécables et apostrophes courbes confondus. */
const net = (s) => s.replace(/&[a-z#0-9]+;/g, (e) => entites[e] ?? e).replace(/[\s\u00a0\u202f]+/g, ' ').replace(/’/g, "'").replaceAll(TROU, '{}').trim();
const humain = (s) => /\p{L}{2,}/u.test(s.replaceAll('{}', '')) && !/^ ?[a-z-]+="[^"]*"?$/.test(s) && !/^[a-z0-9_.:#/@-]+$/.test(s.replaceAll('{}', '')) && !/[{;]\s*[a-z-]+\s*:|^\W*(?:[.#][a-z][\w-]*[ ,>:]*)+$|=>|\bvar\(|^[MmLlHhVvCcAaZz0-9 .,-]+$|^(?:https?|data|mailto):|^--|\)\s*\{/.test(s);

function segments(brut) {
  const l = [];
  if (!/<[a-z!/]/i.test(brut) && !/["']?>/.test(brut)) return [brut];
  for (const m of brut.matchAll(ATTR)) l.push(m[1]);
  const corps = brut.replace(/<style[\s\S]*?(<\/style>|$)/g, '<br>').replace(/<script[\s\S]*?(<\/script>|$)/g, '<br>');
  l.push(...corps.replace(/^[^<>]*">/, '').split(/<[^>]*>|<[^>]*$|^[^<]*>/));
  return l;
}
/** Texte jamais montré, d'après ce qui l'entoure : sélecteurs, classes, clés, comparaisons, imports. */
function technique(avant, apres) {
  return /(?:from|import|case|typeof|in)\s*$|[!=]==?\s*$|[\w)\]!]\[\s*$/.test(avant) || /^\s*(?:[!=]==?|in\s)/.test(apres) || (/[{,(]\s*$/.test(avant) && /^\s*:/.test(apres))
    || /(?:querySelector(?:All)?|closest|matches|getElementById|createElement(?:NS)?|getItem|removeItem|removeAttribute|getAttribute|hasAttribute|classList\.\w+|matchMedia|toLocale\w+|Event|\.test|startsWith|endsWith|includes|split|indexOf|join|match|replace(?:All)?|\$\$?)(?:<[^>]*>)?\(\s*$/.test(avant)
    || /(?:addEventListener|setItem|setProperty|replace(?:All)?|toggle|join|localeCompare|padStart|padEnd)\([^()]*$/.test(avant)
    || (/setAttribute\([^()]*$/.test(avant) && !/setAttribute\(["'](?:aria-label|aria-description|title|placeholder)["'],\s*$/.test(avant))
    || /\bh\(\s*$|\bh\(\s*'[^']*',\s*$|\bbouton\((?:'[^']*'|`[^`]*`),\s*$/.test(avant);
}
/** Chaînes et gabarits d'un fichier TypeScript. Un trou de gabarit devient {} ; les chaînes qu'il contient sont relevées à part. */
function chaines(src) {
  const l = [];
  const echappe = (c) => ({ n: '\n', t: '\t', r: '', 0: '' })[c] ?? c;
  const lireEchap = (i) => { const u = /^\\u(?:\{([0-9a-f]+)\}|([0-9a-f]{4}))/i.exec(src.slice(i, i + 12)); return u ? [String.fromCodePoint(parseInt(u[1] ?? u[2], 16)), i + u[0].length] : [echappe(src[i + 1]), i + 2]; };
  function code(i, fin) {
    let acc = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return src.length; continue; }
      if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i) + 2; continue; }
      if (c === '/' && /(?:[(,=:[!&|?{};+\n]|=>|return)\s*$/.test(src.slice(Math.max(0, i - 12), i))) { let k = i + 1, cl = false; while (src[k] !== '\n' && (cl || src[k] !== '/')) { if (src[k] === '\\') k++; else if (src[k] === '[') cl = true; else if (src[k] === ']') cl = false; k++; } i = k + 1; continue; }
      if (c === '"' || c === "'") { const d = i; let t = ''; i++; while (src[i] !== c) { if (src[i] === '\\') { const [x, n] = lireEchap(i); t += x; i = n; } else t += src[i++]; } i++; l.push([t, d, i]); continue; }
      if (c === '`') { i = gabarit(i); continue; }
      if (fin) { if (c === '{') acc++; if (c === '}') { if (!acc) return i; acc--; } }
      i++;
    }
    return i;
  }
  function gabarit(d) {
    let i = d + 1, t = '';
    while (src[i] !== '`') {
      if (src[i] === '\\') { const [x, n] = lireEchap(i); t += x; i = n; }
      else if (src[i] === '$' && src[i + 1] === '{') { t += TROU; i = code(i + 2, true) + 1; }
      else t += src[i++];
    }
    l.push([t, d, i + 1]);
    return i + 1;
  }
  code(0, false);
  return l.filter(([, a, b]) => !technique(src.slice(Math.max(0, a - 160), a), src.slice(b, b + 20))).map(([t]) => t);
}
export function releve() {
  const vus = new Map(), noter = (s, ou) => { const k = net(s); if (k && k !== '{}' && humain(k) && !vus.has(k)) vus.set(k, ou); };
  const parcourir = (d) => (existsSync(join(ROOT, d)) ? statSync(join(ROOT, d)).isFile() ? [d] : readdirSync(join(ROOT, d)).flatMap((f) => parcourir(`${d}/${f}`)) : []);
  for (const f of config.langues.sources.flatMap(parcourir).filter((f) => !/(?:^|\/)(?:langues\/|langue\.ts$)/.test(f) && !config.langues.ignorer?.some((x) => f.startsWith(x)))) {
    // `couper` : après ce repère, le fichier ne contient que des paroles, qui gardent leur langue.
    const brut = readFileSync(join(ROOT, f), 'utf8'), repere = Object.entries(config.langues.couper ?? {}).find(([d]) => f.startsWith(d))?.[1];
    const src = repere && brut.includes(repere) ? brut.slice(0, brut.indexOf(repere)) + ']' : brut;
    if (f.endsWith('.html')) { for (const s of segments(src.replace(/<!--[\s\S]*?-->/g, ''))) noter(s, f); continue; }
    if (f.endsWith('.json')) { const aller = (v, cle) => { if (typeof v === 'string') { if (!/^(?:id|citation|texte|schema|temps|qui)$/.test(cle)) noter(v, f); } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) aller(x, Array.isArray(v) ? cle : k); }; aller(JSON.parse(src), ''); continue; }
    if (!/\.ts$/.test(f)) continue;
    for (const t of chaines(src)) for (const x of segments(t)) noter(x, f);
  }
  return vus;
}
export function ecarts() {
  const en = JSON.parse(readFileSync(join(ROOT, 'src/langues/en.json'), 'utf8')), vus = releve();
  return { total: vus.size, manque: [...vus].filter(([k]) => !(k in en)), trop: Object.keys(en).filter((k) => !vus.has(k) && !config.langues.libres?.includes(k)) };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const { total, manque, trop } = ecarts();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(manque.map(([k]) => k), null, 0)); process.exit(0); }
  for (const [k, f] of manque) console.log(`à traduire  ${f}\n            ${k}`);
  if (process.argv.includes('--check')) for (const k of trop) console.log(`ne sert plus  ${k}`);
  console.log(manque.length || trop.length ? `${manque.length} texte(s) à traduire, ${trop.length} en trop` : `✓ ${total} textes, tous traduits`);
  if (process.argv.includes('--check') && (manque.length || trop.length)) process.exit(1);
}
