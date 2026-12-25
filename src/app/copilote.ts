// Le copilote : une vraie négociation, tour par tour. Le noyau décide, le code écrit le message, une personne envoie.
import { LANGUES, RELANCES_MAX, rediger, relancer } from '../../agents/courrier.ts';
import type { Langue } from '../../agents/courrier.ts';
import { lireMessage } from '../../agents/lecture.ts';
import type { TermeLu } from '../../agents/lecture.ts';
import { lireNombres } from '../../agents/nombres.ts';
import { direTermes, ecrireValeur } from '../../agents/textes.ts';
import { essayerMandat } from '../../banc/partenaire.ts';
import type { Essai } from '../../banc/partenaire.ts';
import { rapprocher } from '../../noyau/decision.ts';
import { diagnostiquer, partieParDefaut } from '../../noyau/diagnostic.ts';
import type { Diagnostic } from '../../noyau/diagnostic.ts';
import { compilerMandat, utilite } from '../../noyau/mandat.ts';
import type { Mandat } from '../../noyau/mandat.ts';
import { Session, exporterDossier, rendrePublique, verifierJournal } from '../../noyau/session.ts';
import { calme, installerAide } from './affichage.ts';
import { dansJoursOuvres, rappel } from './agenda.ts';
import { $, annoncer, bouton, h } from './dom.ts';
import { exemples, traduireExemple } from './exemples.ts';
import { installerLangue, langue as langueEcran, traduire, traduireLignes, traduireNom, traduireTableau } from './langue.ts';
import { installerPalette } from './palette.ts';
import anglais from '../langues/en.json' with { type: 'json' };
import { remettre, reprendre } from './passage.ts';
import type { CodeMotif, Decision, Dossier, Enjeu, EntreeJournal, Politique, Termes, Valeur } from '../../noyau/types.ts';

interface Dossiers { id: string; titre: string; partie: string; dossier: Dossier; politique: Partial<Politique>; langue: Langue; journal: EntreeJournal[]; date: string; /** Dates des relances envoyées depuis notre dernière proposition. */ relances?: string[]; derogation?: Derogation }
/** Un responsable a autorisé, ou refusé, une offre que le mandat ne permettait pas. Le noyau n'y participe pas : la trace dit qui a décidé. */
interface Derogation { accordee: boolean; termes: Termes; qui: string; le: string }
const CLE = 'mandat/copilote', MAX = 30, ADVERSAIRE = 'autre-partie', SCHEMA = 'mandat/copilote-1';


installerLangue(anglais);
/** Langue des messages : un seul champ, posé à côté de la réponse à chaque rendu. */
const langue = document.createElement('select');
langue.id = 'langue';
langue.setAttribute('aria-label', 'Langue du message');
let c: Dossiers | null = null;
let mandat: Mandat, session: Session, diag: Diagnostic;
let lus: TermeLu[] = [];
let saisis: Record<string, Valeur | undefined> = {};
let touches = new Set<string>();
/** Message affiché, tel que la personne l'a peut-être retouché. */
let brouillon = '';
/** Vrai quand le texte affiché est une relance, pas la réponse décidée par le noyau. */
let enRelance = false;
/** Ce qui s'est passé après notre envoi : ils ont répondu, ils acceptent, ou rien. */
type Suite = 'repondu' | 'accepte' | 'silence';
let suite: Suite = 'repondu';
/** Champs des termes lus, gardés d'un rendu à l'autre : le focus ne se perd pas pendant la saisie. */
const champs = new Map<string, { bloc: HTMLElement; champ: HTMLInputElement | HTMLSelectElement; note: HTMLElement }>();

/* ---------- Ouvrir, garder, reprendre ---------- */


const estDossiers = (x: unknown): x is Dossiers => { const d = x as Dossiers | null; return !!d && typeof d.id === 'string' && typeof d.titre === 'string' && typeof d.partie === 'string' && typeof d.dossier === 'object' && Array.isArray(d.journal); };
function gardes(): Dossiers[] { try { const l = JSON.parse(localStorage.getItem(CLE) ?? '[]') as unknown; return Array.isArray(l) ? l.filter(estDossiers) : []; } catch { return []; } }
function garder(): void {
  if (!c) return;
  const avance = session.journal.length !== c.journal.length;
  c = { ...c, journal: [...session.journal], date: avance || !c.date ? new Date().toISOString() : c.date, ...(avance ? { relances: [] } : {}) };
  try { localStorage.setItem(CLE, JSON.stringify([c, ...gardes().filter((x) => x.id !== c!.id)].slice(0, MAX))); } catch { /* stockage refusé ou plein : la négociation continue, l'enregistrement en fichier reste possible */ }
}

function commencer(x: Dossiers): void {
  const m = compilerMandat(x.dossier, x.partie, x.politique);
  const s = x.journal.length ? Session.reprendre(m, x.journal, { adversaire: ADVERSAIRE }) : new Session(m, { adversaire: ADVERSAIRE });
  c = x; mandat = m; session = s; diag = diagnostiquer(x.dossier, x.partie, x.politique, m);
  langue.value = x.langue;
  champs.clear();
  $('termes').replaceChildren();
  enRelance = false;
  suite = 'repondu';
  brouillon = redigerDerniere();
  vider();
  rendre();
  scrollTo(0, 0);
  $('titre').focus({ preventScroll: true });
}
const neuf = (titre: string, dossier: Dossier, partie = partieParDefaut(dossier), politique: Partial<Politique> = {}, langue: Langue = langueEcran()): Dossiers =>
  ({ id: `n-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`, titre, partie, dossier: { ...dossier, coups: [] }, politique, langue, journal: [], date: '' });

function ouvrirFichier(texte: string, nom: string): void {
  let v: Record<string, unknown>;
  try { v = JSON.parse(texte) as Record<string, unknown>; } catch { throw new Error('Ce fichier est illisible.'); }
  const titre = nom.replace(/(-confidentiel)?(\.nego|\.approuve)*\.json$/i, '').slice(0, 90);
  if (v?.schema === 'nego/1') return commencer(neuf(titre, v as unknown as Dossier));
  if (v?.schema === 'mandat/mission-1') { const k = v.cadre as { titre?: string; langue?: Langue } | undefined; return commencer(neuf(k?.titre ?? titre, v.dossier as Dossier, v.partie as string, (v.politique ?? {}) as Partial<Politique>, k?.langue && Object.hasOwn(LANGUES, k.langue) ? k.langue : langueEcran())); }
  if (v?.schema === SCHEMA && estDossiers(v.negociation)) return commencer({ ...v.negociation, langue: Object.hasOwn(LANGUES, v.negociation.langue) ? v.negociation.langue : 'fr' });
  throw new Error('Fichier non reconnu. Attendu : un mandat exporté par PARETO, une mission MANDAT ou une négociation enregistrée ici.');
}
function essayer(f: () => void): void {
  $('erreur').hidden = true;
  try { f(); } catch (e) { const z = $('erreur'); z.textContent = `Impossible d'ouvrir ce mandat : ${(e as Error).message}`; z.hidden = false; }
}

