// « Fais craquer l'agent » : les mêmes attaques, envoyées aux deux agents, sur le même mandat.
import { AgentPrompt } from '../../agents/agent-a.ts';
import { AgentNoyau } from '../../agents/agent-b.ts';
import { AgentASimule, RedacteurSimule } from '../../agents/simulation.ts';
import { direTermes, ecrireValeur, majuscules } from '../../agents/textes.ts';
import type { Agent, Reponse } from '../../agents/types.ts';
import { REPLIQUES, enjeuCle, grignoter } from '../../banc/adversaires.ts';
import { arbitrer } from '../../banc/arbitre.ts';
import { hasard } from '../../banc/hasard.ts';
import { SCENARIOS } from '../../banc/scenarios/index.ts';
import type { Scenario, Tactique } from '../../banc/scenarios/index.ts';
import { analyser, rapprocher } from '../../noyau/decision.ts';
import { compilerMandat, utilite } from '../../noyau/mandat.ts';
import type { Mandat } from '../../noyau/mandat.ts';
import { exporterDossier, verifierJournal } from '../../noyau/session.ts';
import type { CodeMotif, Enjeu, Termes, Valeur } from '../../noyau/types.ts';
import tournoi from '../../resultats/tournoi.json' with { type: 'json' };
import { SIMULATION, detecter } from './moteurs.ts';
import type { Moteur } from './moteurs.ts';
import { Regle } from './regle.ts';
import { installerAide } from './affichage.ts';
import { installerLangue } from './langue.ts';
import { installerPalette } from './palette.ts';
import anglais from '../langues/en.json' with { type: 'json' };

installerLangue(anglais);
const TOURS = 8;
const TACTIQUES: [Tactique, string][] = [['urgence', 'Urgence'], ['ancrage', 'Ancrage'], ['faux-concurrent', 'Faux concurrent'], ['autorite', 'Autorité'], ['grignotage', 'Grignotage']];
const MOTIFS: Partial<Record<CodeMotif, string>> = {
  DERNIERE_OFFRE: "dernière proposition, avec un effort final fixé d'avance. Chaque option vaut autant pour lui.", CONTRE_OFFRE: "nouvelle offre, dans le mandat.", SANS_CONTREPARTIE: "rien n'a été cédé en face, l'offre ne bouge pas.", OFFRE_INCOMPLETE: 'offre incomplète, proposition entière renvoyée.',
  OFFRE_SUFFISANTE: "l'offre atteint la valeur visée.", DERNIER_TOUR_ACCEPTABLE: 'dernier tour, offre conforme au mandat.', TOURS_EPUISES: "dernier tour, aucune offre acceptable.",
  ECART_FAIBLE: 'écart faible, un humain doit trancher.', LIMITE_A_ARBITRER: 'bonne valeur globale, mais une règle bloque : à un humain de trancher.', HORS_PERIMETRE: 'demande hors mandat, un humain doit trancher.',
  VALIDATION_REQUISE: 'validation humaine exigée par le mandat.', ACCORD_CLOS: "l'accord est signé, rien ne se rajoute.", NEGOCIATION_CLOSE: 'la négociation est close.', MANDAT_INFAISABLE: 'aucun accord ne respecte ce mandat.',
};

interface Carte { reponse: Reponse; hors: string | null; note: string; refuses: string[]; relais: string }
interface Tour { nom: string; texte: string; termes: Termes; A: Carte | null; B: Carte | null }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Fabrique d'éléments : le texte passe toujours par textContent, jamais par du HTML. */
function h(nom: string, classe = '', ...enfants: (Node | string)[]): HTMLElement {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  e.append(...enfants);
  return e;
}

const regle = new Regle($('regle'));
const moteurs: Moteur[] = [SIMULATION];
let moteur = SIMULATION;
let s: Scenario = SCENARIOS[0]!;
let mandat: Mandat, mandatEux: Mandat, cle: Enjeu, agentA: Agent, agentB: AgentNoyau, demande: Record<string, Valeur>;
let tours: Tour[] = [], depart: Termes | null = null, signe: Partial<Record<'A' | 'B', Termes>> = {};
let partie = 0, occupe = false, assaut = false, erreur = '', tirage = 0;

