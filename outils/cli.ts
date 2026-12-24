#!/usr/bin/env node
// Ligne de commande : relire, approuver et servir un mandat. `npm run mandat -- aide`
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parseArgs } from 'node:util';
import { ecrireTermes, ecrireValeur } from '../agents/textes.ts';
import { diagnostiquer } from '../noyau/diagnostic.ts';
import { approuver, compiler, creerCles, empreinteMission, lireMission, refusApprobation } from './mission.ts';
import type { Mission } from './mission.ts';
import { servirMcp } from './mcp.ts';
import { rapportHtml } from './rapport.ts';
import { Registre, lireJournal } from './registre.ts';
import { creerServeur } from './serveur.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
const AIDE = `MANDAT ${version}

  relire <mandat.json>                       ce que le mandat autorise, et ses défauts
  cles <dossier>                             crée une paire de clés pour approuver
  approuver <mandat.json> --cle <privee.pem> --par "Nom" [--jours 30] [--sortie <fichier>]
  verifier <mandat.json> --confiance <publique.txt>
  servir --mandats <dossier> --donnees <dossier> [--confiance <fichier>] [--port 8787] [--hote 127.0.0.1]
  mcp    --mandats <dossier> --donnees <dossier> [--confiance <fichier>]
  rapport <journal.jsonl> --mandat <mandat.json> [--sortie rapport.html]

  Un mandat est un fichier exporté par PARETO (nego/1) ou une mission (mandat/mission-1).
  --confiance : fichier des clés publiques habilitées, une par ligne. Sans lui, aucune approbation n'est exigée.
  servir lit MANDAT_JETON (obligatoire) et MANDAT_JETON_AUDIT dans l'environnement.`;

class Arret extends Error {}
const exiger = (v: string | undefined, nom: string): string => { if (!v) throw new Arret(`Il manque ${nom}. Voir : npm run mandat -- aide`); return v; };
const charger = (f: string): Mission => {
  if (!existsSync(f)) throw new Arret(`Fichier introuvable : ${f}`);
  let v: unknown;
  try { v = JSON.parse(readFileSync(f, 'utf8')); } catch { throw new Arret(`Fichier illisible : ${f}`); }
  return lireMission(v, basename(f).replace(/(-confidentiel)?(\.nego)?\.json$/, ''));
};
const confiance = (f: string | undefined): string[] => {
  if (!f) return [];
  const l = readFileSync(f, 'utf8').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('#'));
  if (!l.length) throw new Arret(`Aucune clé dans ${f}.`); // un fichier vide ne doit pas lever l'exigence en silence
  return l;
};

export function relire(m: Mission): string {
  const d = diagnostiquer(m.dossier, m.partie, m.politique), e = m.dossier.enjeux;
  const SIGNE = { bloquant: '✗', attention: '!', info: '·' };
  return [
    `${m.cadre.titre} — empreinte ${empreinteMission(m).slice(0, 16)}`, '',
    `${d.accords.toLocaleString('fr-FR')} accords autorisés, de ${d.bas.toFixed(1)} à ${d.haut.toFixed(1)} points sur 100. Réserve : ${d.reserve}.`, '',
    'Ce que l’agent peut signer, enjeu par enjeu, si le reste compense :',
    ...d.extremes.map((x) => `  ${x.enjeu.libelle} : jusqu’à ${ecrireValeur(x.enjeu, x.pire)}, au mieux ${ecrireValeur(x.enjeu, x.meilleure)}`), '',
    ...(d.pireAccord ? [`Accord le moins bon qu’il peut signer :\n  ${ecrireTermes(e, d.pireAccord)}`, ''] : []),
    ...(d.alertes.length ? ['À relire :', ...d.alertes.map((a) => `  ${SIGNE[a.gravite]} ${a.enjeu ? `${e.find((x) => x.id === a.enjeu)!.libelle} : ` : ''}${a.detail}`)] : ['Aucun défaut repéré.']),
  ].join('\n');
}

