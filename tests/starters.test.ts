import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BotSchema } from "@/lib/schemas/bot";
import { DepartmentSchema } from "@/lib/schemas/department";
import { STARTER_TEAM } from "@/lib/team/starters";

describe("STARTER_TEAM (D6, D16)", () => {
  it("has the four starter departments, bottom to top", () => {
    expect(STARTER_TEAM.departments.map((d) => d.name)).toEqual(["Assistant", "Research", "Content", "Engineering"]);
  });

  it("gives every department exactly one Lead", () => {
    for (const department of STARTER_TEAM.departments) {
      expect(department.bots.filter((b) => b.rank === "lead")).toHaveLength(1);
    }
  });

  it("defaults every Lead and Worker to all connected apps; the Head has no app list", () => {
    for (const bot of STARTER_TEAM.departments.flatMap((d) => d.bots)) {
      expect(bot.app_keys).toEqual(["*"]);
    }
    expect("app_keys" in STARTER_TEAM.head).toBe(false);
  });

  it("passes the same validation as the dialogs", () => {
    const workspaceId = randomUUID();
    const floors = [STARTER_TEAM.lobby, STARTER_TEAM.head_floor, ...STARTER_TEAM.departments];
    for (const floor of floors) {
      expect(DepartmentSchema.safeParse({ workspaceId, ...floor }).success, floor.name).toBe(true);
    }
    for (const bot of STARTER_TEAM.departments.flatMap((d) => d.bots)) {
      const result = BotSchema.safeParse({
        workspaceId,
        departmentId: randomUUID(),
        name: bot.name,
        roleTitle: bot.role_title,
        rank: bot.rank,
        avatar: bot.avatar,
        colour: bot.colour,
        instructions: bot.instructions,
        appKeys: bot.app_keys,
      });
      expect(result.success, bot.name).toBe(true);
    }
  });

  it("uses unique floor names", () => {
    const names = [STARTER_TEAM.lobby, STARTER_TEAM.head_floor, ...STARTER_TEAM.departments].map((f) => f.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
});
