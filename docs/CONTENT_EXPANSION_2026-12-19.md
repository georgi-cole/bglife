# December 19 story catalogue

Catalogue candidate `2026-12-19.1` contains 3,215 bilingual event records, up from 309 in `2026-12-11.3`. A record is one selectable opening, standalone diary scene or consequence with its own prerequisites. Choices, text variations, and actor name substitutions are counted separately from events. One life may take only one branch at a choice.

| Measure | New | Total |
| --- | ---: | ---: |
| Event records | 2,906 | 3,215 |
| Semantic families | 599 | 876 |
| Standalone diary scenes | 304 | 438 |
| Follow-up events | 2,307 | 2,340 |
| Options with recorded outcomes | 2,583 | 2,927 |
| Source packs | 21 | 43 |

The new families include 295 story openings and 304 separate diary scenes. Most openings have several mutually exclusive routes. Linked scenes combine plot-specific situations and details with reusable branching structures. Shared family IDs govern repetition for the opening, and the same recorded choice governs its later outcomes. The dedicated first-job story about an unconfirmed booking has six individually written scenes. The original catalogue files and IDs remain in their original packs, so existing links from saved lives still resolve.

## Thematic series

| Series | New scenes | Files under `content/catalog/` | Player context |
| --- | ---: | --- | --- |
| Growing up | 660 | `se-small-world`, `life-small-world`, `life-first-outings`, `life-primary-school`, `life-teen-years` | Early observations and games, excursions, classrooms, teens and first independent plans |
| Finding your footing | 606 | `life-student-life`, `life-first-jobs`, `life-craft-and-service`, `life-working-together`, `life-work-mistake` | Active studies, first shifts, occupational tracks, making a mistake and carrying the lesson into another job |
| Keeping in touch | 450 | `life-grown-family`, `life-raising-children`, `life-close-people` | Named relatives, children, friends and partners, with living-actor, age, relationship or location requirements where the plot needs them |
| Ordinary years | 600 | `life-next-door`, `life-everyday-decisions`, `life-public-life`, `life-making-and-playing` | Home and neighbourhood, trade-offs, community work and leisure |
| Local life | 290 | `life-places-and-people`, `life-more-places` | City-specific scenes in all 29 playable cities, using locations from the existing city catalogue |
| Changing pace | 300 | `life-new-directions`, `life-later-chapters` | Later-life routines, friendship, practical knowledge, rest and retirement |

Each series can ship in a content-only update through the existing review and publication workflow. For a staggered release, include the complete files for a series and advance the catalogue version with each merge. Keeping a story's opening and continuations in one source file lets the client keep the pack available until the branch expires. The six cumulative builds in the listed order compiled at 969, 1,575, 2,025, 2,625, 2,915 and 3,215 events. All 22 baseline packs kept their original hashes in every build. The combined candidate can be refreshed from Stories and events in compatible game builds after publication.

## Review and verification

- The content compiler checks BG/EN fields, placeholders, exact duplicate bodies, supported effects, and continuation links. Its lexical similarity report is a limited editorial aid. The expansion uses original premises and scene-specific details with shared structures. It has not had a separate human or player review.
- The focused gameplay tests use the published-source format and normal in-game choices. They check all three routes of the first-job story in real employment, that later scenes bind the same child as the earlier choice, and that those saved lives replay with no library installed.
- The wider simulator reports separately which scenes were drawn, which met the hard conditions without being drawn, and which contexts never occurred. The default policies and `--choices rotate` provide complementary views of the paths. Both exercise the usual player actions and content selection. See [the authoring guide](CONTENT_AUTHORING.md) and [publication workflow](REMOTE_CONTENT.md).
- The standard audit completed 2,000 lives and 159,523 years. It drew 2,083 distinct records, including all 28 IDs tracked by the historical coverage gate, and selected 16,952 continuations. All 72 offline replays matched. The audited run used four workers and completed in 6 minutes 30 seconds in the development environment.
- The rotated-choice audit advanced 77,912 years across 960 completed lives. It selected 2,159 distinct records, 1,885 of them new, including 302 of the 304 new standalone diary scenes. Every pack contributed to at least one life, and all 29 cities produced a city-specific scene. There were 7,818 follow-up selections, 56 identical offline replays, and zero gameplay gate failures in this run. The report retains the unseen scene IDs so that branch reachability can be checked in future series.
- Across both audits, 2,437 distinct records appeared, including 2,145 from the expansion. The compiler checked all 3,215 records. The remaining 778 did not appear under these tested strategies.
- The actual client loaded the expanded build over a local HTTP test host. The cold test fetched eight packs containing 786 events, for 861,695 pack bytes plus the 13,250-byte manifest. The same-context refresh made zero requests. A fresh client loaded its cached selection offline with zero network requests. In mobile Chromium, a new early-childhood scene also offered a real choice, saved its outcome and showed the same result after an offline refresh. These checks cover local delivery and browser gameplay.
