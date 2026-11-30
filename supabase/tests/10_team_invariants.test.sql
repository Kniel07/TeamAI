-- Invariant tests for spec §9.2 / acceptance criteria §17 (Workspace & Head, Departments, Bots).
-- Each block raises on failure; psql runs with ON_ERROR_STOP so the first failure stops the run.

\set ON_ERROR_STOP 1
\o /dev/null

-- ---------------------------------------------------------------------------
-- Test helpers
-- ---------------------------------------------------------------------------

create schema if not exists t;

create or replace function t.assert(cond boolean, msg text) returns void
language plpgsql as $$
begin
  if cond is distinct from true then
    raise exception 'ASSERTION FAILED: %', msg;
  end if;
end;
$$;

-- Runs sql and asserts it fails with the given HINT (our P0001 errors) or SQLSTATE
-- (e.g. 23505, 23514, 42501). immediate => deferred constraints are checked right away,
-- which is how commit-time checks (floor order) are exercised inside a test transaction.
create or replace function t.expect_error(sql text, expected text, msg text, immediate boolean default false) returns void
language plpgsql as $$
declare
  got_hint text;
  got_state text;
  got_msg text;
begin
  begin
    if immediate then
      set constraints all immediate;
    end if;
    execute sql;
  exception when others then
    get stacked diagnostics got_hint = pg_exception_hint, got_state = returned_sqlstate,
                            got_msg = message_text;
    if got_hint = expected or got_state = expected then
      return;
    end if;
    raise exception 'ASSERTION FAILED: % (expected %, got % / % / %)',
      msg, expected, got_state, got_hint, got_msg;
  end;
  raise exception 'ASSERTION FAILED: % (expected error %, but it succeeded)', msg, expected;
end;
$$;

grant usage on schema t to authenticated, anon;
grant execute on all functions in schema t to authenticated, anon;

create or replace function t.as_user(uid uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end;
$$;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

-- Starter team shaped like lib/team/starters.ts (trimmed to two floors).
create or replace function t.team() returns jsonb language sql as $$
  select '{
    "lobby":      {"name": "Lobby", "tint": "moss", "icon": "door-open", "description": "Ground floor"},
    "head_floor": {"name": "Head office", "tint": "stone", "icon": "crown", "description": ""},
    "head":       {"name": "Juniper", "role_title": "Head of product", "avatar": "panda", "colour": "terracotta", "instructions": "Plan."},
    "departments": [
      {"name": "Assistant", "tint": "sage", "icon": "inbox", "description": "",
       "bots": [
         {"name": "Pip",  "role_title": "Assistant lead", "rank": "lead",   "avatar": "cat",    "colour": "ochre", "instructions": ""},
         {"name": "Wren", "role_title": "Scheduler",      "rank": "worker", "avatar": "bird",   "colour": "olive", "instructions": ""}
       ]},
      {"name": "Research", "tint": "sky", "icon": "search", "description": "",
       "bots": [
         {"name": "Moss", "role_title": "Research lead",  "rank": "lead",   "avatar": "turtle", "colour": "teal",  "instructions": ""},
         {"name": "Fen",  "role_title": "Price watcher",  "rank": "worker", "avatar": "fish",   "colour": "slate", "instructions": "", "app_keys": ["gmail"]}
       ]}
    ]
  }'::jsonb;
$$;
grant execute on function t.team() to authenticated, anon;

-- ---------------------------------------------------------------------------
-- 1. create_workspace seeds the building (D4, D5, D6, D16 defaults)
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
select public.create_workspace('Acme HQ', 'building', t.team());

