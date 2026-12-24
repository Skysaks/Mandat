// Rapport d'audit d'une négociation : qui a approuvé quoi, ce que l'agent a décidé, et pourquoi. Confidentiel.
import { ecrireTermes, ecrireValeur } from '../agents/textes.ts';
import { diagnostiquer } from '../noyau/diagnostic.ts';
import { verifierJournal } from '../noyau/session.ts';
import type { EntreeJournal } from '../noyau/types.ts';
import { empreinteMission } from './mission.ts';
import type { Mission } from './mission.ts';
import type { Entete } from './registre.ts';

const x = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const date = (s: string) => { const d = new Date(s); return Number.isNaN(d.getTime()) ? s : `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`; };
const nb = (n: number | null) => (n === null ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));
const VERBES = { accepter: 'Accepte', 'contre-proposer': 'Contre-propose', refuser: 'Refuse', escalader: 'Passe la main' } as const;

export function rapportHtml(a: { entete: Pick<Entete, 'id' | 'mandat' | 'empreinte' | 'adversaire' | 'le'>; mission: Mission; journal: readonly EntreeJournal[] }): string {
  const { mission: m, journal: j, entete: h } = a, e = m.dossier.enjeux;
  const d = diagnostiquer(m.dossier, m.partie, m.politique), faute = verifierJournal(j), fin = j.at(-1), memes = empreinteMission(m) === h.empreinte;
  const issue = !fin ? 'Ouverte, aucun échange' : fin.decision.action === 'accepter' ? 'Accord conclu' : fin.decision.fin ? (fin.decision.action === 'escalader' ? 'Transmise à un humain' : 'Close sans accord') : 'En cours';
  const ap = m.approbation;
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Audit : ${x(m.cadre.titre)}</title><style>
:root{color-scheme:light}*{box-sizing:border-box}body{margin:0 auto;max-width:960px;padding:clamp(20px,5vw,56px);background:#fff;color:#101113;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}
.conf{background:#101113;color:#fff;font-size:12px;font-weight:600;padding:3px 10px;border-radius:5px}h1{font-size:30px;line-height:1.1;letter-spacing:-.025em;margin:.6em 0 .1em}h2{font-size:18px;margin:32px 0 8px}p{margin:0 0 8px}small,.g{color:#575c63}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:8px 12px 8px 0;border-top:1px solid #dddfe2;overflow-wrap:anywhere}th{font-size:13px;font-weight:500;color:#575c63;border:0}td.n,th.n{text-align:right}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 20px;margin:0}dt{color:#575c63}dd{margin:0;overflow-wrap:anywhere}.mal{color:#b83800;font-weight:600}code{font:12px ui-monospace,Menlo,Consolas,monospace}tr{break-inside:avoid}
@media print{body{padding:0;font-size:12px}@page{margin:14mm}}</style></head><body>
<span class="conf">Confidentiel : contient les limites du mandat</span><h1>${x(m.cadre.titre)}</h1><p class="g">${x(issue)}${h.adversaire ? `, ${x(h.adversaire)}` : ''}. ${j.length} décision${j.length > 1 ? 's' : ''}, ouverte le ${x(date(h.le))}.</p>
<h2>Contrôles</h2><dl>
<dt>Journal</dt><dd class="${faute ? 'mal' : ''}">${faute ? `Chaîne d'empreintes rompue à l'entrée ${faute}` : "Chaîne d'empreintes intacte"}</dd>
<dt>Mandat</dt><dd class="${memes ? '' : 'mal'}">${memes ? "Identique à celui de l'ouverture" : "Différent de celui de l'ouverture"}, empreinte <code>${x(h.empreinte)}</code></dd>
<dt>Approbation</dt><dd>${ap ? `${x(ap.par)}, le ${x(date(ap.le))}${ap.expire ? `, valable jusqu'au ${x(date(ap.expire))}` : ''}` : 'Aucune'}</dd>
<dt>Dernière empreinte</dt><dd><code>${x(fin?.empreinte ?? '')}</code><br><small>À conserver ailleurs : elle prouve que le journal n'a pas été réécrit depuis.</small></dd></dl>
<h2>Ce que le mandat autorisait</h2><p>${d.accords.toLocaleString('fr-FR')} accords possibles, de ${nb(d.bas)} à ${nb(d.haut)} points sur 100, réserve à ${nb(d.reserve)}.</p>
<table><tr><th>Enjeu</th><th>Au mieux</th><th>Au pire</th></tr>${d.extremes.map((q) => `<tr><td>${x(q.enjeu.libelle)}</td><td>${x(ecrireValeur(q.enjeu, q.meilleure))}</td><td>${x(ecrireValeur(q.enjeu, q.pire))}</td></tr>`).join('')}</table>
<h2>Décisions</h2><table><tr><th>N°</th><th>Offre reçue</th><th class="n">Valeur</th><th class="n">Visé</th><th>Décision</th></tr>${j.map((q) => `<tr><td>${q.n}<br><small>${x(date(q.horodatage))}</small></td><td>${q.evenement === 'ouverture' ? '<small>Nous ouvrons</small>' : `${x(q.offre ? ecrireTermes(e, q.offre) : 'illisible')}${q.citation ? `<br><small>« ${x(q.citation.slice(0, 400))} »</small>` : ''}`}</td><td class="n">${nb(q.utilite_offre)}</td><td class="n">${nb(q.cible)}</td><td><b>${q.evenement === 'conclusion' ? 'Accord conclu' : VERBES[q.decision.action]}</b>${q.decision.termes && q.decision.action === 'contre-proposer' ? `<br>${x(ecrireTermes(e, q.decision.termes))}` : ''}${(q.decision.alternatives ?? []).map((t) => `<br><small>ou ${x(ecrireTermes(e, t))}</small>`).join('')}<br><small>${x(q.decision.motif.code)} : ${x(q.decision.motif.detail)}${q.manquements.length ? `. ${x(q.manquements.map((k) => k.detail).join(' ; '))}` : ''}</small></td></tr>`).join('')}</table>
</body></html>
`;
}
