-- 0002_invariants.sql
-- Database-enforced rules (spec §9.2). The UI hides these paths, but the DB is the guard.
--
-- Errors raised here use errcode P0001, a human message, and a machine-readable
-- HINT that the app maps to UI copy (lib/supabase/errors.ts).

-- True while the workspace row still exists. During a workspace cascade delete the
-- parent row is already gone, which lets the guards allow system rows to go with it.
create or replace function public.workspace_exists(ws uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.workspaces where id = ws);
$$;

-- ---------------------------------------------------------------------------
-- workspaces
-- ---------------------------------------------------------------------------

create or replace function public.workspaces_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception using errcode = 'P0001',
      message = 'A workspace can''t change owner.', hint = 'owner_immutable';
  end if;

  if new.last_floor_id is not null and not exists (
    select 1 from public.departments d
    where d.id = new.last_floor_id and d.workspace_id = new.id
  ) then
    raise exception using errcode = 'P0001',
      message = 'That floor isn''t in this workspace.', hint = 'floor_not_in_workspace';
  end if;

  return new;
end;
$$;

create trigger workspaces_guard
  before update on public.workspaces
  for each row execute function public.workspaces_guard();

-- ---------------------------------------------------------------------------
-- departments (D5): head and lobby floors are fixed
-- ---------------------------------------------------------------------------

create or replace function public.departments_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.kind is distinct from old.kind then
      raise exception using errcode = 'P0001',
        message = 'A floor''s type can''t change.', hint = 'floor_kind_immutable';
    end if;
    if new.workspace_id is distinct from old.workspace_id then
      raise exception using errcode = 'P0001',
        message = 'A floor can''t move to another workspace.', hint = 'floor_workspace_immutable';
    end if;
    return new;
  end if;

  -- DELETE
  if old.kind in ('head', 'lobby') and public.workspace_exists(old.workspace_id) then
    raise exception using errcode = 'P0001',
      message = case old.kind
        when 'head' then 'The Head floor can''t be deleted.'
        else 'The lobby can''t be deleted.'
      end,
      hint = 'system_floor_protected';
  end if;
  return old;
end;
$$;

create trigger departments_guard
  before update or delete on public.departments
  for each row execute function public.departments_guard();

-- Checked at commit: lobby at 0, head on top, positions contiguous 0..n-1.
create or replace function public.check_floor_order()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  ws uuid := coalesce(new.workspace_id, old.workspace_id);
  n int;
  max_pos int;
  lobby_pos int;
  head_pos int;
begin
  if not public.workspace_exists(ws) then
    return null;
  end if;

  select count(*), max(position),
         max(position) filter (where kind = 'lobby'),
         max(position) filter (where kind = 'head')
    into n, max_pos, lobby_pos, head_pos
    from public.departments
   where workspace_id = ws;

  if n = 0 then
    return null;
  end if;

  if lobby_pos is distinct from 0 or head_pos is distinct from max_pos or max_pos <> n - 1 then
    raise exception using errcode = 'P0001',
      message = 'Floors must run from the lobby (bottom) to the Head floor (top) with no gaps.',
      hint = 'floor_order_invalid';
  end if;

  return null;
end;
$$;

create constraint trigger departments_floor_order
  after insert or update of position or delete on public.departments
  deferrable initially deferred
  for each row execute function public.check_floor_order();

-- ---------------------------------------------------------------------------
-- bots (D3, D4): one Head, can't be added, removed, demoted or moved
-- ---------------------------------------------------------------------------

create or replace function public.bots_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  dept record;
begin
  if tg_op = 'DELETE' then
    if old.rank = 'head' and public.workspace_exists(old.workspace_id) then
      raise exception using errcode = 'P0001',
        message = 'The Head bot can''t be deleted.', hint = 'head_protected';
    end if;
    return old;
  end if;

  -- Only create_workspace() (security definer, so current_user is its owner) may
  -- insert the Head. The flag is transaction-local, and end-user roles never qualify.
  if tg_op = 'INSERT' and new.rank = 'head'
     and (coalesce(current_setting('dotty.seeding', true), '') <> 'on'
          or current_user in ('authenticated', 'anon')) then
    raise exception using errcode = 'P0001',
      message = 'The Head bot is created with the workspace and can''t be added again.',
      hint = 'head_protected';
  end if;

  if tg_op = 'UPDATE' then
    if (old.rank = 'head') <> (new.rank = 'head') then
      raise exception using errcode = 'P0001',
        message = 'A bot can''t become, or stop being, the Head.', hint = 'head_protected';
    end if;
    if new.workspace_id is distinct from old.workspace_id then
      raise exception using errcode = 'P0001',
        message = 'A bot can''t move to another workspace.', hint = 'bot_workspace_immutable';
    end if;
  end if;

  select d.workspace_id, d.kind into dept
    from public.departments d
   where d.id = new.department_id;

  if not found or dept.workspace_id <> new.workspace_id then
    raise exception using errcode = 'P0001',
      message = 'That floor isn''t in this workspace.', hint = 'floor_not_in_workspace';
  end if;

  if dept.kind = 'lobby' then
    raise exception using errcode = 'P0001',
      message = 'Bots can''t sit in the lobby.', hint = 'lobby_has_no_bots';
  end if;

  if (dept.kind = 'head') <> (new.rank = 'head') then
    raise exception using errcode = 'P0001',
      message = 'Only the Head sits on the Head floor.', hint = 'head_floor_only';
  end if;

  return new;
end;
$$;

create trigger bots_guard
  before insert or update or delete on public.bots
  for each row execute function public.bots_guard();