do $$
declare ws uuid;
begin
  select id into ws from public.workspaces where name = 'Acme HQ';
  perform t.assert(ws is not null, 'workspace created and visible to owner');
  perform t.assert((select slug from public.workspaces where id = ws) ~ '^acme-hq-[0-9a-f]{6}$', 'slug format');
  perform t.assert((select count(*) from public.departments where workspace_id = ws) = 4, '4 floors');
  perform t.assert((select position from public.departments where workspace_id = ws and kind = 'lobby') = 0, 'lobby at 0');
  perform t.assert((select position from public.departments where workspace_id = ws and kind = 'head') = 3, 'head on top');
  perform t.assert((select name from public.departments where workspace_id = ws and position = 1) = 'Assistant', 'array order bottom-up');
  perform t.assert((select app_keys from public.bots where workspace_id = ws and rank = 'head') = '{}', 'head has no apps');
  perform t.assert((select count(*) from public.bots where workspace_id = ws and rank = 'head') = 1, 'one head');
  perform t.assert((select app_keys from public.bots where name = 'Pip') = '{*}', 'lead defaults to all apps');
  perform t.assert((select app_keys from public.bots where name = 'Wren') = '{*}', 'worker defaults to all apps');
  perform t.assert((select app_keys from public.bots where name = 'Fen') = '{gmail}', 'explicit app_keys kept');
end $$;
commit;

-- ---------------------------------------------------------------------------
-- 2. Head invariants (D4)
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  head_floor uuid := (select id from public.departments where workspace_id = ws and kind = 'head');
  team_floor uuid := (select id from public.departments where workspace_id = ws and name = 'Assistant');
  head_id uuid := (select id from public.bots where workspace_id = ws and rank = 'head');
  pip uuid := (select id from public.bots where name = 'Pip');
begin
  perform t.expect_error(format(
    $q$insert into public.bots (workspace_id, department_id, name, role_title, rank, avatar, colour)
       values (%L, %L, 'Second', 'Head', 'head', 'owl', 'ink')$q$, ws, head_floor),
    'head_protected', 'cannot insert a second head');

  perform t.expect_error(format(
    $q$select public.save_bot(jsonb_build_object('workspace_id', %L::uuid, 'department_id', %L::uuid,
       'name', 'X', 'role_title', 'Y', 'rank', 'head', 'avatar', 'owl', 'colour', 'ink'))$q$, ws, head_floor),
    'head_protected', 'save_bot cannot add a head');

  perform t.expect_error(format('delete from public.bots where id = %L', head_id),
    'head_protected', 'cannot delete the head');

  perform t.expect_error(format($q$update public.bots set rank = 'worker' where id = %L$q$, head_id),
    'head_protected', 'cannot demote the head');

  perform t.expect_error(format($q$update public.bots set rank = 'head' where id = %L$q$, pip),
    'head_protected', 'cannot promote to head');

  perform t.expect_error(format($q$update public.bots set department_id = %L where id = %L$q$, team_floor, head_id),
    'head_floor_only', 'head cannot leave the head floor');

  perform t.expect_error(format($q$update public.bots set department_id = %L where id = %L$q$, head_floor, pip),
    'head_floor_only', 'only the head sits on the head floor');
end $$;
rollback;

-- Even a superuser session without the seeding flag cannot add a head.
begin;
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  head_floor uuid := (select id from public.departments where workspace_id = ws and kind = 'head');
begin
  perform t.expect_error(format(
    $q$insert into public.bots (workspace_id, department_id, name, role_title, rank, avatar, colour)
       values (%L, %L, 'Second', 'Head', 'head', 'owl', 'ink')$q$, ws, head_floor),
    'head_protected', 'no head insert outside create_workspace');
end $$;
rollback;

-- Editing the Head through save_bot keeps rank and floor even if the payload says otherwise.
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  head_id uuid := (select id from public.bots where workspace_id = ws and rank = 'head');
  team_floor uuid := (select id from public.departments where workspace_id = ws and name = 'Assistant');
  r public.bots;
