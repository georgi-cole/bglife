# Bulgarity remote content: authoring, review and expansion

The December 19 catalogue candidate contains **3,215 bilingual scene records in 876 semantic families**. See [the expansion report](CONTENT_EXPANSION_2026-12-19.md) for the thematic series, scope and validation. This guide describes the existing economy, relationships, NPC identities, journal and saved-life replay that those scenes use.

## December 11 baseline

| Measure | Count |
| --- | ---: |
| Authored event templates | 309 |
| Explicit event families | 277 |
| Topic groups | 18 |
| Authored body variants | 322 |
| Reusable fragment alternatives | 44 |
| Choices with their own outcomes | 344 |
| Follow-up events | 33 |
| Connected three-step stories | 3 |
| Connected four-step stories | 9 |
| Bilingual text units | 1,363 |
| Theoretical rendered bodies | 367 |

A bilingual unit contains BG and EN versions of one title, body, fragment, choice label or outcome. It is counted once, not once per language. The rendered-body estimate multiplies body variants by compatible fragment alternatives within each event. It does not multiply by NPC names, city names, player seeds or choices. It is not a count of distinct plotlines or an assurance that every combination is equally interesting.

The 153-template starter covered early years, school, teen life, work, community, family, money, leisure, travel, later life, civic life, relationships and shared stories. CE02 adds six packs for university, career transitions, digital life, home and neighbours, family moments and later-life learning; some packs reuse existing topics. They include observations, warm moments, Bulgarian social humour and decisions. Conditions determine availability: university scenes require active enrollment, workplace scenes require employment, and a child helping with a phone must be at least eight years old. The independent editorial/context review and intentional family aliases are recorded in [CONTENT_EDITORIAL_REVIEW.md](CONTENT_EDITORIAL_REVIEW.md).

The three initial story chains concern letters to a future self, a notebook of shared projects, and an annotated book exchange. They require the actual earlier choice and keep the same NPC identity. An NPC death, an expired window or changed eligibility can prevent a continuation; the engine does not replace the person with a different friend to force the story to continue.

CE03 adds three regional projects originating in Burgas, Ruse and Tryavna; three family arcs about reciprocal help, asking before giving feedback and a child's growing creative control; and three professional arcs about software evidence, clear administrative communication and shared responsibility in logistics. Each four-part arc shares one semantic family. Regional openings require the real city and a local friend; later scenes explicitly use remote contact and retain the original project and actor. Family scenes retain the same living relative and suitable ages. Work scenes require the actual recognized job track and follow the player's experience across employers, without pretending that an anonymous coworker has a persistent identity.

## Files and publication

- `content/catalog/*.json`: reviewed source arrays. Edit these in GitHub or locally. These files are never imported into the app bundle.
- `content/control.json`: catalogue version, global on/off switch, disabled event IDs and disabled family IDs.
- `content/proposals/`: optional imported batches awaiting editorial review. The publisher does not read this folder.
- `scripts/content-build.mjs`: shared-schema validation, counts, graph checks and immutable pack compilation.
- `scripts/content-import.mjs`: validate and stage an incoming batch without publishing it.
- `scripts/content-simulate.mjs`: deterministic exposure and replay diagnostics.
- `content-dist/`: generated output, excluded from source commits and app packaging.
- `content-reports/`: generated diagnostic reports, also excluded from the app.

The content workflow runs the checks, builds the catalogue and publishes approved source changes from `main` to the separate `content-live` branch. The client reads a manifest there and downloads selected, SHA-256-addressed JSON packs. It has a bounded cache and continues with cached or existing built-in content if the network is unavailable. The content endpoint can later be moved to another HTTPS host without changing the source format. See the remote-content architecture notes for app/client setup.

The native app needs the runtime change once. Afterwards, edits to supported JSON content can be delivered separately. New executable mechanics, new effect types or unsupported schema changes still require an app update.

## Stable IDs and versions

Each source file becomes exactly one stable pack: `community.json` becomes `community-001`. Adding another source file does not renumber it. A changed pack receives a new content hash and URL while retaining its logical pack ID. Its version is derived from its event data, so changing only the global controls or catalogue version leaves unchanged pack URLs intact. The source filename is therefore part of the compatibility contract.

Keep released event, family, choice, variant and fragment IDs stable. Correcting a sentence can preserve the event ID and increment its event `version`. A materially different situation should receive a new event ID. Related paraphrases should retain the same family so that changing a few words cannot evade the repetition policy.

