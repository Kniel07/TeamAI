"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AVATARS,
  BOT_COLOURS,
  BOT_COLOUR_KEYS,
  FLOOR_TINTS,
  FLOOR_TINT_KEYS,
  PLACE_ICONS,
} from "@/lib/team/constants";
import { AvatarGlyph, PlaceGlyph } from "./icons";

/**
 * Small accessible swatch pickers built on native radio inputs: arrow keys move
 * between options, the group has a label, and each option has a text name.
 */

interface PickerProps<T extends string> {
  id: string;
  value: T | undefined;
  onChange: (value: T) => void;
  invalid?: boolean;
  "aria-labelledby"?: string;
}

function SwatchGroup<T extends string>({
  id,
  options,
  value,
  onChange,
  invalid,
  render,
  label,
  ...rest
}: PickerProps<T> & {
  options: readonly T[];
  render: (option: T, selected: boolean) => React.ReactNode;
  label: (option: T) => string;
}) {
  return (
    <div
      role="radiogroup"
      id={id}
      aria-invalid={invalid || undefined}
      aria-labelledby={rest["aria-labelledby"]}
      className="flex flex-wrap gap-2"
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <label key={option} className="relative cursor-pointer" title={label(option)}>
            <input
              type="radio"
              name={id}
              value={option}
              checked={selected}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="sr-only">{label(option)}</span>
            <span
              className={cn(
                "flex size-8 items-center justify-center rounded-full border border-[var(--rule)] transition",
                "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-[var(--paper)]",
                selected && "border-foreground ring-1 ring-foreground",
              )}
            >
              {render(option, selected)}
            </span>
          </label>
        );
      })}
    </div>
  );
}

export function TintPicker(props: PickerProps<(typeof FLOOR_TINT_KEYS)[number]>) {
  return (
    <SwatchGroup
      {...props}
      options={FLOOR_TINT_KEYS}
      label={(tint) => FLOOR_TINTS[tint].label}
      render={(tint, selected) => (
        <span className="flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: FLOOR_TINTS[tint].hex }}>
          {selected && <Check className="size-3.5 text-foreground" />}
        </span>
      )}
    />
  );
}

export function ColourPicker(props: PickerProps<(typeof BOT_COLOUR_KEYS)[number]>) {
  return (
    <SwatchGroup
      {...props}
      options={BOT_COLOUR_KEYS}
      label={(colour) => BOT_COLOURS[colour].label}
      render={(colour, selected) => (
        <span className="flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: BOT_COLOURS[colour].hex }}>
          {selected && <Check className="size-3.5 text-white" />}
        </span>
      )}
    />
  );
}

export function AvatarPicker(props: PickerProps<(typeof AVATARS)[number]>) {
  return (
    <SwatchGroup
      {...props}
      options={AVATARS}
      label={(avatar) => avatar.charAt(0).toUpperCase() + avatar.slice(1)}
      render={(avatar) => <AvatarGlyph avatar={avatar} className="size-4" />}
    />
  );
}

export function IconPicker(props: PickerProps<(typeof PLACE_ICONS)[number]>) {
  return (
    <SwatchGroup
      {...props}
      options={PLACE_ICONS}
      label={(icon) => icon.replace("-", " ")}
      render={(icon) => <PlaceGlyph icon={icon} className="size-4" />}
    />
  );
}
