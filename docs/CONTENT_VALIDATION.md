# Remote-content validation — 11 December 2026

## Current source and published state

The reviewed source candidate is `2026-12-11.3`: **309 BG/EN templates in 277 families**, including the CE02 expansion and nine new four-part CE03 stories. The completed CE03 audit selected all 309 templates across 2,000 real-action lives; its detailed measurements appear below. The publicly published `content-live` catalogue is still the initial `2026-12-11.1` until the implementation change is integrated and the content workflow publishes the new source. A compatible app release is also required; a source commit or JSON publication does not update a store installation.

## Initial measured catalogue

The first catalogue, `2026-12-11.1`, contains 153 original BG/EN event templates in 13 source/topic files. It contains 159 body variants, 24 fragment alternatives, 126 choices and six follow-up nodes forming three three-part stories. There are 588 bilingual text units and 191 theoretical rendered bodies. Those counts do not represent a million original events.

The source JSON occupies **198,894 bytes**. The 13 published pack payloads occupy **150,340 bytes** in total; the manifest is **3,934 bytes**. The largest pack is **13,234 bytes**. The largest conservative resolved-event estimate is **2,960 JSON characters**, below the saved-event cap.

Only manifest-referenced packs are published from a development build. Previously published immutable files remain available on the delivery branch. Content files are excluded from the web and native application bundles.

## Published endpoint verification

The first catalogue is published on the `content-live` branch at commit `7903a95fe2e6084a2acee5c6bd9552ea441cb385`. An independent anonymous HTTPS read of the actual default manifest returned HTTP 200 and `Access-Control-Allow-Origin: *`. All 13 manifest-referenced packs were then fetched from GitHub Raw; their UTF-8 byte lengths, SHA-256 digests, pack IDs and event counts matched the validated build exactly (150,340 bytes total).

The source implementation is submitted separately for review. Publishing these JSON files does not by itself update an existing TestFlight or Play Store installation; the new interpreter must be released once before those installed clients can use the remote source.

## Initial delivery checks

| Check | Result |
|---|---|
| Complete Node game/regression suite | 353 passed; 0 failed |
| Browser mobile Chromium suite | 27 passed locally and in GitHub CI; 0 failed, including three new remote-content scenarios |
| Browser mobile WebKit suite | 27 passed in GitHub CI; 0 failed, including the same three remote-content scenarios |
| Web TypeScript | Passed |
| Native TypeScript | Passed |
| Expo native dependency compatibility | Passed locally after aligning the four dependencies requested by Expo's check |
| Production browser and standalone HTML builds | Passed |
| Expo iOS and Android production bundle export | Passed for both platforms |
| Shared-schema catalogue validation and deterministic compilation | Passed |
| Factory/import/duplicate/story-graph regression tests | 10 passed, included in the complete suite |
| Synthetic million-record descriptor capacity | 4,000 × 250 descriptors; selection stays within 8 packs / 4 MiB |

