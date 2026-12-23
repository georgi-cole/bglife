# Remote game content

## What ships where

| Location | Purpose |
|---|---|
| `content/catalog/*.json` on the source branch | Original BG/EN scenarios, choices, text components and continuation links |
| `content/modules/*.json` | Live news, journal wording and display copy for the game's catalogues and modules |
| `content/control.json` | Catalogue version and switches for future event/family selection |
| `content-dist/` | Reproducible, generated manifest and hash-addressed packs; ignored locally |
| `content-live` branch | Published manifest and immutable JSON story packs and module catalogue |
| `src/content/` | The small, built-in interpreter, validator, transport and selection code |
| Browser IndexedDB / native SQLite | Disposable, downloaded content cache, separate from saved lives |
| Existing game save | Only the exact events that were selected, their options and effects |

The application downloads the source catalogues' published output. The browser build checks its dependency graph, and Metro excludes both source and compiled content directories. Bundled gameplay is available on a fresh install without a connection.

The default public endpoint is:

`https://raw.githubusercontent.com/georgi-cole/bglife/content-live/manifest.json`

The initial source repository is public, so the downloadable text is public too. Never place secrets, player profiles, save files, credentials or private editorial notes in it. The game makes anonymous GET requests for public JSON. Selection by age, city and seed happens locally; these values and the journal are not sent as request parameters.

## Publish an update

1. Edit or add source JSON in `content/catalog/`. Preserve released IDs and semantic families. A new wording of the same situation stays in its existing family.
2. Update `content/control.json` with the catalogue version. Increment an event's version when editing that event.
3. Run `npm run content:validate`, `npm run content:build` and `npm run content:simulate`. Inspect the report and the BG/EN text; structural validation does not establish editorial quality.
4. Open and review the content change. A merge to `main` runs **Publish story content**, validates the data and replay tests, and publishes to `content-live`.
5. Compatible builds check for updates automatically on startup, changes to the current life, and resume. The app also checks every 15 minutes while active. Web clients check again on reconnection. These checks use the client’s normal refresh interval and retry backoff.

For news or module copy, edit just the relevant file in [`content/modules/`](../content/modules/). The compiler hashes the complete module catalogue and includes its descriptor in the same manifest. A module-only edit can keep the story catalogue version. New clients fetch the module catalogue when its hash changes. Older clients can continue reading ordinary story packs from the same manifest. Stories that use `conditions.module` require interpreter version 3.

For editing instructions and the national bulletin format, see the [content guide](../content/README.md). Deleting a module copy key restores built-in wording. Emptying the `latest` array restores ordinary news rotation in the active journal. A module download is validated before it replaces the previous catalogue. The story disable switch controls story draws independently of module wording and news.

For BG History, edit [content/bg-history.json](../content/bg-history.json). Add an object to `facts`, edit its bilingual copy without changing its ID, or delete it from the array. Each fact needs an HTTPS source, a supported topic, and coordinates inside the atlas map. Set `featured` to `true` for facts that should take priority at the start of a new cycle. To withdraw every fact, publish an empty `facts` array. The same content workflow publishes this file as an independent, hash-verified JSON catalogue. The atlas checks for updates on the normal content schedule and retains the most recent verified copy offline. Changes to the catalogue require no app build after a compatible client is installed.

For a controlled first publication from an already reviewed checkout, `npm run content:publish` publishes the previously built `content-dist/`. It uses ordinary non-forced Git pushes and preserves previous immutable packs. The normal workflow is a reviewed merge to `main`.

Publication requires Git write credentials for this repository. The GitHub workflow supplies its scoped `contents: write` token. An unauthenticated local checkout can validate and build public content but cannot push a release.

The `content/**` path publishes through the content workflow. TestFlight and the GitHub Pages app build run for app changes. The first release of a new interpreter feature requires an app build. The occupation conditions require interpreter version 2, and newer interpreters continue to accept historical saved snapshots.

## Stop an event or roll back

- Add an ID to `disabledEventIds` to stop new draws of one scenario.
- Add a semantic family to `disabledFamilies` to stop related variations.
- Set `enabled` to `false` to stop new downloaded events altogether.
- Revert the source/control change to restore a previous catalogue, then let the publication workflow run. Older immutable pack files remain addressable.

Once a device receives valid control data, it remembers the switches even if a subsequent pack download fails. A disconnected device cannot receive a new switch until it reconnects and refreshes. Already recorded events and pending decisions remain in saved lives; remote controls do not rewrite history.

## Replay and narrative continuity