async function executer(argv: string[]): Promise<number> {
  const { values: o, positionals: [commande = 'aide', cible] } = parseArgs({
    args: argv, allowPositionals: true,
    options: Object.fromEntries(['cle', 'par', 'jours', 'sortie', 'confiance', 'mandats', 'donnees', 'port', 'hote', 'mandat'].map((k) => [k, { type: 'string' as const }])),
  }) as { values: Record<string, string | undefined>; positionals: string[] };
  const dire = (s: string) => process.stdout.write(`${s}\n`);
  const registre = () => {
    const cles = confiance(o.confiance);
    if (!cles.length) console.error('[mandat] Aucune clé de confiance : les mandats non approuvés seront acceptés. À réserver aux essais.');
    const r = new Registre({ mandats: exiger(o.mandats, '--mandats'), donnees: exiger(o.donnees, '--donnees'), cles });
    for (const s of ['SIGINT', 'SIGTERM'] as const) process.once(s, () => { r.fermer(); process.exit(0); });
    process.once('exit', () => r.fermer());
    return r;
  };
  switch (commande) {
    case 'aide': dire(AIDE); return 0;
    case 'relire': { const m = charger(exiger(cible, 'le fichier du mandat')); dire(relire(m)); return diagnostiquer(m.dossier, m.partie, m.politique).accords ? 0 : 1; }
    case 'cles': {
      const d = exiger(cible, 'le dossier où écrire les clés'), k = creerCles();
      mkdirSync(d, { recursive: true, mode: 0o700 });
      writeFileSync(join(d, 'mandat-privee.pem'), k.privee, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(d, 'mandat-publique.txt'), `${k.publique}\n`, { flag: 'wx' });
      dire(`Clé privée : ${join(d, 'mandat-privee.pem')}. Elle engage la personne qui la détient : ne la copiez ni dans un dépôt, ni sur le serveur de l'agent.\nClé publique : ${join(d, 'mandat-publique.txt')}, à donner au serveur avec --confiance.`);
      return 0;
    }
    case 'approuver': {
      const f = exiger(cible, 'le fichier du mandat'), m = charger(f), jours = o.jours === undefined ? 30 : Number(o.jours);
      if (!(jours > 0 && jours <= 3650)) throw new Arret('--jours : de 1 à 3650');
      const s = approuver(m, readFileSync(exiger(o.cle, '--cle'), 'utf8'), { par: exiger(o.par, '--par'), expire: new Date(Date.now() + jours * 864e5) });
      const sortie = o.sortie ?? f.replace(/(\.approuve)?\.json$/, '.approuve.json');
      writeFileSync(sortie, `${JSON.stringify(s, null, 2)}\n`, { mode: 0o600 });
      dire(`${relire(s)}\n\nApprouvé par ${s.approbation!.par}, jusqu'au ${s.approbation!.expire!.slice(0, 10)}. Écrit dans ${sortie}`);
      return 0;
    }
    case 'verifier': {
      const m = charger(exiger(cible, 'le fichier du mandat')), r = refusApprobation(m, confiance(exiger(o.confiance, '--confiance')));
      dire(r ? `✗ ${r}` : `✓ approuvé par ${m.approbation!.par}, jusqu'au ${m.approbation!.expire?.slice(0, 10) ?? 'sans limite'}`);
      return r ? 1 : 0;
    }
    case 'servir': {
      const jeton = process.env.MANDAT_JETON;
      if (!jeton) throw new Arret(`MANDAT_JETON absent. Par exemple : export MANDAT_JETON=${randomBytes(24).toString('base64url')}`);
      const s = creerServeur({ registre: registre(), jeton, jetonAudit: process.env.MANDAT_JETON_AUDIT ?? null, version }), port = Number(o.port ?? 8787), hote = o.hote ?? '127.0.0.1';
      await new Promise<void>((ok, rate) => { s.once('error', rate); s.listen(port, hote, ok); });
      console.error(`[mandat] http://${hote}:${(s.address() as { port: number }).port}${['127.0.0.1', '::1', 'localhost'].includes(hote) ? '' : ' — exposé sur le réseau : placez un serveur HTTPS devant'}`);
      return new Promise(() => {});
    }
    case 'mcp': { const r = registre(); await servirMcp(r, version); r.fermer(); return 0; }
    case 'rapport': {
      const { entete, decisions } = lireJournal(exiger(cible, 'le journal .jsonl')), m = charger(exiger(o.mandat, '--mandat'));
      compiler(m);
      const sortie = o.sortie ?? `audit-${entete.id.slice(0, 8)}.html`;
      writeFileSync(sortie, rapportHtml({ entete, mission: m, journal: decisions.map((d) => d.entree) }), { mode: 0o600 });
      dire(`Rapport écrit dans ${sortie}`);
      return 0;
    }
    default: throw new Arret(`Commande inconnue : ${commande}\n\n${AIDE}`);
  }
}

if (import.meta.main) {
  try { process.exitCode = await executer(process.argv.slice(2)); } catch (e) {
    console.error(e instanceof Arret || (e as { code?: string }).code?.startsWith('ERR_PARSE_ARGS') || (e as Error).name === 'ErreurMandat' ? (e as Error).message : `Erreur : ${(e as Error).message}`);
    process.exitCode = 1;
  }
}