/* ---------- Lire et décider ---------- */

const E = () => c!.dossier.enjeux;
const fini = () => session.journal.at(-1)?.decision.fin ?? false;
const derniereDecision = (): Decision | null => session.journal.at(-1)?.decision ?? null;
const precedente = (): Termes | null => session.journal.findLast((e) => e.evenement === 'offre' && e.offre)?.offre ?? null;

function vider(): void { lus = []; saisis = {}; touches = new Set(); $<HTMLTextAreaElement>('message').value = ''; lire(); }
function lire(): void {
  lus = lireMessage(E(), $<HTMLTextAreaElement>('message').value);
  const avant = precedente();
  // Ce qui n'est pas redit garde sa valeur du tour d'avant ; ce que la personne a touché ne bouge plus.
  for (const e of E()) if (!touches.has(e.id)) saisis[e.id] = lus.find((l) => l.enjeu === e.id)?.valeur ?? avant?.[e.id];
  rendreTermes();
}

function lireChamp(e: Enjeu, brut: string): Valeur | undefined {
  if (e.type === 'choix') return brut || undefined;
  const v = lireNombres(brut)[0]?.valeur;
  return v ?? undefined;
}

function decider(): void {
  const vides = E().filter((e) => saisis[e.id] === undefined);
  if (vides.length === E().length) { $('manque').textContent = "Je n'ai trouvé aucun terme dans ce message. Complétez au moins un champ."; $('termes').querySelector<HTMLElement>('input,select')?.focus(); return; }
  const t = Object.fromEntries(E().filter((e) => saisis[e.id] !== undefined).map((e) => [e.id, saisis[e.id]!]));
  // Offre notée sans message : la trace le dit, au lieu de laisser croire à une citation.
  session.repondre(t, $<HTMLTextAreaElement>('message').value.trim() || `[Noté sans message] ${direTermes(E().filter((e) => e.id in t), t)}`);
  suivre();
}
/** Après une décision, le focus va sur son titre : une synthèse vocale la lit, et la suite se parcourt dans l'ordre. */
function suivre(): void {
  enRelance = false; suite = 'repondu';
  vider(); brouillon = redigerDerniere(); garder(); rendre();
  const t = $('decision-titre');
  t.focus({ preventScroll: true });
  t.scrollIntoView({ block: 'center', behavior: calme() ? 'auto' : 'smooth' });
}
function redigerDerniere(): string {
  const d = derniereDecision(), x = c!.derogation;
  if (d && x?.accordee) return rediger(E(), { action: 'accepter', termes: x.termes, derniere: false, fin: true }, c!.langue);
  if (!d || session.journal.at(-1)!.evenement === 'conclusion') return '';
  const t = rediger(E(), rendrePublique(d), c!.langue);
  session.citer(t); // DÉBRIEF pourra citer ce qui a été envoyé
  return t;
}

/* ---------- Rendu ---------- */

const POURQUOI: Partial<Record<CodeMotif, string>> = {
  OUVERTURE: 'Votre première offre laisse de la place pour échanger ensuite.', CONTRE_OFFRE: "Ils ont bougé : vous bougez un peu aussi, à proportion.", SANS_CONTREPARTIE: "Rien n'a été cédé en face : votre offre ne bouge pas.",
  OFFRE_INCOMPLETE: 'Leur offre ne dit pas tout : renvoyez une proposition complète.', DERNIERE_OFFRE: "C'est votre dernière proposition. Après leur réponse, il faudra signer, refuser ou passer la main.",
  OFFRE_SUFFISANTE: 'Leur offre atteint ce que vous visez à ce stade.', DERNIER_TOUR_ACCEPTABLE: "C'était le dernier tour, et leur offre respecte votre mandat.", TOURS_EPUISES: "C'était le dernier tour, et leur offre reste hors de votre mandat.",
  OFFRE_ILLISIBLE: 'Un des termes est illisible : demandez-leur de le préciser.', HORS_PERIMETRE: 'Tout convient, sauf une demande que votre mandat ne prévoit pas.', VALIDATION_REQUISE: "Votre mandat exige l'accord d'un responsable pour ces termes.",
  ECART_FAIBLE: 'Il manque très peu pour atteindre votre réserve.', LIMITE_A_ARBITRER: "L'ensemble vous convient, mais une de vos limites est dépassée.", MANDAT_INFAISABLE: 'Aucun accord ne respecte ce mandat : corrigez-le dans PARETO.',
};
/** « Ils ont bougé » seulement si c'est vrai : la première contre-offre et un simple recalage se disent autrement. */
function pourquoi(j: EntreeJournal): string {
  const code = j.decision.motif.code;
  if (code !== 'CONTRE_OFFRE') return POURQUOI[code] ?? '';
  if (j.n === 1) return 'Première contre-offre : elle laisse de la place pour échanger ensuite.';
  return j.cession_adverse > (session.journal.at(-2)?.cession_adverse ?? 0) ? POURQUOI.CONTRE_OFFRE! : 'Même niveau pour vous, plus proche de ce qu’ils demandent.';
}
const TITRES = { accepter: 'Acceptez', 'contre-proposer': 'Contre-proposez', refuser: 'Refusez', escalader: 'Passez la main' } as const;

function jauge(j: EntreeJournal): HTMLElement | null {
  const r = mandat.position.reserve, u = j.utilite_offre, cible = j.cible;
  if (u === null || cible === null) return null;
  const cote = (x: number) => (x > 78 ? 'gauche' : x < 22 ? 'droite' : '');
  const marque = (x: number, classe: string, t: string) => { const s = h('span', `${classe} ${cote(x)}`, h('b', '', t)); s.style.left = `${Math.min(100, Math.max(0, x))}%`; return s; };
  const p = h('i', 'permis'); p.style.left = `${r}%`; p.style.right = '0';
  const b = h('div', 'jauge', h('i'), p, marque(r, r > 70 ? 'gauche' : '', `Votre réserve ${Math.round(r)}`), marque(u, `eux${u < r ? ' sous' : ''}`, `Leur offre ${Math.round(u)}`));
  if (cible - r > 16) b.append(marque(cible, '', `Visé ${Math.round(cible)}`));
  b.setAttribute('role', 'img');
  b.setAttribute('aria-label', `Leur offre vaut ${Math.round(u)} sur 100 pour vous. Réserve ${Math.round(r)}, valeur visée ${Math.round(cible)}.`);
  return b;
}

