import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * D16 guard: a bot can never grant itself app access. In application code the only writer
 * of bots.app_keys is the owner-facing saveBot action (decideAccess joins it in build step 7).
 * Agent tool code must never reference app_keys writes, and the old role-based botUsesApps is gone.
 */

const ROOT = join(__dirname, "..");
const SCAN_DIRS = ["app", "lib", "components", "hooks"];
const ALLOWED_WRITERS = new Set([
  "lib/actions/bot.ts", // owner saves the bot dialog
  "lib/team/starters.ts", // seed defaults passed to create_workspace
  "lib/supabase/types.ts", // type declaration, not a write
]);
// An object key named app_keys is how a value is sent to the DB (insert/update/rpc payload).
const WRITE_PATTERN = /\bapp_keys\s*:/;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

const files = SCAN_DIRS.flatMap((dir) => sourceFiles(join(ROOT, dir))).map((path) => ({
  rel: relative(ROOT, path),
  text: readFileSync(path, "utf8"),
}));

describe("app access guard (D16)", () => {
  it("only owner-facing actions write app_keys", () => {
    const writers = files
      .filter(({ text }) => WRITE_PATTERN.test(text))
      .map(({ rel }) => rel);
    for (const rel of writers) expect(ALLOWED_WRITERS.has(rel), `${rel} writes app_keys`).toBe(true);
  });

  it("has no role-based botUsesApps left", () => {
    const offenders = files.filter(({ text }) => text.includes("botUsesApps")).map(({ rel }) => rel);
    expect(offenders).toEqual([]);
  });
});
