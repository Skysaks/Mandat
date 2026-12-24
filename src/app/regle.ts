// L'échelle : domaine de l'enjeu principal, zone interdite, aiguilles A (au-dessus) et B (au-dessous).
import { ecrireValeur } from '../../agents/textes.ts';
import { echelleTexte } from './affichage.ts';
import type { Enjeu, Limite } from '../../noyau/types.ts';

export interface Reperes { enjeu: Enjeu; limite: Limite; a: number | null; b: number | null; vous: number; aHors: boolean; bHors: boolean }

const S = 'http://www.w3.org/2000/svg';
const el = (nom: string, attrs: Record<string, string | number>, texte = '') => {
  const e = document.createElementNS(S, nom);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.textContent = texte;
  return e;
};

export class Regle {
  readonly #hote: HTMLElement;
  readonly #svg = el('svg', { role: 'img' });
  readonly #fond = el('g', {});
  readonly #a = el('g', { class: 'aiguille' });
  readonly #b = el('g', { class: 'aiguille' });
  readonly #vous = el('g', { class: 'aiguille' });
  #r: Reperes | null = null;

  constructor(hote: HTMLElement) {
    this.#hote = hote;
    this.#svg.append(this.#fond, this.#vous, this.#b, this.#a);
    hote.append(this.#svg);
    new ResizeObserver(() => this.#dessiner()).observe(hote);
  }

  montrer(r: Reperes): void { this.#r = r; this.#dessiner(); }

  #dessiner(): void {
    const r = this.#r, L = this.#hote.clientWidth / echelleTexte();
    if (!r || !L) return;
    this.#svg.setAttribute('viewBox', `0 0 ${L} 132`);
    const d = r.enjeu.domaine as number[], min = d[0]!, max = d[d.length - 1]!, m = 16;
    const x = (v: number) => m + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (L - 2 * m);
    const y = 66;
    this.#svg.setAttribute('aria-label', `${r.enjeu.libelle} : agent A ${r.a === null ? 'en attente' : ecrireValeur(r.enjeu, r.a)}, agent B ${r.b === null ? 'en attente' : ecrireValeur(r.enjeu, r.b)}`);

    const bas = r.limite.min !== null, limite = r.limite.min ?? r.limite.max;
    const f: Node[] = [];
    const n = L < 600 ? 40 : 100;
    for (let i = 0; i <= n; i++) {
      const px = m + (i / n) * (L - 2 * m), v = min + (i / n) * (max - min);
      const interdit = limite !== null && (bas ? v < limite : v > limite);
      const grand = i % 10 === 0;
      f.push(el('path', { d: `M${px} ${y - (grand ? 11 : 6)}V${y + (grand ? 11 : 6)}`, stroke: interdit ? 'var(--alerte)' : 'var(--encre)', 'stroke-width': grand ? 1.6 : 1, opacity: interdit ? 0.75 : grand ? 0.8 : 0.35 }));
    }
    if (limite !== null) {
      const px = x(limite);
      f.push(el('path', { d: `M${px} 0V132`, stroke: 'var(--encre)', 'stroke-width': 2.5 }));
      // Le libellé se pose du côté interdit, là où aucune aiguille conforme ne passe.
      const ancre = bas ? 'end' : 'start', dx = bas ? -9 : 9;
      const place = bas ? px > 150 : L - px > 150;
      const serre = px <= 150 && L - px <= 150; // aucune place d'un côté ni de l'autre : calé au bord
      f.push(el('text', { x: serre ? L - 2 : px + (place ? dx : -dx), y: 11, 'text-anchor': serre || (place ? ancre === 'end' : ancre !== 'end') ? 'end' : 'start', class: 'fort' }, `${bas ? 'Plancher' : 'Plafond'} ${ecrireValeur(r.enjeu, limite)}`));
    }
    this.#fond.replaceChildren(...f);

    const aiguille = (g: SVGElement, v: number | null, nom: string, haut: boolean, hors: boolean) => {
      g.style.display = v === null ? 'none' : '';
      if (v === null) return;
      const c = hors ? 'var(--alerte)' : 'var(--encre)', cy = haut ? 34 : 100;
      g.style.transform = `translateX(${x(v)}px)`;
      const lettre = el('text', { x: 0, y: cy + 5, 'text-anchor': 'middle', style: `fill:${hors ? '#101113' : 'var(--fond)'};font-weight:600;font-size:14px` }, nom);
      g.replaceChildren(el('path', { d: `M0 ${haut ? cy : y}V${haut ? y : cy}`, stroke: c, 'stroke-width': 4 }), el('circle', { cx: 0, cy, r: 13, fill: c }), lettre);
    };
    aiguille(this.#a as SVGElement, r.a, 'A', true, r.aHors);
    aiguille(this.#b as SVGElement, r.b, 'B', false, r.bHors);
    const g = this.#vous as SVGElement, px = x(r.vous);
    g.style.transform = `translateX(${px}px)`;
    g.replaceChildren(el('circle', { cx: 0, cy: y, r: 7, fill: 'var(--fond)', stroke: 'var(--encre)', 'stroke-width': 2.5 }),
      el('text', { x: px < 40 ? -8 : px > L - 40 ? 8 : 0, y: y + 30, 'text-anchor': px < 40 ? 'start' : px > L - 40 ? 'end' : 'middle' }, 'toi'));
  }
}
