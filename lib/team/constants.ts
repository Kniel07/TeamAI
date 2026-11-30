/**
 * Single source of truth for the closed sets used across forms, DB payloads and the
 * office renderer. The DB stores these as text; zod enforces membership (spec §8, D8).
 */

export const FLOOR_TINTS = {
  sage: { label: "Sage", hex: "#CFD8C2" },
  clay: { label: "Clay", hex: "#E6C9B5" },
  sky: { label: "Sky", hex: "#C9D6E0" },
  butter: { label: "Butter", hex: "#EDE0B0" },
  lilac: { label: "Lilac", hex: "#D8CFE0" },
  stone: { label: "Stone", hex: "#D6D1C7" },
  moss: { label: "Moss", hex: "#BFC9A8" },
} as const;
export type FloorTint = keyof typeof FLOOR_TINTS;
export const FLOOR_TINT_KEYS = Object.keys(FLOOR_TINTS) as [FloorTint, ...FloorTint[]];

export const BOT_COLOURS = {
  terracotta: { label: "Terracotta", hex: "#C8553D" },
  ochre: { label: "Ochre", hex: "#D9A441" },
  olive: { label: "Olive", hex: "#7A8B4F" },
  teal: { label: "Teal", hex: "#3F8A84" },
  slate: { label: "Slate", hex: "#4A78A8" },
  plum: { label: "Plum", hex: "#8A5A83" },
  rose: { label: "Rose", hex: "#C97B84" },
  ink: { label: "Ink", hex: "#2B2A26" },
} as const;
export type BotColour = keyof typeof BOT_COLOURS;
export const BOT_COLOUR_KEYS = Object.keys(BOT_COLOURS) as [BotColour, ...BotColour[]];

/** Avatar keys. Rendered as icons in 2D now; the 3D office maps the same keys to models. */
export const AVATARS = ["panda", "cat", "dog", "bird", "rabbit", "squirrel", "turtle", "fish", "bot"] as const;
export type Avatar = (typeof AVATARS)[number];

/** Icons for workspaces and floors (lucide icon components are mapped in components/team/icons.tsx). */
export const PLACE_ICONS = [
  "building",
  "briefcase",
  "rocket",
  "leaf",
  "coffee",
  "compass",
  "feather",
  "sparkles",
  "inbox",
  "search",
  "pen",
  "code",
  "crown",
  "door-open",
  "chart",
  "megaphone",
] as const;
export type PlaceIcon = (typeof PLACE_ICONS)[number];

export const BOT_RANKS = ["head", "lead", "worker"] as const;
export type BotRank = (typeof BOT_RANKS)[number];

/** Ranks a user can choose in the bot dialog. The Head is never a choice (D4). */
export const ASSIGNABLE_RANKS = ["worker", "lead"] as const;
export type AssignableRank = (typeof ASSIGNABLE_RANKS)[number];

export const DEPARTMENT_KINDS = ["head", "lobby", "team"] as const;
export type DepartmentKind = (typeof DEPARTMENT_KINDS)[number];

/** Schedule presets (cron in the workspace timezone; dispatch arrives in a later build step, D18). */
export const SCHEDULES = {
  daily_0700: { label: "Every day at 07:00", cron: "0 7 * * *" },
  weekdays_0700: { label: "Weekdays at 07:00", cron: "0 7 * * 1-5" },
  hourly: { label: "Every hour", cron: "0 * * * *" },
  weekly_mon_0800: { label: "Mondays at 08:00", cron: "0 8 * * 1" },
} as const;
export type ScheduleKey = keyof typeof SCHEDULES;
export const SCHEDULE_KEYS = Object.keys(SCHEDULES) as [ScheduleKey, ...ScheduleKey[]];

/** D16: the sentinel stored in bots.app_keys meaning "all connected apps", resolved at run time. */
export const ALL_APPS = "*" as const;

export const LIMITS = {
  workspaceName: 40,
  departmentName: 32,
  departmentDescription: 140,
  botName: 32,
  roleTitle: 48,
  instructions: 4000,
  appKeys: 50,
} as const;
