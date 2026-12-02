# BgLife Supabase setup

BgLife uses the Supabase project `mavxfpzxfypawmeepqcz` in EU West. The public project URL and publishable key are embedded in `src/gameAnalytics.ts`; the publishable key is intended for client apps. No service-role key is present in the repository.

## Database

The first migration adds two tables:

- `player_cloud_saves`: one JSON save per authenticated user, capped at 1 MB. Row-level security lets a user read, write, update, and delete only the row whose `user_id` matches `auth.uid()`. Anonymous Auth users use the authenticated database role, so this table can support private per-device saves without collecting an email.
- `game_analytics_events`: append-only events from opted-in clients. The public client roles can insert only the constrained event names and platform values. They cannot select, update, or delete analytics rows.

The migration is applied to the BgLife project. Cloud save code is not yet writing to `player_cloud_saves`; the project’s Anonymous sign-ins setting must be enabled before the app can create anonymous users and use this table.

## Analytics and consent

Analytics are off by default. The game sends events only after a player enables **Anonymous game analytics** in Settings. Turning it off stops future events and clears the local analytics identifiers.

The allowlisted events are:

- `first_open`: the first tracked open after analytics consent is enabled. This is not a store download or a verified install.
- `session_started`: one event for each opted-in app session.
- `life_started`, `year_advanced`, `life_ended`: gameplay milestones only.

Events include random install and session identifiers, a fixed app version, platform, event name, and server timestamp. They do not include player names, email, exact age, location, character state, journal text, or purchases. The data is pseudonymous; it should be handled as analytics data, and the dashboard counts are approximate because a public client can be automated or spoofed. Store download/install totals must come from App Store Connect and Google Play Console.

No analytics retention/automatic deletion job is configured yet. Review retention and add a deletion schedule before treating the metrics as production-grade.
