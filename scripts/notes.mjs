// Notes d'une version : la section du journal, puis l'empreinte de chaque fichier joint.
//   node scripts/notes.mjs v1.3.0
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, config } from './lib.mjs';

const etiquette = process.argv[2] ?? '', { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
if (etiquette !== `v${version}`) { console.error(`L'étiquette ${etiquette} ne correspond pas à la version ${version}.`); process.exit(1); }
const journal = readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8');
const debut = journal.indexOf(`## [${version}]`);
if (debut < 0) { console.error(`Aucune section ${version} dans CHANGELOG.md.`); process.exit(1); }
const suite = journal.indexOf('\n## [', debut + 4), section = journal.slice(debut, suite < 0 ? undefined : suite).split('\n').slice(1).join('\n').trim();
const l = readdirSync(join(ROOT, 'dist')).sort().map((f) => `| \`${f}\` | \`${createHash('sha256').update(readFileSync(join(ROOT, 'dist', f))).digest('hex')}\` |`);
console.log(`${section}\n\n### Fichiers\n\nLes fichiers .html s'ouvrent d'un double clic, hors ligne, sans installation. En ligne : https://${config.repo.split('/')[0].toLowerCase()}.github.io/${config.repo.split('/')[1]}/\n\n| Fichier | SHA-256 |\n|---|---|\n${l.join('\n')}\n\n© Florian Iglesias – All rights reserved`);
