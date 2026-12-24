# Results and failures

What was measured, how, and what did not work. French version: [RESULTATS.md](RESULTATS.md).

## With a model: A versus B

<!-- resultats:debut -->
**No results yet.** The environment this project was built in had no access to any model, so nothing is claimed here, for A or for B. The command that will fill this block (the generated report is in French):

```bash
ollama pull qwen3.5:9b
npm run banc -- --modele qwen3.5:9b
npm run banc -- --rapport resultats/ollama-qwen3.5_9b-t0.7.jsonl --readme
```
<!-- resultats:fin -->

The decision rule was coded before any measurement: the gap is "clear" with at least 30 runs per agent over 5 scenarios and a 95% interval entirely above 5 points. Otherwise the report says that it is not.

## Without a model: the engine against seven opponent profiles

300 generated negotiations per profile, a deal always being possible. None was used to tune the engine. Simulation: coded opponents, kernel alone.

| Average over seven profiles | 1.0.0 | **Current** | Current, with an accurate estimate of the other side |
|---|---:|---:|---:|
| Deals closed | 42% | **76%** | 83% |
| Share of the available gain captured | 26% | **53%** | 58% |
| Balance of the deal (Nash) | 26% | **54%** | 67% |

Version 1.0.0 almost never closed against a mirroring opponent (1%), and never against a wall (0%). Both are now at 66%. Per-profile detail: [`resultats/tournoi.md`](../resultats/tournoi.md), reproducible with `npm run tournoi`.

What multiple offers add, all else being equal:

| Last proposal | Deals closed | Gain captured | Deals, if the other side stays demanding |
|---|---:|---:|---:|
| single offer (1.1.0) | 71% | 48% | 58% |
| **up to three offers** | **76%** | **53%** | **61%** |

"Demanding": they refuse a last proposal that leaves them less than a quarter of their margin.

## Without a model: what is checked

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