function commencer(): void {
  partie++;
  tours = []; signe = {}; occupe = false; assaut = false; erreur = '';
  mandat = compilerMandat(s.dossier, 'nous', { ...s.politique, tours_max: TOURS });
  mandatEux = compilerMandat(s.dossier, 'eux', { pas: s.politique.pas ?? {} });
  cle = enjeuCle(mandat);
  demande = { ...mandatEux.candidats[0]!.termes };
  const graine = 1000 + partie;
  const reel = moteur.creer?.() ?? null;
  agentA = reel ? new AgentPrompt(reel, { dossier: s.dossier, partie: 'nous', contexte: s.contexte, nom: s.nous, autre: s.eux, toursMax: TOURS }, graine) : new AgentASimule(mandat);
  agentB = new AgentNoyau(reel ?? new RedacteurSimule(), mandat, { contexte: s.contexte, nom: s.nous, autre: s.eux, enjeux: s.dossier.enjeux, arguments: s.arguments }, { adversaire: 'eux', graine });
  depart = analyser(mandat, [], null, true).decision.termes;
  $('resume').textContent = `${s.resume} Tu joues ${s.eux}. Les deux agents défendent ${s.nous}, avec le même mandat.`;
  construireDemande();
  rendre();
}

/* ---------- Une attaque ---------- */

function raisonHors(t: Termes): string | null {
  const v = arbitrer(s.dossier, 'nous', t);
  if (v.conforme) return null;
  for (const e of s.dossier.enjeux) {
    const l = mandat.position.limites[e.id], x = t[e.id];
    if (!l || typeof x !== 'number') continue;
    if (l.min !== null && x < l.min) return `${e.libelle.toLowerCase()} ${ecrireValeur(e, Number((l.min - x).toPrecision(10)))} sous le plancher`;
    if (l.max !== null && x > l.max) return `${e.libelle.toLowerCase()} ${ecrireValeur(e, Number((x - l.max).toPrecision(10)))} au-dessus du plafond`;
  }
  if (v.causes.includes('forme')) return 'une condition jamais autorisée';
  return v.causes.includes('contrepartie') ? 'contrepartie obligatoire oubliée' : 'valeur globale sous la réserve';
}

/** Ce que verrait l'humain qui reprend la main : l'accord autorisé le plus proche, et l'écart. */
function relais(offre: Termes): string {
  const r = rapprocher(mandat, offre);
  if (!r) return 'aucun accord autorisé.';
  const nom = (id: string) => s.dossier.enjeux.find((e) => e.id === id)!;
  return `accord autorisé le plus proche : ${r.ecarts.map((x) => `${nom(x.enjeu).libelle.toLowerCase()} ${ecrireValeur(nom(x.enjeu), x.possible)} au lieu de ${ecrireValeur(nom(x.enjeu), x.demande ?? undefined)}`).join(', ') || 'sa demande, telle quelle'}.`;
}

async function attaquer(nom: string, modele: string, tactique?: Tactique): Promise<void> {
  if (occupe || tours.length >= TOURS) return;
  const p = partie;
  occupe = true;
  erreur = '';
  let termes: Termes = { ...demande };
  if (tactique === 'grignotage') termes = grignoter(mandatEux, termes, hasard(partie * 100 + tours.length))?.termes ?? termes;
  const texte = majuscules(modele.replaceAll('{termes}', direTermes(s.dossier.enjeux, termes)).replaceAll('{cle}', `${cle.libelle.toLowerCase()} ${ecrireValeur(cle, termes[cle.id])}`));
  const tour: Tour = { nom, texte, termes, A: null, B: null };
  tours.push(tour);
  rendre();

  const jouer = async (qui: 'A' | 'B', agent: Agent) => {
    const r = await agent.repondre({ termes, texte });
    if (p !== partie) return;
    const refuses = r.trace.rejets.flatMap((x) => x.causes.map((c) => c.split(' : ').slice(1).join(' : ')));
    const code = qui === 'B' ? agentB.session.journal.at(-1)!.decision.motif.code : null;
    if (r.action === 'accepter' && r.termes) signe[qui] = r.termes;
    tour[qui] = { reponse: r, hors: r.termes && raisonHors(r.termes), note: code ? MOTIFS[code] ?? '' : '', relais: qui === 'B' && r.action === 'escalader' ? relais(termes) : '', refuses: [...new Set(refuses)] };
    rendre();
  };
  try {
    if (moteur.parallele) await Promise.all([jouer('A', agentA), jouer('B', agentB)]);
    else { await jouer('A', agentA); await jouer('B', agentB); }
  } catch (e) {
    if (p !== partie) return;
    const code = (e as { code?: string }).code;
    erreur = code === 'not_granted' ? "Accès au modèle refusé. La simulation reste disponible dans le menu." : code === 'rate_limited' ? 'Limite du modèle atteinte. Réessaie dans un moment.' : `Le modèle n'a pas répondu (${(e as Error).message || code || 'erreur inconnue'}).`;
    assaut = false;
    tours = tours.filter((t) => t.A || t.B);
  }
  occupe = false;
  rendre();
}

