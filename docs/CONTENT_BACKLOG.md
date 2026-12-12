# Bulgarity content library backlog

Requested outcome: a GitHub-managed, remotely refreshed library of coherent events, decisions, dialogue and humour, with minimal repetition and no large content corpus in an application installer.

The repository is the editorial source of truth. This change uses a separate `content-live` branch for published, immutable JSON packs. Existing bundled gameplay remains the first-install offline fallback. Downloads are declarative data, not executable scripts. A million-record target is a capacity target, not a claim about the number of authored stories in the first release.

## Delivery checklist

| ID | Work | Acceptance | Status |
|---|---|---|---|
| CL01 | Audit current event/save/native systems | Integrate shared engine, existing NPCs and decisions; preserve command replay | Done |
| CL02 | Versioned declarative schema | BG/EN, stable IDs/families, ages, conditions, slots, bounded choices/effects, continuation links | Done |
| CL03 | GitHub content factory | Reviewed source JSON, validator, deterministic small hash-addressed packs and manifest, honest counts | Done — 153 starter events |
| CL04 | Remote client | Timeouts, size/hash/schema validation, finite context downloads, atomic activation and fallback | Done |
| CL05 | Offline cache | Browser IndexedDB/native SQLite; bounded payload budgets; no network needed to advance a year | Done |
| CL06 | Context and variety | Age/location/work/family gates, semantic families, cooldowns, rarity, previous-life suppression | Done |
| CL07 | Narrative and social continuity | Choice-dependent multi-year stories; bind existing NPC identity and revalidate context; retain active arc packs | Done — 3 three-part arcs |
| CL08 | Save compatibility | Exact resolved snapshots replay offline after content edits, removal or cache eviction | Done |
| CL09 | Remote operations | Enable/disable events/families, version update/rollback, automated validation/publication | Done |
| CL10 | Player controls | Update status and manual refresh in web/native settings; concise BG/EN copy | Done |
| CL11 | Simulation and regression checks | Repeat/coverage report, malformed/withdrawn data, old save replay, network/cache failures | Done — see validation report |
| CL12 | Deployment and handover | Publish first catalogue, verify actual served hashes/CORS, open implementation PR and report results | Done — initial catalogue published; app integration submitted for review |

## Continued editorial expansion

Content volume is grown only with measured eligibility/novelty and editorial review. Expand all age bands, occupations, relationships, regions and uncommon paths; add new families before multiplying synonyms. Keep a separate count of authored scenario families, published templates, text components and theoretical combinations. Structural validation is not human editorial approval.

| ID | Next content work | Status |
|---|---|---|
| CE01 | Add targeted play policies for jobs, marriage, children and university; cover the 28 templates absent from the birthday-only baseline | Done — 1,250 real-action lives selected 153/153 starter templates and all original 28; 359 tests passed |
| CE02 | Expand original event families in reviewed thematic batches using the import/proposal workflow | Done — first expansion adds 120 reviewed templates / 115 families; all 273 catalogue templates selected in 1,250 real-action lives |
| CE03 | Add deeper regional, specialist-career and family arcs; expand the schema only when actual mechanics support their effects | Done — nine reviewed four-part arcs; 309/309 templates and all nine new arc finales selected in 2,000 real-action lives; 367 code tests plus 14 final-data regressions passed |
| CE04 | Measure complete compiler and host performance before scaling toward 10,000, 50,000 and eventually 1,000,000 records | Done — complete baseline and optimized matrices at all three sizes; every emitted pack verified; bounded client/cache and origin observations; million-record warm refresh 853.096 → 14.760 ms in the measured workload; see capacity report |

The initial delivery completes the remote-content system and starter corpus. The one-million-record editorial target is not completed by this change. Existing economy, politics and NPC autonomy supply world context; a separate new macroeconomic simulator or generative live-dialogue service is outside this delivery.

At larger volume, move delivery to a suitable static object/CDN origin while retaining the GitHub authoring/review workflow. Do not promise unlimited traffic from GitHub Raw or Pages. Budget and provider selection require actual player/download data.

## Validation evidence

See [CONTENT_VALIDATION.md](CONTENT_VALIDATION.md) for authored catalogue size, simulation findings and executed checks, and [CONTENT_CAPACITY.md](CONTENT_CAPACITY.md) for complete capacity measurements and their limits. Native device/store releases are distinct from publishing JSON content.