The local Chromium run used a scratch-only browser executable because the standard Playwright browser download was unavailable in the execution environment. Repository browser dependencies and the normal Chromium/WebKit CI configuration were unchanged. The complete [GitHub browser job](https://github.com/georgi-cole/bglife/actions/runs/48814853171/job/150087674584) passed all 54 cases in 2.5 minutes at source commit `2550f9e691b792dcff11d10a1acf90452f786076`. Native bundle export is not a signed TestFlight/Play Store submission or an installed-device smoke test.

The first native CI run exposed a dependency compatibility mismatch. Expo, Expo File System, React Native and React Native Screens were updated to the versions required by Expo's official compatibility metadata. `expo install --check`, native TypeScript and both production platform exports then passed locally; the native CI gates were left intact.

## Baseline simulation

The diagnostic exercised 250 fixed-seed lives across the playable cities, alternating character presentations, using actual remote-pack selection and saved arc pins. It took affordable city/content choices and advanced years; it did not deliberately pursue jobs, romance, pregnancy or premium paths.

| Measure | Result |
|---|---:|
| Years advanced | 17,652 |
| Remote event selections | 9,011 |
| Distinct templates observed | 125 / 153 |
| Follow-up selections | 101 |
| Mean remote events per life | 36.04 |
| Event/family repetitions beyond configured per-life limits | 0 |
| Age violations | 0 |
| Unexplained stalls | 0 |
| Sampled saves replayed without any installed catalogue | 9 |
| Replay failures | 0 |
| Largest sampled encoded life | 66,945 bytes |

The 28 unobserved templates remain listed in the generated report for targeted play policies. This coverage figure does not prove they are unreachable; the baseline does not enter several of their required states. The zero-repeat result covers the remote extension's configured limits, not every existing sentence in the game and not a guarantee of no similarity between separate lives.

Reproduce the reports with `npm run content:simulate`. Detailed JSON appears in `content-reports/simulation.json` and `content-reports/build.json`; publication CI retains both as artifacts.

## Tested failure and continuity properties

Focused tests cover malformed schemas, unknown effects, duplicated event IDs, incorrect hashes/sizes, oversized responses, incompatible engines, path traversal, corrupt cache, storage failures, offline first launch, cold cached launch, concurrent refreshes, request backoff and remote withdrawals.

Event tests cover exact old-save replay, unresolved choices after cache removal, consistent BG/EN fragments, existing NPC identity/age/location/death, per-life family limits, local-session novelty, choice-dependent continuations and active-arc retention across a five-year shard rotation. Catalogue edits do not rewrite previously resolved event snapshots.

## CE01 — targeted gameplay coverage

The next audit uses five cohorts of 250 ordinary newborn profiles with matched seeds, cities and presentations: the original birthday-only baseline, employment and retirement, university, romance and marriage, and parenthood. Every transition uses a recorded public game command. No money, stats, qualifications, partner, child or selected event is injected. The reports distinguish contextual eligibility, eligibility in downloaded packs, and actual selected events.

| Measure | Observed result |
|---|---:|
| Completed lives | 1,250 / 1,250 |
| Years advanced | 97,629 |
| Selected remote events | 66,001 |
| Distinct starter templates selected | 153 / 153 |
| Previously unobserved templates now selected | 28 / 28 |
| Story continuations | 916 |
| Exact offline save replays | 45 / 45 |
| Largest sampled encoded save | 118,221 bytes |
| Age, context, actor, continuation, repeat and cooldown violations | 0 |
| Unknown/unloaded selections, stalls or exhausted turn budgets | 0 |

| Cohort (250 lives each) | Templates selected | Actual gameplay milestones |
|---|---:|---|
| Birthday baseline | 131 / 153 | No deliberate employment, study or relationship actions |
| Employment | 144 / 153 | 248 employed; 214 retired |
| University | 144 / 153 | 248 enrolled; 247 graduated |
| Romance | 153 / 153 | 248 partnered and married |
| Parenthood | 153 / 153 | 247 became parents; 247 had a living child reach age eight |

The audit exposed and fixed a real tone-selection error: ordinary `health-contributions-*` path ledger entries were being classified as clinical events, suppressing humour year after year. The corrected classifier checks actual event kinds and the health/loss/caregiver event IDs. Genuine clinical notes and bereavement retain their recent-history pause. The refreshed unchanged baseline therefore reaches six additional templates; the notebook continuation also appears without changing that baseline's choice rule. No claim is made that the former parity rule made the continuation impossible.

The original starter catalogue has no university-exclusive template; the university cohort proves actual enrollment and graduation. Natural early death, refusals and family changes remain possible, so milestone counts retain their full 250-life denominators.

The full audit took 247.44 seconds before a safe optimization that avoids repeatedly validating and cloning an unchanged ordered set of downloaded packs. A complete four-life-per-cohort report was identical before and after that optimization; cache identity resets on catalogue clearing and between policies. The 300-turn cap counts pregnancy subturns separately from birthdays and fails explicitly if a life remains unfinished.

After the CE01 changes, all **359 Node tests** and web TypeScript passed. Four focused simulator tests cover genuine action/replay behavior, input immutability with nonzero school-age actions, unfinished-turn rejection, and the requirement for actual selection to satisfy historical event coverage. Reproduce the full audit with `npm run content:simulate` or a smaller named cohort with `--lives` and `--policy` as documented in the authoring guide. These tests are separate from CI evidence for the previously published PR revision.

## CE02 — first expansion

Catalogue `2026-12-11.2` adds six reviewed packs with 120 templates in 115 semantic families. With the starter catalogue it contains **273 templates / 268 families / 16 topics / 19 packs**. All new BG/EN variants, fragments, choices and outcomes received an independent agent editorial/context review. Fifteen starter events were also corrected with stable IDs and incremented versions. See [CONTENT_EDITORIAL_REVIEW.md](CONTENT_EDITORIAL_REVIEW.md) and the per-source checksums in `content-reviews/`.

Measured source JSON is **427,675 bytes**, active immutable packs **330,183 bytes** and the manifest **5,708 bytes**. The largest pack is **33,447 bytes** and the largest conservative saved-event estimate **3,830 characters**. No exact duplicate body or structural errors were found; the bounded lexical checker reported no warnings across 132 comparisons with all 273 events indexed. Independent reading found five related pairs, which now share families, including two overlaps between university and later-life topics.

The expanded five-cohort audit completed **1,250/1,250 lives** and **97,629 years**, recording **67,911 actual selections** and **446 continuations**. It selected **273/273 template IDs**, all 120 new records and all original 28 tracked IDs. All age, context, actor, continuation, repeat, cooldown, unloaded-selection, stall, turn-budget and replay error counters were zero. There were **45 exact offline replay checks**; the largest sampled encoded save was **135,107 bytes**.

| New pack | Templates actually selected | Selections |
|---|---:|---:|
| University life | 20 / 20 | 182 |
| Career transitions | 20 / 20 | 3,218 |
| Digital life | 20 / 20 | 6,010 |
| Home and neighbours | 20 / 20 | 6,838 |
| Family moments | 20 / 20 | 2,938 |
| Later-life learning | 20 / 20 | 4,853 |

All university-only scenes appeared in the university cohort and none in the other cohorts. The family pack reached 20/20 in both relationship-oriented cohorts; the baseline, employment and university cohorts reached the nine family scenes appropriate to their contexts. University enrollment and graduation remained actual game milestones, with 248 enrolled and 247 graduated out of 250 lives.

The full expanded audit took **160.110 seconds** with the ordered-pack cache. Factory and small-cohort simulator regressions also passed **14/14** after promotion. These results establish template reachability through the documented strategies, not exhaustive coverage of every choice outcome, fragment combination, gender, city or seed. Sources are proposed in the implementation PR; publishing and the first compatible app release are separate steps.

## CE03 — deeper stories and actual professional routes

Catalogue `2026-12-11.3` adds **36 nodes in nine four-part stories**, with nine shared semantic families, 27 exact-choice followups and 72 free choices. Regional stories begin in Burgas, Ruse or Tryavna and retain the same friend and original project through explicitly remote later contact. Family stories retain a real parent, sibling or child, with elapsed time and child age limits checked again at every step. Professional stories require the current job's existing classification: QA/software, health administration or logistics. The logistics plot was rewritten after root review found that its original notebook progression resembled the other professional arcs too closely.

Interpreter version 2 adds these occupation conditions while retaining version 1 content and historical snapshot compatibility. Eligible continuations approaching their deadline take priority over generic scenes, using the earliest of their prior-event window, player age ceiling and bound actor's age ceiling. Hard eligibility, withdrawal, sensitive-year and mandatory-decision checks remain in force.

| Catalogue measure | Result |
|---|---:|
| Templates / semantic families / topics | 309 / 277 / 18 |
| Active source packs | 22 |
| Source JSON bytes | 535,781 |
| Active pack bytes | 416,362 |
| Manifest bytes | 6,599 |
| Largest pack bytes | 33,447 |
| Largest conservative resolved-event estimate | 4,065 characters |
| Body variants / fragment alternatives / choices | 322 / 44 / 344 |
| Followup nodes / bilingual text units | 33 / 1,363 |
| Theoretical rendered bodies | 367 |
| Exact duplicate or schema/graph errors | 0 |
| Bounded lexical warnings | 0; 164 comparisons, all 309 events indexed |

The audit now uses eight cohorts, with 250 matched births each. The new software, healthcare and logistics policies earn required qualifications, apply and interview, accept actual jobs, and make paid recorded moves when needed. Their reports identify the real job, work track and qualifications; generic employment does not count as a specialist milestone. The health cohort deliberately uses secondary-qualified administrative roles, not a fictional clinical qualification.

| Gameplay audit | Result |
|---|---:|
| Completed lives | 2,000 / 2,000 |
| Years advanced | 158,182 |
| Remote selections | 110,319 |
| Distinct templates selected | 309 / 309 |
| New CE03 nodes selected | 36 / 36 |
| New four-part story finales selected | 9 / 9 |
| All-catalogue continuation selections | 1,960 |
| Exact catalogue-cleared replay checks | 72 / 72 |
| Largest sampled encoded save | 136,887 bytes |
| Age, context, actor, continuation, repeat and cooldown violations | 0 |
| Unknown/unloaded selections, stalls and exhausted turn budgets | 0 |
| Elapsed time in this environment | 257.966 seconds |

The specialist milestones were reached by **248/250** lives in each respective professional cohort. The full denominators include natural early deaths; no state was repaired to improve coverage. The software cohort produced 248 actual tech graduates, and both QA and software job categories were observed. Parenthood reached 247 parents with a living child at least eight years old; the ordinary university cohort retained 248 enrollments and 247 graduations.

Every new terminal node appeared in actual annual selections. Its exact-choice predecessor requirements establish that the earlier steps occurred in the same saved life; merely observing four IDs across unrelated lives is not counted as completing an arc. These are deterministic reachability witnesses, not population completion probabilities or an exhaustive audit of every branch and seed.

| New arc | Observed openings | Full-chain terminal selections |
|---|---:|---:|
| Software evidence | 46 | 10 |
| Health administration communication | 49 | 12 |
| Logistics shared responsibility | 72 | 19 |
| Reciprocal repair with a parent | 355 | 61 |
| Sibling feedback | 311 | 139 |
| Child's paper dragon | 10 | 1 |
| Burgas audio walk | 12 | 2 |
| Ruse river game | 8 | 2 |
| Tryavna decorative pattern | 5 | 1 |

There were **247 complete new arcs** in these cohorts. The paper-dragon and Tryavna finales have one concrete witness each, so their reachability is established without claiming broad statistical robustness. Conditions, player choices, the chance of loading the relevant pack, mandatory decisions and natural NPC/player changes all influence whether an opening finishes. Professional, family and regional sources produced 374, 1,601 and 58 selections respectively; each source reached all 12 of its nodes.

All **367 Node tests**, web and native TypeScript, and the production browser/standalone build passed after the runtime changes. The **14 factory and simulation regressions** were repeated against the final promoted 309-event source and passed. Eight new runtime regressions cover real-job classification, legacy/maternity/pension distinctions, contradictory authoring conditions, pending decisions and offline replay, final-year priority, actor ageing, deterministic competing deadlines and all hard exclusion gates. Previous remote CI results apply to the earlier published source revision; the new commit must pass its own CI checks.

## CE04 — measured capacity and transport findings

The baseline matrix generated, compiled, wrote and independently verified **10,000, 50,000 and 1,000,000 synthetic records**, then exercised the actual client against a local streaming HTTP server. All three runs completed with exit code zero; every generated pack passed schema, count, byte and SHA-256 checks; all temporary fixture directories were confirmed removed. The baseline's complete source fingerprint and measured report are retained in [2026-12-11-baseline.json](content-benchmarks/2026-12-11-baseline.json). The full measurements and their scope are explained in [CONTENT_CAPACITY.md](CONTENT_CAPACITY.md).

The million-record fixture compiled in **76.875 seconds**, with another **15.057 seconds** for generation and **23.998 seconds** for independent output verification. Its full compiler-process peak RSS was **1,436,073,984 bytes**. The resulting 4,000 packs contain **1,543,199,000 bytes** plus a **1,173,032-byte** manifest. These uncompressed UTF-8 data sizes exclude repository history and the compiler report; generation, compilation and verification memory is not phone memory.

The baseline client activated at most **8 packs / 2,000 events**, retained raw cached data below **16 MiB**, observed cache eviction and restored the last selection through a fresh offline client. That limit does not cover the manifest, serialized store or JavaScript process memory. The same-context warm refresh still took **853.096 ms** at one million records, exposing redundant activation and persistence work. Its optimization and follow-up measurement are documented separately from these baseline values.

A concrete cache-continuity defect was also fixed: byte-only eviction could retain 2,001 small packs, which the cache reader then rejected on restart. The reader and writer now share the **2,000-pack** limit. A regression starts with 1,999 valid cached shards, downloads two more, checks active protection and oldest-inactive eviction, then restores the retained selection offline.

The baseline revision passed **376 Node tests**, both web/native TypeScript checks and the production browser build. Five new compiler-benchmark regressions cover input/resource bounds, partial-shard resource estimates, actual 501-record output and corruption, isolated reproducibility/cleanup, and timeout cleanup. Three delivery-benchmark tests cover real streams and offline reconstruction, actual eviction with a larger fixture, and same-length hash tampering. The complete million-record matrix is an explicit manual measurement; routine pull requests run the small regressions, not a million-record generation job.


### CE04 follow-up: verified warm-cache reuse

The complete matrix was repeated after the client optimization. All three compiler/delivery runs passed, source/manifest/pack digests and byte sizes match the baseline, all 171 measured source files match the optimized fingerprint, and temporary fixtures were removed. The retained [optimized report](content-benchmarks/2026-12-11-optimized.json) records warm durations of **0.137 / 0.761 / 14.760 ms** for **10,000 / 50,000 / 1,000,000 records**, compared with **994.648 / 978.858 / 853.096 ms** before the change. Each warm refresh now performs zero network requests, zero store writes and zero runtime activations. This is one matched measurement per size, not a mobile latency guarantee.

Reuse requires the same initialized client, unchanged ordered descriptors and controls, successful earlier persistence, ready status and an unexpired interval. Cold restore, forced/due refresh, changed content/context and failure recovery keep their original validation. All **28 client tests and three delivery tests** passed after the change, as did web/native TypeScript checks and the production browser build. The baseline's 376-test result above remains explicitly tied to its earlier revision.

The million-record repeat compiled in **82.671 seconds**, with **1,415,241,728 bytes** of full compiler-worker peak RSS. The compiler itself did not change. The measured fresh-client offline restore remained **1,540.718 ms**, and whole delivery-worker RSS includes the HTTP harness and other allocations. See the capacity report for all before/after values and the unmeasured device, CI and hosting conditions.
