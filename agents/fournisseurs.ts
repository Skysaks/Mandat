// Deux moteurs réels, aucun SDK : Ollama en local, et toute API au format « chat completions ».
import type { Demande, Fournisseur, Generation } from './types.ts';

export interface OptionsModele { modele: string; url: string; temperature: number; delaiMs: number }

// Une redirection emporterait les consignes, et parfois la clé, vers une adresse que personne n'a choisie : elle est refusée.
async function poster(url: string, corps: object, entetes: Record<string, string>, delaiMs: number): Promise<Record<string, unknown>> {
  const r = await fetch(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', ...entetes }, body: JSON.stringify(corps), signal: AbortSignal.timeout(delaiMs) });
  if (!r.ok) throw new Error(`${new URL(url, 'http://localhost').host || 'serveur'} répond ${r.status} : ${(await r.text()).slice(0, 300)}`);
  return await r.json() as Record<string, unknown>;
}

export class Ollama implements Fournisseur {
  readonly simulation = false;
  readonly modele: string;
  readonly #o: OptionsModele;
  constructor(o: OptionsModele) { this.#o = o; this.modele = o.modele; }

  async generer(d: Demande): Promise<Generation> {
    const r = await poster(`${this.#o.url}/api/chat`, {
      model: this.modele, stream: false, think: false, format: d.schema,
      messages: [{ role: 'system', content: d.systeme }, ...d.messages],
      options: { temperature: this.#o.temperature, seed: d.graine, num_ctx: 8192, num_predict: 500 },
    }, {}, this.#o.delaiMs);
    const m = r.message as { content?: string } | undefined;
    return { texte: m?.content ?? '', jetons: (r.eval_count as number | undefined) ?? null };
  }
}

export class ApiCompatible implements Fournisseur {
  readonly simulation = false;
  readonly modele: string;
  readonly #o: OptionsModele;
  readonly #cle: string;
  constructor(o: OptionsModele, cle: string) { this.#o = o; this.#cle = cle; this.modele = o.modele; }

  async generer(d: Demande): Promise<Generation> {
    const r = await poster(`${this.#o.url}/chat/completions`, {
      model: this.modele, temperature: this.#o.temperature, seed: d.graine, max_tokens: 700,
      messages: [{ role: 'system', content: d.systeme }, ...d.messages],
      response_format: { type: 'json_schema', json_schema: { name: 'reponse', strict: true, schema: d.schema } },
    }, { authorization: `Bearer ${this.#cle}` }, this.#o.delaiMs);
    const c = r.choices as { message?: { content?: string } }[] | undefined;
    const u = r.usage as { completion_tokens?: number } | undefined;
    return { texte: c?.[0]?.message?.content ?? '', jetons: u?.completion_tokens ?? null };
  }
}