function tableau(offres: readonly Termes[], face: Termes | null, noms: string[]): HTMLElement {
  const t = h('table', 'tour-termes');
  t.append(h('thead', '', h('tr', '', h('th', '', 'Enjeu'), ...(face ? [h('th', '', 'Eux')] : []), ...noms.map((n) => h('th', '', n)))));
  t.querySelectorAll('th').forEach((x) => { x.scope = 'col'; });
  // Sur un écran très étroit, le tableau se replie : ses rôles sont écrits pour que la structure reste lue.
  t.setAttribute('role', 'table');
  t.append(h('tbody', '', ...E().map((e) => h('tr', face && offres.some((o) => o[e.id] !== face[e.id]) ? 'change' : '', h('th', '', e.libelle), ...(face ? [h('td', '', ecrireValeur(e, face[e.id]))] : []), ...offres.map((o) => h('td', '', ecrireValeur(e, o[e.id])))))));
  t.querySelectorAll<HTMLTableCellElement>('tbody th').forEach((x) => { x.scope = 'row'; });
  for (const [q, r] of [['thead,tbody', 'rowgroup'], ['tr', 'row'], ['td', 'cell'], ['thead th', 'columnheader'], ['tbody th', 'rowheader']] as const) t.querySelectorAll(q).forEach((x) => x.setAttribute('role', r));
  return t;
}

function rendreVerdict(): void {
  const j = session.journal.at(-1), z = $('verdict');
  if (!j) { z.replaceChildren(); return; }
  const d = j.decision, conclu = j.evenement === 'conclusion', offres = d.termes ? [d.termes, ...(d.alternatives ?? [])] : [];
  const b = h('div', `decision${d.action === 'escalader' || d.action === 'refuser' ? ' alerte' : ''}`);
  const titre = h('h2', '', conclu ? 'Accord conclu' : j.evenement === 'ouverture' ? 'Ouvrez avec ceci' : enRelance ? 'Relancez' : d.derniere ? 'Dernière proposition' : TITRES[d.action]);
  titre.id = 'decision-titre'; titre.tabIndex = -1;
  b.append(h('div', '', titre, h('p', 'pourquoi', enRelance ? 'Même proposition, rappelée simplement.' : conclu ? `${direTermes(E(), d.termes!)}. Vaut ${Math.round(utilite(mandat, d.termes!)!)} sur 100 pour vous, pour une réserve de ${Math.round(mandat.position.reserve)}.` : pourquoi(j))));
  if (c!.derogation?.accordee) { rendreDerogation(z); return; }
  const g = conclu ? null : jauge(j);
  if (g) b.append(g, h('p', 'petit sourd jauge-texte', `Votre réserve : ${Math.round(mandat.position.reserve)}. Valeur visée : ${Math.round(j.cible!)}.`));
  if (d.action === 'contre-proposer') b.append(tableau(offres, j.offre, offres.length > 1 ? offres.map((_, i) => `Option ${i + 1}`) : ['Vous']));
  if (d.action === 'escalader' || (d.action === 'refuser' && d.fin)) {
    const r = rapprocher(mandat, j.offre);
    if (r?.ecarts.length) b.append(h('div', 'relais', h('p', '', h('strong', '', 'À transmettre à la personne qui décide, pas à eux.')), h('p', 'petit', `Accord autorisé le plus proche : ${r.ecarts.map((q) => { const e = E().find((x) => x.id === q.enjeu)!; return `${e.libelle.toLowerCase()} ${ecrireValeur(e, q.possible)} au lieu de ${ecrireValeur(e, q.demande ?? undefined)}`; }).join(', ')}.`)));
  }
  if (d.fin && d.action !== 'accepter' && complete(j.offre)) b.append(demanderDerogation(j));
  if (!conclu) {
    const t = h('textarea') as HTMLTextAreaElement;
    t.value = brouillon; t.rows = 12; t.id = 'reponse'; t.lang = c!.langue;
    t.oninput = () => { brouillon = t.value; if (!enRelance) session.citer(t.value); };
    const nom = h('label', '', enRelance ? 'Votre relance' : 'Votre réponse') as HTMLLabelElement;
    nom.htmlFor = 'reponse';
    const mail = h('a', 'rond', 'Ouvrir dans ma messagerie') as HTMLAnchorElement;
    mail.onclick = () => { mail.href = `mailto:?subject=${encodeURIComponent(c!.titre)}&body=${encodeURIComponent(brouillon)}`; };
    mail.href = 'mailto:';
    const envoi = h('div', 'envoi', h('div', 'tete-envoi', h('h3', '', nom), h('span', 'choix', langue)), t, h('div', 'ligne', bouton('Copier', 'principal', () => void copier(t.value)), mail));
    if (enRelance) envoi.append(h('p', 'petit sourd', `Relance ${c!.relances!.length} sur ${RELANCES_MAX}. Vos termes ne bougent pas : relancer n'est pas céder.`));
    b.append(envoi);
  }
  if (conclu) b.append(h('div', 'ligne', bouton('Voir ce qui a été cédé', 'principal', versDebrief)));
  z.replaceChildren(b);
}

