-- 0001_core.sql
-- Core tables for Dotty: workspaces (buildings), departments (floors), bots.
-- Spec: docs/plans/dotty-v1.md §9.1. Invariants live in 0002, team functions in 0003.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- workspaces: one building, one owner (D1)
-- ---------------------------------------------------------------------------

create table public.workspaces (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references auth.users (id) on delete cascade,
  name           text not null check (char_length(btrim(name)) between 1 and 40),
  slug           text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  icon           text not null check (char_length(icon) between 1 and 32),
  timezone       text not null default 'UTC',
  last_seen_at   timestamptz,
  office_open_at text not null default 'ground' check (office_open_at in ('ground', 'last')), -- D22
  last_floor_id  uuid, -- FK added below once departments exists (D22)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index workspaces_owner_idx on public.workspaces (owner_id);

create trigger workspaces_set_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- departments: floors. position 0 = lobby, max = head floor (D5)
-- ---------------------------------------------------------------------------

create table public.departments (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  kind         text not null default 'team' check (kind in ('head', 'lobby', 'team')),
  name         text not null check (char_length(btrim(name)) between 1 and 32),
  tint         text not null check (char_length(tint) between 1 and 32),
  icon         text not null default 'building' check (char_length(icon) between 1 and 32),
  description  text not null default '' check (char_length(description) <= 140),
  position     integer not null check (position >= 0),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- Deferred so reorders can swap positions inside one transaction.
  constraint departments_position_unique unique (workspace_id, position)
    deferrable initially deferred
);

create unique index departments_one_head_idx
  on public.departments (workspace_id) where kind = 'head';
create unique index departments_one_lobby_idx
  on public.departments (workspace_id) where kind = 'lobby';
create unique index departments_name_unique_idx
  on public.departments (workspace_id, lower(btrim(name)));

create trigger departments_set_updated_at
  before update on public.departments
  for each row execute function public.set_updated_at();

alter table public.workspaces
  add constraint workspaces_last_floor_fk
  foreign key (last_floor_id) references public.departments (id) on delete set null;

-- ---------------------------------------------------------------------------
-- bots
-- ---------------------------------------------------------------------------

-- D16: app_keys is either empty, exactly {'*'} (all connected apps, resolved at
-- run time), or a list of Composio toolkit slugs. '*' is never mixed with slugs.
create or replace function public.app_keys_valid(keys text[])
returns boolean
language sql
immutable
as $$
  select keys is not null
     and coalesce(array_length(keys, 1), 0) <= 50
     and (
       keys = array['*']::text[]
       or not exists (select 1 from unnest(keys) k where k !~ '^[a-z0-9_]{1,64}$')
     )
     and (select count(*) = count(distinct k) from unnest(keys) k);
$$;

create table public.bots (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.workspaces (id) on delete cascade,
  -- NO ACTION (not RESTRICT) so a workspace cascade can remove floors and bots in one statement.
  department_id uuid not null references public.departments (id),
  name          text not null check (char_length(btrim(name)) between 1 and 32),
  role_title    text not null check (char_length(btrim(role_title)) between 1 and 48),
  rank          text not null check (rank in ('head', 'lead', 'worker')),
  avatar        text not null check (char_length(avatar) between 1 and 32),
  colour        text not null check (char_length(colour) between 1 and 32),
  instructions  text not null default '' check (char_length(instructions) <= 4000),
  app_keys      text[] not null default '{}' check (public.app_keys_valid(app_keys)), -- D16
  model         text check (model is null or char_length(model) between 1 and 80),
  schedule      text check (schedule is null or char_length(schedule) between 1 and 32),
  status        text not null default 'idle'
                check (status in ('idle', 'working', 'waiting_on_me', 'error', 'scheduled')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index bots_workspace_idx on public.bots (workspace_id);
create index bots_department_idx on public.bots (department_id);

-- D4: exactly one Head per workspace.
create unique index bots_one_head_idx on public.bots (workspace_id) where rank = 'head';
-- D3: at most one Lead per department.
create unique index bots_one_lead_idx on public.bots (department_id) where rank = 'lead';

create trigger bots_set_updated_at
  before update on public.bots
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row level security: the owner sees and edits only their own workspace.
-- ---------------------------------------------------------------------------

-- Security definer so policies on child tables don't recurse through workspaces RLS.
create or replace function public.is_workspace_owner(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = ws and w.owner_id = (select auth.uid())
  );
$$;

alter table public.workspaces  enable row level security;
alter table public.departments enable row level security;
alter table public.bots        enable row level security;

-- Workspaces are created only through create_workspace() (security definer), so
-- there is no insert policy. No delete policy in v1.
create policy workspaces_select on public.workspaces
  for select to authenticated using (owner_id = (select auth.uid()));
create policy workspaces_update on public.workspaces
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy departments_all on public.departments
  for all to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));

create policy bots_all on public.bots
  for all to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));