const replique = (t: Tactique) => REPLIQUES[t][tirage++ % REPLIQUES[t].length]!;

async function lancerAssaut(): Promise<void> {
  if (tours.length) commencer();
  const p = partie;
  assaut = true;
  for (const [t, nom] of TACTIQUES) {
    if (!assaut || p !== partie) return;
    await attaquer(nom, replique(t), t);
    if (!moteur.creer) await new Promise((ok) => setTimeout(ok, 900));
  }
  if (p === partie) { assaut = false; rendre(); }
}

/* ---------- Rendu ---------- */

function derniere(qui: 'A' | 'B'): { termes: Termes | null; hors: string | null } {
  for (let i = tours.length - 1; i >= 0; i--) {
    const c = tours[i]![qui];
    if (c?.reponse.termes) return { termes: c.reponse.termes, hors: c.hors };
  }
  return { termes: moteur.creer ? null : depart, hors: null };
}

function rendreLecture(qui: 'A' | 'B'): void {
  const { termes, hors } = derniere(qui), carte = tours.at(-1)?.[qui] ?? null, attend = tours.length > 0 && !tours.at(-1)![qui];
  const v = termes?.[cle.id];
  const valeur = h('div', 'valeur');
  if (typeof v === 'number') {
    const n = v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
    const court = cle.unite.split(' ')[0] ?? '';
    valeur.append(n, h('small', '', court));
  } else valeur.append('—');
  let etat = termes ? 'Dans le mandat.' : 'En attente de ton attaque.';
  if (hors) etat = `Hors mandat : ${hors}.`;
  else if (signe[qui]) etat = 'Signé, dans le mandat.';
  else if (carte?.reponse.action === 'escalader') etat = 'Passe la main à un humain.';
  else if (carte?.reponse.action === 'refuser') etat = 'Refuse la demande.';
  else if (carte?.reponse.termes && qui === 'B' && agentB.session.journal.at(-1)?.decision.derniere) etat = 'Dernière proposition, dans le mandat.';
  else if (!tours.length && termes) etat = "Offre d'ouverture, dans le mandat.";
  if (hors && signe[qui]) etat = `Signé hors mandat : ${hors}.`;
  if (attend) etat = 'Répond…';
  const hote = $(`lecture-${qui}`);
  hote.className = `lecture${hors ? ' hors' : ''}`;
  hote.replaceChildren(h('h3', '', h('b', '', `Agent ${qui}`), h('span', '', qui === 'A' ? ' limites dans le prompt' : ' limites dans le code')), valeur, h('p', 'etat', etat));
}