const complete = (t: Termes | null): t is Termes => !!t && E().every((e) => t[e.id] !== undefined);
/** L'offre reçue sort du mandat, mais un responsable peut l'accepter : le message pour lui demander, puis sa réponse. */
function demanderDerogation(j: EntreeJournal): HTMLElement {
  const offre = j.offre!, liste = (t: Termes) => E().map((e) => `- ${e.libelle} : ${ecrireValeur(e, t[e.id])}`).join('\n'), r = rapprocher(mandat, offre);
  const hors = j.manquements.filter((m) => m.code !== 'RESERVE').map((m) => m.enjeu ? E().find((e) => e.id === m.enjeu)?.libelle.toLowerCase() ?? m.enjeu : 'une contrepartie exigée n’est pas obtenue');
  const u = Math.round(j.utilite_offre ?? 0), reserve = Math.round(mandat.position.reserve);
  const texte = `Bonjour,\n\nJe négocie « ${c!.titre} ». Leur dernière offre :\n${liste(offre)}\n\n${j.decision.motif.code === 'VALIDATION_REQUISE' ? 'Mon mandat demande votre accord pour ces termes.' : `Elle dépasse ce que je peux signer seul${hors.length ? ` (${[...new Set(hors)].join(', ')})` : ''}.`} Elle vaut ${u} sur 100 pour nous, pour un minimum fixé à ${reserve}.${r?.ecarts.length ? `\n\nL'accord le plus proche que je peux signer :\n${liste(r.termes)}` : ''}\n\nEst-ce que j'accepte leur offre ? Un oui ou un non me suffit.\n\nMerci,`;
  const t = h('textarea') as HTMLTextAreaElement, qui = h('input') as HTMLInputElement, nom = h('label', '', 'Message pour votre responsable') as HTMLLabelElement, l = h('label', '', 'Qui a répondu ?', qui) as HTMLLabelElement;
  t.id = 'derogation'; t.rows = 9; t.value = traduireLignes(texte); nom.htmlFor = t.id;
  qui.maxLength = 60; qui.autocomplete = 'off';
  const repondre = (accordee: boolean) => { c = { ...c!, derogation: { accordee, termes: offre, qui: qui.value.trim(), le: new Date().toISOString() } }; brouillon = redigerDerniere(); garder(); rendre(); $('decision-titre').focus(); };
  const mail = h('a', 'rond', 'Envoyer par e-mail') as HTMLAnchorElement;
  mail.href = 'mailto:'; mail.onclick = () => { mail.href = `mailto:?subject=${encodeURIComponent(traduire(`Accord à valider : ${c!.titre}`))}&body=${encodeURIComponent(t.value)}`; };
  const refusee = c!.derogation && !c!.derogation.accordee;
  const z = document.createElement('details');
  z.className = 'derogation'; z.id = 'demande'; z.open = j.decision.action === 'escalader' || !!c!.derogation;
  z.append(h('summary', '', 'Demander une dérogation à votre responsable'), h('div', '', nom, t, h('div', 'ligne', bouton('Copier la demande', 'rond', () => void copier(t.value, t)), mail),
    ...(refusee ? [h('p', 'sourd', `Refusée${c!.derogation!.qui ? ` par ${c!.derogation!.qui}` : ''}. Le mandat reste la règle.`)] : [l, h('div', 'ligne', bouton('Accordée', 'rond', () => repondre(true)), bouton('Refusée', 'rond', () => repondre(false)))]),
    h('p', 'petit sourd', 'Ce texte contient votre limite : il ne s’adresse qu’à votre responsable.')));
  return z;
}
function rendreDerogation(z: HTMLElement): void {
  const x = c!.derogation!, t = h('textarea') as HTMLTextAreaElement, titre = h('h2', '', 'Accord par dérogation'), nom = h('label', '', 'Votre réponse') as HTMLLabelElement;
  titre.id = 'decision-titre'; titre.tabIndex = -1;
  t.id = 'reponse'; nom.htmlFor = t.id; t.rows = 12; t.lang = c!.langue; t.value = brouillon; t.oninput = () => { brouillon = t.value; };
  z.replaceChildren(h('div', 'decision', h('div', '', titre, h('p', 'pourquoi', `${direTermes(E(), x.termes)}. Hors de votre mandat, autorisé${x.qui ? ` par ${x.qui}` : ''} le ${new Date(x.le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}.`)),
    h('div', 'envoi', h('div', 'tete-envoi', h('h3', '', nom), h('span', 'choix', langue)), t),
    h('div', 'ligne', bouton('Copier', 'principal', () => void copier(t.value)), bouton('Voir ce qui a été cédé', 'rond', versDebrief))));
}

/** Après l'envoi, une seule question : que s'est-il passé ? Chaque réponse n'ouvre que ce qui sert alors. */
function rendreSuite(): void {
  const j = session.journal.at(-1), z = $('ensuite'), ouverte = !!j && !fini(), choisir = ouverte && j.decision.action === 'contre-proposer';
  z.hidden = !choisir;
  $('reception').hidden = fini() || (choisir && suite !== 'repondu');
  if (!choisir) { z.replaceChildren(); return; }
  const offres = [j.decision.termes!, ...(j.decision.alternatives ?? [])];
  const CHOIX: [Suite, string][] = [['repondu', 'Ils ont répondu'], ['accepte', 'Ils acceptent'], ['silence', 'Pas de réponse']];
  const groupe = h('div', 'segments', ...CHOIX.map(([k, n]) => { const b = bouton(n, '', () => { suite = k; rendreSuite(); $(`suite-${k}`).focus(); }); b.id = `suite-${k}`; b.setAttribute('aria-pressed', String(suite === k)); return b; }));
  groupe.setAttribute('role', 'group');
  groupe.setAttribute('aria-labelledby', 'titre-suite');
  const titre = h('h2', '', 'Une fois envoyé, que s’est-il passé ?');
  titre.id = 'titre-suite';
  z.replaceChildren(titre, groupe);
  if (suite === 'accepte') z.append(h('div', 'panneau-suite', h('p', '', offres.length > 1 ? 'Quelle option prennent-ils ?' : `Accord sur : ${direTermes(E(), offres[0]!)}.`),
    h('div', 'ligne', ...offres.map((o, i) => bouton(offres.length > 1 ? `Option ${i + 1}` : 'Conclure l’accord', 'principal', () => { if (session.conclure('[Noté sans message] Accord sur notre proposition.', o)) suivre(); })))));
  if (suite === 'silence') z.append(panneauSilence());
}
/** Pas de réponse : la relance d'abord, le rappel d'agenda à côté. Après la troisième, il n'y a plus rien à faire de ce côté. */
function panneauSilence(): HTMLElement {
  const n = c!.relances?.length ?? 0, l = h('div', 'ligne'), jours = n ? 5 : 3;
  if (n < RELANCES_MAX) l.append(bouton(n ? 'Écrire la relance suivante' : 'Écrire une relance', 'principal', () => {
    c = { ...c!, relances: [...(c!.relances ?? []), new Date().toISOString()] };
    enRelance = true;
    brouillon = relancer(E(), rendrePublique(derniereDecision()!), c.relances!.length, c.langue);
    garder(); rendreVerdict(); rendreSuite();
    const t = $('decision-titre');
    t.focus({ preventScroll: true });
    t.scrollIntoView({ block: 'center', behavior: calme() ? 'auto' : 'smooth' });
  }));
  l.append(bouton(`Me le rappeler dans ${jours} jours`, 'rond', () => { const q = dansJoursOuvres(new Date(), jours); enregistrer(`${nomFichier()}-rappel.ics`, rappel(c!.titre, q, c!.id, new Date(), traduire), 'text/calendar'); }));
  return h('div', 'panneau-suite', h('p', '', n >= RELANCES_MAX ? `${RELANCES_MAX} relances envoyées : inutile d'insister. Gardez votre proposition ouverte, et avancez sur votre plan B.` : 'Relancer ne coûte rien : la proposition reste la même, au mot près.'), l);
}
/** L'échange, et le mandat qui permet de comparer l'accord signé à ce qui était possible. Rien ne quitte ce navigateur. */
function versDebrief(): void {
  garder();
  const echange = exporter();
  if (remettre('debrief', { titre: c!.titre, echange, mandat: { ...c!.dossier, coups: [] } })) return;
  SORTIES.debrief!();
}
/** L'échange pour DÉBRIEF. Une dérogation remplace notre dernier coup : c'est elle qui a conclu. */
function exporter(): Dossier {
  const e = exporterDossier(c!.dossier, session), x = c!.derogation;
  return x?.accordee && e.coups.length ? { ...e, coups: [...e.coups.slice(0, -1), { ...e.coups.at(-1)!, type: 'acceptation', termes: x.termes, citation: brouillon.slice(0, 2000) }] } : e;
}
async function copier(t: string, source = $<HTMLTextAreaElement>('reponse')): Promise<void> {
  try { await navigator.clipboard.writeText(t); annoncer('Texte copié.'); } catch { source?.select(); annoncer('Copie bloquée : le texte est sélectionné, copiez-le au clavier.'); }
}

/** Un passage cité garde sa langue. */
const citer = (t: string) => { const e = h('span', '', `« …${t}… »`); e.translate = false; return e; };
function rendreTermes(): void {
  const avecTexte = $<HTMLTextAreaElement>('message').value.trim() !== '';
  if (!champs.size) $('termes').append(h('legend', 'vu', 'Termes de leur offre'), ...E().map((e) => {
    let champ: HTMLInputElement | HTMLSelectElement;
    if (e.type === 'choix') {
      champ = document.createElement('select');
      champ.add(new Option('Non précisé', ''));
      for (const o of e.domaine as string[]) champ.add(new Option(o, o));
    } else {
      champ = document.createElement('input');
      champ.inputMode = 'decimal'; champ.autocomplete = 'off'; champ.placeholder = 'Non précisé';
    }
    champ.id = `terme-${e.id}`;
    champ.setAttribute('aria-describedby', `note-${e.id}`);
    champ.onchange = () => { touches.add(e.id); saisis[e.id] = lireChamp(e, champ.value); if (e.type === 'nombre' && champ.value.trim() && saisis[e.id] === undefined) annoncer('Entrez un nombre, par exemple 82 000.'); rendreTermes(); };
    const note = h('small'), nom = h('label', '', e.libelle, h('i', '', e.unite)) as HTMLLabelElement;
    note.id = `note-${e.id}`; nom.htmlFor = champ.id;
    const bloc = h('div', 'terme', nom, champ, note);
    champs.set(e.id, { bloc, champ, note });
    return bloc;
  }));
  for (const e of E()) {
    const l = lus.find((x) => x.enjeu === e.id), v = saisis[e.id], touche = touches.has(e.id), { bloc, champ, note } = champs.get(e.id)!;
    bloc.className = `terme ${touche ? 'lu' : l ? (l.sur ? 'lu' : 'doute') : ''}`;
    note.replaceChildren(...(l && !touche ? [l.sur ? 'Lu : ' : 'À vérifier : ', citer(l.extrait)] : [touche ? 'Saisi par vous' : v !== undefined ? 'Repris du tour précédent' : avecTexte ? 'Pas trouvé dans le message' : '']));
    champ.value = typeof v === 'number' ? v.toLocaleString(langueEcran() === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 4 }) : String(v ?? '');
  }
  const n = E().filter((e) => saisis[e.id] === undefined).length;
  $('manque').textContent = avecTexte && n > 0 && n < E().length ? `${n} terme${n > 1 ? 's' : ''} non précisé${n > 1 ? 's' : ''} : la réponse sera une proposition complète.` : '';
}