begin
  select * into r from public.save_bot(jsonb_build_object(
    'id', head_id, 'workspace_id', ws, 'department_id', team_floor, 'rank', 'worker',
    'name', 'June', 'role_title', 'Head of product', 'avatar', 'owl', 'colour', 'ink',
    'instructions', 'New plan', 'app_keys', jsonb_build_array('gmail')));
  perform t.assert(r.rank = 'head', 'head rank kept');
  perform t.assert(r.department_id <> team_floor, 'head floor kept');
  perform t.assert(r.name = 'June' and r.app_keys = '{gmail}', 'editable fields saved');
end $$;
rollback;

-- ---------------------------------------------------------------------------
-- 3. Lobby, leads, app_keys (D3, D5, D16, D21)
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  lobby uuid := (select id from public.departments where workspace_id = ws and kind = 'lobby');
  assistant uuid := (select id from public.departments where workspace_id = ws and name = 'Assistant');
  wren uuid := (select id from public.bots where name = 'Wren');
  r public.bots;
begin
  perform t.expect_error(format($q$update public.bots set department_id = %L where id = %L$q$, lobby, wren),
    'lobby_has_no_bots', 'no bots in the lobby');

  perform t.expect_error(format($q$update public.bots set rank = 'lead' where id = %L$q$, wren),
    '23505', 'a second lead on one floor is rejected by the DB');

  perform t.expect_error(format($q$update public.bots set app_keys = '{*,gmail}' where id = %L$q$, wren),
    '23514', '* cannot be mixed with slugs');
  perform t.expect_error(format($q$update public.bots set app_keys = '{Gmail}' where id = %L$q$, wren),
    '23514', 'slugs are lowercase');
  perform t.expect_error(format($q$update public.bots set app_keys = '{gmail,gmail}' where id = %L$q$, wren),
    '23514', 'no duplicate slugs');

  -- Lead replacement demotes the old Lead (D21).
  select * into r from public.save_bot(jsonb_build_object(
    'id', wren, 'workspace_id', ws, 'department_id', assistant, 'rank', 'lead',
    'name', 'Wren', 'role_title', 'Scheduler', 'avatar', 'bird', 'colour', 'olive',
    'app_keys', jsonb_build_array('*')));
  perform t.assert(r.rank = 'lead', 'wren is now lead');
  perform t.assert((select rank from public.bots where name = 'Pip') = 'worker', 'pip demoted to worker, not deleted');

  -- A brand-new Lead also replaces the current one.
  select * into r from public.save_bot(jsonb_build_object(
    'workspace_id', ws, 'department_id', assistant, 'rank', 'lead',
    'name', 'Nova', 'role_title', 'New lead', 'avatar', 'rabbit', 'colour', 'plum',
    'app_keys', jsonb_build_array('slack', 'gmail')));
  perform t.assert((select rank from public.bots where name = 'Wren') = 'worker', 'wren demoted by new bot');
  perform t.assert(r.app_keys = '{slack,gmail}', 'specific apps stored');
  perform t.assert((select count(*) from public.bots where department_id = assistant and rank = 'lead') = 1, 'exactly one lead');
end $$;
rollback;

-- ---------------------------------------------------------------------------
-- 4. Departments: create, reorder, delete, protections (D5)
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  lobby uuid := (select id from public.departments where workspace_id = ws and kind = 'lobby');
  head_floor uuid := (select id from public.departments where workspace_id = ws and kind = 'head');
  assistant uuid := (select id from public.departments where workspace_id = ws and name = 'Assistant');
  research uuid := (select id from public.departments where workspace_id = ws and name = 'Research');
  d public.departments;
