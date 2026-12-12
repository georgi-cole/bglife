# Content expansion: editorial review

This log records agent authoring and an independent agent editorial/context review. It does not claim human editorial approval or player feedback. Source changes remain reviewable in the implementation pull request; publication uses the normal content workflow after integration.

## CE02: first expansion batch

The batch contains 120 scenario templates in 115 semantic families across six source packs. Each pack was staged with `scripts/content-import.mjs`, checked independently in both languages, then promoted to the active source catalogue after its reviewed hash was verified. Related situations share a semantic family; named variations and NPC substitutions do not count as additional authored templates.

| Source | Events | Review scope |
|---|---:|---|
| `university-life.json` | 20 | Active university enrollment, study and campus situations; no unsupported degree or grade awards |
| `career-transitions.json` | 20 | Employment/job-search context; no invented promotions, qualifications or job offers |
| `digital-life.json` | 20 | Age-appropriate everyday digital situations and bounded outcomes |
| `home-neighbours.json` | 20 | Plausible domestic/local situations without assuming ownership or apartment living |
| `family-moments.json` | 20 | Existing family/partner identities, suitable actor ages and physical or remote contact |
| `later-life-learning.json` | 20 | Later-life agency, curiosity and variety; retirement asserted only when the condition requires it |

At CE02, the complete catalogue contained 273 templates in 268 families, spread across 19 packs and 16 topics. Compiler validation found no exact duplicate body or structural errors and no warnings in its 132 bounded lexical comparisons. All 273 events were indexed. Active packs occupied 330,183 bytes plus a 5,708-byte manifest; this excluded repository history, retained obsolete packs and reports. The largest estimated resolved snapshot was 3,830 characters. Per-source reviewed hashes and checklists are retained in `docs/content-reviews/`.

| Shared family | Related templates |
|---|---|
| `career-work-jargon` | `career-newcomer-language`, `career-title-inflation` |
| `digital-arrangement-details` | `digital-long-voice-note`, `digital-image-only-invite` |
| `partner-speaking-for-two` | `family-partner-introduction-turn`, `family-partner-plan-status` |
| `uni-unasked-question` | `uni-unasked-question`, `learning-question-after-talk` |
| `uni-reading-detour` | `uni-reading-detour`, `learning-footnote-detour` |

The final two overlaps cross topic boundaries and were found by independent reading, not the topic-scoped lexical checker. They illustrate why lexical warnings cannot certify semantic uniqueness. Structural checks establish schema compatibility, not how funny or moving a scene will be for every player. Gameplay exposure is measured separately in the validation report.

## Starter corrections included with CE02

Fifteen existing scenarios received version increments while retaining event and family IDs. Old saved snapshots remain unchanged.

- `reply-all-lunch`, `fridge-label`, `printer-instructions`, `meeting-about-meetings`, `training-password`: explicit lunch-chat, lunchbox, copy-shop, open discussion and optional-workshop settings remove assumptions that every job has office infrastructure.
- `partner-thermostat`, `partner-wrong-shopping`, `partner-quiet-evening`, `partner-small-thanks`: visits, a shared picnic, a physical evening and an agreed outing replace implied cohabitation. Wording stays neutral for player and partner genders.
- `friend-old-joke`: an explicit phone conversation remains coherent across cities.
- `parent-kept-drawing`, `old-object-value`: physical handling of an object requires a parent in the current city.
- `shared-storage`: the sibling must be at least eighteen for the adult storage arrangement.
- `friend-boundary-loan`: corrected Bulgarian consonant agreement in the outcome.
- `citizen-map`: all nine problem/remark combinations avoid a gendered pronoun that could disagree with the chosen noun.

The current game locates a current partner in the player's city. Partner `sameCity` metadata therefore expresses the physical requirement but does not independently model a long-distance partnership. The explicit scene wording resolves the cohabitation issue. Parent and sibling location checks use their existing locations.

Review includes all body variants, fragment combinations, choice labels and outcomes; contextual eligibility; actor identity/age/location; free alternatives to paid choices; modest supported effects; and family reuse for related scenarios. No effect claims a mechanic that the interpreter cannot apply.

## CE03: linked professional, regional and family stories

This batch adds 36 authored nodes in nine semantic families: nine openings and 27 followups, each requiring the exact preceding choice. Every story has four nodes in one shared family and one stable source shard. All 72 choices are free. The nodes and their choices were independently read in Bulgarian and English, including every continuation and closing branch. Final source hashes were verified before promotion; the per-source review records below retain the reviewed SHA-256 values and checklists. This is agent editorial/context review, not human editorial approval.

