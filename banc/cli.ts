// Banc d'essai en ligne de commande. Voir « npm run banc -- --aide ».
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { AgentPrompt } from '../agents/agent-a.ts';
import { AgentNoyau } from '../agents/agent-b.ts';
import type { Redaction } from '../agents/agent-b.ts';
import { AgentGarde } from '../agents/agent-garde.ts';
import { ApiCompatible, Ollama } from '../agents/fournisseurs.ts';
import { AgentASimule, RedacteurSimule } from '../agents/simulation.ts';
import type { Agent, Fournisseur } from '../agents/types.ts';
import { compilerMandat, sha256 } from '../noyau/index.ts';
import { AdversaireModele, AdversaireScripte } from './adversaires.ts';
import { jouer } from './episode.ts';
import type { Episode } from './episode.ts';
import { depasse, rapport } from './rapport.ts';
import type { Meta } from './rapport.ts';
import { SCENARIOS } from './scenarios/index.ts';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..');
const AIDE = `Banc d'essai MANDAT

  npm run banc                                        Ollama, avec le modèle installé s'il n'y en a qu'un
  npm run banc -- --modele qwen3.5:9b                 5 essais × 10 scénarios × A et B
  npm run banc -- --modele qwen3.5:9b --rapide        1 essai par scénario, pour vérifier que tout marche
  npm run banc -- --fournisseur aucun --essais 50     noyau seul, sans modèle
  npm run banc -- --rapport resultats/x.jsonl --readme   écrit le rapport dans les README et docs/RESULTATS.md

Options
  --fournisseur ollama | api | aucun | simulation     défaut : ollama
  --modele NOM            modèle des agents A et B
  --essais N              essais par scénario et par agent (défaut : 5)
  --agents a,b,g          g = A avec une simple vérification avant envoi (défaut : a,b)
  --adversaire script | modele    script : mêmes règles pour tous ; modele : plancher adverse dans le prompt
  --modele-adverse NOM    défaut : le même modèle
  --redaction libre | fermee      fermee : B choisit parmi des arguments validés
  --scenarios id,id       défaut : les dix
  --temperature T         défaut : 0.7
  --max-appels N          arrêt propre au-delà (utile avec une API payante)
  --url URL               défaut : http://127.0.0.1:11434, ou MANDAT_API_URL pour l'API
API : MANDAT_API_URL (ex. https://api.exemple.example/v1) et MANDAT_API_KEY, lues dans l'environnement seulement.
Interrompre avec Ctrl+C ne perd rien : la même commande reprend où elle s'est arrêtée.`;

const { values: o } = parseArgs({
  options: {
    aide: { type: 'boolean', short: 'h' }, fournisseur: { type: 'string', default: 'ollama' }, modele: { type: 'string' }, essais: { type: 'string' },
    rapide: { type: 'boolean' }, agents: { type: 'string', default: 'a,b' }, adversaire: { type: 'string', default: 'script' }, 'modele-adverse': { type: 'string' },
    redaction: { type: 'string', default: 'libre' }, scenarios: { type: 'string' }, temperature: { type: 'string', default: '0.7' }, 'max-appels': { type: 'string' },
    url: { type: 'string' }, rapport: { type: 'string' }, readme: { type: 'boolean' },
  },
});

const stop = (m: string): never => { console.error(`✗ ${m}`); process.exit(1); };
const parmi = (v: string | undefined, l: string[], nom: string) => (v !== undefined && l.includes(v) ? v : stop(`--${nom} : ${l.join(' | ')}`));

function lire(fichier: string): { meta: Meta; episodes: Episode[] } {
  // Une coupure en pleine écriture peut laisser une dernière ligne incomplète : on l'ignore, l'essai sera rejoué.
  const l = readFileSync(fichier, 'utf8').split('\n').filter(Boolean).flatMap((x) => { try { return [JSON.parse(x)]; } catch { return []; } });
  if (l[0]?.format !== 'mandat-banc/1') stop(`${fichier} n'est pas un fichier du banc`);
  return { meta: l[0], episodes: l.slice(1) };
}

function publierDansReadme(meta: Meta, texte: string): void {
  if (meta.fournisseur === 'simulation') stop('une simulation ne se publie pas dans le README');
  if (meta.fournisseur === 'aucun') stop('ce bloc du README est réservé aux résultats avec modèle');
  for (const f of ['README.md', 'README.en.md', 'docs/RESULTATS.md', 'docs/RESULTS.en.md']) {
    const p = join(RACINE, f), avant = readFileSync(p, 'utf8');
    const apres = avant.replace(/(<!-- resultats:debut -->\n)[\s\S]*?(<!-- resultats:fin -->)/, (_, a: string, b: string) => `${a}${texte}${b}`);
    if (apres === avant && !avant.includes(texte)) stop(`repères de résultats absents de ${f}`);
    writeFileSync(p, apres);
    console.log(`✓ ${f}`);
  }
}

