-- BgLife cloud saves and consent-based, event-only analytics.
-- No exact age, names, email, save payloads, or free-form event properties are collected here.

create table public.player_cloud_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  save_data jsonb not null
    check (jsonb_typeof(save_data) = 'object' and octet_length(save_data::text) <= 1000000),
  save_version smallint not null default 1 check (save_version > 0),
  updated_at timestamptz not null default now()
);

alter table public.player_cloud_saves enable row level security;
revoke all on public.player_cloud_saves from anon, authenticated;
grant select, insert, update, delete on public.player_cloud_saves to authenticated;

create policy "Players read their own cloud save"
  on public.player_cloud_saves for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Players create their own cloud save"
  on public.player_cloud_saves for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Players update their own cloud save"
  on public.player_cloud_saves for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Players delete their own cloud save"
  on public.player_cloud_saves for delete to authenticated
  using ((select auth.uid()) = user_id);

create function public.touch_player_cloud_save_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger player_cloud_saves_touch_updated_at
before update on public.player_cloud_saves
for each row execute function public.touch_player_cloud_save_updated_at();

create table public.game_analytics_events (
  id uuid primary key default gen_random_uuid(),
  install_id uuid not null,
  session_id uuid not null,
  event_name text not null check (event_name in (
    'first_open',
    'session_started',
    'life_started',
    'year_advanced',
    'life_ended'
  )),
  platform text not null check (platform in ('web', 'ios', 'android')),
  app_version text not null default '0.1.0'
    check (app_version ~ '^[0-9]+\\.[0-9]+\\.[0-9]+$'),
  recorded_at timestamptz not null default now()
);

create index game_analytics_events_recorded_at_idx
  on public.game_analytics_events (recorded_at desc);
create index game_analytics_events_event_recorded_at_idx
  on public.game_analytics_events (event_name, recorded_at desc);
create index game_analytics_events_install_recorded_at_idx
  on public.game_analytics_events (install_id, recorded_at desc);

alter table public.game_analytics_events enable row level security;
revoke all on public.game_analytics_events from anon, authenticated;
grant insert on public.game_analytics_events to anon, authenticated;

create policy "Clients can submit allowlisted analytics events"
  on public.game_analytics_events for insert to anon, authenticated
  with check (true);
