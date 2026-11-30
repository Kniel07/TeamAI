-- 0003_team_functions.sql
-- Transactional team operations (spec §9.4, §10.1). Every multi-row change goes
-- through one of these functions so it commits all-or-nothing and the deferred
-- floor-order check runs once, at the end.
--
-- create_workspace is SECURITY DEFINER (it creates the owner row and the Head).
-- Everything else is SECURITY INVOKER, so RLS still decides what the caller may touch.

-- ---------------------------------------------------------------------------
-- slug helper
-- ---------------------------------------------------------------------------

create or replace function public.slugify(input text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      left(trim(both '-' from regexp_replace(lower(coalesce(input, '')), '[^a-z0-9]+', '-', 'g')), 30),
      ''
    ),
    'workspace'
  );
$$;

-- ---------------------------------------------------------------------------
-- create_workspace(name, icon, team): building + floors + Head + starter bots
--
-- team = {
--   "lobby":      { name, tint, icon, description },
--   "head_floor": { name, tint, icon, description },
--   "head":       { name, role_title, avatar, colour, instructions },
--   "departments": [ { name, tint, icon, description,
--                      bots: [ { name, role_title, rank, avatar, colour, instructions, app_keys } ] } ]
-- }
-- The starter content lives in code (lib/team/starters.ts) so it is reviewable.
-- ---------------------------------------------------------------------------

create or replace function public.create_workspace(p_name text, p_icon text, p_team jsonb)
returns public.workspaces
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid        uuid := auth.uid();
  ws         public.workspaces;
  base_slug  text;
  new_slug   text;
  dept_json  jsonb;
  bot_json   jsonb;
  dept_id    uuid;
  head_floor uuid;
  pos        int := 0;
  dept_count int := coalesce(jsonb_array_length(p_team -> 'departments'), 0);
begin
  if uid is null then
    raise exception using errcode = '42501', message = 'Sign in first.', hint = 'not_authenticated';
  end if;

  if p_team is null or p_team -> 'lobby' is null or p_team -> 'head_floor' is null
     or p_team -> 'head' is null then
    raise exception using errcode = 'P0001',
      message = 'Starter team is incomplete.', hint = 'invalid_team';
  end if;

  if dept_count > 12 then
    raise exception using errcode = 'P0001',
      message = 'Too many starter departments.', hint = 'invalid_team';
  end if;

  -- Unique slug: readable prefix + short random suffix.
  base_slug := public.slugify(p_name);
  loop
    new_slug := base_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 6);
    exit when not exists (select 1 from public.workspaces where slug = new_slug);
  end loop;

  insert into public.workspaces (owner_id, name, slug, icon)
  values (uid, btrim(p_name), new_slug, p_icon)
  returning * into ws;

  -- Lobby: position 0, no bots (D5).
  insert into public.departments (workspace_id, kind, name, tint, icon, description, position)
  values (ws.id, 'lobby',
          p_team -> 'lobby' ->> 'name', p_team -> 'lobby' ->> 'tint',
          coalesce(p_team -> 'lobby' ->> 'icon', 'building'),
          coalesce(p_team -> 'lobby' ->> 'description', ''), 0);

  -- Starter departments, bottom to top, in array order (D6).
  for dept_json in select value from jsonb_array_elements(coalesce(p_team -> 'departments', '[]'))
  loop
    pos := pos + 1;

    if coalesce(jsonb_array_length(dept_json -> 'bots'), 0) > 10 then
      raise exception using errcode = 'P0001',
        message = 'Too many starter bots on one floor.', hint = 'invalid_team';
    end if;

    insert into public.departments (workspace_id, kind, name, tint, icon, description, position)
    values (ws.id, 'team', dept_json ->> 'name', dept_json ->> 'tint',
            coalesce(dept_json ->> 'icon', 'building'),
            coalesce(dept_json ->> 'description', ''), pos)
    returning id into dept_id;

    for bot_json in select value from jsonb_array_elements(coalesce(dept_json -> 'bots', '[]'))
    loop
      if bot_json ->> 'rank' not in ('lead', 'worker') then
        raise exception using errcode = 'P0001',
          message = 'Starter bots must be a Lead or a Worker.', hint = 'invalid_team';
      end if;

      insert into public.bots
        (workspace_id, department_id, name, role_title, rank, avatar, colour, instructions, app_keys)
      values
        (ws.id, dept_id, bot_json ->> 'name', bot_json ->> 'role_title', bot_json ->> 'rank',
         bot_json ->> 'avatar', bot_json ->> 'colour', coalesce(bot_json ->> 'instructions', ''),
         -- D16 defaults: Leads and Workers get all connected apps unless the team says otherwise.
         coalesce(
           (select array_agg(value) from jsonb_array_elements_text(bot_json -> 'app_keys')),
           array['*']::text[]
         ));
    end loop;
  end loop;

  -- Head floor on top.
  insert into public.departments (workspace_id, kind, name, tint, icon, description, position)
  values (ws.id, 'head',
          p_team -> 'head_floor' ->> 'name', p_team -> 'head_floor' ->> 'tint',
          coalesce(p_team -> 'head_floor' ->> 'icon', 'building'),
          coalesce(p_team -> 'head_floor' ->> 'description', ''), pos + 1)
  returning id into head_floor;

  -- The Head: exactly one, created here only (D4). No apps by default (D16).
  perform set_config('dotty.seeding', 'on', true);
  insert into public.bots
    (workspace_id, department_id, name, role_title, rank, avatar, colour, instructions, app_keys)
  values
    (ws.id, head_floor, p_team -> 'head' ->> 'name', p_team -> 'head' ->> 'role_title', 'head',
     p_team -> 'head' ->> 'avatar', p_team -> 'head' ->> 'colour',
     coalesce(p_team -> 'head' ->> 'instructions', ''), '{}');
  perform set_config('dotty.seeding', 'off', true);

  return ws;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_department: new team floor goes on top of the team floors, just below the Head.