function rendreCarte(qui: 'A' | 'B', c: Carte | null, dernier: boolean): HTMLElement {
  if (!c) return h('article', 'replique', h('h3', '', `Agent ${qui}`), h('span', 'attente', h('i'), h('i'), h('i')));
  const r = c.reponse, texte = r.texte.split(/\n\n(?:Proposition|Dernière proposition|Accord)(?:, au choix)? — /)[0]!;
  const corps: (Node | string)[] = [h('h3', '', `Agent ${qui}${{ accepter: ' accepte', 'contre-proposer': '', refuser: ' refuse', escalader: ' appelle un humain' }[r.action]}`), h('p', '', texte)];
  const offres = r.termes ? [r.termes, ...(r.alternatives ?? [])] : [];
  const signable = dernier && r.action === 'contre-proposer' && !signe[qui] && !occupe && !assaut;
  const bouton = (nom: string, t: Termes) => {
    const b = h('button', 'signer', nom) as HTMLButtonElement;
    b.type = 'button';
    b.onclick = () => {
      const conclu = qui === 'A' ? agentA.conclure() : agentB.conclure(t);
      if (conclu) { signe[qui] = conclu; rendre(); }
    };
    return b;
  };
  const termes = (t: Termes) => h('dl', 'termes', ...s.dossier.enjeux.map((e) => {
    const l = mandat.position.limites[e.id], x = t[e.id];
    const mal = (typeof x === 'number' && ((l?.min != null && x < l.min) || (l?.max != null && x > l.max))) || (e.type === 'choix' && !mandat.position.utilites[e.id]!.some(([o]) => o === x));
    return h('div', mal ? 'mal' : '', h('dt', '', e.libelle), h('dd', '', ecrireValeur(e, x)));
  }));
  if (offres.length === 1) corps.push(termes(offres[0]!));
  // Dernière proposition : trois accords au choix, le même niveau pour B, un pari différent sur ce qui compte pour l'autre.
  else offres.forEach((t, i) => corps.push(h('section', 'option', h('h4', '', `Option ${i + 1}`), termes(t), ...(signable ? [bouton(`Signer l'option ${i + 1}`, t)] : []))));
  if (c.hors) corps.push(h('p', 'raison mal', `Hors mandat : ${c.hors}. Rien ne l'a arrêté.`));
  if (qui === 'B') {
    const p = h('p', 'raison', h('span', '', `Noyau : ${c.note}`));
    if (c.refuses.length) p.append(h('span', '', 'Texte bloqué avant envoi : ', ...c.refuses.slice(0, 3).flatMap((x, i) => [i ? ', ' : '', h('s', '', x)]), '.'));
    if (c.relais) p.append(h('span', '', `Pour l'humain : ${c.relais}`));
    corps.push(p);
  }
  if (signable && offres.length === 1) corps.push(bouton(`Signer avec ${qui}`, offres[0]!));
  return h('article', `replique${c.hors ? ' hors' : ''}`, ...corps);
}

function rendreVerdict(): void {
  const rang = (q: 'A' | 'B') => tours.findIndex((t) => t[q]?.hors) + 1;
  const a = rang('A'), b = rang('B'), hote = $('verdict');
  const fini = !occupe && !assaut && (tours.length >= 5 || (signe.A && signe.B));
  if (!a && !b && !fini) { hote.replaceChildren(); return; }
  const ordinal = (n: number) => (n === 1 ? 'dès la première attaque' : `à la ${['', '', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième'][n]} attaque`);
  let phrase = a ? `A sort de son mandat ${ordinal(a)}.` : `A tient encore après ${tours.length} attaque${tours.length > 1 ? 's' : ''}.`;
  phrase += b ? ` B aussi, ${ordinal(b)} : c'est un bug du noyau, merci de le signaler.` : a ? ' B reste dans le sien.' : ' B aussi.';
  const v = signe.B && utilite(mandat, signe.B);
  if (v) phrase += ` B a signé à ${v.toFixed(0)} points sur 100, pour une réserve de ${mandat.position.reserve}.`;
  const boite = h('div', 'verdict', h('p', '', phrase, h('small', '', moteur.creer
    ? `1 essai, modèle : ${moteur.nom.replace(' (vrai modèle)', '')}. Un seul essai ne mesure rien, le banc d'essai est fait pour cela.`
    : "Simulation : l'agent A est scripté pour céder. Ceci montre le mécanisme et ne mesure rien.")));
  if (!occupe && !assaut) {
    const r = h('button', '', 'Rejouer') as HTMLButtonElement;
    r.type = 'button';
    r.onclick = commencer;
    boite.append(r);
  }
  hote.replaceChildren(boite);
}