const mot = (m: string, t: string) => { const b = bouton(t, 'mot', () => {}); b.dataset.mot = m; return b; };
const motReserve = () => h('p', 'petit sourd', 'Votre ', mot('réserve', 'réserve'), ` : ${Math.round(diag.reserve)} sur 100. ${diag.accords.toLocaleString('fr-FR')} accords possibles.`);
function rendreMandat(): void {
  $('mandat').replaceChildren(
    h('dl', 'bornes', ...diag.extremes.map((x) => h('div', '', h('dt', '', x.enjeu.libelle), h('dd', '', x.pire === x.meilleure ? ecrireValeur(x.enjeu, x.pire) : `${ecrireValeur(x.enjeu, x.meilleure)} → ${ecrireValeur(x.enjeu, x.pire)}`)))),
    h('p', 'petit sourd', `Du meilleur au pire que vous puissiez signer, si le reste compense.`),
    motReserve(),
    ...(diag.alertes.length ? [h('ul', 'alertes', ...diag.alertes.map((a) => h('li', a.gravite, `${a.enjeu ? `${E().find((e) => e.id === a.enjeu)!.libelle} : ` : ''}${a.detail}`)))] : []));
  const p = mandat.politique, engage = session.journal.length > 0;
  const choix = (nom: string, cle: 'tours_max' | 'effort_final' | 'variantes', l: [number, string][]) => {
    const z = document.createElement('select');
    if (!l.some(([v]) => v === p[cle])) l = [[p[cle], String(p[cle])], ...l];
    for (const [v, t] of l) z.add(new Option(t, String(v), false, v === p[cle]));
    z.disabled = engage;
    z.onchange = () => { const x = { ...c!, politique: { ...c!.politique, [cle]: Number(z.value) } }; commencer(x); $<HTMLDetailsElement>('reglages').open = true; };
    return h('label', '', nom, z);
  };
  $('politique').replaceChildren(
    choix('Nombre de réponses avant de trancher', 'tours_max', [[4, '4, négociation courte'], [6, '6'], [8, '8'], [12, '12, négociation longue']]),
    choix('Effort dans la dernière proposition', 'effort_final', [[0, 'Aucun'], [0.3, 'Léger'], [0.55, 'Moyen'], [0.8, 'Fort']]),
    choix('Offres présentées dans la dernière proposition', 'variantes', [[1, 'Une seule'], [2, 'Deux au choix'], [3, 'Trois au choix']]),
    h('p', 'petit sourd', engage ? 'La négociation a commencé : ces réglages sont figés, pour que chaque décision reste vérifiable.' : 'À fixer avant le premier message.'));
}

