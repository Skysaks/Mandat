// Une mission : un mandat, ses réglages, son cadre public, et l'approbation signée de la personne qui en répond.
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import type { KeyObject } from 'node:crypto';
import { canonique, sha256 } from '../noyau/empreinte.ts';
import { ErreurMandat, compilerMandat } from '../noyau/mandat.ts';
import type { Mandat } from '../noyau/mandat.ts';
import { partieParDefaut } from '../noyau/diagnostic.ts';
import type { Dossier, Politique } from '../noyau/types.ts';
import { LANGUES } from '../agents/courrier.ts';
import type { Langue } from '../agents/courrier.ts';

export interface Cadre { titre: string; signature: string; langue: Langue }
export interface Approbation { par: string; le: string; expire: string | null; cle: string; signature: string }
export interface Mission {
  schema: 'mandat/mission-1';
  partie: string;
  dossier: Dossier;
  politique: Partial<Politique>;
  cadre: Cadre;
  approbation: Approbation | null;
}

const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const court = (v: unknown, max: number, defaut: string) => (typeof v === 'string' ? v.slice(0, max) : defaut);

/** Accepte une mission, ou un simple fichier nego/1 exporté par PARETO. */
export function lireMission(v: unknown, titre = 'Négociation'): Mission {
  if (!objet(v)) throw new ErreurMandat('fichier illisible');
  if (v.schema === 'nego/1') {
    const dossier = v as unknown as Dossier;
    return { schema: 'mandat/mission-1', partie: partieParDefaut(dossier), dossier, politique: {}, cadre: { titre, signature: '', langue: 'fr' }, approbation: null };
  }
  if (v.schema !== 'mandat/mission-1' || !objet(v.dossier) || typeof v.partie !== 'string') throw new ErreurMandat('format attendu : nego/1 ou mandat/mission-1');
  const c = objet(v.cadre) ? v.cadre : {}, a = objet(v.approbation) ? v.approbation : null;
  const langue = c.langue as Langue;
  return {
    schema: 'mandat/mission-1', partie: v.partie, dossier: v.dossier as unknown as Dossier, politique: (objet(v.politique) ? v.politique : {}) as Partial<Politique>,
    cadre: { titre: court(c.titre, 120, titre), signature: court(c.signature, 200, ''), langue: Object.hasOwn(LANGUES, langue) ? langue : 'fr' },
    approbation: a && ['par', 'le', 'cle', 'signature'].every((k) => typeof a[k] === 'string') && (a.expire === null || typeof a.expire === 'string') ? a as unknown as Approbation : null,
  };
}

export const compiler = (m: Mission): Mandat => compilerMandat(m.dossier, m.partie, m.politique);

/** Ce qui est signé : tout ce qui change une décision ou un message, plus l'identité et les dates. */
const contenu = (m: Mission, a: Omit<Approbation, 'signature'>) => Buffer.from(canonique({
  schema: m.schema, partie: m.partie, dossier: { ...m.dossier, coups: [] }, politique: m.politique, cadre: m.cadre, par: a.par, le: a.le, expire: a.expire, cle: a.cle,
}));
/** Empreinte courte d'un mandat, à citer dans un e-mail ou un contrat. */
export const empreinteMission = (m: Mission): string => sha256(canonique({ partie: m.partie, dossier: { ...m.dossier, coups: [] }, politique: m.politique, cadre: m.cadre }));

const publique = (k: KeyObject) => k.export({ type: 'spki', format: 'der' }).toString('base64');
export function creerCles(): { privee: string; publique: string } {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privee: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publique: publique(publicKey) };
}

export function approuver(m: Mission, clePem: string, o: { par: string; le?: Date; expire?: Date | null }): Mission {
  compiler(m); // on ne signe pas un mandat qui ne se compile pas
  const k = createPrivateKey(clePem);
  if (k.asymmetricKeyType !== 'ed25519') throw new ErreurMandat('clé Ed25519 attendue');
  const a = { par: o.par.slice(0, 120), le: (o.le ?? new Date()).toISOString(), expire: o.expire?.toISOString() ?? null, cle: publique(createPublicKey(k)) };
  return { ...m, approbation: { ...a, signature: sign(null, contenu(m, a), k).toString('base64') } };
}

/** null si l'approbation est valable ; sinon, ce qui ne va pas. `cles` : clés publiques des personnes habilitées. */
export function refusApprobation(m: Mission, cles: readonly string[], maintenant = new Date()): string | null {
  const a = m.approbation;
  if (!a) return 'mandat non approuvé';
  if (!cles.includes(a.cle)) return 'approuvé par une clé inconnue';
  try {
    const { signature, ...reste } = a;
    const k = createPublicKey({ key: Buffer.from(a.cle, 'base64'), format: 'der', type: 'spki' });
    if (k.asymmetricKeyType !== 'ed25519' || !verify(null, contenu(m, reste), k, Buffer.from(signature, 'base64'))) return 'mandat modifié depuis son approbation';
  } catch { return 'approbation illisible'; }
  if (a.expire !== null && !(new Date(a.expire).getTime() > maintenant.getTime())) return 'approbation expirée';
  return null;
}
