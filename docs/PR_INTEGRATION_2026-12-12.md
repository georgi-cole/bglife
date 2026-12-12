# Pull request integration audit — 2026-12-12

This audit distinguishes superseded work from the four feature branches combined through [PR #35](https://github.com/georgi-cole/bglife/pull/35). The reviewed main baseline is `83de29b81e63016f697765a2c9972323a1477021`. Separate integration merge commits retain every original feature head as a parent, preserving its ancestry. The PR supplies the final combined-head checks and merge disposition.

## Reviewed heads and disposition

| PR | Reviewed head | Disposition and preserved work |
| --- | --- | --- |
| [#12](https://github.com/georgi-cole/bglife/pull/12) | `2acd0c2fd22a992af8864140263098070c3bdf1c` | Closed as superseded; no unique coverage to recover. |
| [#24](https://github.com/georgi-cole/bglife/pull/24) | `320899332f1a82605cbaed299c3ad8b1beea58f5` | Preserve categorized storefront, original cover artwork, previews, native billing, Home Store shortcut, and Settings album access. |
| [#33](https://github.com/georgi-cole/bglife/pull/33) | `03bb61421451190b1215c2796ca80e407df5385b` | Preserve the production Android package and platform-specific smoke identifiers. |
| [#34](https://github.com/georgi-cole/bglife/pull/34) | `674daa5442de63349d1a15e3692d6fd708c4c725` | Preserve creator, appearance, navigation, decision pacing, and childhood events. |
| [#35](https://github.com/georgi-cole/bglife/pull/35) | `f35bbc7468bedad560042d0dadc156624fcebbff` | Preserve remote story packs, validation, publication, caching, benchmarks, and replay snapshots; use as integration vehicle. |

## Why #12 is obsolete

Its `mobile/e2e` patch was copied into [8e57476](https://github.com/georgi-cole/bglife/commit/8e5747621c8a239e21aa3a30829e5d69547b21da): both produce stable patch ID `098dcc5675775ffacae869177912fbd6adb149fd`. [743e70a](https://github.com/georgi-cole/bglife/commit/743e70aeb747c50130e7587346785135f21c38cb) subsequently replaced the single-session restart harness with fresh, bounded XCTest sessions. Real cold restart, changed-process verification, and saved name/age assertions remain. The native check planner in [104d6c2](https://github.com/georgi-cole/bglife/commit/104d6c2bf3ab3d3f2b70627cae16f2d81844a9cb) supersedes its older path filter. Reintroducing that branch would restore deliberately replaced behavior.

## Collision decisions

- Combine #24's storefront with main's expanded wardrobe and Bulgarity rebranding, retaining #34's appearance improvements and current purchase handling.
- Replace Home's Album shortcut with Store; retain web album access through More and native album access under Settings → Saved lives.
- Combine annual features through named `{ childhood, contentEvent }` options. Replay enables each feature only from its recorded marker or snapshot; old saves must not draw newly introduced events.
- Preserve childhood prompt priority when selecting remote content and displaying journal decisions. Simulation policies must answer the displayed childhood choice through `doAction`, recording the normal command.
- Keep Android `com.georgicole.bulgarity` and iOS `com.georgicole.bglife.playtest`. Launchers derive each identifier from Expo configuration and supply `APP_ID` to shared Maestro flows.

## Existing CI evidence

The [active ruleset](https://github.com/georgi-cole/bglife/rules/28201001) requires TypeScript, Simulation regressions, and Production build and mobile smoke. All three passed on all five reviewed heads. Their [#12](https://github.com/georgi-cole/bglife/actions/runs/46043089948), [#24](https://github.com/georgi-cole/bglife/actions/runs/46296327084), [#33](https://github.com/georgi-cole/bglife/actions/runs/47425476374), [#34](https://github.com/georgi-cole/bglife/actions/runs/47511776088), and [#35](https://github.com/georgi-cole/bglife/actions/runs/48845950943) runs establish the original-head baseline, not combined validation.

Native suites passed for [#24](https://github.com/georgi-cole/bglife/actions/runs/46296327148), [#33](https://github.com/georgi-cole/bglife/actions/runs/47425476450), and [#35](https://github.com/georgi-cole/bglife/actions/runs/48845951110). #12's [old iOS job](https://github.com/georgi-cole/bglife/actions/runs/46043090009/job/140656436124) failed during the superseded restart flow. #34's [Android job 145648879219](https://github.com/georgi-cole/bglife/actions/runs/47511776024/job/145648879219) passed game, import, and resume assertions, then failed its final screenshot with gRPC `UNAVAILABLE`, caused by ADB `device offline`; iOS passed. #35's [content validation](https://github.com/georgi-cole/bglife/actions/runs/48845950951) passed; publishing was intentionally skipped on the PR.

## Combined validation

The integrated source passed **393 Node tests**, both web/native TypeScript checks and the production browser build. Six new cross-feature tests exercise independent annual feature markers, old transcripts, childhood priority, saved remote decisions, withdrawals, offline replay and normal simulation-policy choices. Store/wardrobe tests preserve the expanded collections while accepting the new storefront.

The full local content simulation passed **2,000 lives / 158,182 years**, selecting **107,266 events** and reaching **309/309 authored templates**. It observed **1,960 continuations**, completed **72 exact offline replays**, and reported zero gate or replay failures; the largest save was **135,665 bytes**. The simulation now answers childhood prompts through ordinary recorded actions. Baseline browser fixtures isolate the live editorial endpoint; the dedicated content tests still exercise downloads, withdrawal controls and offline replay. Their journal selector targets the primary event list explicitly, preserving the new grouped people updates.

Local browser execution was unavailable because the browser-binary host returned HTTP 403. Browser and native device validation therefore use the existing GitHub workflows. Review the [combined PR checks](https://github.com/georgi-cole/bglife/pull/35/checks), rather than treating the original-head runs above as proof of the merged result. No check requirement, workflow gate or failure assertion was removed.


## Compatibility refresh during verification

The first combined native preflight found that Expo's expected patch versions had changed since the previous green run, although the dependency files were identical to the original #35 head. The three reported packages were updated together with the lockfile: `expo ~58.1.3`, `expo-file-system ~58.0.18`, and `expo-sqlite ~58.0.19`. The existing compatibility, typecheck, bundle and device gates remain in place; final-head results are linked from the PR.

The refreshed dependencies passed local Expo compatibility checking, native TypeScript and complete iOS/Android bundle exports. The first combined GitHub run also passed all 393 Node tests, the browser suite and the full content audit; its only failed gate was the superseded dependency preflight. The final patch receives fresh checks on its own head before merge.

## Native device verification

The combined iOS simulator passed the storefront, appearance, new-life, first-birthday, People and cold-restart save-restoration flows. The first Android attempt was blocked by a Pixel Launcher ANR dialog; the captured screenshot and accessibility hierarchy identify that system modal as the obstruction. A targeted retry reused the successful APK and passed the storefront, gameplay and cold restart.

The retry then exposed a smoke-flow assumption in Settings: after selecting a valid backup, the extra Stories and Album sections put the restore confirmation below the viewport. The captured preview (`Nikolay Iliev · 3 г.`) confirms decoding succeeded. The Android import flow now scrolls to `restore-backup` before tapping it, preserving the existing restoration, name/age and subsequent cold-restart assertions. This correction changes only the test interaction, not the application or its cached native binaries. Final workflow results are linked from the PR.