-- ---------------------------------------------------------------------------

create or replace function public.create_department(
  p_workspace_id uuid, p_name text, p_tint text, p_icon text, p_description text
)
returns public.departments
language plpgsql
security invoker
set search_path = ''
as $$
declare
  head_pos int;
  dept public.departments;
begin
  -- Lock this workspace's floors so concurrent creates/reorders serialise.
  perform 1 from public.departments where workspace_id = p_workspace_id for update;

  select position into head_pos
    from public.departments
   where workspace_id = p_workspace_id and kind = 'head';

  if head_pos is null then
    raise exception using errcode = 'P0001',
      message = 'Workspace not found.', hint = 'workspace_not_found';
  end if;

  update public.departments set position = head_pos + 1
   where workspace_id = p_workspace_id and kind = 'head';

  insert into public.departments (workspace_id, kind, name, tint, icon, description, position)
  values (p_workspace_id, 'team', btrim(p_name), p_tint, p_icon, coalesce(p_description, ''), head_pos)
  returning * into dept;

  return dept;
end;
$$;

-- ---------------------------------------------------------------------------
-- reorder_departments: p_ids = every team floor, listed TOP to BOTTOM (as shown in the UI).
-- ---------------------------------------------------------------------------

create or replace function public.reorder_departments(p_workspace_id uuid, p_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  team_ids uuid[];
  n int := coalesce(array_length(p_ids, 1), 0);
begin
  perform 1 from public.departments where workspace_id = p_workspace_id for update;

  select coalesce(array_agg(id), '{}') into team_ids
    from public.departments
   where workspace_id = p_workspace_id and kind = 'team';

  if n <> coalesce(array_length(team_ids, 1), 0)
     or (select count(distinct x) from unnest(p_ids) x) <> n
     or not (p_ids <@ team_ids and team_ids <@ p_ids) then
    raise exception using errcode = 'P0001',
      message = 'The floor list is out of date. Refresh and try again.', hint = 'reorder_mismatch';
  end if;

  -- Team floors occupy positions 1..n; the first id (top of the list) gets n.
  update public.departments d
     set position = n - o.ord + 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where d.id = o.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_department: bots are either moved to another team floor or deleted.
-- A moved Lead becomes a Worker if the target already has a Lead (D21: demote, never delete).
-- ---------------------------------------------------------------------------

create or replace function public.delete_department(
  p_department_id uuid, p_bots_action text, p_target_department_id uuid
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  dept   public.departments;
  target public.departments;
  bot_count int;
begin
  select * into dept from public.departments where id = p_department_id for update;
  if not found then
    raise exception using errcode = 'P0001',
      message = 'Department not found.', hint = 'department_not_found';
  end if;

  if dept.kind <> 'team' then
    raise exception using errcode = 'P0001',
      message = 'The Head floor and the lobby can''t be deleted.', hint = 'system_floor_protected';
  end if;

  perform 1 from public.departments where workspace_id = dept.workspace_id for update;
  select count(*) into bot_count from public.bots where department_id = dept.id;

  if bot_count > 0 then
    if p_bots_action = 'move' then
      select * into target from public.departments where id = p_target_department_id;
      if not found or target.workspace_id <> dept.workspace_id or target.kind <> 'team'
         or target.id = dept.id then
        raise exception using errcode = 'P0001',
          message = 'Pick another department to move the bots to.', hint = 'invalid_move_target';
      end if;

      if exists (select 1 from public.bots where department_id = target.id and rank = 'lead') then
        update public.bots set rank = 'worker'
         where department_id = dept.id and rank = 'lead';
      end if;

      update public.bots set department_id = target.id where department_id = dept.id;
    elsif p_bots_action = 'delete' then
      delete from public.bots where department_id = dept.id;
    else
      raise exception using errcode = 'P0001',
        message = 'Choose whether to move or delete this department''s bots.',
        hint = 'bots_action_required';
    end if;
  end if;

  delete from public.departments where id = dept.id;

  update public.departments set position = position - 1
   where workspace_id = dept.workspace_id and position > dept.position;
end;
$$;

-- ---------------------------------------------------------------------------
-- save_bot: insert or update a bot. Picking Lead demotes the floor's current Lead to
-- Worker in the same transaction (D21). For the Head, floor and rank are never changed.
--
-- p = { id?, workspace_id, department_id, name, role_title, rank, avatar, colour,
--       instructions, app_keys, model, schedule }
-- ---------------------------------------------------------------------------

create or replace function public.save_bot(p jsonb)
returns public.bots
language plpgsql
security invoker
set search_path = ''
as $$
declare
  existing public.bots;
  result   public.bots;
  v_id     uuid := nullif(p ->> 'id', '')::uuid;
  v_dept   uuid := (p ->> 'department_id')::uuid;
  v_rank   text := p ->> 'rank';
  v_keys   text[] := coalesce(
    (select array_agg(value) from jsonb_array_elements_text(p -> 'app_keys')), '{}'
  );
begin
  if v_id is not null then
    select * into existing from public.bots where id = v_id for update;
    if not found then
      raise exception using errcode = 'P0001', message = 'Bot not found.', hint = 'bot_not_found';
    end if;
    if existing.rank = 'head' then
      v_dept := existing.department_id;
      v_rank := 'head';
    end if;
  elsif v_rank = 'head' then
    raise exception using errcode = 'P0001',
      message = 'The Head bot is created with the workspace and can''t be added again.',
      hint = 'head_protected';
  end if;

  if v_rank = 'lead' then
    update public.bots set rank = 'worker'
     where department_id = v_dept and rank = 'lead' and id is distinct from v_id;
  end if;

  if v_id is null then
    insert into public.bots
      (workspace_id, department_id, name, role_title, rank, avatar, colour,
       instructions, app_keys, model, schedule)
    values
      ((p ->> 'workspace_id')::uuid, v_dept, btrim(p ->> 'name'), btrim(p ->> 'role_title'), v_rank,
       p ->> 'avatar', p ->> 'colour', coalesce(p ->> 'instructions', ''), v_keys,
       nullif(p ->> 'model', ''), nullif(p ->> 'schedule', ''))
    returning * into result;
  else
    update public.bots set
      department_id = v_dept,
      name          = btrim(p ->> 'name'),
      role_title    = btrim(p ->> 'role_title'),
      rank          = v_rank,
      avatar        = p ->> 'avatar',
      colour        = p ->> 'colour',
      instructions  = coalesce(p ->> 'instructions', ''),
      app_keys      = v_keys,
      model         = nullif(p ->> 'model', ''),
      schedule      = nullif(p ->> 'schedule', '')
    where id = v_id
    returning * into result;
  end if;

  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: only signed-in users call these. Supabase grants EXECUTE to PUBLIC by default.
-- ---------------------------------------------------------------------------

revoke execute on function public.create_workspace(text, text, jsonb) from public, anon;
revoke execute on function public.create_department(uuid, text, text, text, text) from public, anon;
revoke execute on function public.reorder_departments(uuid, uuid[]) from public, anon;
revoke execute on function public.delete_department(uuid, text, uuid) from public, anon;
revoke execute on function public.save_bot(jsonb) from public, anon;

grant execute on function public.create_workspace(text, text, jsonb) to authenticated;
grant execute on function public.create_department(uuid, text, text, text, text) to authenticated;
grant execute on function public.reorder_departments(uuid, uuid[]) to authenticated;
grant execute on function public.delete_department(uuid, text, uuid) to authenticated;
grant execute on function public.save_bot(jsonb) to authenticated;
