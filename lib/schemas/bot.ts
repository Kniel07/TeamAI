import { z } from "zod";
import { MODEL_IDS } from "@/lib/ai/models";
import {
  ALL_APPS,
  AVATARS,
  BOT_COLOUR_KEYS,
  BOT_RANKS,
  LIMITS,
  SCHEDULE_KEYS,
} from "@/lib/team/constants";
import { id, optionalText, requiredText } from "./shared";

const APP_SLUG = /^[a-z0-9_]{1,64}$/;

/**
 * D16: a bot's apps. Either exactly ["*"] (all connected apps, resolved at run time),
 * an empty list (no apps), or distinct Composio toolkit slugs. Mirrors app_keys_valid() in SQL.
 */
export const AppKeysSchema = z
  .array(z.string())
  .max(LIMITS.appKeys, `Choose ${LIMITS.appKeys} apps or fewer.`)
  .superRefine((keys, ctx) => {
    if (keys.includes(ALL_APPS)) {
      if (keys.length !== 1) {
        ctx.addIssue({ code: "custom", message: "“All connected apps” can't be combined with specific apps." });
      }
      return;
    }
    if (keys.some((key) => !APP_SLUG.test(key))) {
      ctx.addIssue({ code: "custom", message: "Unknown app." });
    }
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: "custom", message: "Each app can only be chosen once." });
    }
  });

/** Bot dialog fields (spec §4.2). Shared by the form and the server action. */
export const BotSchema = z
  .object({
    id: id.optional(),
    workspaceId: id,
    departmentId: id,
    name: requiredText("Name", LIMITS.botName),
    roleTitle: requiredText("Role", LIMITS.roleTitle),
    rank: z.enum(BOT_RANKS),
    avatar: z.enum(AVATARS, "Pick an avatar."),
    colour: z.enum(BOT_COLOUR_KEYS, "Pick a colour."),
    instructions: optionalText("Instructions", LIMITS.instructions).default(""),
    appKeys: AppKeysSchema,
    model: z.enum(MODEL_IDS).nullable().default(null),
    schedule: z.enum(SCHEDULE_KEYS).nullable().default(null),
  })
  .superRefine((value, ctx) => {
    // The Head is created with the workspace (D4): "head" is only valid when editing it.
    if (value.rank === "head" && !value.id) {
      ctx.addIssue({
        code: "custom",
        path: ["rank"],
        message: "There is already a Head. Choose Lead or Worker.",
      });
    }
  });

export type BotInput = z.input<typeof BotSchema>;
export type BotValues = z.output<typeof BotSchema>;

export const DeleteBotSchema = z.object({ id });
