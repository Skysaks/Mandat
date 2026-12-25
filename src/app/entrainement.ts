// S'entraîner contre un interlocuteur simulé, avec son propre mandat, puis lire ce qu'on a laissé sur la table.
import { lireMessage } from '../../agents/lecture.ts';
import { lireNombres } from '../../agents/nombres.ts';
import { direTermes, ecrireValeur, majuscules } from '../../agents/textes.ts';
import { Partenaire, STYLES, TACTIQUES, TOURS, dresserBilan, jouerNoyau } from '../../banc/partenaire.ts';
import type { Bilan, Coup, Niveau, Reponse } from '../../banc/partenaire.ts';
import type { Tactique } from '../../banc/scenarios/index.ts';
import { diagnostiquer, partieParDefaut } from '../../noyau/diagnostic.ts';
import { compilerMandat, manquements, utilite } from '../../noyau/mandat.ts';
import type { Mandat } from '../../noyau/mandat.ts';
import type { Dossier, Enjeu, Politique, Termes, Valeur } from '../../noyau/types.ts';
import { calme, installerAide } from './affichage.ts';
import { $, annoncer, bouton, h } from './dom.ts';
import { exemples as situationsFictives } from './exemples.ts';
import { installerLangue, langue, traduireNom } from './langue.ts';
import { installerPalette } from './palette.ts';
import anglais from '../langues/en.json' with { type: 'json' };
import { remettre } from './passage.ts';

interface Situation { cle: string; titre: string; dossier: Dossier; partie: string; politique: Partial<Politique> }
interface Partie { s: Situation; graine: number; tactique: Tactique; niveau: Niveau }
interface Passe { titre: string; date: string; part: number | null; style: string; niveau: Niveau }

installerLangue(anglais);
const CLE_COPILOTE = 'mandat/copilote', CLE = 'mandat/entrainement', MAX = 30;
let situations: Situation[] = [];
let jeu: Partie, moi: Mandat, eux: Partenaire, coups: Coup[] = [];
let recue: Reponse | null = null;
let offre: Record<string, Valeur | undefined> = {};
let touches = new Set<string>();
let bilan: Bilan | null = null;
/** Ce que la personne a écrit elle-même : jamais traduit. */
const tapes = new Set<string>();
const champs = new Map<string, HTMLInputElement | HTMLSelectElement>();

const lire = <T>(cle: string): T[] => { try { const l = JSON.parse(localStorage.getItem(cle) ?? '[]') as unknown; return Array.isArray(l) ? l as T[] : []; } catch { return []; } };
const E = () => moi.enjeux;
const v = (t: Termes) => Math.round(utilite(moi, t) ?? 0);
/** Une option que le mandat exclut ne se note pas : elle est interdite, quel que soit le reste. */
const interdit = (t: Termes) => utilite(moi, t) === null;
const miennes = () => coups.filter((c) => c.qui === 'moi').map((c) => c.termes);

/* ---------- Choisir ---------- */

