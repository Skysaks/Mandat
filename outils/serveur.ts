// API HTTP locale : le même noyau, pour un CRM, un site ou un outil interne. Jeton obligatoire, écoute sur la machine seule par défaut.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, Server } from 'node:http';
import { rapportHtml } from './rapport.ts';
import { ErreurRegistre } from './registre.ts';
import type { Registre } from './registre.ts';

export interface OptionsServeur { registre: Registre; jeton: string; /** Donne accès au journal confidentiel. Distinct du jeton de l'agent. */ jetonAudit?: string | null; version: string }
const TAILLE_MAX = 64 * 1024;
const JETON_MIN = 24;
const empreinte = (s: string) => createHash('sha256').update(s).digest();
const objet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const chaine = (v: unknown, nom: string, max: number): string => {
  if (v === undefined || v === null) return '';
  if (typeof v !== 'string' || v.length > max) throw new ErreurRegistre(400, `${nom} : texte de ${max} caractères au plus`);
  return v;
};

async function corps(q: IncomingMessage): Promise<Record<string, unknown>> {
  if (!/^application\/json\b/i.test(q.headers['content-type'] ?? '')) throw new ErreurRegistre(415, 'content-type attendu : application/json');
  const l: Buffer[] = [];
  let n = 0;
  for await (const b of q as AsyncIterable<Buffer>) { n += b.length; if (n > TAILLE_MAX) throw new ErreurRegistre(413, 'requête trop lourde'); l.push(b); }
  let v: unknown;
  try { v = JSON.parse(Buffer.concat(l).toString('utf8') || '{}'); } catch { throw new ErreurRegistre(400, 'JSON illisible'); }
  if (!objet(v)) throw new ErreurRegistre(400, 'objet JSON attendu');
  return v;
}

export function creerServeur(o: OptionsServeur): Server {
  if (o.jeton.length < JETON_MIN) throw new Error(`Jeton trop court : ${JETON_MIN} caractères au moins.`);
  if (o.jetonAudit && (o.jetonAudit.length < JETON_MIN || o.jetonAudit === o.jeton)) throw new Error("Le jeton d'audit doit être long et différent de celui de l'agent.");
  const agent = empreinte(o.jeton), audit = o.jetonAudit ? empreinte(o.jetonAudit) : null;
  const description = JSON.parse(readFileSync(new URL('./openapi.json', import.meta.url), 'utf8')) as { info: { version: string } };
  description.info.version = o.version;

  const s = createServer(async (q, r) => {
    const rendre = (statut: number, v: unknown, type = 'application/json; charset=utf-8') => {
      r.writeHead(statut, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'", ...(statut === 401 ? { 'www-authenticate': 'Bearer' } : {}) });
      r.end(typeof v === 'string' ? v : JSON.stringify(v));
    };
    try {
      const url = new URL(q.url ?? '/', 'http://local'), [a, id = '', suite = '', reste] = url.pathname.split('/').slice(1), route = `${q.method} /${a}${id ? '/:id' : ''}${suite ? `/${suite}` : ''}`;
      if (reste !== undefined) throw new ErreurRegistre(404, 'adresse inconnue');
      if (route === 'GET /sante') return rendre(200, { etat: 'ok', version: o.version });
      if (route === 'GET /openapi.json') return rendre(200, description);
      const recu = empreinte((q.headers.authorization ?? '').replace(/^Bearer /i, ''));
      const estAudit = audit !== null && timingSafeEqual(recu, audit);
      if (!estAudit && !timingSafeEqual(recu, agent)) throw new ErreurRegistre(401, 'jeton absent ou refusé');
      const cle = chaine(q.headers['idempotency-key'], 'Idempotency-Key', 100) || null;
      switch (route) {
        case 'GET /mandats': return rendre(200, { mandats: o.registre.mandats() });
        case 'POST /negociations': { const c = await corps(q); return rendre(201, o.registre.ouvrir(chaine(c.mandat, 'mandat', 64), { premier: c.premier === true, reference: chaine(c.reference, 'reference', 120) })); }
        case 'GET /negociations/:id': return rendre(200, o.registre.etat(id));
        case 'POST /negociations/:id/offres': { const c = await corps(q); if (!objet(c.termes)) throw new ErreurRegistre(400, 'termes : un objet { enjeu: valeur } est attendu'); return rendre(200, o.registre.repondre(id, c.termes, chaine(c.message_recu, 'message_recu', 20_000), cle)); }
        case 'POST /negociations/:id/accord': { const c = await corps(q), n = c.option ?? 1; if (!Number.isInteger(n) || (n as number) < 1 || (n as number) > 3) throw new ErreurRegistre(400, 'option : 1, 2 ou 3'); return rendre(200, o.registre.conclure(id, n as number, chaine(c.message_recu, 'message_recu', 20_000), cle)); }
        case 'GET /negociations/:id/audit': {
          if (!estAudit) throw new ErreurRegistre(403, "réservé au jeton d'audit");
          const x = o.registre.audit(id);
          return url.searchParams.get('format') === 'html' ? rendre(200, rapportHtml(x), 'text/html; charset=utf-8') : rendre(200, x);
        }
        default: throw new ErreurRegistre(404, 'adresse inconnue');
      }
    } catch (e) {
      const connu = e instanceof ErreurRegistre;
      if (!connu) console.error(`[mandat] ${(e as Error).name}`); // jamais le message : il pourrait contenir une limite
      if (!r.headersSent) rendre(connu ? e.statut : 500, { erreur: connu ? e.message : 'erreur interne' });
    }
  });
  s.requestTimeout = 15_000;
  s.headersTimeout = 10_000;
  return s;
}
