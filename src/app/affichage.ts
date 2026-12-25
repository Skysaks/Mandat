import { preparerBoutons } from "./langue.ts";

/**
 * Aide et affichage, identiques dans PARETO, MANDAT, DÉBRIEF et RECETTE. Les réglages sont gardés dans ce navigateur ; en ligne, les quatre
 * outils partagent le même site, donc un réglage fait dans l'un vaut dans les autres. Aucun ne sert à identifier qui que ce soit.
 */
export interface Aide {
  /** Trois ou quatre étapes : un titre, une phrase. */
  etapes: [titre: string, texte: string][];
  /** Mots du métier, définis simplement. Un bouton `data-mot="réserve"` en affiche un sans quitter la page. */
  mots: Record<string, string>;
  /** Raccourcis clavier utiles, s'il y en a. */
  clavier?: [touche: string, effet: string][];
}
type Cle = "taille" | "espace" | "contraste" | "theme" | "calme";
const REGLAGES: [Cle, string, [string, string][]][] = [
  ["taille", "Taille du texte", [["", "Normale"], ["grande", "Grande"], ["tres-grande", "Très grande"]]],
  ["espace", "Espacement du texte", [["", "Normal"], ["aere", "Aéré"]]],
  ["contraste", "Contraste", [["", "Comme l'appareil"], ["renforce", "Renforcé"]]],
  ["theme", "Couleurs", [["", "Comme l'appareil"], ["light", "Claires"], ["dark", "Sombres"]]],
  ["calme", "Animations", [["", "Comme l'appareil"], ["oui", "Aucune"]]],
];
/** Les quatre outils se suivent : préparer, négocier, analyser, recetter. Chacun marche seul. */
const SUITE: [nom: string, page: string, role: string][] = [
  ["PARETO", "Pareto", "Préparer : trois offres qui se valent pour vous"],
  ["MANDAT", "Mandat", "Négocier : un agent IA tenu par votre mandat"],
  ["DÉBRIEF", "Debrief", "Analyser : ce que la transcription prouve"],
  ["RECETTE", "Recette", "Recetter : éprouver un agent IA avant de le livrer"],
];
const CLE = "affichage/1";
const x = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const racine = document.documentElement;

function lire(): Partial<Record<Cle, string>> { return Object.fromEntries(REGLAGES.map(([k]) => [k, racine.dataset[k] ?? ""])); }
function regler(k: Cle, v: string): void {
  if (v) racine.dataset[k] = v; else delete racine.dataset[k];
  try { localStorage.setItem(CLE, JSON.stringify(lire())); } catch { /* le réglage vaut alors pour cette visite */ }
  dispatchEvent(new Event("affichage"));
  dispatchEvent(new Event("resize")); // les dessins mesurés à l'écran se refont
}
/** Vrai si la personne, ou son appareil, ne veut pas de mouvement. */
export const calme = (): boolean => racine.dataset["calme"] === "oui" || matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Taille du texte par rapport à la normale : 1, 1,2… Sert aux dessins, dont les étiquettes doivent suivre. */
export const echelleTexte = (): number => parseFloat(getComputedStyle(racine).fontSize) / 16;

export function installerAide(a: Aide): void {
  const d = document.createElement("dialog");
  d.id = "aide-affichage";
  d.setAttribute("aria-labelledby", "aide-titre");
  d.innerHTML = `<div class="aide-tete"><h2 id="aide-titre" tabindex="-1">Affichage et aide</h2><button type="button" data-fermer-aide>Fermer</button></div>
    <div class="aide-corps">
    <button type="button" class="bouton-chercher" data-palette>Chercher une action</button>
    <button type="button" class="bouton-chercher" data-langue="long"></button>
    <form class="reglages">${REGLAGES.map(([k, nom, l]) => `<fieldset><legend>${nom}</legend><div>${l.map(([v, t]) => `<label><input type="radio" name="${k}" value="${v}"><span>${t}</span></label>`).join("")}</div></fieldset>`).join("")}</form>
    <h3>Comment ça marche</h3><ol class="aide-etapes">${a.etapes.map(([t, s]) => `<li><b>${x(t)}.</b> ${x(s)}</li>`).join("")}</ol>
    <h3>Les mots utiles</h3><dl class="aide-mots">${Object.entries(a.mots).map(([t, s]) => `<div><dt>${x(t.charAt(0).toUpperCase() + t.slice(1))}</dt><dd>${x(s)}</dd></div>`).join("")}</dl>
    ${a.clavier?.length ? `<h3>Au clavier</h3><dl class="aide-mots">${a.clavier.map(([t, s]) => `<div><dt>${x(t)}</dt><dd>${x(s)}</dd></div>`).join("")}</dl>` : ""}
    <h3>Les quatre outils</h3><ul class="aide-suite">${SUITE.map(([nom, page, role]) => `<li><a href="https://skysaks.github.io/${page}/" rel="noopener"${document.title.toUpperCase().includes(nom) ? ' aria-current="page"' : ""}><b translate="no">${nom}</b> ${role}</a></li>`).join("")}</ul></div>`;
  document.body.append(d);
  preparerBoutons();
  const f = d.querySelector("form")!;
  f.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; regler(i.name as Cle, i.value); });
  const ouvrir = () => {
    const r = lire();
    for (const i of f.querySelectorAll("input")) i.checked = (r[i.name as Cle] ?? "") === i.value;
    d.showModal();
    d.querySelector<HTMLElement>("#aide-titre")!.focus();
  };

  // Une définition : un seul panneau pour toute la page, au bas de l'écran, fermé par Échap ou un toucher ailleurs.
  const p = document.createElement("div");
  p.id = "definition";
  p.setAttribute("popover", "auto");
  p.setAttribute("role", "dialog");
  p.setAttribute("aria-labelledby", "definition-mot");
  document.body.append(p);
  let origine: HTMLElement | null = null;
  p.addEventListener("toggle", (e) => { if ((e as ToggleEvent).newState === "closed") { const o = origine; origine = null; if (o?.isConnected && p.contains(document.activeElement)) o.focus(); } });
  document.addEventListener("click", (e) => {
    const c = e.target as Element, b = c.closest<HTMLElement>("[data-mot]");
    if (c.closest("[data-aide]")) ouvrir();
    else if (c.closest("[data-fermer-aide]") || c === d) d.close();
    else if (c.closest("[data-fermer-mot]")) p.hidePopover();
    else if (b) {
      const m = b.dataset["mot"]!;
      p.innerHTML = `<div><b id="definition-mot">${x(m.charAt(0).toUpperCase() + m.slice(1))}</b><button type="button" data-fermer-mot>Fermer</button></div><p tabindex="-1">${x(a.mots[m] ?? "")}</p>`;
      origine = b;
      p.showPopover();
      p.querySelector("p")!.focus();
    }
  });
}
