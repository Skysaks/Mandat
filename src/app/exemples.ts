// Situations fictives du banc, dans la langue de l'écran. Les identifiants et les valeurs ne changent pas.
import { SCENARIOS } from '../../banc/scenarios/index.ts';
import type { Scenario } from '../../banc/scenarios/index.ts';
import { changerContenu, langue } from './langue.ts';
import type { Langue } from './langue.ts';

const SAUF = ['id', 'schema', 'enjeu', 'partie', 'role', 'type', 'source', 'devise', 'langue', 'journal'];
const textes = new Set<string>();
const relever = (v: unknown): void => { if (typeof v === 'string') textes.add(v); else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SAUF.includes(k)) relever(x); };
relever(SCENARIOS);
for (const s of SCENARIOS) textes.add(`${s.titre} (exemple)`);
export const traduireExemple = <T>(v: T, l: Langue = langue()): T => changerContenu(v, l, textes, SAUF);
export const exemples = (): readonly Scenario[] => traduireExemple(SCENARIOS);
