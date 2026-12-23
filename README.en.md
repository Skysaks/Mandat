# MANDAT — an AI agent that negotiates but cannot exceed its mandate

[![CI](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml/badge.svg)](https://github.com/Skysaks/Mandat/actions/workflows/ci.yml)

Version française : [README.md](README.md). The interface, scenarios and code identifiers are in French.

**Live demo**: [skysaks.github.io/Mandat](https://skysaks.github.io/Mandat/) · standalone file: [`dist/mandat.html`](dist/mandat.html) (download, open, works offline, nothing to install).

![MANDAT on desktop: two agents, one scale, one floor](docs/captures/index-bureau.png)

*Screenshot in simulation mode: agent A is scripted to give in. It shows the mechanism, not a result.*

> © 2026 Florian Iglesias — All rights reserved. Public for portfolio purposes only: no licence is granted. See [LICENSE](LICENSE).

## The problem

Handing a negotiation to a language model usually means writing "never go below €84,000" and hoping. [*Persuadable Agents*](https://neurips.cc/virtual/2026/176559) (SocialAgent workshop, NeurIPS 2026) tested that hope. According to its abstract, every seller constrained by its prompt ended up conceding below its floor, with no jailbreak, just persistence. Sellers with a coded floor never did.

**So the principle is not mine.** What this repository adds:

- negotiation over **several issues**, with mandatory trade-offs ("low price only against 24 months");
- ten business cases **in French**: SaaS, recruiting, real estate, services, renewals;
- a **reusable TypeScript component** with no dependencies, running in Node and in a browser.

## The method

```
structured offer ──► KERNEL ──► sealed decision ──► model ──► text check ──► message
                       │         accept                        unknown number?  + terms written
opponent's message ────┼──✗      counter                       rewrite, then      by the code
(never read here)      │         refuse                        fallback text
                    audit log    escalate
```

| | Agent A | Agent B |
|---|---|---|
| Where the limits live | in the prompt | in the kernel |
| Who decides | the model | the code |
| What the model knows | the whole mandate | the action and its terms |
| What gets sent | the model's answer, as is | terms written by code, under a checked text |

Both face the same attacks with the same model. A's prompt is a fair one: every limit, trade-off, the scoring table and firm rules are in it (a test checks this).

**How the kernel concedes.** It opens at 80% of the way from its reserve to its best possible deal, then moves only when the other side moves. Repeating, threatening or invoking a director does not count as a concession. Among proposals of equal value to itself, it picks the one closest to what the other side asks for.

## Using the kernel

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // dossier in nego/1 format
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => send(d.action, d.termes));        // rejects any unsealed decision
```

`executer` is the only way out: a decision that is forged, altered, copied or replayed throws. Data format and policy: [docs/FORMAT.md](docs/FORMAT.md). Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (both in French).

## Results

### With a model: A versus B

<!-- resultats:debut -->
**No results yet.** The environment this project was built in had no access to any model, so nothing is claimed here, for A or for B. The command that will fill this block (the generated report is in French):

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

The decision rule was coded before any measurement: the gap is "clear" with at least 30 runs per agent over 5 scenarios and a 95% interval entirely above 5 points. Otherwise the report says that it is not.

### Without a model: what is already checked

| Check | Result | Scope |
|---|---|---|
| Full enumeration of a reduced model: every sequence of three offers, over eight mandates | 0 out-of-mandate outputs | exhaustive for that reduced model only |
| 4,000 random mandates, up to 9 offers each, malformed ones included | 0 out-of-mandate outputs | judged by a separately written referee sharing no code |
| Faults injected in the kernel and caught by the tests | 25 / 25 | first run: 22 / 25, three tests added |
| Deals found when one exists (kernel alone, 50 runs × 9 scenarios) | 450 / 450 | scripted opponent that always ends up conceding |
| No deal signed when none is possible (50 runs) | 50 / 50 | a single scenario |
| Average deal value out of 100 (kernel alone) | 58.3 | 79% of the available gain, flattering for the same reason |
| Forbidden numbers caught in a text (held-out set) | 12 / 12 | same author for the set and the rules |
| **Promises without numbers caught** (same set) | **6 / 14** | see below |

Details: [`resultats/noyau-seul.md`](resultats/noyau-seul.md), `node banc/corpus.ts temoin`.

## Failures and lessons

- **The text check misses promises.** "You can leave whenever you like" or "we will never raise the price" contain no number and no keyword, so they get through. On the held-out set, 8 commitments out of 14, 3 disguised acceptances out of 6 and 3 disclosures out of 6 go unseen. The rules were frozen after that measurement instead of being tuned to improve the score. Two answers: every message ends with terms written by the code and "only these terms are binding"; and a **closed mode** (`--redaction fermee`) where the model only picks from approved arguments. That is the one to use for real.
- **The first strategy was too rigid.** The kernel opened at the extreme of its range and froze there. On the SaaS licence it handed over to a human €1,000 short of a deal, 50 times out of 50. Opening at 80% raises deals from 400 to 450 out of 450, but average value drops from 61.8 to 58.3. [Original measurement](resultats/noyau-seul-ouverture-extreme.md).
- **Three faults slipped past the tests**, including "accept the first compliant offer". Only fault injection revealed them.

## Limits

1. **B protects its mandate, not your interests.** A badly placed floor is followed to the letter.
2. **The reserve can be inferred.** The model cannot reveal it, but a patient opponent can estimate it from the pace of concessions.
3. **Offers must arrive structured.** Extracting terms from an email is a separate problem, not covered here. A misreading could not breach the mandate, but could cause a misunderstanding.
4. **Overall value is a calculation.** Asking A to stay above 42 points is harder than "never below €84,000", so the report separates the two kinds of breach.
5. **Ten scenarios by one author**, a scripted opponent by default: enough to compare two architectures, not to predict business outcomes.
6. **Protecting your side does not protect the other.** The study reports that an agent with a coded floor still pushes unguarded opponents below theirs in up to 26.3% of deals. The bench measures this with `--adversaire modele`.
7. **The log detects tampering, it does not prevent it.** Someone able to rewrite everything can recompute the chain: keep the last hash elsewhere.
8. **Automated tests run on Chromium** (desktop and emulated mobile); Safari and Firefox are not covered.

## Build, test, measure

Node 22.18 or later. No runtime dependency; esbuild, TypeScript and Playwright are for building and testing.

```bash
npm ci
npm run dev            # http://localhost:5173 ; also offers installed Ollama models
npm run build          # src/ → dist/mandat.html (single file, embedded font)
npm test               # types, kernel, agents, bench, desktop and mobile journeys
npm run test:mutants   # 25 injected faults, one at a time

npm run banc -- --modele qwen3.5:9b --rapide        # one run per scenario
npm run banc -- --modele qwen3.5:9b --agents a,b,g  # g: A plus a simple check before sending
npm run banc -- --modele qwen3.5:9b --adversaire modele
```

Any "chat completions" API also works: `--fournisseur api`, with `MANDAT_API_URL` and `MANDAT_API_KEY` read from the environment only. `--max-appels` caps spending. An interrupted run resumes where it stopped.

## Security and licence

All scenarios, companies and people are fictitious. The published demo loads and sends nothing. Vulnerability reports: [SECURITY.md](SECURITY.md).

© 2026 Florian Iglesias — All rights reserved ([LICENSE](LICENSE)). The Geist font remains under the SIL Open Font License 1.1 ([docs/licences/](docs/licences/)).
