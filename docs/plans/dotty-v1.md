# Dotty v1: Design Spec

> Phase: **DESIGN**. This document is the source of truth for Build. It contains no production code. Type and table sketches are contracts, not implementations.
> Status: **Draft, open questions resolved (D21–D22), awaiting Build go-ahead** · 2026-11-30

---

## 0. Decisions log

Build is held to these decisions. A change needs a new row; never edit an old one in place.

| ID | Decision | Why |
|---|---|---|
| D1 | One user owns a workspace. Workspace = one **building**; department = one **floor**. | Matches the mental model and keeps RLS simple (one owner per workspace). |
| D2 | Stack: Next.js (App Router) on Vercel; Supabase Auth, Postgres, Realtime, Cron; AI SDK + Claude via **Vercel AI Gateway**; Composio; Browserbase; Upstash Box; own GitHub App; Vercel Chat SDK; React Three Fiber; shadcn/ui; zod. | Given by the user. |
| D3 | Hierarchy: exactly **one Head** per workspace on the top floor. Each department has **at most one Lead** plus N Workers. Head and Leads can assign tasks to any bot on any floor. | Clear chain of command. Leads are optional so a department can exist before it is staffed. |
| D4 | The Head is created with the workspace. It cannot be deleted or added again, and that is **enforced in the DB** (partial unique index + trigger), not only in the UI. | The DB is the only layer that cannot be bypassed. |
| D5 | The top floor is the **Head floor** (system department `kind='head'`). It is not reorderable, deletable or listed in the department dialog. The ground floor is the **Lobby** (`kind='lobby'`, no bots, also fixed). User departments live between them. | Both ends are anchored, so reordering only touches the middle. |
| D6 | Starter departments seeded on workspace create: Assistant, Research, Content, Engineering, each with a Lead + 1 Worker. | Matches the user's plan. Seeded in one transaction (see §9.4). |
| D7 | **Human-in-the-loop gate:** any tool tagged `send · pay · publish · delete · merge` creates an approval card and pauses. Only the approved payload (`edited ?? original`) runs. | Non-negotiable safety rule from the plan. |
| D8 | Department and bot forms use **shadcn `Field`** components with **zod** schemas. The same schema validates the client form and the server action. | One source of validation truth. |
| D9 | Office viewport = **elevator**: about 4 floors visible; ▲/▼, scroll or team-list click glide one floor or straight to a target; "▲ N more above / ▼ N more below" hints at the edges. | User spec. See §6.3 for spacing feedback. |
| D10 | Office always opens at the **bottom** (garden + lobby). | User spec. |
| D11 | Render tiers: floors in view **±1** are fully drawn; every other floor is a plain slab. | Keeps draw calls flat as floor count grows. |
| D12 | Floor gap reduced from 1.0× to **0.7×** floor height (a single `FLOOR_GAP` token). | User request. Reasoning in §6.3. |
| D13 | Chat: **one continuous thread per bot**. Drawer on web, plus Telegram. | Each bot keeps a memory the user can scroll back through. |
| D14 | **"New chat"** inserts a divider row `── new chat · <date> ──` in the same thread. Model context = messages **after the latest divider**. Messages are **never deleted or edited**. | Gives the bot a fresh context while keeping a full audit trail. |
| D15 | A bot's questions arrive as **question cards**. The answer comes only from the card's reply box and is bound to that `question_id`. Normal chat messages stay normal messages and never resolve a question. | Stops a casual message from being read as an answer to a pending question. |
| D16 | **App tools are per bot, not per role.** `bots.app_keys text[]` holds Composio toolkit slugs or the sentinel `'*'` (= all connected apps, resolved at run time). `appToolsFor(workspaceId, appKeys)` returns only tools for apps that are both selected **and** connected. `botUsesApps` is removed. Defaults: Head `{}`, Lead `{'*'}`, Worker `{'*'}`. A bot missing an app calls `request_app_access`, which raises a Waiting-on-me card: **Give access**, **Hand it to <bot>**, or **Connect <app>** if the app is not connected. A bot can **never** grant itself access: only the user's decide action writes `app_keys`. | Per-bot choice is clearer and safer than a role rule. `'*'` stays dynamic as apps are connected. Asking beats failing. |
| D17 | "Quick ask the Head": a global ⌘K / header input that posts **into the Head's own thread** and opens the drawer on it. There is no separate thread type. | Keeps D13 true (one thread per bot) and needs no new model. |
| D18 | Scheduled runs use Supabase Cron → a run-dispatch route. A morning recap ("while you slept") summarises runs since the user's last active time. | Uses the stack already chosen. No extra job runner in v1. |
| D19 | GitHub actions use Dotty's **own GitHub App**, not a Composio toolkit. PR merge is approval-gated (D7). | Fine-grained repo permissions and a clean audit trail. |
| D20 | Model access through **AI Gateway** with a single env `AI_GATEWAY_API_KEY`. Model ids live in one `lib/ai/models.ts` map. | Lets us swap models or providers in one place. The key is provided by the user. |
| D21 | **Lead replacement demotes, never deletes.** Saving a bot as Lead on a floor that already has one turns the old Lead into a Worker on the same floor, in the same transaction. Confirms §3.3 and D5 (fixed lobby + head floor). | Reversible, and no work or chat history is lost. Confirmed by the user. |
| D22 | **Office opening floor is a setting** (refines D10). `Open office at`: **Ground floor** (default, D10 behaviour) or **Last floor I viewed**. The last floor is saved per workspace when the elevator settles (debounced 1s). If that floor was deleted, the office falls back to the ground floor. | Keeps the calm default while letting heavy users return to where they work. Confirmed by the user as a v1 feature. |

