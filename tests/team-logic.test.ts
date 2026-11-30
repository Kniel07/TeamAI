import { describe, expect, it } from "vitest";
import {
  botsOnFloor,
  disconnectedApps,
  effectiveApps,
  floorsTopDown,
  leadToReplace,
  moveInList,
  teamFloorsTopDown,
} from "@/lib/team/logic";

const floors = [
  { id: "lobby", position: 0, kind: "lobby" as const },
  { id: "a", position: 1, kind: "team" as const },
  { id: "b", position: 2, kind: "team" as const },
  { id: "head", position: 3, kind: "head" as const },
];

describe("floor ordering", () => {
  it("lists floors from the Head floor down to the lobby", () => {
    expect(floorsTopDown(floors).map((f) => f.id)).toEqual(["head", "b", "a", "lobby"]);
  });

  it("lists only team floors for reordering", () => {
    expect(teamFloorsTopDown(floors).map((f) => f.id)).toEqual(["b", "a"]);
  });
});

describe("botsOnFloor", () => {
  it("puts the Lead first, then Workers alphabetically", () => {
    const bots = [
      { department_id: "a", rank: "worker" as const, name: "Zed" },
      { department_id: "a", rank: "worker" as const, name: "Amy" },
      { department_id: "a", rank: "lead" as const, name: "Max" },
      { department_id: "b", rank: "lead" as const, name: "Other" },
    ];
    expect(botsOnFloor(bots, "a").map((b) => b.name)).toEqual(["Max", "Amy", "Zed"]);
  });
});

describe("leadToReplace (D21)", () => {
  const bots = [
    { id: "pip", department_id: "a", rank: "lead" as const },
    { id: "wren", department_id: "a", rank: "worker" as const },
  ];

  it("finds the current Lead when another bot becomes Lead", () => {
    expect(leadToReplace(bots, "a", "wren")?.id).toBe("pip");
    expect(leadToReplace(bots, "a", undefined)?.id).toBe("pip");
  });

  it("returns null when the bot already is the Lead or the floor has none", () => {
    expect(leadToReplace(bots, "a", "pip")).toBeNull();
    expect(leadToReplace(bots, "b", "wren")).toBeNull();
  });
});

describe("moveInList", () => {
  it("swaps with the neighbour and ignores moves past the ends", () => {
    expect(moveInList(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moveInList(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moveInList(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moveInList(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("effectiveApps / disconnectedApps (D16)", () => {
  const connected = ["gmail", "slack"];

  it("resolves * to every connected app, including ones connected later", () => {
    expect(effectiveApps(["*"], connected)).toEqual(["gmail", "slack"]);
    expect(effectiveApps(["*"], [...connected, "notion"])).toEqual(["gmail", "slack", "notion"]);
  });

  it("intersects specific selections with what is connected", () => {
    expect(effectiveApps(["gmail", "github"], connected)).toEqual(["gmail"]);
    expect(effectiveApps([], connected)).toEqual([]);
  });

  it("reports selected apps that are no longer connected", () => {
    expect(disconnectedApps(["gmail", "github"], connected)).toEqual(["github"]);
    expect(disconnectedApps(["*"], connected)).toEqual([]);
  });
});