Keep all nodes of a story in the same source file. Cross-file parent references, cycles, unknown parent choices, incompatible actor roles and impossible continuation age windows fail validation. A pack that would exceed 250 events or 512 KiB is rejected instead of silently moving a released story to another pack. Add **new independent content** in a new source file. Moving a released arc requires an explicit migration design because saved delivery hints pin the old logical pack ID until its continuation window closes.

Plan pack density as the catalogue grows. The starter and early review batches deliberately use small files; repeating today's average file size to one million records would exceed the 10,000-descriptor limit. Reviewed new records can extend an appropriate existing stable source while staying within both size limits, or start a new source when it is full. Keep complete arcs together and preserve existing IDs. The million-record capacity fixture uses 250 records per pack and 4,000 descriptors; that result does not apply to a million individually fragmented files or uniformly maximum-size scenes.

Increment `catalogVersion` in `content/control.json` when publishing a changed catalogue. Example:

```json
{
  "catalogVersion": "2026-12-11.3",
  "enabled": true,
  "disabledEventIds": ["an-event-to-withdraw"],
  "disabledFamilies": []
}
```

A disable entry prevents new draws after a client receives the new controls. It does not rewrite a past journal or erase the choices in an already-open decision. An offline device cannot receive a new withdrawal until it reconnects. `enabled: false` disables new remote selection; the existing game remains available. Rollback means restoring the desired reviewed source/control revision and publishing another catalogue, while retaining historical immutable pack files.

## Author a source event

Every source file is a JSON array with 1–250 events. The shared parser in `src/content/schema.ts` is authoritative. All money amounts are integer euro cents.

```json
[
  {
    "id": "example-neighbour-project",
    "version": 1,
    "family": "neighbour-project",
    "topic": "community",
    "minAge": 18,
    "maxAge": 100,
    "title": { "bg": "Малък общ проект", "en": "A small shared project" },
    "variants": [
      {
        "id": "notice",
        "text": {
          "bg": "В квартала търсят помощ за малък общ проект. Мога да предложа време, но не и цял уикенд.",
          "en": "A small neighbourhood project needs help. I can offer some time, but not an entire weekend."
        }
      }
    ],
    "choices": [
      {
        "id": "limited-help",
        "label": { "bg": "Предложи един час", "en": "Offer one hour" },
        "result": { "bg": "Поех ясна част и я довърших.", "en": "I took on a defined part and finished it." },
        "effect": { "stats": { "influence": 2 } }
      },
      {
        "id": "suggest",
        "label": { "bg": "Предложи полезна идея", "en": "Offer a useful idea" },
        "result": { "bg": "Обсъдихме по-прост начин да започнат.", "en": "We discussed a simpler way to begin." },
        "effect": { "stats": { "brains": 1 } }
      }
    ],
    "tone": "warm",
    "maxPerLife": 1,
    "cooldownYears": 5
  }
]
```

Events may be journal-only, with no choices, or have two to five choices. Provide a sensible free alternative when another option costs money. The client blocks unaffordable choices. An event must remain coherent whichever body variant or fragment is selected: do not put a choice about a dog under a body that might describe a bicycle.

Available hard conditions cover age bounds; cities; employed, unemployed or retired status; actual occupation tracks; school, university or neither; single, partnered or married status; living children; money bounds; and scoped content flags. Conditions are not relaxed when the candidate pool is empty.

Engine version 2 adds `conditions.workTracks`, a nonempty array of canonical workplace categories: `cafe`, `craft`, `culture`, `health`, `hospitality`, `industry`, `logistics`, `office`, `qa`, `retail`, `service` or `software`. The runtime classifies the current real job contract with the existing workplace model. A legacy career label or placeholder is insufficient; maternity leave makes a work-specific event unavailable. Receiving a pension while still working does not invalidate a real current job. Combining a work track with `employment: "unemployed"` or `"retired"` is rejected. Broad tracks do not establish a narrower qualification: `health` includes clinic and veterinary administration, so it cannot by itself authorize a story that assumes the player is a surgeon. New conditions require this interpreter release; engine 2 still accepts engine 1 content and historical saved snapshots.

Engine version 3 supports one `conditions.module` value. For example, `"conditions": { "module": "bank", "minCash": 2000 }` ties a situation to a player with a bank account or loan and at least €20 in the wallet. The available modules are `family`, `pregnancy`, `fertility`, `adoption`, `health`, `bank`, `assets`, `pets`, `social`, `legacy`, `justice`, `acting`, `athlete`, `creator`, `politics`, and `premium-vip`, `premium-rentals`, `premium-creator`, `premium-vampire`, `premium-actor`, `premium-politics`, `premium-writer`, `premium-aesthetics`. Each premium condition requires gameplay state for that expansion. School, university, employment and cities use their existing dedicated conditions. The compiler raises the minimum interpreter version when a published story uses a new condition.

