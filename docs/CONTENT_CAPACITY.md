# CE04 content capacity and measured cache reuse

Measurement date: **11 December 2026**. This document preserves both the baseline and a complete repeat after the warm-refresh optimization. The baseline implementation and evidence were retained in [commit 080ca83](https://github.com/georgi-cole/bglife/commit/080ca83ec0d5e02ed49e168a1c39beb678784988); the source fingerprint below identifies the measured code independently of Git commit metadata.

The full content compiler successfully generated, validated, wrote and independently verified **1,000,000 synthetic records in 4,000 packs**. The build itself took **76.875 seconds** on the recorded host. The complete compiler worker, including generation and output verification, reached **1,436,073,984 bytes of peak RSS**. The compiled packs and manifest occupied **1,544,372,032 bytes**, approximately 1.544 GB or 1.438 GiB.

The authored catalogue at this baseline contained **309 BG/EN event templates**, including continuation nodes. The million-record fixture was temporary capacity-test data with repeated wording and unique numeric markers. It was never added to the authored catalogue, uploaded to GitHub or distributed to players. These measurements establish capacity for this fixture; they do not establish one million original situations, gameplay coverage or production hosting capacity.

## Evidence and reproduction

- [Complete baseline compiler and client report](content-benchmarks/2026-12-11-baseline.json): timings, counts, byte sizes, process measurements, source hashes and per-phase client observations.
- [Complete optimized compiler and client report](content-benchmarks/2026-12-11-optimized.json): the same three fixture sizes after eliminating redundant warm-cache installation and persistence.
- [Public GitHub origin probe](content-benchmarks/2026-12-11-github-origin.json): five actual public GET requests against the then-published catalogue.
- [Benchmark orchestrator](../scripts/content-benchmark.mjs), [delivery measurement](../scripts/content-benchmark-delivery.mjs) and [full compiler](../scripts/content-build.mjs).
- [Focused compiler benchmark tests](../tests/content-benchmark.test.mjs) and [delivery benchmark tests](../tests/content-delivery-benchmark.test.mjs).

The baseline report's SHA-256 is `ed7357857ddf31e0f59929d9d3887afa8a9ab67ce722d4166b78b169951a8ccd`. Its combined source fingerprint is `ee9f29ac4be91d4a310bd3e934a3944e5eea18c11fc15cc1c0f23f878f99c8a0`. The fingerprint covers 171 script/runtime files, using each relative path and file digest. An independent check after the baseline run found the same 171 files and matching hashes. Later code changes should produce a different fingerprint; comparisons must retain both reports.

The full run used:

```bash
npm run content:benchmark
```

The default sizes are 10,000, 50,000 and 1,000,000, with a 15-minute timeout for each worker. A smaller reproducible check can use:

```bash
npm run content:benchmark -- --sizes 500 --report content-reports/benchmark-smoke.json
```

Each size creates its own OS temporary directory, starts a fresh compiler process, then starts a separate delivery process after the compiler exits. Progress and completed measurements are checkpointed. Temporary source files, outputs and the standard compiler report are removed before the next size, including after failure. The compact benchmark report remains. Baseline cleanup was checked directly: all three recorded fixture directories were absent, with no remaining matching benchmark directories.

## Environment and fixture

| Recorded environment | Baseline value |
|---|---:|
| Node.js | v24.24.0 |
| Operating system / architecture | Linux 6.18.64 / x64 |
| Reported available parallelism | 9 |
| Host total memory | 10,451,402,752 bytes |
| Available memory before the million-record size | 8,487,981,056 bytes |
| Available scratch disk at each size's preflight | 4,904,435,712 bytes |
| Readable cgroup memory limit/current | Unavailable |
| OS filesystem/page cache | Not cleared or controlled |

The resource preflight records host memory and attempts both cgroup v2 and v1 paths. No readable cgroup limit was available in this environment, so host availability must not be interpreted as a known container limit. A fresh process does not imply cold filesystem cache: the compiler reads files that the preceding generation phase has just written. Source: the baseline report's `environment` and each run's `preflight`.

Every full source file contains 250 records. Each contains eight complete four-node arcs, with their three choice-dependent continuations and shared actor roles kept within the same source shard. The remaining records exercise journal-only observations, multiple body variants, two-option decisions, fragment slots and actor conditions. The fixture uses six topics and broad player ages 18–100. The repeated BG/EN text explicitly identifies itself as synthetic; numeric markers prevent exact-byte duplication but add no semantic novelty.

| Million-record structural count | Value |
|---|---:|
| Records | 1,000,000 |
| Decision records / journal-only records | 780,000 / 220,000 |
| Records using fragment slots | 216,000 |
| Body variants | 1,220,000 |
| Fragment alternatives | 432,000 |
| Choices | 1,560,000 |
| Four-node arcs / continuation nodes | 32,000 / 96,000 |
| Synthetic family IDs | 904,000 |
| Singleton families / four-record families | 872,000 / 32,000 |
| Counted possible body combinations | 1,436,000 |

These are structural counts, not counts of independent authored ideas. No family in this fixture exceeds four records. It therefore does not measure a pathological family with hundreds of thousands of aliases. The builder retains global ID, body-hash, family and descriptor indexes; only source-file processing is bounded to one shard at a time. Its family insertion currently copies a family's existing array, so unusually large shared families can impose substantially more work than the tested four-record families. Source: the baseline `generation.distribution`, `build.counts` and [compiler implementation](../scripts/content-build.mjs).

## Full compiler results

Times are measured milliseconds. The build column includes the real `buildContentCatalog({ write: true })`, its validation and all ordinary output, including the standard compiler report. Verification is a separate subsequent read of the written files.

| Measurement | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Fixture generation, ms | 217.574 | 784.687 | 15,057.223 |
| Full build, ms | 1,983.130 | 4,875.818 | 76,874.892 |
| Written-output verification, ms | 289.371 | 1,142.148 | 23,997.538 |
| Compiler worker wall time including startup, ms | 2,699.444 | 6,978.216 | 116,229.866 |
| Full compiler worker peak RSS, bytes | 198,414,336 | 299,790,336 | 1,436,073,984 |
| Observed heap-used peak, bytes | 58,774,256 | 129,819,272 | 1,191,713,072 |

RSS comes from the process lifetime high-water measurement. It includes Node startup, module loading, generation, full compilation and output verification; it is not an isolated build-only allocation measurement. Heap peaks are 25 ms sampled observations, which can miss synchronous allocation spikes. Each delivery process starts separately, so its RSS does not inherit the compiler high-water mark. Source: each baseline run's `compiler`.

| Actual bytes and file counts | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Source files / compiled packs | 40 / 40 | 200 / 200 | 4,000 / 4,000 |
| Source JSON bytes | 15,428,840 | 77,143,200 | 1,542,851,000 |
| Compiled pack bytes | 15,432,320 | 77,160,600 | 1,543,199,000 |
| Manifest bytes | 12,076 | 58,988 | 1,173,032 |
| Distribution: packs plus manifest | 15,444,396 | 77,219,588 | 1,544,372,032 |
| Standard compiler report bytes | 137,918 | 420,808 | 7,139,229 |
| Smallest / largest pack bytes | 385,258 / 386,508 | 385,258 / 386,508 | 385,258 / 386,508 |
| Mean compiled bytes per record | 1,543.232 | 1,543.212 | 1,543.199 |

The million-record fixture's individual event JSON sizes range from 1,223 to 1,753 bytes. Its mean compiled payload of **1,543.199 bytes per record** includes pack overhead. The 309-record authored reference was **416,362 pack bytes**, or **1,347.450 bytes per event**. The synthetic average was about **14.53% larger**. These are UTF-8 JSON bytes, without HTTP compression or Git compression. They do not predict the size of every future authored event. Source: baseline `authoredReference` and `compiler.verification`.

Source arrays, the compiled distribution and standard compiler report together occupied **3,094,362,261 bytes** for the million-record fixture, excluding its small control file. Preflight budgeted **3,149,105,216 bytes** for working data and **472,365,783 bytes** of reserve, for **3,621,470,999 bytes** required free disk. Its memory allowance was **1,804,435,456 bytes**, above the measured compiler peak. These are measured margins for this run, not guarantees against OOM on another host. The complete three-size matrix, including client delivery measurements, took **167,739.528 ms**.

### Pack density and manifest bounds

The format permits at most 250 events and 512 KiB per pack, 10,000 descriptors and 4 MiB per manifest, and eight active packs with at most 4 MiB of active raw payload. The measured million-record catalogue used **4,000 full packs** and a **1,173,032-byte manifest**, inside those limits. Source: [manifest limits](../src/content/manifest.ts), [pack schema](../src/content/schema.ts) and baseline output verification.

The count bound of 10,000 descriptors multiplied by 250 events is 2.5 million records, but this is an arithmetic ceiling, not a measured supported catalogue size. Byte limits, event density and authoring structure still apply. Serving a million records within 10,000 descriptors requires at least 100 records per pack on average. A million-record catalogue made of the small source files typical of an early authored collection would not automatically meet that condition. Complete arcs must remain in a stable shard; published IDs and saved continuation pins also constrain later packing changes.

### What was fully checked

The normal compiler checked all synthetic input records using the existing schema, bilingual placeholders, ID/body duplication checks, local continuation references, choice links and size limits. After writing, the benchmark independently reread every emitted pack, checked its SHA-256 and exact bytes against the manifest, parsed its real schema, checked pack identity/counts, and rejected missing or unexpected output pack files. The manifest also passed its real parser and size limit. All three builds and delivery workers exited successfully; the report records exact matching input, build and verified output counts.

The one-million manifest SHA-256 is `2524cf7fef7f506cad93a8ed13ea9d33bad577df314caf596cc35f0f13232445`; the aggregate pack-set digest is `dc8033bbb571cfcafb083d0ac8b395b4a838a12f1f9908adf81de37e6582a679`. The temporary files were removed after those checks, so the retained report and frozen verifier code preserve the evidence; a new physical rehash requires regeneration.

### Lexical checking remains bounded

The lexical near-duplicate checker is advisory and separate from full schema and exact-body checks. It examines the **first Bulgarian body variant**, admits at most the first **10,000 source-ordered events**, groups candidates by topic and up to three word signatures, keeps at most **32 entries per bucket**, and retains at most **500 warning examples**. It is not a semantic model or an exhaustive pairwise comparison.

| Lexical report field | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Indexed events | 10,000 | 10,000 | 10,000 |
| Unindexed events | 0 | 40,000 | 990,000 |
| Comparisons performed | 3,798 | 3,798 | 3,798 |
| Full-bucket skips | 27,905 | 27,905 | 27,905 |
| Warnings retained | 500, capped | 500, capped | 500, capped |

Repeated synthetic wording intentionally generates lexical warnings. The cap must not be read as only 500 repetitions, and the 990,000 unindexed events at the largest size must not be described as semantically screened. Source: baseline `compiler.build.lexicalReview` and [compiler index](../scripts/content-build.mjs).

## Baseline client loading, cache and process memory

The delivery worker uses the actual remote client, real schema/hash validation, normal runtime installation and an in-memory implementation of the serialized content store. Native `fetch` streams responses from a local HTTP server through an adapter for the configured HTTPS-shaped source URL. No synthetic data leaves loopback. Phase timers include client refresh, local server work and stream instrumentation. Independent cache assertions and selector microbenchmarks fall outside those phase timers but remain inside total delivery work and process RSS. Source: baseline `delivery.delivery.methodology`.

- **Cold** starts with an empty client cache and fetches one manifest plus eight packs.
- **Warm** repeats the same context on the initialized client. In this baseline it still performs validation/installation work and serializes the cache despite making no network requests.
- **Offline** creates a replacement client, clears installed runtime data, and restores the actual serialized store through a deliberately failing network adapter. It is a fresh client instance, not a fresh OS process or a SQLite/IndexedDB disk read.

| Baseline client measurement | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Cold refresh, ms | 731.523 | 559.917 | 660.193 |
| Cold network requests | 9 | 9 | 9 |
| Cold received manifest + pack bytes | 3,099,140 | 3,145,552 | 4,259,596 |
| Warm same-context refresh, ms | 994.648 | 978.858 | 853.096 |
| Warm network requests | 0 | 0 | 0 |
| Warm runtime activations / store writes | 2 / 1 | 2 / 1 | 2 / 1 |
| Fresh-client offline restore, ms | 1,374.503 | 1,487.253 | 1,632.721 |
| Offline network requests | 0 | 0 | 0 |
| Tested context rotations | 19 | 12 | 12 |
| Selector p95 across 144 timed calls, ms | 0.151 | 0.376 | 15.918 |

The offline phase makes one failed manifest attempt in the adapter and no real network request. It restores the same selected packs as the last online context. Selector timings use 48 fixed age/city/seed contexts, including contexts with no eligible packs, with three timed calls per context; these percentiles are not mobile latency percentiles. Cold bytes include the manifest, so the cold request total can exceed the 4 MiB active-pack limit without exceeding that limit: the manifest has its own budget. Source: baseline `delivery.delivery.phases` and `selector`.

| Baseline observed maximum | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Active packs / records | 8 / 2,000 | 8 / 2,000 | 8 / 2,000 |
| Active raw pack bytes | 3,087,814 | 3,087,064 | 3,087,064 |
| Cached packs | 40 | 43 | 43 |
| Retained raw pack bytes | 15,432,320 | 16,590,594 | 16,592,094 |
| Serialized store bytes | 16,629,485 | 17,923,541 | 19,039,091 |
| Unique downloaded packs / total catalogue packs | 40 / 40 | 83 / 200 | 101 / 4,000 |
| Distinct observed evicted packs | 0 | 46 | 58 |
| Maximum simultaneous pack requests | 2 | 2 | 2 |
| Whole delivery worker peak RSS, bytes | 685,596,672 | 614,178,816 | 749,518,848 |

The raw cache cap is **16 MiB = 16,777,216 bytes**, also bounded to 2,000 entries. The serialized store contains metadata and the complete manifest in addition to raw pack text, so its physical string bytes are larger. Process RSS also includes parsed objects, runtime copies, the HTTP server, Node, module loading, temporary allocations and benchmark assertions. Neither the raw cache cap nor the serialized-store byte count is a bound on total JavaScript RAM or physical database storage. These rows are maxima over the run and need not all occur in the same phase. Source: baseline `delivery.delivery.observed` and the separate delivery worker's `memory`.

The 10,000-record fixture fits entirely inside the raw cache; it cannot establish byte eviction. The 50,000- and million-record runs did exceed the cache through context rotation and observed eviction while preserving active-pack retention and successful offline restoration. The client did not download all million records: it downloaded 101 distinct packs in the tested million-record contexts. Output integrity for all 4,000 packs was established by the compiler's separate full verification.

### Completed warm-refresh optimization and full repeat

The baseline exposed **853–995 ms** of repeated warm-refresh work with zero network traffic, two runtime activations and one whole-store write. The client now reuses its installed selection only after that same client instance has successfully validated, installed and persisted the identical ordered pack descriptors and controls, while its status is ready and the refresh interval has not expired. The initial cache restore, a forced or due refresh, changed selection or metadata, failed network refresh and failed persistence all retain the original validation/update path. This reuse follows the current single-client ownership of runtime installation in both apps.

The [optimized report](content-benchmarks/2026-12-11-optimized.json) repeats the **entire 10,000 / 50,000 / 1,000,000 matrix**. Every compiler and delivery worker completed with exit code zero, all output verification passed, and all temporary fixture directories were independently confirmed absent. Source-array, manifest and aggregate pack digests, file counts and data byte sizes are identical to the baseline at each size. Active selections, cache capacities, evictions and concurrency observations also match.

| Same-context warm refresh | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Baseline elapsed, ms | 994.648 | 978.858 | 853.096 |
| Optimized elapsed, ms | 0.137 | 0.761 | 14.760 |
| Baseline runtime activations / store writes | 2 / 1 | 2 / 1 | 2 / 1 |
| Optimized runtime activations / store writes | 0 / 0 | 0 / 0 | 0 / 0 |
| Network requests, both runs | 0 | 0 | 0 |

At one million records the observed warm duration fell by **98.27%** in this matched workload. This is a before/after observation, not a latency distribution or a guaranteed phone speedup. Selection still examines the manifest; the optimization avoids redundant parsing, hashing, installation and serialization of an unchanged verified selection. It does not retain an additional parsed pack cache or reduce cold/changed-data integrity checks.

| Other optimized-run measurements | 10,000 records | 50,000 records | 1,000,000 records |
|---|---:|---:|---:|
| Full compiler build, ms | 2,004.011 | 5,204.561 | 82,670.744 |
| Full compiler worker peak RSS, bytes | 198,434,816 | 311,693,312 | 1,415,241,728 |
| Cold client refresh, ms | 741.302 | 737.851 | 605.898 |
| Fresh-client offline restore, ms | 1,516.050 | 1,504.823 | 1,540.718 |
| Selector p95 across 144 timed calls, ms | 0.130 | 0.456 | 13.802 |
| Whole delivery worker peak RSS, bytes | 691,109,888 | 650,481,664 | 683,614,208 |

The compiler is unchanged, and its million-record build varied from **76.875 to 82.671 seconds** across the two runs. Cold/offline timings and process RSS are subject to the same host/runtime variation; no general improvement in those paths or mobile RAM is claimed. Offline restoration still takes about 1.54 seconds in the optimized local measurement. The full repeated matrix took **172,294.326 ms**.

The optimized report's SHA-256 is `b4c145feffd3b699b4efd9c04866a9530705191b74eba8a4861b5e3a0fe3dd69`. Its source fingerprint is `5ffe604fd98d12cff10ebc3e0c36f40d359783821c221752caf04437eda7c4e1`; all **171** recorded source file hashes and byte counts were checked against the measured working tree. Only `src/content/remoteClient.ts` and the delivery benchmark changed within that measured source set. The **28 client regressions and three delivery regressions** passed, including explicit refresh, exact interval expiry, new-client restore, changed pins/descriptors, withdrawal controls, network recovery, persistence retry, eviction and same-length hash tampering. Web and native TypeScript checks and the production browser build also passed after the optimization.

## Actual GitHub origin observation

The [saved origin probe](content-benchmarks/2026-12-11-github-origin.json) made five public GET requests to the configured [GitHub Raw manifest](https://raw.githubusercontent.com/georgi-cole/bglife/content-live/manifest.json): three sequential manifest fetches and two selected pack fetches. Every response was HTTP 200; bytes, client schemas and pack digests passed validation. The observed headers included `Access-Control-Allow-Origin: *`, `Cache-Control: max-age=300` and gzip content encoding.

| Public response | Observed catalogue | Decoded JSON bytes | Elapsed ms |
|---|---|---:|---:|
| Manifest, sample 1 | `2026-12-11.1` | 3,934 | 5,513.209 |
| Manifest, sample 2 | `2026-12-11.1` | 3,934 | 15.163 |
| Manifest, sample 3 | `2026-12-11.1` | 3,934 | 13.298 |
| `shared-stories-001` | 9 records | 11,537 | 156.534 |
| `civic-life-001` | 12 records | 11,386 | 97.721 |

The observed published catalogue was **153 records, 13 packs, version `2026-12-11.1`, engine minimum 1**. The local authored candidate at the capacity baseline was **309 records, version `2026-12-11.3`**. The probe did not publish or validate remote delivery of that candidate or the synthetic million-record data. Local selection chose eight packs for a fixed age/city/seed; the probe deliberately fetched only two.

Five requests establish point-in-time reachability, CORS behavior and the measured responses. They do not establish an SLA, sustained traffic capacity, regional network performance or a guaranteed cold/warm CDN latency. Proxy/CDN cache state was uncontrolled; the first slow response cannot be attributed to a specific network component from this evidence. The reported byte counts are decoded JSON, not compressed wire traffic.

## Boundaries for CI and production delivery

The unchanged [publication workflow](../.github/workflows/content.yml) has an **eight-minute validation job**. It runs `content:validate`, the content tests, `content:build` and `content:simulate`. Validation performs a complete check build; the explicit build compiles again; [the simulator](../scripts/content-simulate.mjs) invokes the compiler again before its cohorts. That is three catalogue passes in addition to test fixtures and installation/setup work.

The simulator also materializes the catalogue and checks every catalogue event against each simulated annual context to report reachability. That audit work scales with **events × simulated years**, in addition to normal gameplay and pack selection. The capacity benchmark did not run the million-record fixture through this authored-content simulation or through GitHub Actions. A 76.875-second local build therefore does **not** certify the existing eight-minute CI workflow for one million records. CI simulation strategy, runner resources, artifact transfer and publication would need their own measured evidence at that volume; no gate was weakened for this benchmark.

The local delivery measurements exclude TLS negotiation, WAN latency/bandwidth, CDN behavior, HTTP compression, native SQLite, IndexedDB, Hermes, native app startup and mobile hardware. They also exclude actual gameplay event drawing, saved-life growth and million-record narrative reachability. The separate public-origin probe includes a real network path for five small responses, but does not fill those gaps.

The distribution byte totals cover one current manifest and its referenced packs. The publisher preserves older immutable files, and Git retains history. Retained old packs, repository object compression, history growth, checkout/clone costs, GitHub artifact upload and full Git publication at million-record size were **not measured**. No synthetic fixture was committed or uploaded. Those storage/transfer costs must not be inferred from the current-distribution total alone.

### Relevant GitHub service limits

Official documentation checked on 11 December 2026 states that regular Git files above **50 MiB** trigger a warning and files above **100 MiB** are blocked; GitHub recommends repositories ideally below **1 GB**, with staying below **5 GB** strongly recommended ([large-file and repository guidance](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)). The measured 386,508-byte maximum shard is well below the individual-file thresholds; total repository history remains a separate concern.

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) limits published sites to **1 GB** and has a **100 GB/month soft bandwidth limit**. Those are Pages limits; this content endpoint uses GitHub Raw, so they are not Raw quotas. [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) allows up to **1,000 assets per release**, each under **2 GiB**. A 4,000-pack catalogue would therefore not map one pack per asset into one release. This report does not change hosting or deploy an alternative; GitHub remains the editorial source, and the existing configurable HTTPS origin remains the delivery mechanism.

The measured result is a working local compiler and bounded client delivery path at the tested synthetic density, plus a verified reduction in redundant warm-refresh work. Creative expansion, mobile profiling, full CI at scale and sustained public distribution remain separate pieces of evidence.