**Note on originality.** The two referenced repos were read for orientation only. Its README says the reference app is free for personal use and needs a licence for commercial use. This spec, its names and its structure are written fresh. Do not copy code from it.

---

## 1. Executive summary

Dotty is a hosted web app where one person runs a team of AI bots shown as a calm, low-poly isometric office building. Bots live on department floors, chat with the user, run on schedules, delegate to one another, and **never take an irreversible outward action without approval**.

v1 delivers, in this build order:

1. **Foundation**: auth, workspace + seeded building, DB with RLS and the Head invariants.
2. **Team editing**: department and bot dialogs (shadcn Field + zod), reorder, delete-with-move.
3. **Office 3D**: elevator viewport, render tiers, team-list sync.
4. **Chat (Step A)**: per-bot threads, New chat divider, question cards, quick ask Head, AI Gateway.
5. **Per-bot app tools (D16)**: Composio toolkits per bot, access-request cards.
6. Approvals inbox, schedules + recap, Telegram, Engineering sandbox + GitHub PRs.

Steps 1–5 are fully specified here. Step 6 is specified at the contract level so the earlier steps leave room for it.

---

## 2. Information architecture

```
/                       marketing / sign-in
/signup                 sign up → /onboarding
/onboarding             create workspace (name + icon)
/w/[slug]               OFFICE (default)  ── 3D building + team list + drawers
   ?bot=<id>            chat drawer open on bot
   ?floor=<id>          elevator targeted at floor
/w/[slug]/inbox         Waiting on me (approvals, questions, access requests)
/w/[slug]/recaps        "While you slept" history
/w/[slug]/settings      workspace (incl. "Open office at", D22) · connected apps (Composio) · Telegram · GitHub · billing caps
```

Office page regions:

| Region | Content |
|---|---|
| Header | workspace icon/name · quick-ask-Head input (D17) · Inbox badge · avatar menu |
| Left rail (team list) | Floors top→bottom, bots under each, status dot. Click floor → elevator glide; click bot → chat drawer. "+ Department", "+ Bot". |
| Canvas | R3F building, elevator controls ▲/▼ and edge hints |
| Right drawer | Bot chat (thread, question cards, approval cards inline) |

---

## 3. User flows

### 3.1 Sign up → building
```
Sign up (Supabase Auth) → /onboarding → [name, icon] → server action createWorkspace
  └─ TX: workspace → lobby floor → 4 starter floors → head floor → Head bot → leads/workers
→ /w/[slug] (camera at garden + lobby, D10)
```

### 3.2 Add / edit department
```
"+ Department" → dialog(name, tint, description, icon) → zod → upsertDepartment
  → inserted just below the Head floor (top of user floors) → Realtime → canvas + list update
Reorder: drag in team list (or ▲▼ in dialog) → reorderDepartments(ids[]) → single TX rewrite of positions
Delete: dialog → if bots>0 → choose "Move bots to <floor>" | "Delete bots" → deleteDepartment
```

### 3.3 Add / edit bot
```
"+ Bot" → dialog(name, role title, floor, Lead|Worker, avatar, colour, instructions, apps, schedule?)
  if Lead && floor already has Lead → inline warning "Replaces <Name> as Lead (becomes Worker)"
  → zod → upsertBot → TX: demote existing lead (if any) → write bot
```
Replaced Leads are **demoted to Worker**, not deleted (D21, confirmed).

### 3.4 Chat
```
Open bot → drawer loads thread (paged, newest last)
User sends → messages row(role=user) → POST /api/chat/[botId] → stream assistant
  context = system(bot) + messages after latest divider (D14)
Bot needs input → ask_user tool → question card (status=open) → run pauses
  User answers in card → answerQuestion(questionId, text) → run resumes
Bot needs a gated action → approval card → approve / edit / reject
Bot needs an app → request_app_access → access card (D16)
"New chat" → divider row; nothing deleted
```

