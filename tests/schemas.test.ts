import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AppKeysSchema, BotSchema } from "@/lib/schemas/bot";
import { DeleteDepartmentSchema, DepartmentSchema } from "@/lib/schemas/department";
import { WorkspaceSchema } from "@/lib/schemas/workspace";

const ws = randomUUID();
const floor = randomUUID();

const validBot = {
  workspaceId: ws,
  departmentId: floor,
  name: "  Linden ",
  roleTitle: "Engineering lead",
  rank: "lead" as const,
  avatar: "bot" as const,
  colour: "ink" as const,
  appKeys: ["*"],
};

describe("BotSchema", () => {
  it("accepts a valid bot, trims text and applies defaults", () => {
    const parsed = BotSchema.parse(validBot);
    expect(parsed.name).toBe("Linden");
    expect(parsed.instructions).toBe("");
    expect(parsed.model).toBeNull();
    expect(parsed.schedule).toBeNull();
  });

  it("rejects a blank name with a field error", () => {
    const result = BotSchema.safeParse({ ...validBot, name: "   " });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["name"]);
  });

  it("never allows creating a Head (D4)", () => {
    const result = BotSchema.safeParse({ ...validBot, rank: "head" });
    expect(result.success).toBe(false);
    expect(result.error?.issues.some((i) => i.path[0] === "rank")).toBe(true);
  });

  it("allows rank head only when editing the existing Head", () => {
    expect(BotSchema.safeParse({ ...validBot, id: randomUUID(), rank: "head" }).success).toBe(true);
  });

  it("rejects unknown avatars, colours, models and schedules", () => {
    expect(BotSchema.safeParse({ ...validBot, avatar: "dragon" }).success).toBe(false);
    expect(BotSchema.safeParse({ ...validBot, colour: "neon" }).success).toBe(false);
    expect(BotSchema.safeParse({ ...validBot, model: "gpt-x" }).success).toBe(false);
    expect(BotSchema.safeParse({ ...validBot, schedule: "every_second" }).success).toBe(false);
  });

  it("limits instructions length", () => {
    expect(BotSchema.safeParse({ ...validBot, instructions: "x".repeat(4001) }).success).toBe(false);
  });
});

describe("AppKeysSchema (D16)", () => {
  it.each([[[]], [["*"]], [["gmail", "slack"]], [["google_calendar"]]])("accepts %j", (keys) => {
    expect(AppKeysSchema.safeParse(keys).success).toBe(true);
  });

  it.each([[["*", "gmail"]], [["Gmail"]], [["gmail", "gmail"]], [["bad slug"]]])("rejects %j", (keys) => {
    expect(AppKeysSchema.safeParse(keys).success).toBe(false);
  });
});

describe("DepartmentSchema", () => {
  it("accepts a valid department and defaults the description", () => {
    const parsed = DepartmentSchema.parse({ workspaceId: ws, name: " Sales ", tint: "sage", icon: "chart" });
    expect(parsed).toMatchObject({ name: "Sales", description: "" });
  });

  it("rejects unknown tints and over-long names", () => {
    expect(DepartmentSchema.safeParse({ workspaceId: ws, name: "Sales", tint: "neon", icon: "chart" }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ workspaceId: ws, name: "x".repeat(33), tint: "sage", icon: "chart" }).success).toBe(false);
  });
});

describe("DeleteDepartmentSchema", () => {
  const id = randomUUID();

  it("requires a target when moving bots", () => {
    const result = DeleteDepartmentSchema.safeParse({ id, botsAction: "move" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["targetDepartmentId"]);
  });

  it("rejects moving bots to the floor being deleted", () => {
    expect(DeleteDepartmentSchema.safeParse({ id, botsAction: "move", targetDepartmentId: id }).success).toBe(false);
  });

  it("accepts delete, move with target, or no action for empty floors", () => {
    expect(DeleteDepartmentSchema.safeParse({ id, botsAction: "delete" }).success).toBe(true);
    expect(DeleteDepartmentSchema.safeParse({ id, botsAction: "move", targetDepartmentId: randomUUID() }).success).toBe(true);
    expect(DeleteDepartmentSchema.safeParse({ id }).success).toBe(true);
  });
});

describe("WorkspaceSchema", () => {
  it("requires a name and a known icon", () => {
    expect(WorkspaceSchema.safeParse({ name: "Acme HQ", icon: "building" }).success).toBe(true);
    expect(WorkspaceSchema.safeParse({ name: "", icon: "building" }).success).toBe(false);
    expect(WorkspaceSchema.safeParse({ name: "Acme", icon: "castle" }).success).toBe(false);
  });
});