| Source | Nodes / families / followups / choices | Final hash and review record |
|---|---|---|
| `professional-stories.json` | 12 / 3 / 9 / 24 | [Professional stories review](content-reviews/professional-stories.md) |
| `regional-stories.json` | 12 / 3 / 9 / 24 | [Regional stories review](content-reviews/regional-stories.md) |
| `family-stories.json` | 12 / 3 / 9 / 24 | [Family stories review](content-reviews/family-stories.md) |

### Professional plots and current-job context

The professional stories require current employment in the actual workplace classifications: `qa` or `software`, `health`, and `logistics`. Each continuation rechecks that context. These conditions do not award jobs, promotions, qualifications or clinical authority. The health story concerns administrative communication, so it remains coherent for the existing secondary-qualified clinic and animal-care administrative roles as well as other health-track jobs. Logistics scenes do not assume that every logistics worker drives a vehicle or works in a warehouse.

The review identified an initially repeated personal-template plot across the three professions. The logistics story was rewritten, and all 12 professional nodes were read again before the final hash was accepted. The resulting plots are:

- **Software/QA:** develop observations about an inconsistent result, distinguish assumptions from evidence, recognise untested areas, then explain the distinction through a small example.
- **Health administration:** clarify the difference between a request and a confirmed appointment, explain the next step, adapt the form of an explanation, then recognise the limits of one's own answer.
- **Logistics:** connect people who are waiting for each other, clarify the responsibility hidden inside a growing favour, ask for specific help, then recognise another person's overlooked coordination work.

Professional continuations remember the player's earlier actions while explicitly using the current workplace. They do not silently carry unnamed colleagues or an old employer into a later job. Review also resolved an inconsistent logistics callback in the earlier draft, a health callback that assumed an unstated number of sentences, and Bulgarian wording that could confuse a personal reminder with an identity card. The final rewrite removed unnecessary data-handling caveats from scene text while retaining ordinary, supported outcomes.

### Regional and family continuity

The regional openings take place in Burgas, Ruse and Tryavna with an existing adult friend in the same city. Their projects remain distinct: a three-stop audio walk, a cardboard river game, and a six-ray decorative pattern. Later nodes use phone calls, video or messages about the original recordings, game or pattern. Relocation therefore does not silently move either person back to the opening city or change where the shared memory began. Each of the nine regional continuations requires the same actor and the specific earlier choice, within a two-to-eight-year window.

The family stories follow reciprocal learning with a parent, repairing a habit of unsolicited feedback with an adult sibling, and a child's growing control over a paper-dragon performance. All scenes make remote contact explicit and avoid assuming cohabitation. Each continuation requires the original actor, the preceding choice and a still-eligible living relationship. Parent and sibling intervals are two to eight years. The child's intervals are two to six years, with actor age bands of 6–10, 8–16, 10–22 and 12–28 across the four nodes. These bands preserve the original child's ageing through the actual elapsed windows; they do not substitute a different child at a later stage.

The family review corrected two places where the medium of a conversation or performance needed to be explicit, a Bulgarian tense inconsistency, and phrasing that needed to remain neutral across parent/player gender combinations. Story details such as photographs, recordings and the dragon's earlier plot are established by the required prior choice. Outcomes use supported, modest stat and bond changes; they do not promise unimplemented persistent benefits.

### Source validation and exposure audit

After CE03 source integration, the catalogue contains 309 authored nodes in 277 families, across 18 topics and 22 packs. Active pack data occupies 416,362 bytes plus a 6,599-byte manifest, excluding repository history, retained obsolete packs and reports. The largest estimated resolved snapshot is 4,065 characters. The bounded lexical review indexes all 309 nodes and reports no warnings across 164 comparisons. These lexical results supplement the independent reading; they do not certify semantic uniqueness or player reception.

The completed CE03 gameplay audit across eight cohorts of 250 lives selected all 309 catalogue templates, all 36 new nodes and the terminal node of each of the nine new arcs. All 72 catalogue-cleared save replays passed, with no age, condition, actor, continuation, repeat, stall or turn-budget violations. Exact terminal-node counts and reproducible audit details are recorded in the validation report; agent review remains distinct from player feedback.
