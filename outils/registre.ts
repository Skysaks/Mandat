// Les négociations en cours. Chaque décision est écrite sur disque AVANT d'être rendue : une panne ne fait
// ni perdre une décision, ni en jouer une deux fois. L'agent désigne un mandat par son nom, il ne peut ni en fournir ni en modifier un.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, truncateSync, writeSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, join } from 'node:path';
import { rediger } from '../agents/courrier.ts';
import { Session, exporterDossier, rendrePublique } from '../noyau/session.ts';
import type { Mandat } from '../noyau/mandat.ts';
import type { Dossier, EntreeJournal, Termes } from '../noyau/types.ts';
import { compiler, empreinteMission, lireMission, refusApprobation } from './mission.ts';
import type { Mission } from './mission.ts';

/** Erreur dont le message peut être montré à l'agent : il ne contient jamais une limite. */
export class ErreurRegistre extends Error {
  override name = 'ErreurRegistre';
  readonly statut: number;
  constructor(statut: number, message: string) { super(message); this.statut = statut; }
}

export interface OptionsRegistre {
  mandats: string;
  donnees: string;
  /** Clés publiques des personnes habilitées. Vide : aucune approbation exigée, à réserver aux essais. */
  cles?: readonly string[];
  horloge?: () => Date;
}
export interface Reponse {
  negociation: string;
  tour: number;
  action: 'accepter' | 'contre-proposer' | 'refuser' | 'escalader';
  termes: Termes | null;
  alternatives: readonly Termes[];
  derniere: boolean;
  terminee: boolean;
  message: string;
}
export interface Entete { type: 'entete'; version: 1; id: string; mandat: string; empreinte: string; adversaire: string; le: string }
type Ligne = Entete | { type: 'decision'; entree: EntreeJournal; cle: string | null; reponse: Reponse };
interface Negociation { entete: Entete; session: Session; mission: Mission; mandat: Mandat; reponses: { cle: string | null; reponse: Reponse }[]; fichier: string }

const NOM = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const ADVERSAIRE = 'autre-partie';

export function lireJournal(fichier: string): { entete: Entete; decisions: Extract<Ligne, { type: 'decision' }>[]; tronquee: boolean } {
  const brut = readFileSync(fichier, 'utf8');
  const l = brut.split('\n');
  // Une dernière ligne sans fin de ligne vient d'une coupure pendant l'écriture : la décision n'a pas été rendue.
  const tronquee = l.pop() !== '';
  const lignes = l.map((x, i): Ligne => { try { return JSON.parse(x) as Ligne; } catch { throw new ErreurRegistre(500, `journal illisible, ligne ${i + 1}`); } });
  const entete = lignes[0];
  if (entete?.type !== 'entete') throw new ErreurRegistre(500, 'journal sans en-tête');
  return { entete, decisions: lignes.slice(1).filter((x) => x.type === 'decision'), tronquee };
}

export class Registre {
  readonly #o: OptionsRegistre;
  readonly #ouvertes = new Map<string, Negociation>();
  readonly #verrou: string;

  constructor(o: OptionsRegistre) {
    this.#o = o;
    mkdirSync(o.donnees, { recursive: true, mode: 0o700 });
    this.#verrou = join(o.donnees, '.verrou');
    this.#verrouiller();
  }