function lister(): void {
  // Les mandats du copilote d'abord : s'entraîner sur sa vraie négociation vaut mieux qu'un exemple.
  const vus = new Set<string>();
  const perso = lire<{ id: string; titre: string; dossier: Dossier; partie: string; politique: Partial<Politique> }>(CLE_COPILOTE)
    .filter((x) => { const k = `${x?.titre}`.replace(/ · .*$/, ''); if (!x?.dossier || vus.has(k)) return false; vus.add(k); return true; })
    .map((x): Situation => ({ cle: x.id, titre: x.titre, dossier: { ...x.dossier, coups: [] }, partie: x.partie ?? partieParDefaut(x.dossier), politique: x.politique ?? {} }));
  const exemples = situationsFictives().map((s): Situation => ({ cle: s.id, titre: s.titre, dossier: s.dossier, partie: 'nous', politique: s.politique }));
  situations = [...perso, ...exemples];
  const z = $<HTMLSelectElement>('situation'), groupe = (nom: string, l: Situation[]) => { const g = document.createElement('optgroup'); g.label = nom; for (const s of l) g.append(new Option(s.titre, s.cle)); return g; };
  z.replaceChildren(...(perso.length ? [groupe('Mes mandats', perso)] : []), groupe('Situations fictives', exemples));
}
function rendrePasses(): void {
  const l = lire<Passe>(CLE);
  const notes = l.map((x) => x.part).filter((x): x is number => x !== null);
  const moyenne = notes.length ? Math.round((100 * notes.reduce((a, b) => a + b, 0)) / notes.length) : null;
  $('passes').replaceChildren(...(l.length ? [h('h2', '', 'Vos entraînements'),
    ...(moyenne === null ? [] : [h('p', 'sourd', `En moyenne, vous obtenez ${moyenne} % de ce qui était possible au-dessus de votre réserve.`)]),
    h('ol', '', ...l.slice(0, 8).map((x) => { const li = h('li', '', h('span', '', x.titre, h('small', '', `${x.style}, difficulté ${x.niveau === 'normal' ? 'normale' : x.niveau}, ${new Date(x.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)), h('b', '', x.part === null ? 'Sans accord' : `${Math.round(100 * x.part)} %`)); return li; }))] : []));
}

/* ---------- Jouer ---------- */

function lancer(p: Partie): void {
  jeu = p; bilan = null; coups = []; offre = {}; touches = new Set(); champs.clear();
  moi = compilerMandat(p.s.dossier, p.s.partie, p.s.politique);
  if (!moi.candidats.length) { annoncer('Ce mandat n’autorise aucun accord : corrigez-le d’abord dans PARETO.'); return; }
  eux = new Partenaire(moi, { graine: p.graine, tactique: p.tactique, niveau: p.niveau });
  $('termes').replaceChildren(h('legend', 'vu', 'Votre offre'));
  $<HTMLTextAreaElement>('texte').value = '';
  $<HTMLDetailsElement>('repli').open = !document.documentElement.classList.contains('e860'); // sur téléphone, la conversation d'abord
  recevoir(eux.ouvrir());
  rendre();
  scrollTo(0, 0);
  $('titre').focus({ preventScroll: true });
}
function recevoir(r: Reponse): void {
  recue = r;
  if (r.type === 'accord') return terminer(r.termes, r.texte);
  if (r.type === 'depart') return terminer(null, r.texte);
  coups.push({ qui: 'eux', termes: r.termes, texte: r.texte });
}
function terminer(accord: Termes | null, texte = ''): void {
  if (texte) coups.push({ qui: 'eux', termes: accord ?? coups.findLast((c) => c.qui === 'eux')?.termes ?? {}, texte });
  bilan = dresserBilan(moi, eux.eux, texte ? coups.slice(0, -1) : coups, accord);
  const passe: Passe = { titre: jeu.s.titre, date: new Date().toISOString(), part: bilan.part, style: STYLES[jeu.tactique].nom, niveau: jeu.niveau };
  try { localStorage.setItem(CLE, JSON.stringify([passe, ...lire<Passe>(CLE)].slice(0, MAX))); } catch { /* stockage refusé : le bilan s'affiche quand même */ }
}
function envoyer(): void {
  const vides = E().filter((e) => offre[e.id] === undefined);
  if (vides.length) { annoncer(`Il manque : ${vides.map((e) => e.libelle.toLowerCase()).join(', ')}.`); champs.get(vides[0]!.id)!.focus(); return; }
  const t = Object.fromEntries(E().map((e) => [e.id, offre[e.id]!])), z = $<HTMLTextAreaElement>('texte');
  if (z.value.trim()) tapes.add(z.value.trim());
  coups.push({ qui: 'moi', termes: t, texte: z.value.trim() || `Voici ma proposition : ${direTermes(E(), t)}.` });
  z.value = ''; touches = new Set();
  recevoir(eux.repondre(t));
  avancer();
}
function accepter(): void {
  const r = recue!;
  if (r.type === 'depart' || r.type === 'accord') return;
  coups.push({ qui: 'moi', termes: r.termes, texte: 'C’est d’accord.', accepte: true });
  if (r.type === 'ajout') terminer(r.termes, 'Parfait. Merci pour ce dernier geste.');
  else recevoir(eux.accepter(r.termes));
  avancer();
}
/** Refuser l'ajout de dernière minute garde l'accord tel quel. Sinon, c'est quitter la table. */
function partir(): void {
  const r = recue!;
  if (r.type === 'ajout') { coups.push({ qui: 'moi', termes: r.accord, texte: 'Non, nous restons sur ce que nous venons de convenir.' }); terminer(r.accord, 'Je comprends. On reste sur notre accord.'); }
  else terminer(null);
  avancer();
}
function avancer(): void {
  rendre();
  if (bilan) { $('bilan-titre').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: calme() ? 'auto' : 'smooth' }); return; }
  $('dit').textContent = `Réponse : ${coups.at(-1)!.texte}`;
  $('echange').lastElementChild!.scrollIntoView({ block: 'center', behavior: calme() ? 'auto' : 'smooth' });
  $('texte').focus({ preventScroll: true });
}

/* ---------- Rendu ---------- */

function rendreOffre(): void {
  const z = $('termes');
  if (!champs.size) for (const e of E()) {
    let champ: HTMLInputElement | HTMLSelectElement;
    if (e.type === 'choix') { champ = document.createElement('select'); champ.add(new Option('À choisir', '')); for (const o of e.domaine as string[]) champ.add(new Option(o, o)); }
    else { champ = document.createElement('input'); champ.inputMode = 'decimal'; champ.autocomplete = 'off'; champ.placeholder = 'À fixer'; }
    champ.id = `terme-${e.id}`;
    champ.oninput = () => { touches.add(e.id); offre[e.id] = lireChamp(e, champ.value); rendreValeur(); };
    champ.onchange = () => { rendreOffre(); };
    const nom = h('label', '', e.libelle, h('i', '', e.unite)) as HTMLLabelElement;
    nom.htmlFor = champ.id;
    champs.set(e.id, champ);
    z.append(h('div', 'terme', nom, champ));
  }
  for (const e of E()) { const x = offre[e.id]; champs.get(e.id)!.value = typeof x === 'number' ? x.toLocaleString(langue() === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 4 }) : String(x ?? ''); }
  rendreValeur();
}
function lireChamp(e: Enjeu, brut: string): Valeur | undefined {
  if (e.type === 'choix') return brut || undefined;
  const n = lireNombres(brut)[0]?.valeur, d = e.domaine as number[];
  return n === undefined || n === null ? undefined : Math.min(d[d.length - 1]!, Math.max(d[0]!, n));
}
function rendreValeur(): void {
  const z = $('valeur');
  if (E().some((e) => offre[e.id] === undefined)) { z.textContent = ''; return; }
  const t = offre as Termes, u = v(t), avant = miennes().at(-1), d = avant ? u - v(avant) : 0;
  const defauts = manquements(moi, t);
  z.className = defauts.length ? 'hors' : '';
  z.textContent = `Cette offre vaut ${u} sur 100 pour vous${d ? `, ${d > 0 ? '+' : '−'}${Math.abs(d)} par rapport à votre dernière` : ''}. ${defauts.length ? `Hors mandat : ${defauts.map((x) => x.code === 'RESERVE' ? 'sous votre réserve' : x.code === 'CONTREPARTIE' ? 'une contrepartie manque' : `${E().find((e) => e.id === x.enjeu)?.libelle.toLowerCase() ?? 'un terme'} hors limite`).join(', ')}.` : ''}`;
}
const dit = (t: string) => { const p = h('p', '', t); if (tapes.has(t)) p.translate = false; return p; };
function rendre(): void {
  const actif = !$('partie').hidden || coups.length > 0;
  $('accueil').hidden = actif; $('partie').hidden = !actif; $('arreter').hidden = !actif;
  if (!actif) return;
  const n = miennes().length + (bilan ? 0 : 1);
  $('titre').textContent = `${jeu.s.titre}${bilan ? '' : `, tour ${Math.min(n, TOURS)} sur ${TOURS}`}`;
  $('echange').replaceChildren(...coups.map((c, i) => {
    const change = c.qui === 'eux' ? coups.slice(0, i).findLast((x) => x.qui === 'eux') : undefined;
    const u = Object.keys(c.termes).length ? v(c.termes) : null, d = change && u !== null ? u - v(change.termes) : 0;
    return h('li', c.qui, h('b', '', c.qui === 'moi' ? 'Vous' : 'Interlocuteur'), dit(c.texte), ...(u === null ? [] : [h('small', '', interdit(c.termes) ? 'Hors de vos limites' : `Vaut ${u} sur 100 pour vous${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}`)]));
  }));
  $('bilan').hidden = !bilan; $('reponse').hidden = !!bilan;
  if (bilan) { rendreBilan(bilan); return; }
  const ajout = recue?.type === 'ajout';
  $('accepter').textContent = ajout ? 'Accorder ce dernier geste' : interdit((recue as { termes: Termes }).termes) ? 'Accepter leur offre, hors limites' : `Accepter leur offre, ${v((recue as { termes: Termes }).termes)} sur 100`;
  $('partir').textContent = ajout ? 'Refuser, garder l’accord' : 'Quitter la table';
  $('reponse').classList.toggle('ajout', ajout);
  $('termes').hidden = ajout; $('valeur').hidden = ajout;
  for (const x of [$('texte'), $('aide-texte'), document.querySelector<HTMLElement>('#reponse .principal')!, document.querySelector<HTMLElement>('#reponse h2')!]) x.hidden = ajout;
  $('accepter').className = ajout ? 'rond' : 'rond'; $('partir').className = ajout ? 'principal' : 'rond';
  rendreOffre();
  rendreFiche();
}
function rendreFiche(): void {
  const d = diagnostiquer(jeu.s.dossier, jeu.s.partie, jeu.s.politique, moi), tri = [...d.extremes].sort((a, b) => moi.position.poids[b.enjeu.id]! - moi.position.poids[a.enjeu.id]!);
  $('fiche').replaceChildren(h('dl', 'bornes', ...tri.map((x) => h('div', '', h('dt', '', x.enjeu.libelle, h('small', '', `compte pour ${Math.round(100 * moi.position.poids[x.enjeu.id]!)} %`)), h('dd', '', x.pire === x.meilleure ? ecrireValeur(x.enjeu, x.pire) : `${ecrireValeur(x.enjeu, x.meilleure)} → ${ecrireValeur(x.enjeu, x.pire)}`)))),
    h('p', 'petit sourd', 'Du meilleur au pire que vous puissiez signer.'), h('p', 'reserve', 'Réserve : ', h('b', '', `${Math.round(moi.position.reserve)} sur 100`)), h('p', 'petit sourd', 'En dessous, mieux vaut ne pas signer.'));
}

function rendreBilan(b: Bilan): void {
  const agent = jouerNoyau(moi, new Partenaire(moi, { graine: jeu.graine, tactique: jeu.tactique, niveau: jeu.niveau }));
  const ua = agent.accord && utilite(moi, agent.accord)!, pct = b.part === null ? null : Math.round(100 * b.part);
  const juges = b.criteres.filter((c) => c.reussi !== null), bons = juges.filter((c) => c.reussi).length;
  const titre = h('h2', '', b.accord ? (pct === null ? 'Accord conclu' : b.criteres[0]!.reussi === false ? 'Un accord que votre mandat interdisait' : pct >= 85 ? `Très bon accord : ${pct} % du possible` : `Vous avez obtenu ${pct} % du possible`) : b.possible ? 'Pas d’accord, il en existait un' : 'Pas d’accord, et c’était juste');
  titre.id = 'bilan-titre'; titre.tabIndex = -1;
  const barre = (nom: string, x: number | null, classe = '', vide = 'aucun accord') => { const i = h('i'); i.style.width = `${x ?? 0}%`; return h('div', `rang ${classe}`, h('span', '', nom), h('span', 'piste', i), h('b', '', x === null ? vide : `${Math.round(x)}`)); };
  $('bilan').replaceChildren(h('div', 'decision', titre,
    h('div', 'rangs', barre('Votre réserve', b.reserve, 'fin'), barre('Vous', b.accord && interdit(b.accord) ? null : b.obtenu, 'vous', b.accord ? 'interdit' : 'aucun accord'), barre('Le copilote, même situation', ua), barre('Le meilleur accord possible', b.possible?.valeur ?? null)),
    ...(b.possible && b.accord && pct! < 98 ? [h('p', '', h('strong', '', 'Il aurait signé : '), `${direTermes(E(), b.possible.termes)}.`)] : []),
    h('p', '', h('strong', '', 'Ce qui comptait pour lui : '), `${b.priorites.map((p) => `${p.enjeu.libelle.toLowerCase()} ${Math.round(100 * p.poids)} %`).join(', ')}.`)),
  h('h2', '', juges.length ? `Méthode : ${bons} sur ${juges.length}` : 'Méthode'),
  h('ul', 'criteres', ...b.criteres.map((c) => h('li', c.reussi === null ? 'neutre' : c.reussi ? 'ok' : 'non', h('div', '', h('b', '', c.nom), h('span', 'etat', c.reussi === null ? 'Sans objet' : c.reussi ? 'Réussi' : 'À travailler')), h('p', '', c.constat), ...(c.reussi === false ? [h('p', 'conseil', c.conseil)] : [])))),
  h('div', 'ligne', bouton('Rejouer la même', 'principal', () => lancer(jeu)), bouton('Un autre interlocuteur', 'rond', () => lancer({ ...jeu, graine: tirage(), tactique: TACTIQUES[Math.floor(Math.random() * TACTIQUES.length)]! })), bouton('Analyser dans DÉBRIEF', 'rond', versDebrief)),
  h('p', 'petit sourd', `Interlocuteur simulé, « ${STYLES[jeu.tactique].nom.toLowerCase()} » : ses priorités et sa limite ont été tirées au sort. « Rejouer la même » le garde à l’identique.`),
  h('h2', '', 'L’échange'));
}

/* ---------- Sorties ---------- */

const tirage = () => 1 + Math.floor(Math.random() * 1e6);
function versDebrief(): void {
  const d = jeu.s.dossier, moiId = jeu.s.partie, role = d.parties.find((p) => p.id === moiId)?.role ?? 'vendeur';
  const autre = d.parties.find((p) => p.id !== moiId)?.id ?? 'eux', dernier = coups.length - 1;
  const parties = d.parties.length > 1 ? d.parties : [{ id: moiId, role }, { id: autre, role: role === 'vendeur' ? 'acheteur' as const : 'vendeur' as const }];
  const echange: Dossier = { ...d, parties, positions: {}, contreparties: [], coups: coups.map((c, i) => ({ n: i + 1, partie: c.qui === 'moi' ? moiId : autre, type: bilan?.accord && i === dernier ? 'acceptation' : 'offre', termes: bilan?.accord && i === dernier ? bilan.accord : c.termes, citation: c.texte })) };
  if (remettre('debrief', { titre: `Entraînement, ${jeu.s.titre}`, echange, mandat: { ...d, coups: [] } })) return;
  const nom = traduireNom('entrainement.nego.json'), contenu = `${JSON.stringify(echange, null, 2)}\n`, hote = (globalThis as { enregistrerHote?: (n: string, c: string) => Promise<void> }).enregistrerHote;
  if (hote) { void hote(nom, contenu).then(() => annoncer(`${nom} enregistré : ouvrez-le dans DÉBRIEF.`), () => annoncer('Enregistrement annulé.')); return; }
  const u = URL.createObjectURL(new Blob([contenu], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: u, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
  annoncer(`${nom} enregistré : ouvrez-le dans DÉBRIEF.`);
}
function revenir(): void { coups = []; bilan = null; $('partie').hidden = true; lister(); rendrePasses(); rendre(); scrollTo(0, 0); $('titre-accueil').focus({ preventScroll: true }); }

/* ---------- Démarrage ---------- */

$('styles').append(...[['', 'Surprise', 'Vous découvrirez en jouant.'] as const, ...TACTIQUES.map((t) => [t, STYLES[t].nom, STYLES[t].resume] as const)].map(([k, n, r], i) => {
  const c = document.createElement('input');
  c.type = 'radio'; c.name = 'style'; c.value = k; c.checked = !i;
  return h('label', '', c, h('span', '', h('b', '', n), h('small', '', r)));
}));
lister();
rendrePasses();
const demandee = decodeURIComponent(location.hash.slice(1));
if (situations.some((s) => s.cle === demandee)) $<HTMLSelectElement>('situation').value = demandee;
$<HTMLFormElement>('accueil').onsubmit = (ev) => {
  ev.preventDefault();
  const f = new FormData($<HTMLFormElement>('accueil')), t = f.get('style') as Tactique | '';
  lancer({ s: situations.find((s) => s.cle === $<HTMLSelectElement>('situation').value)!, graine: tirage(), tactique: t || TACTIQUES[Math.floor(Math.random() * TACTIQUES.length)]!, niveau: f.get('niveau') as Niveau });
};
$<HTMLFormElement>('reponse').onsubmit = (ev) => { ev.preventDefault(); if (recue?.type !== 'ajout') envoyer(); };
$('texte').addEventListener('input', () => {
  const lus = lireMessage(E(), $<HTMLTextAreaElement>('texte').value);
  for (const l of lus) if (!touches.has(l.enjeu)) { const e = E().find((x) => x.id === l.enjeu)!; offre[l.enjeu] = typeof l.valeur === 'number' ? lireChamp(e, String(l.valeur).replace('.', ',')) : l.valeur; }
  if (lus.length) rendreOffre();
});
$('accepter').onclick = accepter;
$('partir').onclick = partir;
$('arreter').onclick = revenir;
addEventListener('langue', () => { if ($('partie').hidden) { lister(); rendrePasses(); } });
installerPalette(() => [
  ...(coups.length ? [{ nom: 'Rejouer la même situation', faire: () => lancer(jeu) }, { nom: 'Choisir une autre situation', faire: revenir }] : []),
  ...situations.map((s) => ({ nom: majuscules(s.titre), groupe: 'S’entraîner sur', faire: () => lancer({ s, graine: tirage(), tactique: TACTIQUES[Math.floor(Math.random() * TACTIQUES.length)]!, niveau: 'normal' }) })),
  { nom: 'Ouvrir le copilote', groupe: 'Aller à', faire: () => { location.href = 'copilote.html'; } },
]);
installerAide({
  etapes: [
    ['Choisissez une situation', 'Vos mandats du copilote sont proposés en premier.'],
    ['Négociez', 'Vous voyez toujours ce que vaut votre offre, jamais ce que l’autre pense.'],
    ['Lisez le bilan', 'Ce que vous avez obtenu, ce qui était possible, et votre méthode, critère par critère.'],
  ],
  mots: {
    réserve: 'La valeur d’ensemble minimale, de 0 à 100. En dessous, mieux vaut ne pas signer.',
    'part du possible': 'Entre votre réserve (0 %) et le meilleur accord que l’autre aurait signé (100 %), l’endroit où vous avez conclu.',
    geste: 'Une offre qui vaut moins pour vous que la précédente.',
  },
});
