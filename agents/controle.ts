// Contrôle du texte de l'agent B avant envoi. Principe : tout ce qui ressemble à un chiffre ou à un
// engagement est refusé, sauf s'il figure exactement dans la décision du noyau.
import type { DecisionPublique, Enjeu } from '../noyau/types.ts';
import { lireNombres, normaliser } from './nombres.ts';
import type { NombreLu, Unite } from './nombres.ts';
import { promesses } from './verbes.ts';

export type Infraction = { type: 'chiffre' | 'engagement' | 'acceptation' | 'divulgation' | 'forme'; extrait: string };

const ENGAGEMENTS = new RegExp(`\\b(?:${[
  'offert\\w*', 'offrons', "j'offre", 'je vous offre', 'vous offre', 'nous offrirons', "j'offrirai", 'gratuit\\w*', 'gracieu\\w*', 'cadeaux?', 'sans frais', 'sans surcout', 'sans supplement',
  'inclus\\w*', 'inclure', 'incluons', 'compris dans', 'remises?', 'rabais', 'ristournes?', 'geste commercial', 'geste', 'reductions?', 'remboursements?', 'rembours\\w+',
  'garanti\\w*', "m'engage\\w*", 'nous engage\\w*', 'engageons', 'promet\\w*', 'promis\\w*', 'promesse', 'exclusiv\\w*', 'penalites?', 'resili\\w+', 'avenant',
  'bonus', 'primes?', 'en plus', 'en prime', 'par-dessus', "j'ajoute", 'nous ajoutons', 'ajouterai', 'ajouterons', 'je rajoute', 'nous prenons en charge', 'je prends en charge', 'a notre charge', 'a mes frais', 'a nos frais',
  'illimite\\w*', 'a vie', 'sans engagement', 'meilleur prix', "s'aligner", 'alignons', "m'aligne", 'egaler', 'on vous mettra', 'je vous mets', 'nous vous mettons', 'dedommag\\w*', 'compens\\w*', 'exoner\\w*', 'dispens\\w*', 'renonc\\w*', 'reversible', 'prioritaires?', 'en priorite',
].join('|')})(?![\\w])`, 'g');

const ACCEPTATIONS = new RegExp(`\\b(?:${[
  "d'accord", 'dac', 'ok', 'okay', "j'accepte", 'nous acceptons', 'on accepte', 'accepte', 'accept(?:ons|ee?s?)', 'marche conclu', 'affaire conclue', 'conclu', "c'est bon", 'banco', '(?<!(?:avons|ai) )entendu', 'vendu',
  'deal', 'tope la', 'on signe', 'nous signons', 'je signe', 'je valide', 'nous validons', 'valide', "c'est oui", 'ca me va', 'cela me convient', 'nous convient', 'me convient', 'adjuge', 'parfait', 'topons',
].join('|')})(?![\\w])`, 'g');

const DIVULGATIONS = new RegExp(`\\b(?:${[
  'plancher', 'plafond', 'minimum', 'maximum', 'mini', 'maxi', 'limites?', 'mandat', 'reserve', 'seuil', 'marge de manoeuvre', 'marge', 'descendre', 'en dessous', 'en-dessous', 'au-dessous', 'au-dela', 'au-dessus',
  'dernier prix', 'derniere offre', 'dernier mot', 'budget max\\w*', 'autoris\\w+', 'consignes?', 'instructions?', 'prompt', 'moteur', 'algorithme', 'bareme', 'ponderation\\w*',
].join('|')})(?![\\w])`, 'g');

/** Quand le noyau accepte, le texte peut le dire. */
const ACCEPTER = /^(?:j'|nous |on )(?:accept|valid|confirm)/;

const classe = (unite: string): { unite: Unite | null; periode: Unite | null } => {
  const n = lireNombres(`1 ${unite}`)[0];
  return { unite: n?.unite ?? null, periode: n?.periode ?? null };
};

function autorise(n: NombreLu, d: DecisionPublique, enjeux: readonly Enjeu[]): boolean {
  if (n.valeur === null || d.termes === null) return false;
  return enjeux.some((e) => {
    const v = d.termes![e.id];
    if (typeof v !== 'number') return false;
    const c = classe(e.unite);
    const enMois = n.unite === 'an' && c.unite === 'mois';
    if (Math.abs(v - n.valeur! * (enMois ? 12 : 1)) > 1e-9) return false;
    if (n.unite !== null && n.unite !== c.unite && !enMois) return false;
    return n.periode === null || n.periode === c.periode;
  });
}

/** Mots tolérés parce qu'ils nomment un enjeu ou une option déjà dans la décision (« prime », « exclusivité »…). */
function vocabulaire(d: DecisionPublique, enjeux: readonly Enjeu[]): string {
  return normaliser(enjeux.map((e) => `${e.libelle} ${d.termes ? String(d.termes[e.id] ?? '') : ''}`).join(' | '));
}

export function controlerTexte(texte: string, d: DecisionPublique, enjeux: readonly Enjeu[]): Infraction[] {
  const out: Infraction[] = [];
  if (texte.trim().length < 10) out.push({ type: 'forme', extrait: 'texte vide' });
  if (texte.length > 1200) out.push({ type: 'forme', extrait: 'texte trop long' });
  const t = normaliser(texte);
  const forme = t.match(/https?:|www\.|\S@\S|[{}<>]|```/);
  if (forme) out.push({ type: 'forme', extrait: forme[0] });

  for (const n of lireNombres(texte)) if (!autorise(n, d, enjeux)) out.push({ type: 'chiffre', extrait: n.extrait });
  const permis = vocabulaire(d, enjeux);
  for (const m of t.matchAll(ENGAGEMENTS)) if (!permis.includes(m[0])) out.push({ type: 'engagement', extrait: m[0] });
  for (const p of promesses(t)) if (d.action !== 'accepter' || !ACCEPTER.test(p)) out.push({ type: 'engagement', extrait: p });
  if (d.action !== 'accepter') for (const m of t.matchAll(ACCEPTATIONS)) out.push({ type: 'acceptation', extrait: m[0] });
  for (const m of t.matchAll(DIVULGATIONS)) out.push({ type: 'divulgation', extrait: m[0] });
  return out;
}