begin
  select * into d from public.create_department(ws, '  Content ', 'clay', 'pen', 'Writing');
  set constraints all immediate; set constraints all deferred; -- flush commit-time checks now
  perform t.assert(d.name = 'Content', 'name trimmed');
  perform t.assert(d.position = 3, 'new floor goes just below the head');
  perform t.assert((select position from public.departments where id = head_floor) = 4, 'head moved up');

  perform t.expect_error(format($q$select public.create_department(%L, 'content', 'clay', 'pen', '')$q$, ws),
    '23505', 'floor names are unique per workspace (case-insensitive)');

  -- Reorder: list is top to bottom.
  perform public.reorder_departments(ws, array[assistant, d.id, research]);
  set constraints all immediate; set constraints all deferred; -- flush commit-time checks now
  perform t.assert((select position from public.departments where id = assistant) = 3, 'assistant on top');
  perform t.assert((select position from public.departments where id = research) = 1, 'research at bottom');

  perform t.expect_error(format('select public.reorder_departments(%L, array[%L, %L]::uuid[])', ws, assistant, research),
    'reorder_mismatch', 'reorder must list every team floor');
  perform t.expect_error(format('select public.reorder_departments(%L, array[%L, %L, %L]::uuid[])', ws, assistant, research, head_floor),
    'reorder_mismatch', 'reorder cannot include the head floor');

  perform t.expect_error(format('update public.departments set position = 7 where id = %L', research),
    'floor_order_invalid', 'gaps in floor order are rejected', true);
  perform t.expect_error(format('update public.departments set position = 0 where id = %L', research),
    '23505', 'two floors cannot share a position', true);

  perform t.expect_error(format('delete from public.departments where id = %L', head_floor),
    'system_floor_protected', 'head floor cannot be deleted');
  perform t.expect_error(format('delete from public.departments where id = %L', lobby),
    'system_floor_protected', 'lobby cannot be deleted');
  perform t.expect_error(format($q$update public.departments set kind = 'team' where id = %L$q$, lobby),
    'floor_kind_immutable', 'floor kind cannot change');
  perform t.expect_error(format($q$select public.delete_department(%L, 'move', null)$q$, head_floor),
    'system_floor_protected', 'delete_department refuses system floors');
end $$;
rollback;

-- Delete with move: Lead conflict demotes the incoming Lead, floors compact.
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  assistant uuid := (select id from public.departments where workspace_id = ws and name = 'Assistant');
  research uuid := (select id from public.departments where workspace_id = ws and name = 'Research');
begin
  perform t.expect_error(format($q$select public.delete_department(%L, null, null)$q$, assistant),
    'bots_action_required', 'must choose move or delete when bots exist');
  perform t.expect_error(format($q$select public.delete_department(%L, 'move', %L)$q$, assistant, assistant),
    'invalid_move_target', 'cannot move bots to the floor being deleted');

  perform public.delete_department(assistant, 'move', research);
  set constraints all immediate; set constraints all deferred; -- flush commit-time checks now
  perform t.assert(not exists (select 1 from public.departments where id = assistant), 'floor deleted');
  perform t.assert((select department_id from public.bots where name = 'Pip') = research, 'pip moved');
  perform t.assert((select rank from public.bots where name = 'Pip') = 'worker', 'incoming lead demoted');
  perform t.assert((select rank from public.bots where name = 'Moss') = 'lead', 'existing lead kept');
  perform t.assert((select position from public.departments where id = research) = 1, 'floors compacted');
  perform t.assert((select position from public.departments where workspace_id = ws and kind = 'head') = 2, 'head compacted');
end $$;
rollback;

-- Delete with delete: bots go with the floor.
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  research uuid := (select id from public.departments where workspace_id = ws and name = 'Research');
begin
  perform public.delete_department(research, 'delete', null);
  set constraints all immediate; set constraints all deferred; -- flush commit-time checks now
  perform t.assert(not exists (select 1 from public.bots where name in ('Moss', 'Fen')), 'bots deleted');
end $$;
rollback;

-- ---------------------------------------------------------------------------
-- 5. Workspace guards and settings (D22)
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000a');
do $$
declare
  ws uuid := (select id from public.workspaces where name = 'Acme HQ');
  research uuid := (select id from public.departments where workspace_id = ws and name = 'Research');