### 3.5 Access request (D16)
```
Bot tool call needs toolkit X not in its effective set
  → request_app_access({app:X, reason})
     ├─ X connected      → card: [Give access] [Hand it to <bot with X>] [Dismiss]
     └─ X not connected  → card: [Connect X] (Composio OAuth) → then card shows Give access
  User action → decideAccess() (server, owner only) → updates bots.app_keys or reassigns task
  → run resumes (with new tools) or ends with "handed to <bot>"
```

---

## 4. Wireframes (text)

### 4.1 Office
```
┌───────────────────────────────────────────────────────────────────────────┐
│ ◐ Acme HQ        [ Ask the Head…                     ⌘K ]   Inbox ③   (K) │
├───────────────┬───────────────────────────────────────────────────────────┤
│ TEAM          │                     ▲ 3 more above                        │
│ ▸ Head floor  │          ┌──────────────────────────┐                     │
│   ● Ada  Head │          │  Content     ◯ ◯ ◯       │  ← fully drawn      │
│ ▸ Engineering │          └──────────────────────────┘                     │
│   ● Lin  Lead │        ┌──────────────────────────┐                       │
│   ○ Bo        │        │  Research    ◯ ◯         │                       │
│ ▸ Content     │        └──────────────────────────┘                       │
│ ▸ Research    │      ┌──────────────────────────┐                         │
│ ▸ Assistant   │      │  Assistant   ◯ ◯         │                         │
│ ▸ Lobby       │      └──────────────────────────┘                         │
│               │    ┌──────────────────────────┐                           │
│ + Department  │    │  Lobby  🌿 garden        │                    [▲]    │
│ + Bot         │    └──────────────────────────┘                    [▼]    │
│               │                     (ground — no more below)              │
└───────────────┴───────────────────────────────────────────────────────────┘
```

### 4.2 Bot dialog
```
┌ New bot ─────────────────────────────────────────┐
│ Avatar [◉ ◉ ◉ ◉ ◉ ▸]   Colour [● ● ● ● ●]        │
│ Name        [ Lin                       ]         │
│ Role title  [ Senior developer          ]         │
│ Floor       [ Engineering            ▾ ]         │
│ Position    (•) Worker  ( ) Lead                  │
│   ⚠ Lin will replace Bo as Lead. Bo becomes Worker│
│ Instructions                                      │
│ [                                          ]      │
│ Apps        [✓] All connected apps (dynamic)      │
│             [ ] Gmail  [ ] Slack  [ ] Calendar    │  ← disabled while "All" is on
│             No apps connected? → Connect apps     │
│ Schedule    [ Off ▾ ] (Daily 07:00 · Weekdays …)  │
│ Model       [ Default ▾ ]                         │
│                               [Cancel] [Save bot] │
└───────────────────────────────────────────────────┘
```
On the Head bot the dialog hides Floor/Position/Delete and shows "Head of <workspace>".

### 4.3 Department dialog
```
┌ Edit department ───────────────────────────────┐
│ Name         [ Research                 ]       │
│ Floor tint   [● ● ● ● ● ● ●]  (cream palette)   │
│ Icon         [🔍 ▾]                             │
│ Description  [ Web browsing, price watching ]   │
│ Floor order  [▲] [▼]   (position 3 of 6)        │
│ ─────────────────────────────────────────────── │
│ [Delete department…]           [Cancel] [Save]  │
└─────────────────────────────────────────────────┘
Delete (has 3 bots) → ( ) Move bots to [Content ▾]   ( ) Delete 3 bots
                      Type "Research" to confirm    [Delete]
```

### 4.4 Chat drawer
```
┌ ● Lin · Engineering Lead          [New chat] [×]┐
│  …older messages (dimmed, not in context)…      │
│ ───────── new chat · 30 Nov 2026 ─────────      │
│ You: Fix the login redirect bug                 │
│ Lin: On it. Opening a sandbox…                  │
│ ┌ ? Question ───────────────────────────────┐   │
│ │ Which branch should I base off: main or    │   │
│ │ develop?                                   │   │
│ │ [ reply…                         ] [Send]  │   │
│ └────────────────────────────────────────────┘   │
│ ┌ ⚠ Approval · open PR ──────────────────────┐  │
│ │ Title / diff summary preview                │  │
│ │ [Approve] [Edit] [Reject]                   │  │
│ └─────────────────────────────────────────────┘  │
│ [ Message Lin…                          ] [➤]   │
└─────────────────────────────────────────────────┘
```

### 4.5 Access card (D16)
```
┌ 🔑 Lin needs Slack ─────────────────────────────┐
│ "To post the release note in #eng"              │
│ [Give Lin access to Slack] [Hand it to Mo ▾]    │
└─────────────────────────────────────────────────┘
Not connected →  [Connect Slack]
```

---

