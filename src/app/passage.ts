/**
 * Passer d'un outil à l'autre sans fichier. PARETO, MANDAT et DÉBRIEF en ligne partagent le même site, donc le même
 * stockage : l'un y dépose, l'autre reprend et efface aussitôt. Rien ne passe par l'adresse de la page ni par un serveur.
 * Ailleurs (fichier ouvert hors ligne, autre hébergeur), `remettre` rend false et l'appelant propose un fichier.
 */
export type Outil = "pareto" | "mandat" | "debrief";
const PAGES: Record<Outil, string> = { pareto: "/Pareto/", mandat: "/Mandat/copilote.html", debrief: "/Debrief/" };
const SITE = "skysaks.github.io", CLE = "passage/1", DUREE = 5 * 60_000;

export const memeSite = (): boolean => location.protocol === "https:" && location.hostname === SITE;

export function remettre(pour: Outil, contenu: object): boolean {
  if (!memeSite()) return false;
  try { localStorage.setItem(CLE, JSON.stringify({ pour, le: Date.now(), contenu })); } catch { return false; }
  location.href = PAGES[pour];
  return true;
}

/** Une seule lecture : le dépôt est effacé, qu'il soit pris ou périmé. */
export function reprendre(moi: Outil): Record<string, unknown> | null {
  if (!memeSite()) return null;
  try {
    const v = JSON.parse(localStorage.getItem(CLE) ?? "null") as { pour?: unknown; le?: unknown; contenu?: unknown } | null;
    if (!v) return null;
    const perime = typeof v.le !== "number" || Math.abs(Date.now() - v.le) > DUREE;
    if (perime || v.pour === moi) localStorage.removeItem(CLE);
    return !perime && v.pour === moi && typeof v.contenu === "object" && v.contenu !== null ? v.contenu as Record<string, unknown> : null;
  } catch { return null; }
}