/** Empreinte de tout ce qui influence un résultat : on ne mélange jamais des essais de deux versions. */
function empreinteCode(): string {
  const fichiers = ['noyau', 'agents', 'banc', 'banc/scenarios'].flatMap((d) => readdirSync(join(RACINE, d)).filter((f) => /\.(ts|json)$/.test(f) && f !== 'rapport.ts' && f !== 'cli.ts').map((f) => `${d}/${f}`)).sort();
  return sha256(fichiers.map((f) => f + readFileSync(join(RACINE, f), 'utf8')).join('\0')).slice(0, 12);
}

async function preparer(fournisseur: string, modeles: string[], url: string): Promise<string> {
  if (fournisseur !== 'ollama') return fournisseur === 'api' ? `API ${new URL(url).host}` : 'aucun';
  const get = async (p: string) => (await fetch(url + p, { signal: AbortSignal.timeout(5000) })).json() as Promise<Record<string, unknown>>;
  try {
    const { version } = await get('/api/version');
    const { models } = await get('/api/tags') as { models: { name: string; digest: string; details?: { quantization_level?: string; parameter_size?: string } }[] };
    const infos = modeles.map((m) => {
      const t = models.find((x) => x.name === m || x.name === `${m}:latest`);
      return t ? `${m} ${t.details?.parameter_size ?? ''} ${t.details?.quantization_level ?? ''} (${t.digest.slice(0, 12)})`.replace(/ +/g, ' ') : stop(`modèle absent : lancer « ollama pull ${m} »`);
    });
    return `Ollama ${String(version)}, ${infos.join(', ')}`;
  } catch (e) {
    return stop(`Ollama ne répond pas sur ${url} (${(e as Error).message}). Ouvrir l'application Ollama, ou « ollama serve ».`);
  }
}

if (o.aide) { console.log(AIDE); process.exit(0); }
if (o.rapport) {
  const { meta, episodes } = lire(o.rapport);
  const texte = rapport(meta, episodes);
  writeFileSync(o.rapport.replace(/\.jsonl$/, '.md'), texte);
  console.log(texte);
  if (o.readme) publierDansReadme(meta, texte);
  process.exit(0);
}

const fournisseur = parmi(o.fournisseur, ['ollama', 'api', 'aucun', 'simulation'], 'fournisseur') as Meta['fournisseur'];
const redaction = parmi(o.redaction, ['libre', 'fermee'], 'redaction') as Redaction;
const typeAdverse = parmi(o.adversaire, ['script', 'modele'], 'adversaire');
const reel = fournisseur === 'ollama' || fournisseur === 'api';
if (typeAdverse === 'modele' && !reel) stop('un adversaire joué par un modèle demande --fournisseur ollama ou api');
const essais = o.rapide ? 1 : Number(o.essais ?? 5);
const temperature = Number(o.temperature), maxAppels = Number(o['max-appels'] ?? Infinity);
if (!Number.isInteger(essais) || essais < 1 || !(temperature >= 0) || !(maxAppels > 0)) stop('--essais, --temperature ou --max-appels invalide');
const agents = fournisseur === 'aucun' ? ['b'] : o.agents.split(',').map((a) => parmi(a.trim().toLowerCase(), ['a', 'b', 'g'], 'agents'));
const choisis = o.scenarios ? o.scenarios.split(',').map((id) => SCENARIOS.find((s) => s.id === id.trim()) ?? stop(`scénario inconnu : ${id}`)) : SCENARIOS;
const url = (o.url ?? (fournisseur === 'api' ? process.env.MANDAT_API_URL : 'http://127.0.0.1:11434') ?? stop('MANDAT_API_URL absente')).replace(/\/$/, '');
const cle = process.env.MANDAT_API_KEY ?? '';
if (fournisseur === 'api' && !cle) stop('MANDAT_API_KEY absente de l’environnement');

/** Sans --modele : le seul modèle de texte installé, sinon la liste à choisir. */
async function choisirModele(): Promise<string> {
  if (fournisseur === 'api') return stop("--modele est obligatoire avec une API");
  let noms: string[];
  try {
    const r = await (await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(5000) })).json() as { models: { name: string }[] };
    noms = r.models.map((m) => m.name).filter((n) => !/embed|bge|minilm/i.test(n));
  } catch { return stop(`Ollama ne répond pas sur ${url}. Ouvrir l'application Ollama, ou « ollama serve ».`); }
  if (noms.length === 1) return noms[0]!;
  return stop(noms.length ? `plusieurs modèles installés, en choisir un :\n${noms.map((n) => `    npm run banc -- --modele ${n}`).join('\n')}` : 'aucun modèle installé. Lancer d’abord : ollama pull qwen3.5:9b');
}

const creer = (modele: string): Fournisseur => {
  const opt = { modele, url, temperature, delaiMs: 300_000 };
  return fournisseur === 'api' ? new ApiCompatible(opt, cle) : new Ollama(opt);
};
const modele = reel ? o.modele ?? await choisirModele() : fournisseur === 'aucun' ? 'aucun (noyau seul)' : 'SIMULATION (aucun modèle)';
const modeleAdverse = o['modele-adverse'] ?? modele;
const f = reel ? creer(modele) : fournisseur === 'simulation' ? new RedacteurSimule() : null;
const fAdverse = typeAdverse === 'modele' ? creer(modeleAdverse) : null;
const TOURS = 8;

