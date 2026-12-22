-- Daily Breakage Tracker — Supabase Setup SQL
-- Run this once in your Supabase Dashboard: SQL Editor -> New query -> Run
--
-- How security works:
-- 1. Row Level Security (RLS) is enabled on breakage_entries.
-- 2. Every request from the app sends an `x-team-code` header.
-- 3. Staff only read/write rows matching their exact Team Code (>= 4 chars),
--    so random visitors without the Team Code cannot read or alter your logs.
-- 4. Deletes use `deleted_at` soft-delete tombstones so deletions sync to every phone.

create table if not exists public.breakage_entries (
  id text primary key,
  team_code text not null check (char_length(team_code) >= 4 and char_length(team_code) <= 64),
  date text not null check (date ~ '^\d{4}-\d{2}-\d{2}$'),
  outlet text not null check (outlet in (
    'Nara',
    'Tamra Café',
    'Sky5 Café',
    'Banquet',
    'Blu Club House',
    'Room Service',
    'Events',
    'Shisha Outlet'
  )),
  item_name text not null check (char_length(trim(item_name)) between 1 and 120),
  category text not null check (category in ('glassware', 'china', 'cutlery', 'other')),
  quantity integer not null check (quantity between 1 and 10000),
  unit_cost numeric(12, 2) check (unit_cost is null or (unit_cost >= 0 and unit_cost <= 10000000)),
  reason text check (reason is null or char_length(reason) <= 500),
  reported_by text check (reported_by is null or char_length(reported_by) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists idx_breakage_team_date
  on public.breakage_entries (team_code, date desc, created_at desc)
  where deleted_at is null;

-- Helper reading the x-team-code request header sent by the app
create or replace function public.request_team_code()
returns text
language sql
stable
as $$
  select nullif(trim(coalesce(
    (current_setting('request.headers', true)::json ->> 'x-team-code'),
    ''
  )), '');
$$;

-- Enable Row Level Security
alter table public.breakage_entries enable row level security;

-- Clean up old policies if re-running this script
drop policy if exists "team_select_breakage" on public.breakage_entries;
drop policy if exists "team_insert_breakage" on public.breakage_entries;
drop policy if exists "team_update_breakage" on public.breakage_entries;
drop policy if exists "team_delete_breakage" on public.breakage_entries;

-- Allow only callers presenting the matching x-team-code header
create policy "team_select_breakage"
  on public.breakage_entries
  for select
  to anon, authenticated
  using (team_code = public.request_team_code());

create policy "team_insert_breakage"
  on public.breakage_entries
  for insert
  to anon, authenticated
  with check (team_code = public.request_team_code());

create policy "team_update_breakage"
  on public.breakage_entries
  for update
  to anon, authenticated
  using (team_code = public.request_team_code())
  with check (team_code = public.request_team_code());

-- Explicit table grants for API roles
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.breakage_entries to anon, authenticated;
grant execute on function public.request_team_code() to anon, authenticated;
