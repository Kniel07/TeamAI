import { describe, expect, it } from "vitest";
import { mapDbError } from "@/lib/supabase/errors";

describe("mapDbError", () => {
  it("uses the SQL message and maps the hint to a field", () => {
    expect(mapDbError({ code: "P0001", message: "Pick another department.", hint: "invalid_move_target" })).toEqual({
      message: "Pick another department.",
      field: "targetDepartmentId",
    });
  });

  it("maps a duplicate department name to the name field", () => {
    expect(mapDbError({ code: "23505", message: 'duplicate key value violates unique constraint "departments_name_unique_idx"' })).toEqual({
      message: "A department with this name already exists.",
      field: "name",
    });
  });

  it("maps a second Lead to the rank field", () => {
    expect(mapDbError({ code: "23505", message: 'violates unique constraint "bots_one_lead_idx"' }).field).toBe("rank");
  });

  it("falls back to a generic message for unknown errors", () => {
    expect(mapDbError({ code: "XX000", message: "internal" }).message).toMatch(/Something went wrong/);
    expect(mapDbError(null).message).toMatch(/Something went wrong/);
  });
});