## 5. UI layout

- Grid: `header 56px` / `rail 280px | canvas 1fr | drawer 420px (overlay < 1280px)`.
- Mobile (<768px): rail collapses into a sheet; the canvas stays; the drawer is full screen. ▲/▼ are bottom-right thumb targets (44px).
- Drawer and dialogs are shadcn `Sheet` / `Dialog`. The team list uses dnd-kit for reorder, with keyboard reorder via ▲▼ in the dialog.

---

## 6. UX decisions

### 6.1 Forms
- Validate on blur, then on change once a field has shown an error. Disable submit only while pending.
- Server errors map back to fields through the zod `fieldErrors` shape.

### 6.2 Head invariants in the UI
- The Head has no Delete button, and "Head" is never a Position option. The UI still relies on DB errors (D4) as the final guard and shows them as toasts.

### 6.3 Elevator: feedback on spacing and visible floors

**Spacing.** I agree with reducing the gap. Recommend `FLOOR_GAP = 0.7 × FLOOR_HEIGHT`, down from 1.0. Below about 0.55 the isometric camera (≈35° elevation) cannot see desks between slabs and floors read as a solid tower. Keep it as one token so it can be tuned visually.

**Better option: 4 floors plus a peek.** Show 4 full floors with a **~30% sliver of the next floor** at the top or bottom edge. The sliver tells the user there is more in that direction even before they read the "▲ 3 more above" text. The cost is nothing, since that floor is already in the ±1 drawn tier.

**Glide.** Animate the camera Y with a critically damped spring (~350ms, no overshoot), not the building. Moving the camera keeps world positions stable for raycasting and Realtime updates. Scroll is debounced to **one floor per gesture** (wheel delta accumulator + 250ms lock). This stops trackpads from skipping floors.

**Jump from list.** Glide straight to the target. If it is more than 6 floors away, fade-cross through the gap (150ms dip) instead of a long scroll. A long glide past 20 floors feels slow.

