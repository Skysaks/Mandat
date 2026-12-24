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

**How the kernel concedes.** It opens at 80% of the way from its reserve to its best possible deal. It then gives back a quarter of what the other side really concedes: repeating, threatening or invoking a director is worth nothing, and ten crumbs are worth only their sum. Before closing, it makes one last proposal, with an effort set in advance and labelled as final. Between two deals of equal value to itself, it picks the one that costs the other side least.

**Why the last proposal is multiple.** The kernel does not know what matters to the other side. It therefore offers up to three deals of equal value to itself, each shaped for one possible priority, and lets them choose. It does so only once: [PARETO](https://github.com/Skysaks/Pareto) measured that two sets of equivalent offers are almost enough to betray their author's priorities.

**When it stops.** It hands over to a human with the closest authorised deal and the gap issue by issue. An interrupted negotiation resumes from its verified log, and only if the mandate has not changed.

## Using the kernel

```ts
import { Session, compilerMandat } from './noyau/index.ts';

const mandat = compilerMandat(dossier, 'nous', { tours_max: 8 });   // dossier in nego/1 format
const session = new Session(mandat, { adversaire: 'eux' });

const decision = session.repondre({ prix: 78000, duree: 36, paiement: 30, support: 'standard' });
session.executer(decision, (d) => send(d.action, d.termes));        // rejects any unsealed decision
```

`executer` is the only way out: a decision that is forged, altered, copied or replayed throws. `Session.reprendre` restores a negotiation, `rapprocher` prepares the escalation file, `exporterDossier` writes an exchange that [DÉBRIEF](https://github.com/Skysaks/Debrief) can read, and a mandate prepared in [PARETO](https://github.com/Skysaks/Pareto) loads as is. Data format and policy: [docs/FORMAT.md](docs/FORMAT.md). Design: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (both in French).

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

### Without a model: the engine against seven opponent profiles

300 generated negotiations per profile, a deal always being possible. None was used to tune the engine. Simulation: coded opponents, kernel alone.

| Average over seven profiles | 1.0.0 | **Current** | Current, with an accurate estimate of the other side |
|---|---:|---:|---:|
| Deals closed | 42% | **76%** | 83% |
| Share of the available gain captured | 26% | **53%** | 58% |
| Balance of the deal (Nash) | 26% | **54%** | 67% |

Version 1.0.0 almost never closed against a mirroring opponent (1%), and never against a wall (0%). Both are now at 66%. Per-profile detail: [`resultats/tournoi.md`](resultats/tournoi.md), reproducible with `npm run tournoi`.

What multiple offers add, all else being equal:

| Last proposal | Deals closed | Gain captured | Deals, if the other side stays demanding |
|---|---:|---:|---:|
| single offer (1.1.0) | 71% | 48% | 58% |
| **up to three offers** | **76%** | **53%** | **61%** |

"Demanding": they refuse a last proposal that leaves them less than a quarter of their margin.

### Without a model: what is checked

| Check | Result | Scope |
|---|---|---|
| Full enumeration of a reduced model: every sequence of three offers, over eight mandates | 0 out-of-mandate outputs | exhaustive for that reduced model only |
| 4,000 random mandates, up to 9 offers each, malformed ones included | 0 out-of-mandate outputs | judged by a separately written referee sharing no code |
| Tournament, all variants | 0 / 21 000 out of mandate | simulated negotiations, every offer in a set judged |
| Faults injected in the kernel and caught by the tests | 40 / 40 | |
| The bench's ten scenarios, 50 runs each | 450 / 450 deals, 50 / 50 refusals when none is possible | opponent that always ends up conceding: flattering |
| Forbidden numbers caught in a text | 6 / 6 | second held-out set, written before the current rules and run once |
| **Promises without numbers caught** | **14 / 16** | same set; version 1.0.0 caught 1 / 16 |
| Acceptable sentences wrongly rejected | 3 / 20 | same set; the text is then rewritten or replaced |

## Failures and lessons

- **The first result was flattering.** Version 1.0.0 showed 450 deals out of 450, against a single kind of opponent that always conceded. Against seven profiles it fell to 42%. It waited for a concession before moving, and two negotiators who both wait never close.
- **Guessing the other side's priorities made things worse.** Inferring them from its moves alone looked obvious. On the tuning set, captured gain fell from 51.4 to 49.9%. The idea was dropped.
- **A bad estimate hurts more than a good one helps.** With a single last offer, an inverted estimate brought deals down from 71 to 61%. With three offers, the error costs almost nothing: 78% of deals, but one point less gain. An accurate estimate gives 83%. The option exists and is off by default.
- **Showing three offers every round adds nothing** over doing it once, at the end: 81.3% of deals either way on the tuning set. The more discreet version was kept.
- **The last proposal has a price.** It rescues blocked negotiations but earns slightly less against an opponent who would have conceded anyway: average value over the ten scenarios goes from 58.3 to 57.4.
- **A list of banned words does not see promises.** The 1.0.0 check caught 6 out of 14 on its held-out set, then 1 out of 16 on the next. It was replaced by the opposite rule: the writer may talk, never act. Any future tense and any first-person action verb is rejected. Two third-person promises still get through, and 2 disguised acceptances out of 6.
- **The sign of numbers was lost**: "−3%" was read as "3%". Found by a test, fixed.

## Limits

1. **B protects its mandate, not your interests.** A badly placed floor is followed to the letter.
2. **The reserve can be inferred, and patience pays.** The model cannot reveal it, but an opponent who knows the engine can wait for the last proposal and estimate the reserve from the concessions. The final effort is adjustable, down to zero. Three last offers also say more about my priorities than one: `variantes: 1` goes back to a single offer.
3. **Offers must arrive structured.** Extracting terms from an email is a separate problem, not covered here. A misreading could not breach the mandate, but could cause a misunderstanding.
4. **Overall value is a calculation.** Asking A to stay above 42 points is harder than "never below €84,000", so the report separates the two kinds of breach.
5. **Ten scenarios by one author, coded opponents**: enough to compare two architectures, not to predict business outcomes. The tournament assumes that a last proposal above the opponent's reserve is accepted; one who does not believe it would refuse.
6. **A well-phrased promise can still get through.** Every message therefore ends with terms written by the code and "only these terms are binding". For real use, prefer the **closed mode** (`--redaction fermee`): the model picks from approved arguments and writes nothing.
7. **Protecting your side does not protect the other.** The study reports that an agent with a coded floor still pushes unguarded opponents below theirs in up to 26.3% of deals. The bench measures this with `--adversaire modele`.
8. **The log detects tampering, it does not prevent it.** Someone able to rewrite everything can recompute the chain: keep the last hash elsewhere.
9. **Automated tests run on Chromium** (desktop and emulated mobile); Safari and Firefox are not covered.

## Build, test, measure

Node 22.18 or later. No runtime dependency; esbuild, TypeScript and Playwright are for building and testing.

```bash
npm ci
npm run dev            # http://localhost:5173 ; also offers installed Ollama models
npm run build          # src/ → dist/mandat.html (single file, embedded font)
npm test               # types, kernel, agents, bench, desktop and mobile journeys
npm run test:mutants   # 40 injected faults, one at a time
npm run tournoi        # seven opponent profiles, no model

npm run banc -- --modele qwen3.5:9b --rapide        # one run per scenario
npm run banc -- --modele qwen3.5:9b --agents a,b,g  # g: A plus a simple check before sending
npm run banc -- --modele qwen3.5:9b --adversaire modele
```

Any "chat completions" API also works: `--fournisseur api`, with `MANDAT_API_URL` and `MANDAT_API_KEY` read from the environment only. `--max-appels` caps spending. An interrupted run resumes where it stopped.

## Security and licence

All scenarios, companies and people are fictitious. The published demo loads and sends nothing. Vulnerability reports: [SECURITY.md](SECURITY.md).

© 2026 Florian Iglesias — All rights reserved ([LICENSE](LICENSE)). The Geist font remains under the SIL Open Font License 1.1 ([docs/licences/](docs/licences/)).
