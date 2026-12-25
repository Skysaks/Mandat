import { langue, traduire } from "./langue.ts";
/**
 * Chercher une action : Cmd ou Ctrl + K, ou le bouton de l'en-tête. Identique dans PARETO, MANDAT, DÉBRIEF et RECETTE.
 * On tape quelques lettres, dans le désordre et sans accents, puis Entrée. Tout ce qui est ici existe aussi ailleurs dans la page.
 */
export interface Commande {
  nom: string;
  groupe?: string;
  /** Autres mots qui doivent la trouver. */
  mots?: string;
  /** Précision affichée à droite. */
  note?: string;
  /** Paroles ou titre d'une personne : ne se traduit pas. */
  telQuel?: boolean;
  faire: () => void;
}
const MAX = 40;
const plat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Chaque mot tapé doit se trouver quelque part. Un début de mot dans le nom passe avant le reste. */
export function filtrer(l: Commande[], saisie: string): Commande[] {
  const mots = plat(saisie).split(/\s+/).filter(Boolean);
  if (!mots.length) return l.slice(0, MAX);
  return l.map((c, i) => {
    const nom = plat(c.nom), tout = `${nom} ${plat(c.groupe ?? "")} ${plat(c.mots ?? "")}`;
    if (!mots.every((m) => tout.includes(m))) return null;
    const debut = mots.filter((m) => nom.startsWith(m)).length * 3 + mots.filter((m) => nom.includes(` ${m}`)).length * 2 + mots.filter((m) => nom.includes(m)).length;
    return { c, i, debut };
  }).filter((x) => x !== null).sort((a, b) => b.debut - a.debut || a.i - b.i).slice(0, MAX).map((x) => x.c);
}

export function installerPalette(commandes: () => Commande[]): void {
  const mac = /Mac|iPhone|iPad/.test(navigator.userAgent), d = document.createElement("dialog");
  d.id = "palette";
  d.setAttribute("aria-label", "Chercher une action");
  d.innerHTML = `<div class="palette-tete"><input id="palette-saisie" type="text" role="combobox" aria-expanded="true" aria-controls="palette-liste" aria-autocomplete="list" aria-label="Chercher une action" placeholder="Que voulez-vous faire ?" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go"><button type="button" data-fermer-palette>Fermer</button></div><ul id="palette-liste" role="listbox" aria-label="Actions"></ul><p id="palette-vide" role="status"></p>`;
  document.body.append(d);
  const z = d.querySelector("input")!, ul = d.querySelector("ul")!, vide = d.querySelector("p")!;
  for (const k of document.querySelectorAll("[data-palette] kbd")) k.textContent = mac ? "⌘K" : "Ctrl K";
  let toutes: Commande[] = [], l: Commande[] = [], i = 0;

  const marquer = (n: number, defiler = true) => {
    i = n;
    [...ul.querySelectorAll<HTMLElement>("[role=option]")].forEach((li, k) => {
      li.setAttribute("aria-selected", String(k === n));
      if (k === n && defiler) li.scrollIntoView({ block: "nearest" });
    });
    if (l.length) z.setAttribute("aria-activedescendant", `palette-${n}`); else z.removeAttribute("aria-activedescendant");
  };
  const rendre = () => {
    l = filtrer(toutes, z.value);
    ul.replaceChildren(...l.map((c, k) => {
      const li = document.createElement("li"), nom = document.createElement("span");
      li.id = `palette-${k}`; li.setAttribute("role", "option"); nom.textContent = c.nom; nom.translate = !c.telQuel; li.append(nom);
      if (c.groupe || c.note) { const s = document.createElement("small"); s.textContent = c.note ?? c.groupe!; li.append(s); }
      li.onclick = () => choisir(k);
      li.onpointermove = () => { if (i !== k) marquer(k, false); };
      return li;
    }));
    vide.textContent = l.length ? "" : "Rien ne correspond. Essayez un autre mot.";
    marquer(0);
  };
  const choisir = (k: number) => { const c = l[k]; if (!c) return; d.close(); c.faire(); };
  /** En anglais, on cherche dans les deux langues. */
  const nommer = (l: Commande[]): Commande[] => (langue() === "fr" ? l : l.map((c) => ({ ...c, nom: c.telQuel ? c.nom : traduire(c.nom), mots: `${c.nom} ${c.mots ?? ""} ${traduire(c.mots ?? "")}`, ...(c.groupe ? { groupe: traduire(c.groupe) } : {}), ...(c.note ? { note: traduire(c.note) } : {}) })));
  const ouvrir = () => { if (!d.isConnected) return; if (d.open) { d.close(); return; } toutes = nommer(commandes()); z.value = ""; rendre(); d.showModal(); z.focus(); };
  z.addEventListener("input", rendre);
  z.addEventListener("keydown", (e) => {
    const n = l.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (n) marquer((i + (e.key === "ArrowDown" ? 1 : n - 1)) % n); }
    else if (e.key === "Enter") { e.preventDefault(); choisir(i); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() !== "k" || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
    const autre = document.querySelector("dialog[open]");
    if (autre && autre !== d) return; // une fenêtre à la fois
    e.preventDefault();
    ouvrir();
  });
  document.addEventListener("click", (e) => {
    const c = e.target as Element;
    if (c.closest("[data-palette]")) { document.querySelector<HTMLDialogElement>("#aide-affichage")?.close(); ouvrir(); }
    else if (c === d || c.closest("[data-fermer-palette]")) d.close();
  });
}
