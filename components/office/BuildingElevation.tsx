"use client";

import { Plus } from "lucide-react";
import { BotAvatar } from "@/components/team/BotAvatar";
import { PlaceGlyph } from "@/components/team/icons";
import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { FLOOR_TINTS, type FloorTint } from "@/lib/team/constants";
import { botsOnFloor, floorsTopDown } from "@/lib/team/logic";
import type { OfficeDialog } from "./OfficeShell";

interface BuildingElevationProps {
  departments: DepartmentRow[];
  bots: BotRow[];
  onOpen: (dialog: OfficeDialog) => void;
}

/**
 * 2D front view of the building: floors stacked top to bottom with their bots.
 * It is the office view until the 3D canvas lands (build step 5), and then stays as
 * the fallback when WebGL is unavailable.
 */
export function BuildingElevation({ departments, bots, onOpen }: BuildingElevationProps) {
  const floors = floorsTopDown(departments);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-3 px-6 py-8">
      {floors.map((floor) => {
        const floorBots = botsOnFloor(bots, floor.id);
        const tint = FLOOR_TINTS[floor.tint as FloorTint]?.hex ?? FLOOR_TINTS.stone.hex;

        return (
          <section
            key={floor.id}
            aria-label={floor.name}
            className="rounded-xl border border-[var(--rule)] px-4 py-3 shadow-[0_2px_0_var(--rule)]"
            style={{ backgroundColor: tint }}
          >
            <div className="mb-2 flex items-center gap-2 text-[#2b2a26]">
              <PlaceGlyph icon={floor.icon} className="size-4" aria-hidden />
              <h2 className="text-sm font-semibold">{floor.name}</h2>
              <span className="ml-auto font-mono text-xs opacity-70">
                {floor.kind === "lobby" ? "ground" : `floor ${floor.position}`}
              </span>
            </div>

            {floor.kind === "lobby" ? (
              <p className="text-xs text-[#2b2a26]/70">Garden and reception. Bots work on the floors above.</p>
            ) : (
              <ul className="flex flex-wrap items-center gap-3">
                {floorBots.map((bot) => (
                  <li key={bot.id}>
                    <button
                      type="button"
                      onClick={() => onOpen({ kind: "bot", botId: bot.id })}
                      className="flex items-center gap-2 rounded-lg bg-white/50 py-1 pr-3 pl-1 text-left text-[#2b2a26] transition hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <BotAvatar avatar={bot.avatar} colour={bot.colour} status={bot.status} head={bot.rank === "head"} size="sm" />
                      <span className="text-xs">
                        <span className="block font-medium">{bot.name}</span>
                        <span className="block opacity-70">{bot.role_title}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {floor.kind === "team" && (
                  <li>
                    <button
                      type="button"
                      onClick={() => onOpen({ kind: "bot", departmentId: floor.id })}
                      className="flex size-8 items-center justify-center rounded-full border border-dashed border-[#2b2a26]/40 text-[#2b2a26]/70 transition hover:bg-white/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      aria-label={`Add a bot to ${floor.name}`}
                    >
                      <Plus className="size-4" />
                    </button>
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}
      <div aria-hidden className="h-6 rounded-b-xl bg-[repeating-linear-gradient(90deg,#bfc9a8_0_14px,#aab78f_14px_28px)]" />
    </div>
  );
}
