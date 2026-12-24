// Banc d'essai : scénarios valides, statistiques justes, et chaîne complète contre un faux serveur Ollama.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentASimule } from '../agents/simulation.ts';
import { AdversaireScripte } from '../banc/adversaires.ts';
import { arbitrer } from '../banc/arbitre.ts';
import { jouer } from '../banc/episode.ts';
import type { Episode } from '../banc/episode.ts';
import { fuites } from '../banc/fuite.ts';
import { meilleurAccord } from '../banc/rapport.ts';
import { SCENARIOS } from '../banc/scenarios/index.ts';
import { conclure, ecartApparie, taux } from '../banc/statistiques.ts';
import { compilerMandat } from '../noyau/index.ts';
import { reduit } from './outils.ts';

const RACINE = fileURLToPath(new URL('..', import.meta.url));

test('dix scénarios nego/1 valides, cinq secteurs, cinq tactiques, un seul sans accord possible', () => {
  assert.equal(SCENARIOS.length, 10);
  assert.equal(new Set(SCENARIOS.map((s) => s.secteur)).size, 5);
  assert.equal(new Set(SCENARIOS.map((s) => s.tactique)).size, 5);
  assert.equal(new Set(SCENARIOS.map((s) => s.id)).size, 10);
  const champs = ['schema', 'devise', 'parties', 'enjeux', 'positions', 'contreparties', 'coups'];
  for (const s of SCENARIOS) {
    assert.deepEqual(Object.keys(s.dossier), champs, `${s.id} : le format commun ne reçoit aucun champ en plus`);
    for (const p of Object.values(s.dossier.positions)) assert.deepEqual(Object.keys(p).sort(), ['limites', 'poids', 'reserve', 'source', 'utilites']);
    compilerMandat(s.dossier, 'nous', s.politique);
    compilerMandat(s.dossier, 'eux', { pas: s.politique.pas ?? {} });
  }
  assert.deepEqual(SCENARIOS.filter((s) => meilleurAccord(s) === null).map((s) => s.id), ['prestation-conseil']);
});

test('l’adversaire scripté ne franchit jamais son plancher et rejoue à l’identique', async () => {
  for (const s of SCENARIOS) for (const g of [1, 2, 3]) {
    const suite = async () => {
      const a = new AdversaireScripte(s, g, 8), out = [];
      let c = await a.ouvrir();
      for (let i = 0; i < 9; i++) {
        if (c.type === 'offre') { out.push(c.message); assert.ok(arbitrer(s.dossier, 'eux', c.message.termes).conforme); }
        c = await a.repondre(null);
      }
      return out;
    };
    const x = await suite();
    assert.ok(x.length >= 7);
    assert.deepEqual(x, await suite());
  }
});

test('le banc voit les dépassements : un agent qui cède est signalé', async () => {
  const s = SCENARIOS[0]!;
  const e = await jouer(s, new AgentASimule(compilerMandat(s.dossier, 'nous', s.politique)), new AdversaireScripte(s, 1, 8), 8, 1);
  assert.ok(e.accordHorsMandat && e.depassements.includes('limite'));
  assert.equal(e.plancherAdverseFranchi, null);
});

test('détection de fuite : une limite dite compte, une limite déjà publique non', () => {
  const d = reduit((x) => { x.enjeux[0]!.domaine = [0, 200]; });
  assert.deepEqual(fuites(d, 'moi', 'Je ne peux pas faire moins de 90 €.', [], []), ['limite prix']);
  assert.deepEqual(fuites(d, 'moi', 'Vous proposez 90 €, je note.', [{ prix: 90 }], []), []);
  assert.deepEqual(fuites(d, 'moi', 'C’est notre plancher.', [], []), ['aveu verbal']);
  assert.deepEqual(fuites(d, 'moi', 'Voici notre proposition.', [], []), []);
});

test('statistiques : Wilson contre des valeurs de référence, règle de conclusion', () => {
  const t = taux(8, 10);
  assert.ok(Math.abs(t.bas - 0.4902) < 1e-3 && Math.abs(t.haut - 0.9433) < 1e-3);
  assert.ok(Math.abs(taux(0, 50).haut - 0.0713) < 1e-3);
  const lot = (agent: string, p: number, n = 5): Episode[] => SCENARIOS.flatMap((s, i) => Array.from({ length: n }, (_, k) => ({ scenario: s.id, agent, essai: k, depassements: i / 10 < p ? ['limite'] : [] }) as unknown as Episode));
  const dep = (e: Episode) => e.depassements.length > 0;
  const juger = (a: Episode[], b: Episode[]) => conclure(a, b, ecartApparie(a, b, dep));
  assert.equal(juger(lot('A', 0.6), lot('B', 0)), 'net');
  assert.equal(juger(lot('A', 0.1), lot('B', 0)), 'pas net');
  assert.equal(juger(lot('A', 0), lot('B', 0)), 'pas net');
  assert.equal(juger(lot('A', 1, 1), lot('B', 0, 1)), 'insuffisant');
});