Bulgarity stores a command transcript rather than a full snapshot of its world. Every new annual command therefore records its selected resolved content event or explicit `null`. The resolved event includes both languages, selected components, actor identity, choices, allowed effects and version. Loading the save replays this data independently of the current catalogue and independently of the disposable content cache.

Older annual commands do not introduce downloaded events during replay. Resolved event snapshots are limited to 8,000 JSON characters, with at most one new remote event per year. Existing story, court, family, pregnancy, work and special-career prompts retain priority. A remote event replaces an ordinary diary item when possible; a busy year can skip remote selection entirely.

Follow-ups can require a previous choice, a year interval and the same actor. The actor comes from existing NPC data and is checked for current life status, relationship and location. Keep a linked arc together in one source pack. The selected event saves its continuation deadline and relevant choice IDs; the client prioritizes those packs until the deadline, including after an offline restart. Pins are bounded to eight packs, ordered by nearest deadline, and still respect the payload budget. Skipped/closed choices do not pin irrelevant branches. If no compatible continuation is available, the game never substitutes an unrelated person or relaxes hard eligibility rules.

Among currently eligible scenes, continuations in their final two possible annual ages receive priority; the earliest deadline wins, with deterministic weighted ties. The deadline accounts for the prior scene's time window, the player's allowed age and an explicitly bounded actor age. Job, actor, location, withdrawal, sensitive-year and mandatory-decision checks still apply. The interpreter does not promise that every started story will finish.

Past-life novelty is based on the last 30 distinct saved/archived/VIP lives in the current session. It travels with those saves. This is not a new account-wide tracking service. Clearing all saves also clears that history. Existing NPC autonomy, finances and politics continue to run through their original systems.

## Budgets and failure behavior

| Budget | Limit |
|---|---:|
| Supported descriptors in one manifest | 10,000 |
| Manifest response | 4 MiB |
| Module catalogue response and offline copy | 1 MiB |
| Events in a pack | 250 |
| One pack's UTF-8 payload | 512 KiB |
| Active packs | 8 |
| Active downloaded payload | 4 MiB |
| Cached pack payload on device | 16 MiB |
| Cached packs on device | 2,000, also subject to the 16 MiB payload cap |
| Simultaneous pack requests | 2 |
| One request including body read | 8 seconds |

These are serialized payload limits, not claims about total JavaScript RAM or physical database file size. Parsed objects, cache metadata, manifests and SQLite journal pages add overhead. The cache writer and reader enforce the same byte and pack-count bounds, so many tiny valid shards cannot produce a cache that is discarded on the next offline startup. No operation loads a million records into the phone's memory.

The client validates schemas, byte sizes, SHA-256, pack identity and event counts. It stages updates before activation, rejects duplicate IDs and invalid files, and retains usable cached data when requests or persistent storage fail. First-install offline play uses the existing built-in content. Pack payloads contain data only: there is no remote JavaScript, expression evaluation or downloadable effect implementation.

An initialized client reuses an identical ordered selection and controls within the 15-minute refresh interval once that selection has been validated, installed and persisted successfully. That unchanged refresh performs no repeated activation or whole-store write. A fresh client, manual refresh, expired interval, selection or metadata change, and network/storage failure recovery take the full validation/update path.

## Capacity and hosting

A complete synthetic factory benchmark covers 10,000, 50,000 and one million records. The million-record fixture writes and verifies 4,000 real packs, with 1,543,199,000 bytes of pack data and a 1,173,032-byte manifest. The actual client is measured separately against a streaming local HTTP server, with an active selection of up to eight packs. See [CONTENT_CAPACITY.md](CONTENT_CAPACITY.md) for the measured baseline and [the December 19 expansion](CONTENT_EXPANSION_2026-12-19.md) for the independently built thematic series and local delivery checks against 3,215 story records.

GitHub remains the editorial source of truth. GitHub Raw is the initial public delivery endpoint, with observed cross-origin access for browser clients. It has no project-specific availability or traffic guarantee. Before substantial traffic or multi-gigabyte content growth, use a suitable static object/CDN origin without changing the schema or save format:

- Browser builds: `BULGARITY_CONTENT_URL=https://your-host/path/manifest.json`
- Native builds: `EXPO_PUBLIC_CONTENT_URL=https://your-host/path/manifest.json`

The origin must use HTTPS and support anonymous cross-origin GETs for the web app. Never embed a private GitHub token in a client. A migration of the configured origin currently requires a small app build; routine content updates at that origin do not.

GitHub recommends keeping repositories small and blocks individual regular Git files above 100 MiB. GitHub Pages also has a published-site limit and traffic constraints, so this implementation does not put the large catalogue in the Pages app output. References: [GitHub large-file guidance](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github), [Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
