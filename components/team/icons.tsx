import { createElement } from "react";
import {
  Bird,
  Bot,
  Briefcase,
  Building2,
  Cat,
  ChartLine,
  Code,
  Coffee,
  Compass,
  Crown,
  Dog,
  DoorOpen,
  Feather,
  Fish,
  Inbox,
  Leaf,
  Megaphone,
  Panda,
  PenLine,
  Rabbit,
  Rocket,
  Search,
  Sparkles,
  Squirrel,
  Turtle,
  type LucideIcon,
} from "lucide-react";
import type { Avatar, PlaceIcon } from "@/lib/team/constants";

export const PLACE_ICON_COMPONENTS: Record<PlaceIcon, LucideIcon> = {
  building: Building2,
  briefcase: Briefcase,
  rocket: Rocket,
  leaf: Leaf,
  coffee: Coffee,
  compass: Compass,
  feather: Feather,
  sparkles: Sparkles,
  inbox: Inbox,
  search: Search,
  pen: PenLine,
  code: Code,
  crown: Crown,
  "door-open": DoorOpen,
  chart: ChartLine,
  megaphone: Megaphone,
};

export const AVATAR_COMPONENTS: Record<Avatar, LucideIcon> = {
  panda: Panda,
  cat: Cat,
  dog: Dog,
  bird: Bird,
  rabbit: Rabbit,
  squirrel: Squirrel,
  turtle: Turtle,
  fish: Fish,
  bot: Bot,
};

/** Unknown keys (e.g. data from an older build) fall back to a neutral icon instead of crashing. */
export function placeIcon(key: string): LucideIcon {
  return PLACE_ICON_COMPONENTS[key as PlaceIcon] ?? Building2;
}

export function avatarIcon(key: string): LucideIcon {
  return AVATAR_COMPONENTS[key as Avatar] ?? Bot;
}

interface GlyphProps {
  className?: string;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
}

/** Renders a place icon by key. A component (not a lookup in render) keeps React's component identity stable. */
export function PlaceGlyph({ icon, ...props }: GlyphProps & { icon: string }) {
  return createElement(placeIcon(icon), props);
}

/** Renders an avatar icon by key. */
export function AvatarGlyph({ avatar, ...props }: GlyphProps & { avatar: string }) {
  return createElement(avatarIcon(avatar), props);
}