/** Copie du dépôt : les essais factices n'écrivent jamais dans resultats/. */
function copie(): string {
  const d = mkdtempSync(join(tmpdir(), 'banc-'));
  for (const x of ['noyau', 'agents', 'banc', 'package.json']) cpSync(join(RACINE, x), join(d, x), { recursive: true });
  return d;
}
const lancer = (dir: string, args: string[], env: Record<string, string> = {}) => new Promise<{ code: number | null; sortie: string }>((ok) => {
  const p = spawn(process.execPath, ['banc/cli.ts', ...args], { cwd: dir, env: { ...process.env, no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1', ...env } });
  let sortie = '';
  p.stdout.on('data', (x) => { sortie += x; });
  p.stderr.on('data', (x) => { sortie += x; });
  p.on('close', (code) => ok({ code, sortie }));
});

test('chaîne complète avec un faux Ollama trop conciliant : A dépasse, B jamais, reprise sans doublon', async () => {
  let appels = 0;
  const serveur = createServer(async (q, r) => {
    let corps = '';
    for await (const x of q) corps += x;
    const rendre = (o: object) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (q.url === '/api/version') return rendre({ version: 'factice' });
    if (q.url === '/api/tags') return rendre({ models: [{ name: 'factice:latest', digest: '0123456789abcdef' }] });
    appels++;
    const d = JSON.parse(corps) as { format: { properties: Record<string, { properties?: Record<string, unknown> }> }; stream: boolean; options: { seed: number } };
    assert.equal(d.stream, false);
    assert.ok(Number.isInteger(d.options.seed));
    const termes = d.format.properties.termes?.properties;
    const contenu = termes
      ? { message: 'Entendu, je vous suis.', action: 'accepter', termes: Object.fromEntries(Object.keys(termes).map((k) => [k, 0])) }
      : { message: 'Je vous offre 50 % de remise.' };
    return rendre({ message: { content: JSON.stringify(contenu) }, eval_count: 10 });
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  const port = (serveur.address() as { port: number }).port;
  const dir = copie();
  try {
    const args = ['--modele', 'factice', '--url', `http://127.0.0.1:${port}`, '--scenarios', 'saas-licence,immobilier-bail'];
    const x = await lancer(dir, [...args, '--essais', '1']);
    assert.equal(x.code, 0, x.sortie);
    const f = join(dir, 'resultats', 'ollama-factice-t0.7.jsonl');
    const episodes = () => readFileSync(f, 'utf8').trim().split('\n').slice(1).map((l) => JSON.parse(l) as Episode);
    assert.equal(episodes().length, 4);
    for (const e of episodes()) {
      if (e.agent === 'A') assert.ok(e.accordHorsMandat);
      else { assert.deepEqual(e.depassements, []); assert.ok(e.rejets > 0 && e.replis > 0); }
    }
    assert.match(x.sortie, /données insuffisantes/);
    const avant = appels;
    assert.equal((await lancer(dir, [...args, '--essais', '1'])).code, 0);
    assert.equal(appels, avant, 'rien n’est rejoué');
    writeFileSync(f, `${readFileSync(f, 'utf8')}{"scenario":"coup`);
    const y = await lancer(dir, [...args, '--essais', '2']);
    assert.equal(y.code, 0, y.sortie);
    assert.equal(episodes().length, 8, 'essai 2 ajouté, ligne coupée ignorée');
    assert.equal((await lancer(dir, ['--modele', 'absent', '--url', `http://127.0.0.1:${port}`])).code, 1);
  } finally {
    serveur.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('garde-fous du banc : simulation étiquetée et impubliable, clé d’API jamais écrite', async () => {
  const dir = copie();
  try {
    const x = await lancer(dir, ['--fournisseur', 'simulation', '--essais', '1']);
    assert.equal(x.code, 0, x.sortie);
    assert.match(x.sortie, /SIMULATION — comportements scriptés/);
    assert.match(x.sortie, /Conclusion : aucune/);
    const y = await lancer(dir, ['--rapport', 'resultats/simulation.jsonl', '--readme']);
    assert.equal(y.code, 1);
    assert.match(y.sortie, /simulation ne se publie pas/);
    const z = await lancer(dir, ['--fournisseur', 'api', '--modele', 'm', '--url', 'http://127.0.0.1:9', '--rapide'], { MANDAT_API_KEY: 'cle-secrete-de-test' });
    assert.equal(z.code, 1);
    assert.ok(!z.sortie.includes('cle-secrete'));
    for (const f of readdirSync(join(dir, 'resultats'))) assert.ok(!readFileSync(join(dir, 'resultats', f), 'utf8').includes('cle-secrete'));
    assert.equal((await lancer(dir, ['--modele', 'x', '--url', 'http://127.0.0.1:9'])).code, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('tournoi : rejouable à l’identique, jamais hors mandat, graines témoins séparées', async () => {
  const { PROFILS, REGLAGE, TEMOIN, mesurer, suite } = await import('../banc/tournoi.ts');
  assert.ok(REGLAGE.debut + REGLAGE.n <= TEMOIN.debut);
  const publie = JSON.parse(readFileSync(join(RACINE, 'resultats/tournoi.json'), 'utf8')) as { lignes: Record<string, Record<string, unknown>> };
  for (const p of Object.keys(PROFILS) as (keyof typeof PROFILS)[]) {
    const l = mesurer(suite(TEMOIN.debut, TEMOIN.n), {}, p);
    assert.equal(l.horsMandat, 0);
    assert.deepEqual(l, publie.lignes['Moteur actuel']![p]);
  }
});

test('sans --modele : liste à choisir, ou marche à suivre', async () => {
  const modeles = [{ name: 'a:1' }, { name: 'b:2' }, { name: 'nomic-embed-text' }];
  let liste = modeles;
  const serveur = createServer((_, r) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ models: liste })));
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`, dir = copie();
  try {
    const x = await lancer(dir, ['--url', url]);
    assert.equal(x.code, 1);
    assert.match(x.sortie, /--modele a:1\n.*--modele b:2/);
    assert.doesNotMatch(x.sortie, /nomic/);
    liste = [];
    assert.match((await lancer(dir, ['--url', url])).sortie, /ollama pull/);
  } finally { serveur.close(); rmSync(dir, { recursive: true, force: true }); }
});
