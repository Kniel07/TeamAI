"use client";

import { useId, useMemo, useOptimistic, useTransition } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { OfficeDialog } from "@/components/office/OfficeShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { reorderDepartments } from "@/lib/actions/department";
import type { BotRow, DepartmentRow } from "@/lib/supabase/types";
import { FLOOR_TINTS, type FloorTint } from "@/lib/team/constants";
import { botsOnFloor, teamFloorsTopDown } from "@/lib/team/logic";
import { cn } from "@/lib/utils";
import { BotAvatar } from "./BotAvatar";
import { PlaceGlyph } from "./icons";

interface TeamRailProps {
  workspaceId: string;
  departments: DepartmentRow[];
  bots: BotRow[];
  onOpen: (dialog: OfficeDialog) => void;
}

/**
 * Team list (spec §2): floors top to bottom with their bots. Team floors can be dragged
 * (pointer or keyboard: focus the handle, Space, arrows, Space) to reorder. The Head floor
 * stays on top and the lobby at the bottom (D5).
 */
export function TeamRail({ workspaceId, departments, bots, onOpen }: TeamRailProps) {
  const headFloor = departments.find((d) => d.kind === "head");
  const lobby = departments.find((d) => d.kind === "lobby");
  const serverOrder = useMemo(() => teamFloorsTopDown(departments).map((d) => d.id), [departments]);

  // Optimistic order while a reorder saves; it falls back to the server order when the
  // transition ends (refreshed data on success, the old order on failure).
  const [order, setOptimisticOrder] = useOptimistic(serverOrder);
  const [, startTransition] = useTransition();
  // Stable id so dnd-kit's accessibility ids match between server and client render.
  const dndId = useId();

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byId = useMemo(() => new Map(departments.map((d) => [d.id, d])), [departments]);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id)));
    startTransition(async () => {
      setOptimisticOrder(next);
      const result = await reorderDepartments({ workspaceId, ids: next });
      if (!result.ok) toast.error(result.error);
    });
  };

  return (
    <aside className="flex min-h-0 flex-col border-r border-[var(--rule)] bg-sidebar" aria-label="Team">
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Team</h2>
        <div className="flex gap-1">
          <Button size="xs" variant="outline" onClick={() => onOpen({ kind: "department" })}>
            <Plus aria-hidden /> Department
          </Button>
          <Button size="xs" variant="outline" onClick={() => onOpen({ kind: "bot" })}>
            <Plus aria-hidden /> Bot
          </Button>
        </div>
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <ul className="flex flex-col gap-1">
          {headFloor && <FloorItem floor={headFloor} bots={bots} onOpen={onOpen} />}

          <DndContext id={dndId} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={order} strategy={verticalListSortingStrategy}>
              {order.map((id) => {
                const floor = byId.get(id);
                return floor ? <SortableFloorItem key={id} floor={floor} bots={bots} onOpen={onOpen} /> : null;
              })}
            </SortableContext>
          </DndContext>

          {lobby && <FloorItem floor={lobby} bots={bots} onOpen={onOpen} />}
        </ul>
      </nav>
    </aside>
  );
}

function SortableFloorItem(props: { floor: DepartmentRow; bots: BotRow[]; onOpen: TeamRailProps["onOpen"] }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: props.floor.id,
  });
  return (
    <FloorItem
      {...props}
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      dragging={isDragging}
      handle={
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${props.floor.name}`}
          className="flex size-6 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
        >
          <GripVertical className="size-3.5" />
        </button>
      }
    />
  );
}

interface FloorItemProps {
  floor: DepartmentRow;
  bots: BotRow[];
  onOpen: TeamRailProps["onOpen"];
  handle?: React.ReactNode;
  dragging?: boolean;
  style?: React.CSSProperties;
  ref?: React.Ref<HTMLLIElement>;
}

function FloorItem({ floor, bots, onOpen, handle, dragging, style, ref }: FloorItemProps) {
  const floorBots = botsOnFloor(bots, floor.id);
  const tint = FLOOR_TINTS[floor.tint as FloorTint]?.hex ?? FLOOR_TINTS.stone.hex;
  const editable = floor.kind === "team";

  return (
    <li ref={ref} style={style} className={cn("rounded-lg", dragging && "relative z-10 bg-sidebar shadow-md")}>
      <div className="group flex items-center gap-1.5 rounded-lg px-1 py-1.5">
        {handle ?? <span className="size-6" aria-hidden />}
        <span aria-hidden className="size-3 shrink-0 rounded-full border border-[var(--rule)]" style={{ backgroundColor: tint }} />
        <PlaceGlyph icon={floor.icon} className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="truncate text-sm font-medium">{floor.name}</span>
        {floor.kind === "head" && <span className="font-mono text-[10px] text-muted-foreground">top</span>}
        {floor.kind === "lobby" && <span className="font-mono text-[10px] text-muted-foreground">ground</span>}
        <span className="ml-auto flex opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100">
          {editable && (
            <>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Add a bot to ${floor.name}`}
                onClick={() => onOpen({ kind: "bot", departmentId: floor.id })}
              >
                <Plus />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Edit ${floor.name}`}
                onClick={() => onOpen({ kind: "department", departmentId: floor.id })}
              >
                <Pencil />
              </Button>
            </>
          )}
        </span>
      </div>

      {floorBots.length > 0 && (
        <ul className="mb-1 ml-8 flex flex-col">
          {floorBots.map((bot) => (
            <li key={bot.id}>
              <button
                type="button"
                onClick={() => onOpen({ kind: "bot", botId: bot.id })}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <BotAvatar avatar={bot.avatar} colour={bot.colour} status={bot.status} head={bot.rank === "head"} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{bot.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{bot.role_title}</span>
                </span>
                {bot.rank !== "worker" && (
                  <Badge variant={bot.rank === "head" ? "default" : "secondary"} className="text-[10px]">
                    {bot.rank === "head" ? "Head" : "Lead"}
                  </Badge>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