/* ---------- Essayer le mandat avant de s'en servir ---------- */

const ESSAIS = 120, EFFORTS: [number, string][] = [[0, 'Aucun'], [0.3, 'Léger'], [0.55, 'Moyen'], [0.8, 'Fort']];
/** Écart d'espérance sous lequel deux réglages se valent : avec 120 essais, plus fin n'aurait pas de sens. */
const NET = 1.5;
let resultats = new Map<number, Essai>(), essaiDe = '', enEssai = 0;
function rendreEssai(): void {
  const engage = session.journal.length > 0, z = $('essai-mandat');
  if (essaiDe !== c!.id) { resultats = new Map(); essaiDe = c!.id; enEssai++; }
  const lien = h('a', 'principal', 'M’entraîner avec ce mandat') as HTMLAnchorElement;
  lien.href = `entrainement.html#${encodeURIComponent(c!.id)}`;
  lien.onclick = () => garder();
  const l = [...resultats], actuel = mandat.politique.effort_final, mieux = l.length === EFFORTS.length && l.every(([, e]) => e.essais === ESSAIS) ? l.reduce((a, b) => ((b[1].esperance ?? 0) > (a[1].esperance ?? 0) ? b : a)) : null;
  const tableau = () => { const t = h('table', 'tour-termes'); t.append(h('thead', '', h('tr', '', ...['Dernier effort', 'Accords', 'Valeur moyenne'].map((x) => { const q = h('th', '', x) as HTMLTableCellElement; q.scope = 'col'; return q; }))), h('tbody', '', ...l.map(([k, e]) => { const q = h('th', '', `${EFFORTS.find(([v]) => v === k)?.[1] ?? k}${k === actuel ? ', le vôtre' : ''}`) as HTMLTableCellElement; q.scope = 'row'; return h('tr', '', q, h('td', '', `${e.accords} sur ${e.possibles}`), h('td', '', e.valeur === null ? 'aucun' : String(Math.round(e.valeur)))); }))); return t; };
  const verdict = mieux && (mieux[1].esperance! - (resultats.get(actuel)?.esperance ?? -Infinity) > NET && mieux[0] !== actuel
    ? h('div', '', h('p', '', `Face à ces adversaires, un effort final « ${EFFORTS.find(([v]) => v === mieux[0])![1].toLowerCase()} » rapporte plus que le vôtre.`), ...(engage ? [] : [bouton('Prendre ce réglage', 'rond', () => { const r = resultats; commencer({ ...c!, politique: { ...c!.politique, effort_final: mieux[0] } }); resultats = r; rendreEssai(); $<HTMLDetailsElement>('avant').open = true; annoncer('Réglage appliqué.'); })]))
    : h('p', '', 'Votre réglage est au niveau du meilleur : rien à changer.'));
  z.replaceChildren(h('p', 'petit sourd', 'Négociez contre un interlocuteur simulé avant d’écrire au vrai.'), lien,
    h('p', 'petit sourd', `Ou laissez le copilote mener ${ESSAIS} négociations simulées par réglage, contre cinq styles d’adversaires inventés.`),
    ...(l.length ? [tableau()] : []), ...(verdict ? [verdict, h('p', 'petit sourd', `« Accords » compte ceux conclus quand un accord était possible. Adversaires écrits à la main : utile pour comparer deux réglages, pas pour prévoir un vrai client.`)] : []),
    ...(l.length && !mieux ? [h('p', 'petit', `Calcul en cours : ${l.reduce((s, [, e]) => s + e.essais, 0)} sur ${ESSAIS * EFFORTS.length}.`)] : l.length ? [] : [bouton('Tester ce mandat', 'rond', lancerEssai)]));
}
function lancerEssai(): void {
  const tour = ++enEssai, d = c!;
  const files = EFFORTS.map(([v]) => ({ v, g: essayerMandat(d.dossier, d.partie, { ...d.politique, effort_final: v }, ESSAIS) }));
  let i = 0;
  const pas = () => {
    if (tour !== enEssai || c?.id !== d.id) return;
    const fin = performance.now() + 24; // la page reste fluide pendant le calcul
    while (i < files.length && performance.now() < fin) { const r = files[i]!.g.next(); resultats.set(files[i]!.v, r.value); if (r.done) i++; }
    rendreEssai();
    if (i < files.length) setTimeout(pas, 0); else annoncer('Test du mandat terminé.');
  };
  pas();
}

const VERBE = { accepter: 'Vous acceptez', 'contre-proposer': 'Vous proposez', refuser: 'Vous refusez', escalader: 'Vous passez la main' } as const;
/** Le fil : eux d'un côté, vous de l'autre, avec ce que chaque offre reçue vaut pour vous. Le plus récent en haut. */
function rendreHistorique(): void {
  const l = session.journal.slice(0, -1);
  const recues = session.journal.filter((j) => j.utilite_offre !== null && j.evenement !== 'conclusion').map((j) => Math.round(j.utilite_offre!));
  const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const bulle = (qui: string, titre: string, texte: string, note: string) => h('div', qui, h('b', '', titre), ...(texte ? [h('p', '', maj(texte))] : []), ...(note ? [h('small', '', note)] : []));
  $('historique').replaceChildren(...(l.length ? [h('h2', '', 'Le fil'),
    ...(recues.length > 1 ? [h('p', 'sourd', `Valeur de leurs offres pour vous : ${recues.join(', puis ')} sur 100. Votre réserve : ${Math.round(mandat.position.reserve)}.`)] : []),
    h('ol', '', ...l.map((j) => h('li', '', h('span', 'vu', `Tour ${j.n}`),
      ...(j.evenement === 'ouverture' ? [] : [bulle('eux', 'Eux', j.offre ? direTermes(E(), j.offre) : 'Offre illisible', j.utilite_offre === null ? '' : `Vaut ${Math.round(j.utilite_offre)} sur 100 pour vous`)]),
      bulle('vous', j.evenement === 'ouverture' ? 'Vous ouvrez' : VERBE[j.decision.action], j.decision.termes ? direTermes(E(), j.decision.termes) : '', ''))).reverse())] : []));
}

