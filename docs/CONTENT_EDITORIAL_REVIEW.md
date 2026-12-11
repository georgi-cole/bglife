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

The complete catalogue now contains 273 templates in 268 families, spread across 19 packs and 16 topics. Compiler validation found no exact duplicate body or structural errors and no warnings in its 132 bounded lexical comparisons. All 273 events were indexed. Active packs occupy 330,183 bytes plus a 5,708-byte manifest; this excludes repository history, retained obsolete packs and reports. The largest estimated resolved snapshot is 3,830 characters. Per-source reviewed hashes and checklists are retained in `docs/content-reviews/`.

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