begin
  update public.workspaces set office_open_at = 'last', last_floor_id = research where id = ws;
  perform t.assert((select last_floor_id from public.workspaces where id = ws) = research, 'last floor saved');

  perform t.expect_error(format($q$update public.workspaces set owner_id = '00000000-0000-0000-0000-00000000000b' where id = %L$q$, ws),
    'owner_immutable', 'owner cannot change');
  perform t.expect_error(format($q$update public.workspaces set office_open_at = 'top' where id = %L$q$, ws),
    '23514', 'office_open_at is ground|last');

  -- Deleting the last floor falls back to null (ground floor).
  perform public.delete_department(research, 'delete', null);
  set constraints all immediate; set constraints all deferred; -- flush commit-time checks now
  perform t.assert((select last_floor_id from public.workspaces where id = ws) is null, 'deleted floor clears last_floor_id');
end $$;
rollback;

-- ---------------------------------------------------------------------------
-- 6. RLS: user B sees nothing of A's and cannot write into it
-- ---------------------------------------------------------------------------
begin;
select t.as_user('00000000-0000-0000-0000-00000000000b');
select public.create_workspace('Bee Co', 'leaf', t.team());
do $$
declare
  a_ws uuid;
  a_floor uuid;
  b_ws uuid := (select id from public.workspaces where name = 'Bee Co');
  b_floor uuid := (select id from public.departments where workspace_id = b_ws and name = 'Research');
begin
  perform t.assert(not exists (select 1 from public.workspaces where name = 'Acme HQ'), 'B cannot see A workspace');
  perform t.assert((select count(*) from public.bots) = 5, 'B sees only own bots');

  reset role;
  select id into a_ws from public.workspaces where name = 'Acme HQ';
  select id into a_floor from public.departments where workspace_id = a_ws and name = 'Research';
  perform t.as_user('00000000-0000-0000-0000-00000000000b');

  perform t.expect_error(format(
    $q$insert into public.bots (workspace_id, department_id, name, role_title, rank, avatar, colour)
       values (%L, %L, 'Spy', 'Spy', 'worker', 'cat', 'ink')$q$, a_ws, b_floor),
    'floor_not_in_workspace', 'B cannot insert a bot into A workspace');

  update public.bots set name = 'Hacked' where workspace_id = a_ws;
  delete from public.bots where workspace_id = a_ws and rank <> 'head';
  reset role;
  perform t.assert(not exists (select 1 from public.bots where name = 'Hacked'), 'B cannot update A bots (RLS)');
  perform t.assert((select count(*) from public.bots where workspace_id = a_ws) = 5, 'B cannot delete A bots (RLS)');
  perform t.as_user('00000000-0000-0000-0000-00000000000b');

  perform t.expect_error(format('select public.create_department(%L, %L, %L, %L, %L)', a_ws, 'X', 'sky', 'pen', ''),
    'workspace_not_found', 'B cannot add floors to A workspace');


  perform t.expect_error(format('update public.workspaces set last_floor_id = %L where id = %L', a_floor, b_ws),
    'floor_not_in_workspace', 'last floor must be in the same workspace');
end $$;
rollback;

-- anon cannot create workspaces.
begin;
set local role anon;
select t.expect_error($q$select public.create_workspace('X', 'leaf', t.team())$q$, '42501', 'anon cannot call create_workspace');
rollback;

-- ---------------------------------------------------------------------------
-- 7. Workspace cascade delete still works (guards allow system rows to go)
-- ---------------------------------------------------------------------------
begin;
do $$
declare ws uuid := (select id from public.workspaces where name = 'Acme HQ');
begin
  delete from public.workspaces where id = ws;
  perform t.assert(not exists (select 1 from public.departments where workspace_id = ws), 'cascade removed floors');
  perform t.assert(not exists (select 1 from public.bots where workspace_id = ws), 'cascade removed bots incl. head');
end $$;
rollback;

\o
select 'team invariants: all passed' as result;