Actor roles are friend, partner, parent, sibling, child or any known person. Optional actor conditions include `sameCity`, `minBond`, `minAge` and `maxAge`. The actor must exist and be alive. Use `sameCity: true` for a physical exchange. Use age limits when a child must be able to perform the described action. For remote conversations, write that context clearly rather than pretending that two people are in the same room.

Supported effects are bounded cash changes, the five existing life stats, an existing actor's relationship bond, and flags beginning with `content.`. A content file cannot grant an IAP, execute code, invent a new system or call an arbitrary function. Do not describe a promotion, arrest, pregnancy, property purchase or death as a real result unless the built-in engine has an expressly supported operation for it. In this initial schema those operations are intentionally absent.

## Fragments, humour and grammar

Use named `slots` when several details fit the same actual situation. Each slot contains stable IDs and bilingual text. Tokens use `{{slotName}}`; built-in tokens are `{{city}}` and, for a bound actor, `{{actor}}`. Each token is chosen once per scene and reused in the body and all choices. BG and EN must reference the same tokens. Slot text cannot contain nested tokens.

Check every combination for grammatical agreement. A Bulgarian template containing “кой го направи” may fail if one fragment is feminine or plural. Prefer a neutral clause that works for every option. Avoid gendered first-person participles or actor descriptions when the schema does not select by gender. The initial text received an agent editorial pass for these issues; user playtesting and broader editorial review remain useful.

A family is an explicit authoring judgement about semantic similarity. Runtime repetition controls use those families; they are not an AI model deciding whether two stories feel the same. The compiler rejects exact normalized duplicate bodies and supplies bounded, topic-based lexical-similarity warnings. Those warnings are a review aid, not semantic deduplication certification. Their index is capped at 10,000 events and 32 entries per candidate bucket, with skipped coverage reported. At larger sizes, run editorial comparisons per relevant thematic batch.

## Importing a generated or externally prepared batch

Use the same JSON schema as any hand-authored source. Generation itself is an editorial process; this pipeline does not invent an API key, start a paid AI job or silently approve model output.

```sh
node scripts/content-import.mjs --input /path/to/batch.json --name community-next --check
node scripts/content-import.mjs --input /path/to/batch.json --name community-next
```

The first command validates only. The second writes a proposal and a review checklist under `content/proposals/`. It validates the batch against the existing catalogue, including duplicate IDs and copied body text. An existing proposal is never overwritten. The proposal does not enter the manifest until its reviewed source is moved into `content/catalog/` through a repository change. An extension to a released story belongs in that story's existing source file, not a new independent batch.

After editing approved source:

```sh
npm run content:validate
npm run content:build
npm run content:simulate
node --test tests/content-*.test.mjs
```

`build-report.json` and the manifest report exact counts. They never treat renamed copies, random seeds or rendered NPC names as new authored events. The compiler bounds each source and output pack; it keeps metadata indexes for uniqueness across the whole catalogue. The complete compiler has now been measured with one million synthetic records, including independent verification of every written pack. That is a capacity measurement, not a million-record editorial review; see [CONTENT_CAPACITY.md](CONTENT_CAPACITY.md) for timings, memory, data sizes and the limits of the experiment.

## What the simulator proves and what it does not

The diagnostic uses eight deterministic gameplay cohorts: the original birthday-only baseline, employment and retirement, university, romance and marriage, parenthood, software/QA, healthcare administration and logistics. The default is 250 matched births per cohort (2,000 lives total). Publication CI runs 400 lives per cohort to give rare late-life scenes more opportunities to appear. Each cohort uses the same seeds, rotates through the playable cities and alternates character presentations. Consecutive groups of five lives share a local album to exercise cross-life selection. All targeted actions use the game's ordinary commands and eligibility rules; no state or selected event is injected. Pregnancy subturns and baby naming are counted separately from annual transitions.

The professional cohorts obtain actual qualifications where required, apply, interview and accept real jobs. If needed, they save wages, leave an existing job and pay for a normal move. Software uses QA/software jobs requiring a tech qualification; healthcare deliberately targets secondary-qualified administrative work, not clinical practice; logistics uses existing coordination jobs. Reports include actual contract IDs, recognized tracks, qualification witnesses and annual track counts. Generic employment cannot satisfy a professional milestone. The original five cohorts remain independently selectable with `--policy baseline,employment,university,romance,parenthood`.

Run all cohorts with `npm run content:simulate -- --workers 4`, or select a diagnostic subset, for example `npm run content:simulate -- --lives 20 --policy university,parenthood`. Parallel workers have independent engine state and combine their reports in the requested policy order. Add `--choices rotate` to exercise more remote option branches while preserving the other cohort actions. A small cohort can establish a concrete witnessed route. The original baseline is available with `--policy baseline`.

