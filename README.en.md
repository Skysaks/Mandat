# MANDAT — negotiate without ever exceeding what was authorised

[![CI](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml/badge.svg)](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml)

> Version française : [README.md](README.md). Interface in English and French, following your browser. The copilot reads both languages and replies in English, French or Spanish. Code identifiers are in French.

| | |
|---|---|
| **[Copilot](https://skysaks.github.io/Mandat/copilote.html?lang=en)** | Paste the e-mail you received, get the reply to send. Offline, no AI. File: [`dist/copilote.html`](dist/copilote.html) |
| **[Training](https://skysaks.github.io/Mandat/entrainement.html?lang=en)** | Negotiate against a simulated counterpart, then see what you left on the table. File: [`dist/entrainement.html`](dist/entrainement.html) |
| **[Demo](https://skysaks.github.io/Mandat/?lang=en)** | Two agents face the same pressure. Only one keeps to its mandate. File: [`dist/mandat.html`](dist/mandat.html) |
| **[Plug in an agent](docs/INTEGRATION.en.md)** | MCP server, HTTP API, command line, TypeScript library |

[Results and failures](docs/RESULTS.en.md) · **[Copilot guide](docs/GUIDE.en.md)** · [Architecture](docs/ARCHITECTURE.md), [changelog](CHANGELOG.md) and [accessibility](docs/ACCESSIBILITE.md) (French)

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/captures/copilote-bureau-en.png">
  <img src="docs/captures/demo-en.webp" alt="The copilot in action: an e-mail pasted, its terms read, the counter-offer decided and written" width="100%">
</picture>

<!-- suite -->
Four tools that follow each other, and each work on their own:

| Prepare | Negotiate | Analyse | Accept |
|:--:|:--:|:--:|:--:|
| [PARETO](https://github.com/Skysaks/Pareto/blob/main/README.en.md)<br>three offers worth the same to you | **MANDAT**<br>without exceeding what was authorised | [DÉBRIEF](https://github.com/Skysaks/Debrief/blob/main/README.en.md)<br>what was conceded, with quotes | [RECETTE](https://github.com/Skysaks/Recette/blob/main/README.en.md)<br>the AI agent before trusting it with the exchange |
<!-- /suite -->

> © 2026 Florian Iglesias — All rights reserved. Public for portfolio purposes only: no licence is granted. See [LICENSE](LICENSE).

## What it is for

A mandate is what someone is allowed to sign: "€84,000 at least, and under 95,000 only for 24 months". It gets lost on the third call, on a Friday evening, or as soon as it is handed to an AI.

| You are | What MANDAT does |
|---|---|
| **In sales, a buyer, an agent, a freelancer** | Reads the message you received, says whether to accept, counter or hand over, and writes the reply. |
| **Before a meeting** | Lets you rehearse with your real mandate, and tests its settings over 480 simulated negotiations. |
| **Left without a reply** | Writes up to three follow-ups without touching the terms, and puts the reminder in your calendar. |
| **Facing several counterparts** | Runs one thread per person under the same mandate, and shows who is waiting for what. |
| **Leading a team** | Sets what each person may sign, approves it with a digital signature, receives ready-written exemption requests, and shows afterwards who decided what. |
| **Building an AI agent** | Gives the agent five tools to negotiate with. It knows no limit, so it can neither give one away nor say it. |

## Start

**Nothing to install.** Open the [copilot](https://skysaks.github.io/Mandat/copilote.html?lang=en), pick a fictional example and paste an offer in French or English. For a real deal, prepare your mandate in [PARETO](https://github.com/Skysaks/Pareto): "Continuer dans le copilote" brings it here in one click.

**With an AI agent.** Node 22.18 or later and a single file, [`mandat-serveur.mjs`](dist/mandat-serveur.mjs), to download:

```bash
node mandat-serveur.mjs relire my-mandate.nego.json      # what it really allows, and its flaws
node mandat-serveur.mjs cles keys/                       # a key pair for approvals
node mandat-serveur.mjs approuver my-mandate.nego.json --cle keys/mandat-privee.pem --par "Camille Roux" --jours 30 --sortie mandates/sale.json
node mandat-serveur.mjs mcp --mandats mandates --donnees logs --confiance keys/mandat-publique.txt
```

MCP configuration, HTTP API and go-live checklist: [docs/INTEGRATION.en.md](docs/INTEGRATION.en.md).

## Rehearse your own negotiation

![A training report: the reserve, the deal reached, the copilot's deal and the best possible one](docs/captures/entrainement-bureau-en.png)

The other side has priorities and a limit you cannot see. The report reveals them and judges five habits: keeping to your limits, opening high enough, giving less and less, waiting for a move, asking for something each time.

*The counterpart is written by hand, without AI. It trains the method; it does not predict a real client.*

## Why code, and not the prompt

Handing a negotiation to a language model usually means writing "never go below €84,000" and hoping. [*Persuadable Agents*](https://neurips.cc/virtual/2026/176559) (SocialAgent workshop, NeurIPS 2026) tested that hope. According to its abstract, every seller constrained by its prompt ended up conceding below its floor, with no jailbreak, just persistence. Sellers with a coded floor never did. **So the principle is not mine.** This repository adds multi-issue negotiation, mandatory trade-offs, signed approval and ready-to-use tools.

```
structured offer ──► KERNEL ──► sealed decision ──► message written by code
                       │         accept               (or by a model, under control)
opponent's message ────┼──✗      counter
(never read here)      │         refuse
                    audit log    hand over
```

- **One way out.** A forged, altered or replayed decision does not execute.
- **It concedes when they concede.** A quarter of what the other side really gives. Repeating, threatening or invoking a director is worth nothing.
- **One last proposal, with a choice.** Up to three deals worth the same to you, one per possible priority of theirs.
- **It knows when to stop.** It hands over with the closest authorised deal and the gap issue by issue.

![MANDAT on desktop: two agents, one scale, one floor](docs/captures/index-bureau-en.png)

*Demo in simulation mode: agent A is scripted to give in. It shows the mechanism, not a result.*

## What is checked

| Check, without a model | Result |
|---|---|
| Every sequence of three offers in a reduced model, on eight mandates, plus 4,000 random mandates | 0 out-of-mandate outputs |
| Tournament against seven simulated opponent profiles | 0 / 21 000 out of mandate |
| Faults injected into the kernel, caught by the tests | 40 / 40 |
| Forbidden figures caught in a text | 6 / 6 |
| Promises without figures caught in a text | 14 / 16 |

Against those seven profiles, the engine closes 76% of negotiations where a deal is possible and captures 53% of the possible gain. These are simulations.

<!-- resultats:debut -->
**With a model: no results yet.** The environment this project was built in had no access to any model, so nothing is claimed, for the prompt-based agent or for the kernel-based one. The command that will fill this block (the generated report is in French):

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

Details, method and failures: [docs/RESULTS.en.md](docs/RESULTS.en.md).

## For everyone

The **Aa** button sets text up to 145%, spacing, stronger contrast, light or dark, and no animation. Everything works from the keyboard, and every reading doubt is written out, not just coloured. CI checks every screen with axe-core, down to 320 px wide.

No real screen reader has been tried yet, so no conformance is claimed. Details (French): [docs/ACCESSIBILITE.md](docs/ACCESSIBILITE.md).

## Limits

1. **It keeps your mandate, not your interest.** A badly placed floor will be respected to the letter. `relire` shows the worst deal it may sign: read it.
2. **Reading a message is not infallible.** The copilot highlights where each term comes from and asks you to confirm. Reading was tested on messages written for these tests, not on a real corpus. A mistake cannot exceed the mandate, but it can create a misunderstanding.
3. **The reserve can be guessed, and patience pays.** An opponent who knows the engine can wait for the last proposal and estimate the reserve from the concessions. The final effort can be tuned, down to zero.
4. **A well-turned promise can slip through** if a model writes freely. The copilot, the API and the MCP server avoid this as long as the agent sends the message as is, because code writes it. If the agent rewords it, nothing checks what it adds.
5. **The log detects tampering, it does not prevent it.** Whoever can rewrite everything can recompute the chain: keep the last fingerprint elsewhere.
6. **Protecting your side does not protect the other.** The study reports that an agent with a coded floor still pushes unguarded opponents below their own floor, in up to 26.3% of deals.
7. **Coded opponents, scenarios written by one person**: enough to compare two architectures, not to predict a commercial outcome.
8. **An approval signed here is not an electronic signature under the eIDAS regulation.** It proves that a file has not changed since a key approved it. Nothing here is legal advice.
9. **Automated tests run on Chromium** (desktop and emulated mobile); Safari and Firefox are not covered by CI.

## Privacy

The copilot and the demo compute everything in the page and send nothing. The copilot keeps ongoing negotiations in the browser's local storage. Moving to DÉBRIEF, or arriving from PARETO, leaves the mandate there for the time it takes to open the other page, which erases it at once. The server listens on the local machine only by default and writes its logs to the folder you choose. Those logs, the mandates and saved negotiations contain the reserve. Security and vulnerability reports: [SECURITY.md](SECURITY.md).

## Development

No runtime dependency; esbuild, TypeScript and Playwright are used for the build and tests.

```bash
npm ci
npm run dev            # http://localhost:5173, also offers your installed Ollama models
npm run build          # → the three pages and dist/mandat-serveur.mjs, standalone
npm run verify         # no external resource, size budget, no personal data
npm test               # types, kernel, agents, service, benchmark, desktop and mobile journeys, accessibility
npm run test:mutants   # 40 injected faults, one by one
npm run tournoi        # seven opponent profiles, no model
npm run banc -- --modele qwen3.5:9b --rapide   # A versus B with a local model; --aide for the rest
```

## Licence

© 2026 Florian Iglesias — All rights reserved ([LICENSE](LICENSE)). The Geist font remains under the SIL Open Font License 1.1 ([docs/licences/](docs/licences/)).