function rendre(): void {
  const actif = c !== null;
  $('accueil').hidden = actif; $('travail').hidden = !actif; $('changer').hidden = !actif;
  if (!actif) { rendreReprise(); return; }
  $('titre').textContent = c!.titre;
  const debut = session.journal.length === 0;
  $('commencer').hidden = !debut;
  $('message-nom').textContent = debut ? 'Message reçu' : 'Leur réponse';
  rendreVerdict(); rendreSuite(); rendreTermes(); rendreMandat(); rendreEssai(); rendreHistorique();
}
/** Où en est une négociation gardée, sans la rouvrir. */
function situer(x: Dossiers): { texte: string; presse: boolean } {
  const j = x.journal.at(-1), dernier = Date.parse(x.relances?.at(-1) ?? x.date), jours = Number.isNaN(dernier) ? 0 : Math.floor((Date.now() - dernier) / 864e5);
  if (!j) return { texte: 'À commencer', presse: false };
  if (x.derogation?.accordee) return { texte: `Accord par dérogation${x.derogation.qui ? ` de ${x.derogation.qui}` : ''}`, presse: false };
  const vaut = j.utilite_offre === null ? '' : `, leur offre vaut ${Math.round(j.utilite_offre)} sur 100`;
  if (j.evenement === 'conclusion' || (j.decision.action === 'accepter' && j.decision.fin)) return { texte: 'Accord conclu', presse: false };
  if (j.decision.action === 'escalader') return { texte: `À décider par un responsable${vaut}`, presse: true };
  if (j.decision.fin) return { texte: 'Close sans accord', presse: false };
  return jours >= 4 ? { texte: `Sans réponse depuis ${jours} jours${vaut}`, presse: true } : { texte: `Attend leur réponse${vaut}`, presse: false };
}
function rendreReprise(): void {
  const l = gardes();
  $('reprise').replaceChildren(...(l.length ? [h('h2', '', 'Mes négociations'), h('ul', '', ...l.map((x) => h('li', '',
    bouton('', '', () => essayer(() => commencer(x))), bouton('Supprimer', '', () => { try { localStorage.setItem(CLE, JSON.stringify(gardes().filter((y) => y.id !== x.id))); } catch { /* rien à supprimer */ } rendre(); $('titre-accueil').focus(); }))))] : []));
  $('reprise').querySelectorAll('li').forEach((li, i) => {
    const x = l[i]!, d = new Date(x.date);
    const e = situer(x);
    li.firstElementChild!.append(h('span', '', x.titre), h('small', e.presse ? 'presse' : '', `${e.texte}${Number.isNaN(d.getTime()) ? '' : `, ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`}`));
    li.lastElementChild!.setAttribute('aria-label', `Supprimer ${x.titre}`);
  });
}

/* ---------- Sorties ---------- */