The simulator uses the real pack chooser, eight-pack limit, event engine and saved arc delivery hints. Per-event metrics distinguish context-eligible years, years when an eligible event's pack was actually loaded, and actual selections. Only actual selections establish event reachability. Context eligibility intentionally excludes cooldowns, tone, busy-year slots and random weighting. The report also records ordinary action counts, cohort-specific milestones, and witnesses for successful employment, university, relationship, parenthood and retirement states.

For eligible continuations, the final two possible annual ages take priority over generic content, with the earliest deadline first and deterministic weighted selection for ties. The deadline combines the prior scene's allowed interval, the player's maximum age for the scene, and a bound actor's explicit age ceiling. This does not predict death, job changes or future decisions. Expired stories, withdrawn content, absent actors, changed conditions, recent sensitive events and busy compulsory decision slots still block a continuation. A story may naturally remain unfinished.

The report includes age, condition, actor, continuation and cooldown violations; selections beyond configured per-life limits; observed follow-ups; unobserved event IDs; stalled progress; exhausted turn budgets; and offline replay failures. Invalid selection, forbidden repeats, missing replay fidelity or unexplained incomplete lives fail the command. Requested targeted-cohort milestones and the fixed list of 28 originally unobserved starter events have explicit gates. University has no exclusive template in the original starter catalogue: its cohort measures enrollment and graduation themselves. Natural refusals, household changes, pregnancy loss and death remain possible and are never repaired to improve a result.

Clinical health notes, bereavement, pregnancy loss and changes of caregiver retain a recent-history pause for humour. Financial path entries such as unpaid health contributions are not clinical events. Existing clinical memories do not encode illness severity, so the pacing rule applies to actual health-note events without inferring severity from translated prose.

The report measures the **remote extension**. Existing built-in scenes and ordinary journal text have their own rules. A zero remote repeat count is not a promise that an entire playthrough contains no repeated sentence. Long runs can exhaust a narrow eligible pool; the client then uses the existing game rather than violating age, NPC or setting constraints.

## Original starter-catalogue baseline

On the checked starter revision, the compiler produced 13 active packs totalling **150,340 bytes**, plus a **3,934-byte** manifest. Source JSON occupied **198,894 bytes**. The largest pack was **13,234 bytes**. These measurements describe this 153-event catalogue, not a projection for one million records.

The original 250-life baseline advanced **17,652 years**, selected **9,011 remote events** and observed **125 of 153 event templates**, including **101 follow-up selections**. It recorded zero remote event/family repeats beyond configured limits, zero age violations and zero unexplained stalls. All nine sampled saved lives replayed identically with no catalogue installed. The largest sampled encoded life was **66,945 bytes**. CE01 subsequently corrected financial-ledger tone classification and added real gameplay cohorts: all 153 starter templates, including the original 28 missing IDs, were selected across 1,250 completed lives. See [CONTENT_VALIDATION.md](CONTENT_VALIDATION.md) for the separate historical and current measurements.

The factory's ten focused regression tests passed, including immutable hashes, control-only releases, stable shard identities, oversized-source rejection, duplicate detection, invalid/untrusted fields, linked-story consistency, truthful counts and proposal isolation. These are structural and simulation checks, alongside agent editorial review. They are not a claim that every scene has had player feedback.

## Expansion backlog and current limits

The runtime and pack protocol can address large catalogues while downloading a small relevant subset. This release adds a reviewed starter library and two editorial expansions. It does not ship a million authored records or claim a million-record quality audit. See the capacity measurements separately from editorial counts.

Content still to author in depth includes more universities and qualifications, occupations beyond the three initial specialist stories, pregnancy and parenting milestones, medical and ageing scenarios, crime/court/prison narratives, premium careers, immigration, and more regional arcs. Existing built-in modules remain responsible for their actual mechanics. Remote events are currently suppressed during custody and urgent compulsory decision flows; there is no remote prison pack in this release. Civic content is written from a citizen's perspective. Generic workplace scenes use broad employment conditions; specialist scenes use the current job's recognized track and respect the breadth of that classification.

The proposed world, social and narrative functions are integrated with the game's current simulation: actors have existing identities and relationships, the economy still controls income and expenses, and narrative choices can schedule later eligibility. There is no separate new macroeconomic world simulation, no real-time generative NPC dialogue, and no server account-wide exposure history. Cross-life memory comes from the current device's archived lives and saved slots. Extending those areas requires explicit implementation and measurement rather than increasing a catalogue counter.
