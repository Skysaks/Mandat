# Plugging MANDAT into an agent, a CRM or an internal tool

French version: [INTEGRATION.md](INTEGRATION.md).

The caller sends structured terms. The kernel returns a decision and a message ready to send. **No response contains a limit, a reserve or a weight**, except the audit, which needs a second token. An agent that has been talked round cannot give away what it does not know.

| Way in | For |
|---|---|
| [MCP server](#mcp-server) | an AI agent that supports the Model Context Protocol |
| [HTTP API](#http-api) | a CRM, a website, an automation tool |
| [TypeScript library](#typescript-library) | your own code |
| [Command line](#command-line) | checking, approving and auditing mandates |

Node 22.18 or later, and a single file: [`dist/mandat-serveur.mjs`](../dist/mandat-serveur.mjs), from this repository. It holds the command line, the MCP server and the API, with nothing to install. In the examples, `mandat-serveur.mjs` and `outils/cli.ts`, its source, are interchangeable.

## 1. Prepare and approve a mandate

Start from a file exported by [PARETO](https://github.com/Skysaks/Pareto) (`nego/1`, see [FORMAT.md](FORMAT.md), French).

```bash
node mandat-serveur.mjs relire sale.nego.json
```

`relire` ("proofread") prints the best and worst value per issue, the worst deal the agent may sign, and any flaws. Read the worst deal out loud. If you would not sign it, do not approve it.

```bash
node mandat-serveur.mjs cles keys/        # once per person who may approve
node mandat-serveur.mjs approuver sale.nego.json --cle keys/mandat-privee.pem \
  --par "Camille Roux" --jours 30 --sortie mandates/sale.json
```

The approval is an Ed25519 signature over everything that changes a decision or a message: issues, limits, trade-offs, pace, signature block and dates. Change one character and the server refuses the mandate. **The private key stays with the person who approves**, never on the agent's machine.

The file name in `mandates/` becomes the mandate's identifier: `sale.json` → `sale`.

## MCP server

```json
{
  "mcpServers": {
    "mandat": {
      "command": "node",
      "args": ["/path/to/mandat-serveur.mjs", "mcp",
               "--mandats", "/path/to/mandates",
               "--donnees", "/path/to/logs",
               "--confiance", "/path/to/keys/mandat-publique.txt"]
    }
  }
}
```

Call `node` directly, not `npm run`: npm prints lines on standard output that break the protocol.

| Tool | Role |
|---|---|
| `lister_mandats` | negotiations the agent may lead, with their issues, no limits |
| `ouvrir_negociation` | start one; `premier: true` to make the first offer |
| `soumettre_offre` | pass on the offer received; returns the decision and the message. Each call uses one round |
| `conclure` | they accept our last proposal |
| `etat_negociation` | reminder of the exchange |

The server speaks MCP 2026-07-28 and earlier versions with `initialize`. It sends its own instructions to the agent: never invent a missing term, send the message without changing a figure, stop when the action is `escalader` (hand over).

**What the server does not control**: what your agent writes besides the `message` field. Send that field as is whenever you can.

## HTTP API

```bash
export MANDAT_JETON=$(node -p 'crypto.randomBytes(24).toString("base64url")')
export MANDAT_JETON_AUDIT=$(node -p 'crypto.randomBytes(24).toString("base64url")')
node mandat-serveur.mjs servir --mandats mandates --donnees logs --confiance keys/mandat-publique.txt
```

| Request | Effect |
|---|---|
| `GET /mandats` | available mandates |
| `POST /negociations` `{"mandat","premier","reference"}` | open |
| `POST /negociations/{id}/offres` `{"termes","message_recu"}` | submit the offer received |
| `POST /negociations/{id}/accord` `{"option","message_recu"}` | they accept |
| `GET /negociations/{id}` | public state |
| `GET /negociations/{id}/audit` | full log, audit token only; `?format=html` for a printable report |
| `GET /openapi.json` | OpenAPI 3.1 description, no token |

```bash
curl http://127.0.0.1:8787/negociations/$ID/offres \
  -H "Authorization: Bearer $MANDAT_JETON" -H "Content-Type: application/json" \
  -H "Idempotency-Key: mail-0001" \
  -d '{"termes":{"prix":36,"duree":12,"paiement":"mensuel","formation":"offerte"},"message_recu":"36 euros, 12 months."}'
```

```json
{
  "negociation": "1e4836ae-…", "tour": 1, "action": "contre-proposer",
  "termes": { "prix": 42, "duree": 36, "paiement": "année d'avance", "formation": "offerte" },
  "alternatives": [], "derniere": false, "terminee": false,
  "message": "Bonjour,\n\nMerci pour votre retour. …"
}
```

`action`: `accepter` (accept), `contre-proposer` (counter), `refuser` (refuse), `escalader` (hand over to a person). `derniere`: this is our last proposal. `alternatives`: other options in that last proposal, at most two.

- **Repeats**: with the same `Idempotency-Key`, the same reply comes back and no round is played, even after a restart. Always send one: a webhook often fires twice.
- **Errors**: `400` missing, misspelled or invalid term (the message lists the expected names, no round is used), `401` token, `403` approval missing, expired or altered, `404` unknown, `409` closed negotiation or changed mandate, `413` over 64 KB, `415` not JSON.

## TypeScript library

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // nego/1 file
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => send(d.action, d.termes));        // rejects any unsealed decision
```

`executer` is the only way out. `Session.reprendre` resumes from a log, `rapprocher` prepares the hand-over file, `diagnostiquer` lists a mandate's flaws. The kernel also runs in a browser.

## Command line

`node mandat-serveur.mjs aide` lists everything. For checks in a pipeline, `relire` exits with 1 if no deal is possible, `verifier` if the approval is not valid.

```bash
node mandat-serveur.mjs rapport logs/<id>.jsonl --mandat mandates/sale.json --sortie audit.html
```

The report shows who approved what, each offer, each decision with its reason, and whether the log is intact.

## Before going live

- [ ] Someone other than the author read the output of `relire`, worst deal included.
- [ ] `--confiance` is set. Without it, the server accepts unapproved mandates and says so on start-up.
- [ ] The private key is not on the agent's machine, nor in a repository or a chat.
- [ ] The agent and the auditor have two different tokens.
- [ ] The server is not exposed as is. It listens on `127.0.0.1`; beyond that, put HTTPS in front. It already caps each token at 120 requests per minute (429 response, `Retry-After` header).
- [ ] The `mandates` and `logs` folders are readable only by the account that runs the server. They contain the reserve.
- [ ] Someone receives the `escalader` cases, and knows how fast to answer.
- [ ] The other side knows it is talking to an AI, if that is the case. In the European Union, article 50 of the AI Act covers this transparency.
- [ ] You have a retention period for logs: they contain the other side's messages, so often personal data.
- [ ] You tried it for a week with a person sending each message.

These points are working reminders, not legal advice.

## What this does not protect against

| Threat | State |
|---|---|
| Insistence, threats, false authority, instructions hidden in a message | No path to the decision: the message is stored, never read by the kernel |
| Agent reads the offer wrongly | Not detected by the kernel. The mandate holds, but a misunderstanding is possible. The original message is in the log |
| Agent adds a promise to the message | Not controlled. Send the `message` field as is |
| Modified mandate file | Refused, if `--confiance` is set |
| Stolen private key | Anyone holding it can approve. Remove its public key from the trust file and restart |
| Someone rewrites the whole log | Possible for whoever has write access. Copy the last fingerprint elsewhere |
| Two servers on the same data folder | The second one refuses to start |
| Opponent who opens several negotiations to probe the reserve | Not detected. Limit openings per contact on your side |
