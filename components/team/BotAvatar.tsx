import { cn } from "@/lib/utils";
import { BOT_COLOURS, type BotColour } from "@/lib/team/constants";
import type { BotStatus } from "@/lib/supabase/types";
import { AvatarGlyph } from "./icons";

const STATUS_RING: Record<BotStatus, string> = {
  idle: "ring-[var(--rule)]",
  working: "ring-[var(--status-ok)] motion-safe:animate-pulse",
  waiting_on_me: "ring-[var(--status-wait)]",
  error: "ring-[var(--status-warn)]",
  scheduled: "ring-[var(--rule)] ring-dashed",
};

const SIZES = { sm: "size-7 [&_svg]:size-3.5", md: "size-9 [&_svg]:size-4.5", lg: "size-12 [&_svg]:size-6" } as const;

interface BotAvatarProps {
  avatar: string;
  colour: string;
  status?: BotStatus;
  head?: boolean;
  size?: keyof typeof SIZES;
  className?: string;
}

/** 2D avatar token with a status ring (spec §8). The 3D office reuses the same keys. */
export function BotAvatar({ avatar, colour, status = "idle", head = false, size = "md", className }: BotAvatarProps) {
  const hex = BOT_COLOURS[colour as BotColour]?.hex ?? BOT_COLOURS.ink.hex;
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full text-white ring-2 ring-offset-2 ring-offset-[var(--paper)]",
        head ? "ring-[var(--accent-ink)]" : STATUS_RING[status],
        SIZES[size],
        className,
      )}
      style={{ backgroundColor: hex }}
    >
      <AvatarGlyph avatar={avatar} strokeWidth={2} />
    </span>
  );
}
