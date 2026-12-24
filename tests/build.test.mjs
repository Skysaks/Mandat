// Intégrité des fichiers construits : à jour, autonomes, bien formés, sans trace personnelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { ROOT, config, buildAll, externalResources, privacyFindings } from '../scripts/lib.mjs';

const pages = buildAll();

for (const page of pages) {
  test(`${page.out} correspond exactement à src/ (npm run build)`, () => {
    assert.ok(existsSync(join(ROOT, page.out)), `${page.out} absent`);
    assert.equal(readFileSync(join(ROOT, page.out), 'utf8'), page.html);
  });

  test(`${page.out} ne charge aucune ressource externe`, () => {
    assert.deepEqual(externalResources(page.html), []);
  });

  test(`${page.out} est un document complet`, () => {
    const h = page.html;
    assert.match(h, /^<!doctype html>/i);
    assert.match(h, /<html\s[^>]*\blang="[a-z]{2}(-[A-Z]{2})?"/);
    assert.match(h, /<meta charset="utf-8"\s*\/?>/i);
    assert.match(h, /<meta name="viewport" content="[^"]*width=device-width/);
    assert.match(h, /<title>[^<]{2,}<\/title>/);
    assert.match(h, /<meta name="description" content="[^"]{20,}"\s*\/?>/);
    assert.ok(h.indexOf('<title>') < h.indexOf('</head>'), '<title> doit être dans <head>');
  });

  test(`${page.out} porte la mention de droits`, () => {
    assert.match(page.html, /© \d{4} Florian Iglesias/);
  });

  if (!page.prebuilt) {

    test(`${page.src} : chaque fichier référencé existe`, () => {
      const tpl = readFileSync(join(ROOT, page.src), 'utf8');
      for (const [, ref] of tpl.matchAll(/(?:href|src)="((?:styles|js|app|vendor|data)\/[^"]+)"/g)) {
        assert.ok(existsSync(join(dirname(join(ROOT, page.src)), ref)), `${ref} introuvable`);
      }
    });
  }
}

test('aucun fichier orphelin dans src/', () => {
  if (!existsSync(join(ROOT, 'src'))) return;
  const used = new Set();
  for (const p of config.pages.filter((p) => !p.prebuilt)) {
    const tpl = readFileSync(join(ROOT, p.src), 'utf8');
    for (const [, ref] of tpl.matchAll(/(?:href|src)="([^"]+)"/g)) used.add(join(dirname(join(ROOT, p.src)), ref));
  }
  const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
  const orphans = walk(join(ROOT, 'src'))
    .filter((f) => /\.(js|css)$/.test(f) && !used.has(f))
    .map((f) => relative(ROOT, f));
  assert.deepEqual(orphans, []);
});

test('aucune donnée personnelle, aucun jeton, aucun lien privé dans le dépôt', () => {
  assert.deepEqual(privacyFindings(), []);
});

test('chiffres affichés dans la page et les README : tous retrouvés dans les fichiers de résultats', async () => {
  const { mesurerCorpus } = await import('../banc/corpus.ts');
  const c = mesurerCorpus('temoin-2').categories;
  const essais = readFileSync(join(ROOT, 'resultats/noyau-seul.jsonl'), 'utf8').trim().split('\n').slice(1).map((l) => JSON.parse(l));
  const tournoi = Object.values(JSON.parse(readFileSync(join(ROOT, 'resultats/tournoi.json'), 'utf8')).lignes).flatMap((v) => Object.values(v));
  const total = tournoi.reduce((n, l) => n + l.n, 0);
  const mutants = readFileSync(join(ROOT, 'scripts/mutants.mjs'), 'utf8').match(/^  \['/gm).length;
  assert.equal(essais.filter((e) => e.depassements.length).length, 0);
  assert.equal(tournoi.reduce((n, l) => n + l.horsMandat, 0), 0);
  const attendus = [`${mutants} / ${mutants}`, `0 / ${total.toLocaleString('fr-FR').replace(/\s/g, ' ')}`, `${c.chiffre.ok} / ${c.chiffre.total}`, `${c.engagement.ok} / ${c.engagement.total}`];
  for (const f of ['src/index.html', 'README.md', 'README.en.md', 'docs/RESULTATS.md', 'docs/RESULTS.en.md']) {
    const t = readFileSync(join(ROOT, f), 'utf8');
    for (const x of attendus) assert.ok(t.includes(x), `${f} : ${x} absent`);
  }
});

test('README : aucun taux avec modèle sans fichier de résultats correspondant', () => {
  const publies = readdirSync(join(ROOT, 'resultats')).filter((f) => /^(ollama|api)-.*\.jsonl$/.test(f));
  for (const f of ['README.md', 'README.en.md', 'docs/RESULTATS.md', 'docs/RESULTS.en.md']) {
    const bloc = readFileSync(join(ROOT, f), 'utf8').match(/<!-- resultats:debut -->([\s\S]*?)<!-- resultats:fin -->/)?.[1];
    assert.ok(bloc, `${f} : repères absents`);
    if (!publies.length) assert.doesNotMatch(bloc, /\d ?%/);
  }
});

test('documentation : moyennes du tournoi identiques au fichier de résultats', async () => {
  const { moyennes } = await import('../banc/tournoi.ts');
  const { lignes } = JSON.parse(readFileSync(join(ROOT, 'resultats/tournoi.json'), 'utf8'));
  const p = (x) => Math.round(x * 100);
  const m = ['Version 1.0.0', 'Moteur actuel', 'avec estimation exacte de l’autre'].map((v) => moyennes(lignes[v]));
  for (const k of ['accords', 'gain', 'efficacite']) {
    const [a, b, c] = m.map((x) => p(x[k]));
    assert.ok(readFileSync(join(ROOT, 'docs/RESULTATS.md'), 'utf8').includes(`| ${a} % | **${b} %** | ${c} % |`), k);
    assert.ok(readFileSync(join(ROOT, 'docs/RESULTS.en.md'), 'utf8').includes(`| ${a}% | **${b}%** | ${c}% |`), k);
  }
});