  /** Deux serveurs sur les mêmes journaux se contrediraient. */
  #verrouiller(): void {
    for (let essai = 0; essai < 2; essai++) {
      try { const f = openSync(this.#verrou, 'wx', 0o600); writeSync(f, String(process.pid)); closeSync(f); return; } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
        const pid = Number(readFileSync(this.#verrou, 'utf8'));
        let vivant = pid === process.pid;
        try { if (pid > 0 && !vivant) { process.kill(pid, 0); vivant = true; } } catch (x) { vivant = (x as NodeJS.ErrnoException).code === 'EPERM'; }
        if (vivant) throw new Error(`Un autre serveur (processus ${pid}) utilise déjà ${this.#o.donnees}.`);
        rmSync(this.#verrou, { force: true });
      }
    }
    throw new Error(`Impossible de verrouiller ${this.#o.donnees}.`);
  }
  fermer(): void { rmSync(this.#verrou, { force: true }); }

  /** Mandats utilisables maintenant. Ni limite, ni poids, ni réserve : l'agent voit les enjeux et leurs options. */
  mandats(): { id: string; titre: string; enjeux: Dossier['enjeux']; utilisable: boolean; raison: string | null }[] {
    return readdirSync(this.#o.mandats).filter((f) => f.endsWith('.json') && NOM.test(basename(f, '.json'))).sort().map((f) => {
      const id = basename(f, '.json');
      try {
        const m = this.#mission(id);
        // Le domaine d'un nombre trahirait la limite quand le mandat vient de PARETO : seuls l'unité et les options sortent.
        const enjeux = m.dossier.enjeux.map((e) => ({ id: e.id, libelle: e.libelle, type: e.type, unite: e.unite, domaine: e.type === 'choix' ? e.domaine : [] }));
        const raison = this.#refus(m);
        return { id, titre: m.cadre.titre, enjeux, utilisable: raison === null, raison };
      } catch { return { id, titre: id, enjeux: [], utilisable: false, raison: 'mandat illisible' }; }
    });
  }

  #refus(m: Mission): string | null { return this.#o.cles?.length ? refusApprobation(m, this.#o.cles, this.#o.horloge?.() ?? new Date()) : null; }
  #mission(id: string): Mission {
    const f = join(this.#o.mandats, `${id}.json`);
    if (!NOM.test(id) || !existsSync(f)) throw new ErreurRegistre(404, 'mandat inconnu');
    return lireMission(JSON.parse(readFileSync(f, 'utf8')), id);
  }

  /** Ouvre une négociation. `premier` : faire la première offre. */
  ouvrir(mandatId: string, o: { premier?: boolean; reference?: string } = {}): { negociation: string; reponse: Reponse | null } {
    const mission = this.#mission(mandatId), raison = this.#refus(mission);
    if (raison) throw new ErreurRegistre(403, raison);
    let mandat: Mandat;
    try { mandat = compiler(mission); } catch { throw new ErreurRegistre(500, 'mandat inutilisable : demandez à la personne responsable de le relire'); }
    if (!mandat.candidats.length) throw new ErreurRegistre(409, 'ce mandat ne permet aucun accord : demandez à la personne responsable de le relire');
    const id = randomUUID();
    const entete: Entete = { type: 'entete', version: 1, id, mandat: mandatId, empreinte: empreinteMission(mission), adversaire: String(o.reference ?? '').slice(0, 120), le: (this.#o.horloge?.() ?? new Date()).toISOString() };
    const fichier = join(this.#o.donnees, `${id}.jsonl`);
    this.#ecrire(fichier, entete, 'wx');
    const n: Negociation = { entete, mission, mandat, fichier, reponses: [], session: this.#session(mandat) };
    this.#ouvertes.set(id, n);
    if (!o.premier) return { negociation: id, reponse: null };
    n.session.ouvrir();
    return { negociation: id, reponse: this.#rendre(n, null) };
  }

  /** `cle` : un même envoi répété (réseau coupé, relance) rend la même réponse, sans consommer un tour. */
  repondre(id: string, termes: unknown, citation = '', cle: string | null = null): Reponse {
    const n = this.#reprendre(id), deja = cle && n.reponses.find((r) => r.cle === cle);
    if (deja) return deja.reponse;
    this.#ouverte(n);
    // Une clé mal écrite ou oubliée serait lue comme une offre incomplète et coûterait un tour : mieux vaut le dire à l'appelant.
    const connus = n.mission.dossier.enjeux.map((e) => e.id), recus = typeof termes === 'object' && termes !== null ? Object.keys(termes) : [];
    const inconnus = recus.filter((k) => !connus.includes(k)), absents = connus.filter((k) => !recus.includes(k));
    if (inconnus.length) throw new ErreurRegistre(400, `termes inconnus : ${inconnus.slice(0, 5).map((k) => k.slice(0, 40)).join(', ')}. Attendus : ${connus.join(', ')}`);
    if (absents.length) throw new ErreurRegistre(400, `termes manquants : ${absents.join(', ')}. Demandez-les à l'autre partie, ou reprenez leur dernière valeur connue`);
    n.session.repondre(termes, citation);
    return this.#rendre(n, cle);
  }

  /** L'autre partie accepte. `option` : 1 pour l'offre principale, 2 ou 3 pour une autre du lot. */
  conclure(id: string, option = 1, citation = '', cle: string | null = null): Reponse {
    const n = this.#reprendre(id), deja = cle && n.reponses.find((r) => r.cle === cle);
    if (deja) return deja.reponse;
    this.#ouverte(n);
    const d = n.session.journal.at(-1)?.decision;
    const choix = d?.termes ? [d.termes, ...(d.alternatives ?? [])][option - 1] : undefined;
    if (!choix || !n.session.conclure(citation, choix)) throw new ErreurRegistre(409, "aucune proposition de notre part ne correspond à cette acceptation");
    return this.#rendre(n, cle);
  }

  /** État public : ce que les deux parties se sont déjà dit. */
  etat(id: string): { negociation: string; mandat: string; reference: string; terminee: boolean; tours: number; echanges: { partie: 'nous' | 'eux'; type: string; termes: Termes }[]; derniere: Reponse | null } {
    const n = this.#reprendre(id), derniere = n.reponses.at(-1)?.reponse ?? null;
    return {
      negociation: id, mandat: n.entete.mandat, reference: n.entete.adversaire, terminee: derniere?.terminee ?? false, tours: n.reponses.length,
      echanges: n.session.coups.map((c) => ({ partie: c.partie === n.mandat.partie ? 'nous' : 'eux', type: c.type, termes: c.termes })), derniere,
    };
  }

  /** Confidentiel : journal complet, motifs et réserve compris. Réservé à l'audit. */
  audit(id: string): { entete: Entete; mission: Mission; journal: readonly EntreeJournal[]; echange: Dossier } {
    const n = this.#reprendre(id);
    return { entete: n.entete, mission: n.mission, journal: n.session.journal, echange: exporterDossier(n.mission.dossier, n.session) };
  }

  #session(m: Mandat): Session { return new Session(m, { adversaire: ADVERSAIRE, ...(this.#o.horloge ? { horloge: () => this.#o.horloge!().toISOString() } : {}) }); }
  /** L'approbation est revérifiée à chaque tour : elle peut expirer en cours de route. */
  #ouverte(n: Negociation): void {
    if (n.reponses.at(-1)?.reponse.terminee) throw new ErreurRegistre(409, 'négociation terminée');
    const raison = this.#refus(n.mission);
    if (raison) throw new ErreurRegistre(403, raison);
  }

  #rendre(n: Negociation, cle: string | null): Reponse {
    const entree = n.session.journal.at(-1)!, d = rendrePublique(entree.decision);
    const reponse: Reponse = {
      negociation: n.entete.id, tour: entree.n, action: d.action, termes: d.termes, alternatives: d.alternatives ?? [], derniere: d.derniere, terminee: d.fin,
      message: rediger(n.mission.dossier.enjeux, d, n.mission.cadre.langue, n.mission.cadre.signature),
    };
    try { this.#ecrire(n.fichier, { type: 'decision', entree, cle, reponse }, 'a'); } catch (e) {
      this.#ouvertes.delete(n.entete.id); // non écrite, donc non rendue : on repartira du disque
      throw e;
    }
    n.reponses.push({ cle, reponse });
    return reponse;
  }

  #ecrire(fichier: string, l: Ligne, mode: 'a' | 'wx'): void {
    const f = openSync(fichier, mode, 0o600);
    try { writeSync(f, `${JSON.stringify(l)}\n`); fsyncSync(f); } finally { closeSync(f); }
  }

  /** Après un redémarrage, le journal est vérifié puis rejoué : un mandat changé entre-temps est refusé. */
  #reprendre(id: string): Negociation {
    const vue = this.#ouvertes.get(id);
    if (vue) return vue;
    const fichier = join(this.#o.donnees, `${id}.jsonl`);
    if (!/^[0-9a-f-]{36}$/.test(id) || !existsSync(fichier)) throw new ErreurRegistre(404, 'négociation inconnue');
    const { entete, decisions, tronquee } = lireJournal(fichier);
    if (tronquee) { const b = readFileSync(fichier); truncateSync(fichier, b.lastIndexOf(10) + 1); }
    const mission = this.#mission(entete.mandat);
    if (empreinteMission(mission) !== entete.empreinte) throw new ErreurRegistre(409, 'le mandat a changé depuis le début de cette négociation');
    const raison = this.#refus(mission);
    if (raison) throw new ErreurRegistre(403, raison);
    const mandat = compiler(mission);
    let session: Session;
    try { session = Session.reprendre(mandat, decisions.map((d) => d.entree), { adversaire: ADVERSAIRE, ...(this.#o.horloge ? { horloge: () => this.#o.horloge!().toISOString() } : {}) }); } catch (e) { throw new ErreurRegistre(500, `reprise refusée : ${(e as Error).message}`); }
    const n: Negociation = { entete, mission, mandat, session, fichier, reponses: decisions.map((d) => ({ cle: d.cle, reponse: d.reponse })) };
    this.#ouvertes.set(id, n);
    return n;
  }
}