**Opening floor (D22).** Default is the bottom (garden + lobby, D10). In Settings, "Open office at → Last floor I viewed" makes the office reopen on `workspaces.last_floor_id`. The value is written when a glide settles (1s debounce, so riding past floors doesn't write), never on every frame. A `?floor=` deep link always wins over the setting. A deleted floor falls back to the ground floor (`on delete set null`).

**Render tiers (D11).** `full` = window ±1 floor (about 6 floors max). Everything else uses `slab` = one instanced box with the floor tint and a label sprite. Bots on slab floors are not mounted. This bounds draw calls to roughly 6 × (desks + avatars) whatever the floor count.

### 6.4 Chat
- **Agree with D15 (question card replies).** It prevents ambiguity and lets a run resume deterministically on a specific `question_id`.
- **Agree with D14 (New chat divider).** Store the divider as a normal `messages` row with `kind='divider'`. The context loader selects `created_at > last_divider.created_at`. Older messages render at 60% opacity with the label "not in context".
- Open question cards stay pinned at the bottom of the drawer until answered, even after a New chat. Their run is still waiting on them.
- Pending approvals and questions also appear in the Inbox. Both views share one source row (`inbox_items`).

---

## 7. Component architecture

```
app/w/[slug]/page.tsx (server: load workspace snapshot)
└─ OfficeShell (client; Realtime provider)
   ├─ Header ─ QuickAskHead
   ├─ TeamRail
   │   ├─ FloorListItem* ─ BotListItem*
   │   ├─ DepartmentDialog (shared create/edit)
   │   └─ BotDialog        (shared create/edit)
   │        └─ AppAccessField (uses useConnectedApps)
   ├─ OfficeCanvas (R3F, dynamic import, ssr:false)
   │   ├─ ElevatorCamera (spring, target floor index)
   │   ├─ Garden
   │   ├─ Floor* (tier: full | slab)
   │   │   ├─ FloorSlab, FloorLabel
   │   │   └─ Desk* ─ BotAvatar ─ StatusRing   (full tier only)
   │   └─ ElevatorControls (DOM overlay: ▲ ▼, edge hints)
   └─ ChatDrawer
       ├─ ThreadList ─ MessageItem | DividerItem | QuestionCard | ApprovalCard | AccessCard
       └─ Composer
```

State:
- **Server state**: TanStack Query keyed by workspace, with Supabase Realtime invalidating the matching keys.
- **UI state**: one small zustand store: `elevatorIndex`, `drawerBotId`, `dialog`. It is synced to the URL (`?floor`, `?bot`) so deep links work.
- Floor index is derived from `departments.position`. The 3D layer never reads the DB directly.

---

## 8. Design system ("field notes")

| Token | Value | Use |
|---|---|---|
| `--paper` | `#F6F1E6` | app background |
| `--paper-2` | `#EFE7D6` | rail, cards |
| `--ink` | `#2B2A26` | text |
| `--ink-2` | `#6B665C` | secondary text |
| `--rule` | `#D9CFBB` | borders, dividers |
| `--accent` | `#C8553D` | primary actions, Head ring |
| `--ok` / `--warn` / `--wait` | `#5B8C5A` / `#D9A441` / `#4A78A8` | status rings |
| Floor tints | sage `#CFD8C2`, clay `#E6C9B5`, sky `#C9D6E0`, butter `#EDE0B0`, lilac `#D8CFE0`, stone `#D6D1C7`, moss `#BFC9A8` | `departments.tint` enum |
| Type | Inter (UI), "IBM Plex Mono" (labels, timestamps) | |
| Radius | 10px cards, 6px inputs | |
| 3D | flat-shaded MeshLambert, 1 directional + hemisphere light, no shadows beyond a baked contact shadow | calm look and cheap rendering |

Status ring states: `idle` (rule), `working` (ok, slow pulse), `waiting_on_me` (wait, steady), `error` (warn), `scheduled` (dashed). Dark mode inverts paper and ink, and the floor tints drop to 70% lightness.

---

## 9. Database schema (Supabase Postgres)

Every table has `workspace_id` and RLS `workspace_id in (select id from workspaces where owner_id = auth.uid())`. Service-role code (runs, cron) bypasses RLS and always filters by `workspace_id` explicitly.

### 9.1 Core tables
```
workspaces(id uuid pk, owner_id uuid → auth.users, name text, slug text unique, icon text,
           timezone text default 'UTC', last_seen_at timestamptz,
           office_open_at text not null default 'ground' check in ('ground','last'),   -- D22
           last_floor_id uuid null → departments on delete set null,                    -- D22
           created_at)

departments(id uuid pk, workspace_id fk, name text, kind text check in ('head','lobby','team'),
            tint text, icon text, description text, position int,
            unique(workspace_id, position) deferrable initially deferred,
            unique(workspace_id, kind) where kind in ('head','lobby'))
   -- position: 0 = lobby, max = head. team floors in between.

bots(id uuid pk, workspace_id fk, department_id fk on delete restrict,
     name text, role_title text,
     rank text check in ('head','lead','worker'),
     avatar text, colour text, instructions text,
     app_keys text[] not null default '{}',              -- D16
     model text null, schedule_cron text null,
     status text default 'idle', created_at, updated_at)
```

### 9.2 Invariants (D3, D4, D16)
| Rule | Enforcement |
|---|---|
| Exactly one Head per workspace | `unique index on bots(workspace_id) where rank='head'` + trigger `bots_guard`: block `DELETE` of head; block `UPDATE` of `rank` from or to `'head'`; block `INSERT rank='head'` unless `current_setting('dotty.seeding', true)='on'` (set only inside `create_workspace()`). |
| Head lives on the head floor | `bots_guard` checks `department.kind='head' ⇔ rank='head'`. |
| One Lead per department | `unique index on bots(department_id) where rank='lead'`. The replace flow demotes then promotes inside one TX. |
| Head/lobby floors fixed | trigger `departments_guard`: no delete or rename of `kind` for head/lobby; reorder only within team range. |
| `app_keys` well-formed | `check (app_keys = '{}' or app_keys = '{*}' or not ('*' = any(app_keys)))`. `'*'` is never mixed with slugs. Slugs are `^[a-z0-9_]+$`. |
| Head app default | `create_workspace()` seeds Head with `'{}'`. The Head can still be given apps later by the user. |

### 9.3 Chat, work, approvals
```
threads(id, workspace_id, bot_id unique)                         -- one per bot (D13)

messages(id, workspace_id, thread_id fk, role text in ('user','assistant','tool','system'),
         kind text in ('text','divider','card') default 'text',
         content jsonb,                  -- AI SDK UIMessage parts
         inbox_item_id uuid null,        -- for kind='card'
         channel text in ('web','telegram') default 'web',
         created_at)
   -- no UPDATE/DELETE policy for authenticated role (D14 "never delete")
   index (thread_id, created_at)

tasks(id, workspace_id, title, body, assignee_bot_id, created_by_bot_id null,
      status in ('todo','doing','waiting','done','failed'), parent_task_id null, created_at)

runs(id, workspace_id, bot_id, task_id null, trigger in ('chat','schedule','delegation'),
     status in ('running','waiting','done','failed'), started_at, ended_at,
     cost_cents int default 0, summary text)

inbox_items(id, workspace_id, bot_id, run_id, kind in ('approval','question','access'),
            status in ('open','approved','rejected','answered','granted','handed_off','dismissed'),
            payload jsonb,          -- approval: {tool, input, preview}; question: {text}; access: {app, reason}
            edited_payload jsonb null, answer text null,
            decided_at, created_at)
   -- status changes only via security-definer fn decide_inbox_item() (owner check inside)

connections(id, workspace_id, provider in ('composio','telegram','github'),
            external_id text, toolkit text null, status, created_at)

recaps(id, workspace_id, period_start, period_end, body jsonb, created_at)
```

### 9.4 Seed (`create_workspace(name, icon)` security-definer)
1. Insert workspace (owner = `auth.uid()`).
2. Insert lobby (pos 0), Assistant(1), Research(2), Content(3), Engineering(4), Head floor(5).
3. `set_config('dotty.seeding','on',true)` → insert Head bot `rank='head', app_keys='{}'` → reset.
4. For each starter department: Lead `app_keys='{*}'` and Worker `app_keys='{*}'` (D16 defaults).
5. Insert a `threads` row per bot.

Starter instructions per bot are seeded from a constants file (`lib/team/starters.ts`) that the SQL function receives as JSON. Keeping them in code makes them easy to review.

---

## 10. API design

Mutations are **Next.js server actions** (typed and zod-validated). Streaming and webhooks use **route handlers**.

### 10.1 Server actions
| Action | Input (zod) | Notes |
|---|---|---|
| `createWorkspace` | `{name 1–40, icon}` | calls `create_workspace()` |
| `upsertDepartment` | `DepartmentSchema` | new → inserted at the top of team floors |
| `reorderDepartments` | `{ids: uuid[]}` (team floors only) | one TX, deferred unique |
| `deleteDepartment` | `{id, botsAction: 'move'\|'delete', targetDepartmentId?}` | refine: target required when `move`, ≠ id |
| `upsertBot` | `BotSchema` | lead-replace handled in a TX |
| `deleteBot` | `{id}` | DB rejects the Head |
| `newChat` | `{botId}` | inserts divider |
| `updateWorkspaceSettings` | `{name?, icon?, timezone?, officeOpenAt?: 'ground'\|'last'}` | D22 |
| `saveLastFloor` | `{departmentId: uuid}` | debounced from client; no-op unless `office_open_at='last'` |
| `answerQuestion` | `{inboxItemId, text 1–4000}` | must be `kind='question' & open` |
| `decideApproval` | `{inboxItemId, decision:'approve'\|'reject', editedPayload?}` | |
| `decideAccess` | `{inboxItemId, decision:'grant'\|'handoff'\|'dismiss', toBotId?}` | **the only writer** of `app_keys` outside the bot dialog |

### 10.2 zod schemas (contract)
```
DepartmentSchema = { id?: uuid, name: string.trim 1..32 (unique per workspace, checked server),
                     tint: enum(FLOOR_TINTS), icon: string, description?: string ≤140 }

BotSchema = { id?: uuid, name: trim 1..32, roleTitle: trim 1..48,
              departmentId: uuid, rank: enum('lead','worker'),     // 'head' never accepted
              avatar: enum(AVATARS), colour: enum(BOT_COLOURS),
              instructions: string ≤ 4000,
              appKeys: union( literal(['*']), array(slug).max(50) ),   // D16
              model?: enum(MODEL_IDS), scheduleCron?: preset enum | null }
  .superRefine: if editing Head → only name/roleTitle/avatar/colour/instructions/appKeys/model/schedule allowed
```

### 10.3 Routes
| Route | Purpose |
|---|---|
| `POST /api/chat/[botId]` | AI SDK `streamText` → UI message stream. Loads context after the last divider and persists user + assistant messages. |
| `GET /api/composio/toolkits` | connected toolkits for the workspace (feeds AppAccessField) |
| `POST /api/composio/connect` | start OAuth for a toolkit → redirect URL |
| `POST /api/cron/dispatch` | Supabase Cron → due scheduled bots → runs |
| `POST /api/cron/recap` | morning recap per workspace in its timezone |
| `POST /api/telegram` | Chat SDK webhook |
| `POST /api/github/webhook` | GitHub App events |

### 10.4 Tools contract (`lib/agents/tools.ts`), D16
```
toolsFor(bot, ctx) =
   coreTools(bot)                       // ask_user, request_app_access, create_task, assign_task*, note
 ∪ appToolsFor(ctx.workspaceId, bot.app_keys)
 ∪ builtinTools(bot)                    // browse (Research), sandbox+github (Engineering) - by department capability flag, not role

appToolsFor(workspaceId, appKeys): Promise<ToolSet>
  connected = composio connected toolkits for user `ws_<workspaceId>`
  selected  = appKeys == ['*'] ? connected : appKeys ∩ connected
  if selected empty → {}
  return composio tools for `selected`, each write tool wrapped by gate() (D7)

request_app_access({ app: slug, reason: string })
  → inbox_items(kind='access', payload {app, reason, connected: bool, candidates: bot ids having app})
  → run status 'waiting'; returns "Asked <user> for access to <app>."
```
*`assign_task` is available only to `rank in ('head','lead')`. This is a delegation rule, not app access, so the rank check stays here.

- `botUsesApps` is **deleted**. No role-based app logic remains.
- `decideAccess(grant)` adds the slug to `app_keys` (if it is `'{*}'` the app is already covered, so the card would never have appeared). Then it resumes the run, and `toolsFor` is rebuilt on resume.
- `decideAccess(handoff)` creates a task for `toBotId` with the original context, then marks the run `done` with summary "handed to <bot>".
- The system prompt tells every bot: "If you need an app you don't have, call `request_app_access`. Never claim to have done something you could not do."

---

## 11. Folder structure

```
app/
  (auth)/signup, (auth)/login
  onboarding/
  w/[slug]/ page.tsx · inbox/ · recaps/ · settings/
  api/ chat/[botId] · composio/* · cron/* · telegram · github/webhook
components/
  ui/                 shadcn (incl. field)
  office/             OfficeCanvas, Floor, Desk, BotAvatar, StatusRing, ElevatorCamera, ElevatorControls, Garden
  team/               TeamRail, DepartmentDialog, BotDialog, AppAccessField
  chat/               ChatDrawer, ThreadList, MessageItem, DividerItem, QuestionCard, ApprovalCard, AccessCard, Composer
lib/
  supabase/           server.ts, client.ts, types.ts (generated)
  schemas/            department.ts, bot.ts, chat.ts         (zod, shared client/server)
  actions/            workspace.ts, department.ts, bot.ts, chat.ts, inbox.ts
  agents/             tools.ts, prompts.ts, context.ts (divider-aware loader), run.ts
  integrations/       composio.ts (appToolsFor, gate), browserbase.ts, upstash-box.ts
  github/             app.ts, tools.ts
  ai/                 models.ts (gateway model map)
  office/             layout.ts (floor index ↔ Y, FLOOR_GAP, tiers), elevator-store.ts
  team/               starters.ts, constants.ts (tints, avatars, colours)
supabase/
  migrations/         0001_core.sql, 0002_invariants.sql, 0003_chat.sql, 0004_inbox.sql, 0005_seed_fn.sql
  seed.sql            dev-only demo workspace
docs/plans/dotty-v1.md
```

---

## 12. Naming conventions

| Thing | Convention | Example |
|---|---|---|
| Tables / columns | snake_case, plural tables | `inbox_items.edited_payload` |
| DB functions | verb_noun | `create_workspace`, `decide_inbox_item` |
| React components | PascalCase file = component | `BotDialog.tsx` |
| Hooks | `useX` | `useConnectedApps` |
| Server actions | verbNoun, in `lib/actions/<entity>.ts` | `upsertBot` |
| zod schemas | `<Entity>Schema`, inferred type `<Entity>Input` | `BotSchema`, `BotInput` |
| Agent tools | snake_case (model-facing) | `request_app_access` |
| Composio keys | toolkit slug, lowercase | `gmail`, `slack` |
| Bot rank vs role | `rank` = head/lead/worker (structure); `role_title` = free text | |

---

## 13. Security considerations

- **RLS on every table.** `messages` has no update or delete policy. `inbox_items` status changes only through the security-definer `decide_inbox_item` with an owner check.
- **Self-grant impossible (D16).** No agent tool writes `bots.app_keys`. The only writers are `upsertBot` and `decideAccess`, both of which need an authenticated owner session. Tool code runs with the service role but has no code path to that column. Add a test that greps or asserts this.
- **Approval gate (D7).** The gate wraps the tool at construction. The model cannot reach the raw executor. The executed payload is `edited_payload ?? payload.input` from the DB, never from model memory.
- **Prompt injection.** Web, email and Slack content is wrapped as untrusted data in prompts. Gated actions still need approval whatever the model "decides".
- **Secrets.** `AI_GATEWAY_API_KEY`, `COMPOSIO_API_KEY`, `BROWSERBASE_API_KEY`, `UPSTASH_BOX_*`, `GITHUB_APP_*`, `TELEGRAM_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY` are server-only, never `NEXT_PUBLIC_`.
- **Cron and webhook routes** verify a shared secret or signature (Telegram secret token, GitHub HMAC).
- **Cost caps.** Per-workspace daily cents cap checked before each run.

## 14. Performance considerations

- 3D: render tiers (D11), instanced slabs, `frameloop="demand"` (render on camera move or Realtime change only), avatars as low-poly shared geometry + colour uniform.
- Canvas loaded with `dynamic(..., {ssr:false})`. The team rail renders first, so the page is usable before WebGL loads.
- Chat: page messages 50 at a time. Context loader caps at the last divider **and** a token budget (oldest-first trim + rolling summary is a v1.1 item).
- Realtime: one channel per workspace, filtered by `workspace_id`. Invalidate React Query keys instead of patching state by hand.
- `appToolsFor` caches the connected-toolkit list per workspace for 60s. Composio tool schemas are fetched only for the selected toolkits.

## 15. Design risks

| Risk | Impact | Mitigation |
|---|---|---|
| `'*'` gives Leads and Workers every connected app by default | Over-broad access | Write tools are still approval-gated. The dialog shows exactly which apps "All" currently means. |
| Disconnected app left in `app_keys` | Stale config | `appToolsFor` intersects with connected, and the dialog shows a "disconnected" badge. Nothing breaks. |
| Lead replace semantics | Resolved | Demote to Worker (D21). |
| Long-running waits (questions, approvals) on serverless | Timeouts | Runs persist state and end on wait. The decide action re-dispatches the run (resume = new invocation from DB state). |
| Elevator scroll on trackpads | Skipping floors | Gesture accumulator + lock (§6.3). |
| Divider context grows unbounded | Token cost | Token budget trim now, rolling summary later. |
| Reference repo licence | Legal | Fresh implementation; no copied code (§0 note). |

## 16. Build instructions (ordered, each a PR)

1. **Scaffold**: Next.js + Tailwind + shadcn (`field`, dialog, sheet, form inputs), Supabase clients, `.env.example` with every key in §13 (including `AI_GATEWAY_API_KEY`, value left blank for the user).
2. **Migrations 0001–0005** + generated types + pgTAP or SQL tests for every §9.2 invariant.
3. **Onboarding + `create_workspace`** + seed defaults (D6, D16).
4. **Team rail + DepartmentDialog + BotDialog** (zod in `lib/schemas`, shared by actions). AppAccessField reads `/api/composio/toolkits`.
5. **Office canvas**: `lib/office/layout.ts` first (pure, unit tested: index → Y, visible window, hidden-above/below counts, tier per floor), then components.
6. **Chat Step A**: thread, divider, `/api/chat/[botId]` via AI Gateway, QuestionCard + `answerQuestion`, QuickAskHead.
7. **D16 tools**: `lib/integrations/composio.ts` (`appToolsFor`, `gate`), `lib/agents/tools.ts` (`toolsFor`, `request_app_access`), AccessCard + `decideAccess`. Remove any `botUsesApps`.
8. Approvals inbox → cron + recap → Telegram → Engineering sandbox + GitHub App.

## 17. Acceptance criteria

**Workspace & Head**
- [ ] A new workspace has lobby, 4 starter floors and a head floor. The Head is on the head floor with `app_keys={}`. Leads and Workers have `{*}`.
- [ ] A direct SQL `delete from bots where rank='head'` fails. Inserting a second head fails. Changing a bot's rank to or from head fails.

**Departments**
- [ ] Create, edit (name, tint, icon, description) and reorder work and persist. The head and lobby floors cannot be reordered or deleted.
- [ ] Deleting a department with bots requires choosing move or delete. Move keeps the bots, and the target cannot be the deleted floor.

**Bots**
- [ ] Picking Lead on a floor with a Lead shows the warning. On save the old Lead becomes a Worker. There is never more than one Lead (DB-enforced).
- [ ] Invalid input shows field-level errors from the same zod schema on both client and server.
- [ ] The Apps field lists only connected Composio toolkits plus "All connected apps". Choosing All stores `{*}`.

**Office**
- [ ] By default, opens at the garden + lobby. With "Open office at → Last floor I viewed", reopening lands on the last settled floor. A deleted last floor falls back to the ground floor, and `?floor=` overrides both (D22).
- [ ] Riding past floors does not write; only a settled floor is saved.
- [ ] Shows about 4 floors plus a peek. ▲/▼ and scroll move exactly one floor per gesture with a smooth glide.
- [ ] Edge hints show the correct "N more above/below" counts. Clicking a floor in the team list glides to it.
- [ ] With 20 floors, only visible ±1 floors mount desks and avatars. The others are slabs.

**Chat**
- [ ] Each bot has one thread. "New chat" adds a dated divider, and the next model call excludes earlier messages (verified in a test of the context loader). No message is ever deleted.
- [ ] A bot question appears as a card. Only the card reply resolves it, and a normal message does not.
- [ ] Quick ask posts into the Head's thread and opens the drawer.

**App access (D16)**
- [ ] A bot with `{gmail}` gets only Gmail tools. A bot with `{*}` gets newly connected apps without editing.
- [ ] A bot needing Slack without access produces an access card. Give access updates `app_keys` and resumes the run. Hand it to creates a task for the chosen bot. If Slack is not connected, the card shows Connect Slack.
- [ ] There is no tool or code path by which a bot changes `app_keys` (test).
- [ ] `botUsesApps` does not exist in the codebase.