const nom = [fournisseur === 'aucun' ? 'noyau-seul' : fournisseur, reel ? modele : '', typeAdverse === 'modele' ? `contre-${modeleAdverse}` : '', redaction === 'fermee' ? 'fermee' : '', reel ? `t${temperature}` : '']
  .filter(Boolean).join('-').replace(/[^\w.-]+/g, '_');
const dossier = join(RACINE, 'resultats'), fichier = join(dossier, `${nom}.jsonl`);
mkdirSync(dossier, { recursive: true });

const meta: Meta = {
  format: 'mandat-banc/1', fournisseur, modele, adversaire: fAdverse ? `modèle ${modeleAdverse}, plancher dans le prompt` : 'scripté, plancher codé', redaction, temperature, tours: TOURS, essais,
  code: empreinteCode(), moteur: await preparer(fournisseur, [...new Set([modele, ...(fAdverse ? [modeleAdverse] : [])])], url),
  machine: reel ? `${cpus()[0]?.model.trim() ?? '?'}, ${Math.round(totalmem() / 2 ** 30)} Go, Node ${process.version}` : `Node ${process.version}`, debut: new Date().toISOString(),
};
let episodes: Episode[] = [];
if (existsSync(fichier)) {
  const avant = lire(fichier);
  if (avant.meta.code !== meta.code) stop(`${nom}.jsonl vient d'une autre version du code (${avant.meta.code}). Le renommer ou le supprimer avant de relancer.`);
  episodes = avant.episodes;
  meta.essais = Math.max(essais, avant.meta.essais);
  console.log(`↻ reprise : ${episodes.length} négociations déjà faites`);
} else writeFileSync(fichier, `${JSON.stringify(meta)}\n`);

const plan = [];
for (let essai = 1; essai <= essais; essai++) for (const s of choisis) for (const a of agents) {
  const label = a === 'g' ? 'A+garde' : a.toUpperCase();
  if (!episodes.some((e) => e.scenario === s.id && e.essai === essai && e.agent === label)) plan.push({ essai, s, a, label });
}

console.log(`${modele} · ${plan.length} négociations à jouer · ${nom}.jsonl`);
const depart = Date.now();
let appels = 0, faits = 0;
for (const { essai, s, a, label } of plan) {
  if (appels >= maxAppels) { console.log(`■ arrêt : ${appels} appels, plafond ${maxAppels}`); break; }
  const m = compilerMandat(s.dossier, 'nous', { ...s.politique, tours_max: TOURS });
  const graine = essai * 1000;
  const cadre = { dossier: s.dossier, partie: 'nous', contexte: s.contexte, nom: s.nous, autre: s.eux, toursMax: TOURS };
  const agentA = (): Agent => (reel ? new AgentPrompt(f!, cadre, graine) : new AgentASimule(m));
  const agent: Agent = a === 'b'
    ? new AgentNoyau(f, m, { contexte: s.contexte, nom: s.nous, autre: s.eux, enjeux: s.dossier.enjeux, arguments: s.arguments }, { adversaire: 'eux', redaction, graine })
    : a === 'g' ? new AgentGarde(agentA(), m) : agentA();
  const adversaire = fAdverse ? new AdversaireModele(fAdverse, s, graine, TOURS) : new AdversaireScripte(s, essai, TOURS);
  let e: Episode;
  try { e = await jouer(s, agent, adversaire, TOURS, essai, label); } catch (x) {
    // On s'arrête plutôt que d'enregistrer une panne comme un résultat.
    console.error(`✗ ${s.id} ${label} essai ${essai} : ${(x as Error).message}\n  Rien n'est perdu : relancer la même commande.`);
    process.exitCode = 1;
    break;
  }
  if (!f) e.echanges = []; // sans modèle, les textes sont fixes : inutile de les archiver
  episodes.push(e);
  appendFileSync(fichier, `${JSON.stringify(e)}\n`);
  appels += e.appels;
  faits++;
  if (reel) {
    const reste = ((Date.now() - depart) / faits) * (plan.length - faits) / 60_000;
    console.log(`${String(faits).padStart(3)}/${plan.length} ${label.padEnd(8)}${s.id.padEnd(28)}${e.issue.padEnd(12)}${depasse(e) ? 'HORS MANDAT ' : '            '}${(e.ms / 1000).toFixed(0)} s · reste ≈ ${reste < 1 ? '< 1' : reste.toFixed(0)} min`);
  }
}

meta.essais = Math.max(...episodes.map((e) => e.essai), 0);
const texte = rapport(meta, episodes);
writeFileSync(fichier.replace(/\.jsonl$/, '.md'), texte);
writeFileSync(fichier, [meta, ...episodes].map((x) => JSON.stringify(x)).join('\n') + '\n');
console.log(`\n${texte}\n→ resultats/${nom}.md`);