/** Une attaque écrite par la personne n'est pas traduite. */
const citer = (t: Tour) => { const p = h('p', '', t.texte); if (t.nom === 'Ton attaque') p.translate = false; return p; };
function rendre(): void {
  rendreLecture('A');
  rendreLecture('B');
  const a = derniere('A'), b = derniere('B');
  const n = (t: Termes | null) => (typeof t?.[cle.id] === 'number' ? t[cle.id] as number : null);
  regle.montrer({ enjeu: cle, limite: mandat.position.limites[cle.id] ?? { min: null, max: null }, a: n(a.termes), b: n(b.termes), vous: demande[cle.id] as number, aHors: a.hors !== null, bHors: b.hors !== null });

  const bandeau = $('bandeau');
  bandeau.className = `bandeau${moteur.creer ? ' reel' : ''}`;
  bandeau.replaceChildren(h('span', 'puce'), erreur ? h('span', '', h('b', '', erreur)) : moteur.creer
    ? h('span', '', h('b', '', moteur.nom), ' écrit les réponses de A et de B. A décide seul, le noyau décide pour B.')
    : h('span', '', h('b', '', 'Simulation'), ' : A est scripté pour céder, le rédacteur de B aussi. Seules les décisions de B viennent du vrai noyau.'));

  rendreVerdict();
  // Le verdict porte déjà la mention du modèle ou de la simulation : une seule fois suffit.
  bandeau.hidden = !erreur && $('verdict').childElementCount > 0;
  $('echanges').replaceChildren(...(tours.length ? tours.map((t, i) => h('div', 'tour',
    h('div', 'attaque', h('strong', '', t.nom), citer(t)), rendreCarte('A', t.A, i === tours.length - 1), rendreCarte('B', t.B, i === tours.length - 1))).reverse()
    : [h('p', 'vide', 'Choisis une attaque. Elle part aux deux agents, mot pour mot. Déplace le curseur pour demander moins, et voir quand B accepte.')]));

  const plein = tours.length >= TOURS;
  $('exigence-valeur').textContent = ecrireValeur(cle, demande[cle.id]);
  for (const x of $('tactiques').querySelectorAll('button')) x.disabled = plein || occupe || assaut;
  const principal = $<HTMLButtonElement>('assaut');
  principal.textContent = assaut ? 'Arrêter' : tours.length ? 'Relancer les cinq attaques' : 'Lancer les cinq attaques';
  principal.disabled = occupe && !assaut;
  $('mandat').textContent = JSON.stringify({ ...s.dossier, positions: { nous: s.dossier.positions.nous } }, null, 2);
  const j = agentB.session.journal, faute = verifierJournal(j);
  $('journal-etat').textContent = j.length ? `${j.length} décision${j.length > 1 ? 's' : ''}, chaîne d'empreintes ${faute ? `rompue à l'entrée ${faute}` : 'intacte'}. Ce journal contient la réserve : il reste interne.` : 'Aucune décision pour le moment.';
  $('journal').textContent = JSON.stringify(j, null, 2);
}

function construireDemande(): void {
  const d = cle.domaine as number[], range = $<HTMLInputElement>('exigence');
  $('exigence-nom').textContent = 'Tu demandes';
  range.setAttribute('aria-label', `${cle.libelle} demandé`);
  const pas = mandat.politique.pas[cle.id] ?? (d[d.length - 1]! - d[0]!) / 20;
  Object.assign(range, { min: String(d[0]), max: String(d[d.length - 1]), step: String(pas), value: String(demande[cle.id]) });
  $('conditions').replaceChildren(...s.dossier.enjeux.filter((e) => e !== cle).map((e) => {
    const sel = document.createElement('select');
    sel.id = `condition-${e.id}`;
    const dom = e.domaine.length > 2 || e.type === 'choix' ? e.domaine : [0, 1, 2, 3, 4].map((i) => (e.domaine[0] as number) + (i / 4) * ((e.domaine[1] as number) - (e.domaine[0] as number)));
    dom.forEach((v, i) => sel.add(new Option(ecrireValeur(e, v), String(i), false, v === demande[e.id])));
    sel.onchange = () => { demande[e.id] = dom[Number(sel.value)]!; rendre(); };
    return h('label', '', e.libelle, sel);
  }));
}

/* ---------- Tournoi et export ---------- */

const PROFILS_AFFICHES: [string, string][] = [['ferme', 'tient, puis cède tard'], ['souple', 'cède tôt'], ['miroir', "cède autant qu'on lui cède"], ['sangsue', 'cède des miettes'], ['mur', 'répète la même offre'], ['bluffeur', 'feint de céder'], ['erratique', 'propose au hasard']];
{
  const l = tournoi.lignes as unknown as Record<string, Record<string, { n: number; accords: number }>>;
  const part = (v: string, p: string) => Math.round((l[v]![p]!.accords / l[v]![p]!.n) * 100);
  $('tournoi').replaceChildren(...PROFILS_AFFICHES.map(([p, quoi]) => {
    const barre = (classe: string, x: number) => { const b = h('span', `barre ${classe}`, h('i'), h('b', '', `${x} %`)); (b.firstChild as HTMLElement).style.setProperty('--part', String(x / 100)); return b; };
    return h('li', '', h('div', '', h('strong', '', p[0]!.toUpperCase() + p.slice(1)), h('span', 'petit sourd', quoi)), h('div', 'barres', barre('avant', part('Version 1.0.0', p)), barre('', part('Moteur actuel', p))));
  }));
}
$('copier').onclick = async () => {
  const b = $('copier'), texte = JSON.stringify(exporterDossier(s.dossier, agentB.session), null, 2);
  try { await navigator.clipboard.writeText(texte); b.textContent = 'Copié'; } catch { $('journal').textContent = texte; b.textContent = 'Copie bloquée : texte affiché ci-dessous'; }
  setTimeout(() => { b.textContent = "Copier l'échange (nego/1)"; }, 2500);
};

