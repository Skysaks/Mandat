// Relecture d'un mandat avant de le confier à qui que ce soit : ce qu'il autorise vraiment, et ce qui cloche.
// Confidentiel : tout ici touche aux limites. À montrer au responsable, jamais à l'autre partie ni au modèle.
import { EPSILON, compilerMandat, correspond, utiliteEnjeu } from './mandat.ts';
import type { Mandat } from './mandat.ts';
import type { Dossier, Enjeu, Politique, Termes, Valeur } from './types.ts';

export type CodeAlerte = 'INFAISABLE' | 'PEU_D_ACCORDS' | 'RESERVE_NULLE' | 'LIMITE_JAMAIS_ATTEINTE' | 'CONTREPARTIE_INUTILE' | 'ENJEU_ECRASANT' | 'ENJEU_SANS_POIDS' | 'TOUT_A_VALIDER' | 'GRILLE_ELARGIE';
export interface Alerte { gravite: 'bloquant' | 'attention' | 'info'; code: CodeAlerte; enjeu: string | null; detail: string }

export interface Extreme { enjeu: Enjeu; /** La pire valeur que ce mandat peut signer, quand tout le reste compense. */ pire: Valeur; meilleure: Valeur; limite: Valeur | null }
export interface Diagnostic {
  accords: number;
  reserve: number;
  /** Bornes de l'utilité des accords autorisés. */
  haut: number;
  bas: number;
  extremes: Extreme[];
  /** L'accord autorisé le moins bon pour moi : ce qu'un responsable accepte en signant. */
  pireAccord: Termes | null;
  meilleurAccord: Termes | null;
  alertes: Alerte[];
}

const PEU = 10;
const ECRASANT = 0.7;

export function diagnostiquer(dossier: Dossier, partie: string, politique: Partial<Politique> = {}, m: Mandat = compilerMandat(dossier, partie, politique)): Diagnostic {
  const alertes: Alerte[] = [];
  const dire = (gravite: Alerte['gravite'], code: CodeAlerte, detail: string, enjeu: string | null = null) => alertes.push({ gravite, code, enjeu, detail });
  const c = m.candidats, premier = c[0], dernier = c.at(-1);

  const extremes = m.enjeux.map((e): Extreme => {
    let pire: Valeur | undefined, meilleure: Valeur | undefined, uPire = Infinity, uMieux = -Infinity;
    for (const { termes } of c) {
      const v = termes[e.id]!, u = utiliteEnjeu(m, e, v)!;
      if (u < uPire) { uPire = u; pire = v; }
      if (u > uMieux) { uMieux = u; meilleure = v; }
    }
    const l = m.position.limites[e.id];
    const p = m.position.utilites[e.id] as [number, number][];
    const croit = e.type === 'nombre' && p[p.length - 1]![1] >= p[0]![1];
    return { enjeu: e, pire: pire ?? '', meilleure: meilleure ?? '', limite: e.type === 'nombre' ? (croit ? l?.min : l?.max) ?? null : null };
  });

  if (!premier || !dernier) dire('bloquant', 'INFAISABLE', "Aucun accord ne respecte ce mandat : limites, contreparties et réserve se contredisent.");
  else {
    if (c.length < PEU) dire('attention', 'PEU_D_ACCORDS', `${c.length} accord${c.length > 1 ? 's' : ''} seulement : l'agent n'aura presque rien à proposer.`);
    if (m.position.reserve === 0) dire('attention', 'RESERVE_NULLE', "Aucune réserve : l'agent peut signer l'accord où toutes les limites sont atteintes en même temps.");
    for (const x of extremes) {
      if (x.limite === null || typeof x.pire !== 'number' || typeof x.limite !== 'number') continue;
      const d = x.enjeu.domaine as number[];
      const marge = Math.abs(x.pire - x.limite) / (d[d.length - 1]! - d[0]!);
      if (marge > 0.02) dire('info', 'LIMITE_JAMAIS_ATTEINTE', `la réserve arrête l'agent à ${x.pire}, avant la limite de ${x.limite}.`, x.enjeu.id);
    }
    const validees = c.filter((x) => m.politique.validation_humaine.some((v) => correspond(x.termes, v))).length;
    if (validees === c.length) dire('attention', 'TOUT_A_VALIDER', 'Chaque accord possible exige une validation humaine : l’agent ne pourra rien conclure seul.');
  }
  const libre = dossier.contreparties?.length ? compilerMandat({ ...dossier, contreparties: [] }, partie, politique).candidats : [];
  m.contreparties.forEach((x, i) => {
    if (!libre.some((q) => correspond(q.termes, x.si) && !correspond(q.termes, x.alors))) dire('info', 'CONTREPARTIE_INUTILE', `La contrepartie n° ${i + 1} n'écarte aucun accord : les autres règles suffisent déjà.`);
  });
  for (const e of m.enjeux) {
    const w = m.position.poids[e.id]!;
    if (m.enjeux.length > 1 && w > ECRASANT) dire('attention', 'ENJEU_ECRASANT', `pèse ${Math.round(w * 100)} % : il ne reste presque rien à échanger contre lui.`, e.id);
    if (w < EPSILON) dire('info', 'ENJEU_SANS_POIDS', "ne compte pas : l'agent le donnera sans contrepartie.", e.id);
  }
  if (Object.keys(m.pasElargis).length) dire('info', 'GRILLE_ELARGIE', `Trop de combinaisons : les propositions sont espacées sur ${Object.keys(m.pasElargis).map((k) => m.enjeux.find((e) => e.id === k)!.libelle.toLowerCase()).join(', ')}. Les offres reçues restent jugées à leur valeur exacte.`);
  return { accords: c.length, reserve: m.position.reserve, haut: premier?.utilite ?? 0, bas: dernier?.utilite ?? 0, extremes, pireAccord: dernier?.termes ?? null, meilleurAccord: premier?.termes ?? null, alertes };
}

/** Partie à défendre par défaut : la première dont la position est déclarée. */
export function partieParDefaut(d: Dossier): string {
  const p = d?.parties?.find((x) => d.positions?.[x.id]?.source === 'declare') ?? d?.parties?.find((x) => d.positions?.[x.id]);
  if (!p) throw new Error('Ce fichier ne contient aucune position : exportez un mandat depuis PARETO.');
  return p.id;
}