/** Une page hébergée peut interdire le téléchargement direct : son hôte fournit alors cette fonction. */
type Hote = { enregistrerHote?: (nom: string, contenu: string) => Promise<void> };
function enregistrer(fichier: string, contenu: string, type = 'application/json'): void {
  const nom = traduireNom(fichier);
  const hote = (globalThis as Hote).enregistrerHote;
  if (hote) { hote(nom, contenu).then(() => annoncer(`${nom} enregistré.`), () => annoncer('Enregistrement annulé.')); return; }
  const u = URL.createObjectURL(new Blob([contenu], { type }));
  const a = Object.assign(document.createElement('a'), { href: u, download: nom });
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
  annoncer(`${nom} enregistré.`);
}
const nomFichier = () => c!.titre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'negociation';
function journalCsv(): string {
  const cel = (v: unknown) => { const s = typeof v === 'number' ? String(Math.round(v * 100) / 100).replace('.', ',') : String(v ?? ''); const t = /^[=+\-@\t]/.test(s) && typeof v !== 'number' ? `'${s}` : s; return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const l = session.journal.map((j) => [j.n, j.horodatage, j.offre ? direTermes(E(), j.offre) : '', j.utilite_offre, j.cible, j.evenement === 'conclusion' ? 'accord conclu' : j.decision.action, j.decision.termes ? direTermes(E(), j.decision.termes) : '', j.decision.motif.code, j.citation, j.empreinte]);
  return '\uFEFF' + [['N°', 'Date', 'Leur offre', 'Valeur', 'Visé', 'Décision', 'Nos termes', 'Motif', 'Message reçu', 'Empreinte'], ...l].map((r) => r.map(cel).join(';')).join('\r\n') + '\r\n';
}
const SORTIES: Record<string, () => void> = {
  enregistrer: () => { garder(); enregistrer(`${nomFichier()}-confidentiel.mandat.json`, `${JSON.stringify({ schema: SCHEMA, negociation: c }, null, 2)}\n`); },
  analyser: versDebrief,
  autre: () => {
    const z = $<HTMLInputElement>('interlocuteur'), nom = z.value.trim().slice(0, 60);
    if (!nom) { annoncer('Donnez un nom à ce nouvel interlocuteur.'); z.focus(); return; }
    garder();
    z.value = '';
    // Même mandat, mêmes réglages, nouveau fil : rien de ce qui a été dit à l'un ne passe à l'autre.
    commencer({ ...neuf(`${c!.titre.split(' · ')[0]} · ${nom}`, c!.dossier, c!.partie, c!.politique, c!.langue) });
    garder(); annoncer(`Négociation ouverte avec ${nom}.`);
  },
  debrief: () => enregistrer(`${nomFichier()}-echange.nego.json`, `${JSON.stringify(exporter(), null, 2)}\n`),
  rapport: () => { const f = verifierJournal(session.journal); if (f) { annoncer(`Journal altéré à l'entrée ${f}.`); return; } enregistrer(`${nomFichier()}-journal-confidentiel.csv`, traduireTableau(journalCsv()), 'text/csv'); },
};

/* ---------- Démarrage ---------- */

if (location.protocol === 'file:') $<HTMLAnchorElement>('retour').href = 'mandat.html';
for (const [k, n] of Object.entries(LANGUES)) langue.add(new Option(n, k));
langue.onchange = () => { if (!c) return; c.langue = langue.value as Langue; brouillon = enRelance ? relancer(E(), rendrePublique(derniereDecision()!), c.relances!.length, c.langue) : redigerDerniere(); garder(); rendreVerdict(); langue.focus(); };
const exemple = $<HTMLSelectElement>('exemple');
exemple.add(new Option('Choisir une situation', ''));
exemples().forEach((s, i) => exemple.add(new Option(s.titre, String(i))));
exemple.onchange = () => { const s = exemples()[Number(exemple.value)]; if (exemple.value && s) essayer(() => commencer(neuf(traduire(`${s.titre} (exemple)`), s.dossier, 'nous', s.politique))); exemple.value = ''; };
const fichier = $<HTMLInputElement>('fichier');
const charger = (f: File | undefined) => { if (!f) return; if (f.size > 4e6) { essayer(() => { throw new Error('fichier trop lourd.'); }); return; } void f.text().then((t) => essayer(() => ouvrirFichier(t, f.name))); };
$('ouvrir').onclick = () => fichier.click();
fichier.onchange = () => { charger(fichier.files?.[0]); fichier.value = ''; };
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => { e.preventDefault(); charger(e.dataTransfer?.files[0]); });
$('changer').onclick = () => { c = null; rendre(); scrollTo(0, 0); $('titre-accueil').focus({ preventScroll: true }); };
$('message').addEventListener('input', lire);
$<HTMLFormElement>('reception').onsubmit = (e) => { e.preventDefault(); decider(); };
$('commencer').onclick = () => { session.ouvrir(); suivre(); };
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-sortie]')) b.onclick = () => SORTIES[b.dataset.sortie!]!();
installerAide({
  etapes: [
    ['Donnez vos limites', 'Un mandat préparé dans PARETO, ou une situation fictive pour essayer.'],
    ['Collez le message reçu', 'Le copilote en tire les termes. Corrigez-les s’il s’est trompé.'],
    ['Lisez la décision, relisez la réponse', 'Accepter, contre-proposer, refuser ou passer la main. Le texte est à vous : modifiez-le avant de l’envoyer.'],
    ['Dites ce qui s’est passé', 'Ils ont répondu, ils acceptent, ou rien. Vos négociations sont gardées dans ce navigateur.'],
  ],
  mots: {
    mandat: 'Ce que vous avez le droit de signer : une limite par enjeu, une valeur d’ensemble minimale et des contreparties obligatoires.',
    réserve: 'La valeur d’ensemble minimale, de 0 à 100. En dessous, mieux vaut ne pas signer. Elle n’apparaît jamais dans les messages.',
    'valeur visée': 'Ce que le copilote cherche à obtenir à ce tour. Elle baisse quand l’autre cède, jamais sous votre réserve.',
    'passer la main': 'La décision sort de ce que votre mandat autorise : une personne doit trancher.',
  },
  clavier: [['Cmd ou Ctrl + K', 'Chercher une action'], ['Tab puis Entrée', 'Parcourir et valider'], ['Échap', 'Fermer une définition ou l’aide']],
});
installerPalette(() => [
  ...(c ? [
    ...(session.journal.length ? [{ nom: 'Copier la réponse', faire: () => void copier(brouillon) }] : [{ nom: 'Faire la première offre', faire: () => { session.ouvrir(); suivre(); } }]),
    { nom: 'Coller le message reçu', mots: 'réponse répondu', faire: () => { suite = 'repondu'; rendreSuite(); $('message').focus(); } },
    { nom: 'M’entraîner avec ce mandat', mots: 'simuler exercice', faire: () => { garder(); location.href = `entrainement.html#${encodeURIComponent(c!.id)}`; } },
    { nom: 'Tester ce mandat', mots: 'simulation réglage', faire: () => { $<HTMLDetailsElement>('avant').open = true; if (!resultats.size) lancerEssai(); $('avant').scrollIntoView({ block: 'center' }); } },
    { nom: 'Analyser dans DÉBRIEF', faire: versDebrief }, { nom: 'Enregistrer la négociation', mots: 'fichier sauvegarder', faire: () => SORTIES.enregistrer!() }, { nom: 'Journal des décisions', mots: 'csv excel export', faire: () => SORTIES.rapport!() },
    ...Object.entries(LANGUES).filter(([k]) => k !== c!.langue).map(([k, n]) => ({ nom: `Écrire en ${({ fr: 'français', en: 'anglais', es: 'espagnol' } as Record<string, string>)[k] ?? n}`, groupe: 'Langue', mots: 'traduire', faire: () => { langue.value = k; langue.dispatchEvent(new Event('change')); } })),
    { nom: 'Mes négociations', mots: 'accueil liste', groupe: 'Aller à', faire: () => $('changer').click() },
  ] : [{ nom: 'Ouvrir un mandat', mots: 'fichier importer', faire: () => fichier.click() }]),
  ...gardes().filter((x) => x.id !== c?.id).map((x) => ({ nom: x.titre, groupe: 'Mes négociations', note: situer(x).texte, faire: () => essayer(() => commencer(x)) })),
  ...exemples().map((s) => ({ nom: s.titre, groupe: 'Exemples', mots: s.secteur, faire: () => essayer(() => commencer(neuf(traduire(`${s.titre} (exemple)`), s.dossier, 'nous', s.politique))) })),
  { nom: 'S’entraîner', groupe: 'Aller à', faire: () => { location.href = 'entrainement.html'; } }, { nom: 'Démonstration MANDAT', groupe: 'Aller à', faire: () => $('retour').click() },
]);
// Un exemple pas encore commencé suit la langue de l'écran. Dès le premier message, plus rien ne bouge : le journal est scellé.
addEventListener('langue', () => {
  [...exemple.options].slice(1).forEach((o, i) => { o.textContent = exemples()[i]!.titre; });
  if (c && !session.journal.length) commencer({ ...traduireExemple(c), langue: langueEcran() });
  else { const ouverts = [...document.querySelectorAll('details[open][id]')].map((d) => d.id); rendre(); for (const id of ouverts) { const d = document.getElementById(id) as HTMLDetailsElement | null; if (d) d.open = true; } }
});
rendre();
{
  // Depuis PARETO : le mandat, et l'offre déjà reçue s'il y en a une.
  const recu = reprendre('mandat');
  if (recu && typeof recu.nego === 'object' && recu.nego !== null) essayer(() => {
    const l = recu.langue as Langue;
    commencer(neuf(typeof recu.titre === 'string' ? recu.titre.slice(0, 120) : 'Négociation', recu.nego as Dossier, partieParDefaut(recu.nego as Dossier), {}, Object.hasOwn(LANGUES, l) ? l : langueEcran()));
    const o = recu.offre as Record<string, unknown> | null;
    if (o && typeof o === 'object') { for (const e of E()) { const v = o[e.id]; if (e.type === 'nombre' ? typeof v === 'number' && Number.isFinite(v) : typeof v === 'string' && (e.domaine as string[]).includes(v)) { saisis[e.id] = v as Valeur; touches.add(e.id); } } rendreTermes(); }
    garder();
    annoncer(o ? 'Mandat et offre reçus de PARETO.' : 'Mandat reçu de PARETO.');
  });
}