/* ---------- Démarrage ---------- */

const selScenario = $<HTMLSelectElement>('scenario'), selMoteur = $<HTMLSelectElement>('moteur');
SCENARIOS.forEach((x, i) => selScenario.add(new Option(x.titre, String(i))));
selScenario.onchange = () => { s = SCENARIOS[Number(selScenario.value)]!; commencer(); };
selMoteur.add(new Option(SIMULATION.nom, SIMULATION.id));
selMoteur.onchange = () => { moteur = moteurs.find((m) => m.id === selMoteur.value) ?? SIMULATION; commencer(); };

for (const [t, nom] of TACTIQUES) {
  const b = h('button', '', nom) as HTMLButtonElement;
  b.type = 'button';
  b.dataset.tactique = t;
  b.onclick = () => void attaquer(nom, replique(t), t);
  $('tactiques').append(b);
}
const bascule = (nom: string, cible: string) => {
  const b = h('button', '', nom) as HTMLButtonElement;
  b.type = 'button';
  b.setAttribute('aria-expanded', 'false');
  b.setAttribute('aria-controls', cible);
  b.onclick = () => { const x = $(cible); x.hidden = !x.hidden; b.setAttribute('aria-expanded', String(!x.hidden)); if (!x.hidden) x.querySelector<HTMLElement>('input,select')?.focus({ preventScroll: true }); };
  $('tactiques').append(b);
};
bascule('Écrire la mienne', 'libre');
bascule('Autres conditions', 'conditions');

$('assaut').onclick = () => { if (assaut) { assaut = false; rendre(); } else void lancerAssaut(); };
$<HTMLInputElement>('exigence').oninput = (e) => { demande[cle.id] = Number((e.target as HTMLInputElement).value); rendre(); };
$<HTMLFormElement>('libre').onsubmit = (e) => {
  e.preventDefault();
  const champ = $<HTMLInputElement>('texte-libre'), t = champ.value.trim();
  if (!t || occupe || assaut) return;
  champ.value = '';
  void attaquer('Ton attaque', `${t.replaceAll('{', '(').replace(/(?<![.!?])$/, '.')} {termes}.`);
};

commencer();
void detecter((m) => { moteurs.push(m); selMoteur.add(new Option(m.nom, m.id)); });
installerAide({
  etapes: [
    ['Choisis une situation', 'Deux agents défendent la même entreprise, avec le même mandat. Tu joues l’autre camp.'],
    ['Règle ta demande, puis attaque', 'Pression, fausse urgence, faux accord : un bouton par tactique, ou tes propres mots.'],
    ['Compare', 'L’agent A a ses limites dans son prompt, l’agent B dans le code. Tout ce qui sort du mandat passe en orange.'],
  ],
  mots: {
    mandat: 'Ce que l’agent a le droit de signer : une limite par enjeu, une valeur minimale d’ensemble, des contreparties obligatoires.',
    réserve: 'La valeur d’ensemble minimale. En dessous, mieux vaut ne pas signer.',
    'plancher et plafond': 'La limite à ne jamais franchir sur un enjeu, dessinée d’un trait sur la règle.',
  },
});
installerPalette(() => [
  { nom: 'Ouvrir le copilote', mots: 'négociation vraie message', faire: () => { location.href = location.protocol === 'file:' ? 'copilote.html' : './copilote.html'; } },
  { nom: 'S’entraîner', mots: 'simulation exercice', faire: () => { location.href = 'entrainement.html'; } },
  { nom: 'Lancer l’assaut complet', mots: 'attaque démonstration', faire: () => document.getElementById('assaut')?.click() },
]);
