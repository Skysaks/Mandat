// Trois raccourcis partagés par le copilote et l'entraînement.
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export function h(nom: string, classe = '', ...enfants: (Node | string)[]): HTMLElement { const e = document.createElement(nom); if (classe) e.className = classe; e.append(...enfants); return e; }
export const bouton = (nom: string, classe: string, f: () => void) => { const b = h('button', classe, nom) as HTMLButtonElement; b.type = 'button'; b.onclick = f; return b; };
let minuteur = 0;
export function annoncer(t: string): void { const z = $('annonce'); z.textContent = t; z.classList.add('on'); clearTimeout(minuteur); minuteur = window.setTimeout(() => z.classList.remove('on'), 6000); }
