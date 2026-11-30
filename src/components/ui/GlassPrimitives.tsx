import type { ReactNode } from "react";
import * as Slider from "@radix-ui/react-slider";
import * as Switch from "@radix-ui/react-switch";
import * as Tooltip from "@radix-ui/react-tooltip";
import NumberFlow, { NumberFlowGroup } from "@number-flow/react";
import { cn } from "../../lib/utils";

interface GlassSwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  accentTint?: string;
  accentGlow?: string;
}

export function GlassSwitch({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled,
  accentTint,
}: GlassSwitchProps) {
  return (
    <Switch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-label={ariaLabel}
      style={
        checked
          ? {
              background: accentTint ?? "rgba(255, 255, 255, 0.28)",
            }
          : undefined
      }
      className={cn(
        "relative inline-flex h-[22px] w-[40px] shrink-0 cursor-pointer items-center rounded-full border bg-clip-padding transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 disabled:cursor-not-allowed disabled:opacity-45",
        checked
          ? "border-white/[0.20]"
          : "border-white/[0.12] bg-white/[0.08]"
      )}
    >
      <Switch.Thumb
        className={cn(
          "pointer-events-none block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.38)] transition-transform duration-200 ease-out will-change-transform",
          checked ? "translate-x-[20px]" : "translate-x-[2px]"
        )}
      />
    </Switch.Root>
  );
}

interface GlassSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (val: number) => void;
  ariaLabel: string;
}

export function GlassSlider({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  ariaLabel,
}: GlassSliderProps) {
  return (
    <Slider.Root
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([v]) => onValueChange(v)}
      aria-label={ariaLabel}
      className="relative flex h-4 w-full touch-none select-none items-center"
    >
      <Slider.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/14">
        <Slider.Range className="absolute h-full rounded-full bg-white/75" />
      </Slider.Track>
      <Slider.Thumb className="block h-3.5 w-3.5 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.45)] transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70" />
    </Slider.Root>
  );
}

interface GlassTooltipProps {
  content: string;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
}

export function GlassTooltip({
  content,
  children,
  side = "bottom",
}: GlassTooltipProps) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side={side}
          sideOffset={6}
          className="z-50 rounded-full border border-white/15 bg-[rgba(14,18,28,0.94)] px-3 py-1 text-[11px] font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.45)]"
        >
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

interface CountdownDigitsProps {
  totalSeconds: number;
  forceHours?: boolean;
  className?: string;
  colonClassName?: string;
  secondsClassName?: string;
}

export function CountdownDigits({
  totalSeconds,
  forceHours = false,
  className,
  colonClassName,
  secondsClassName,
}: CountdownDigitsProps) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const showHours = forceHours || hours > 0;

  return (
    <NumberFlowGroup>
      <span
        className={cn(
          "inline-flex items-baseline tabular-timer glass-text",
          className
        )}
      >
        {showHours && (
          <>
            <NumberFlow
              value={hours}
              format={{ minimumIntegerDigits: 2, useGrouping: false }}
              className="tabular-nums"
            />
            <span className={cn("mx-0.5 text-white/40", colonClassName)}>
              :
            </span>
          </>
        )}
        <NumberFlow
          value={minutes}
          format={{ minimumIntegerDigits: 2, useGrouping: false }}
          className="tabular-nums"
        />
        <span className={cn("mx-0.5 text-white/40", colonClassName)}>:</span>
        <NumberFlow
          value={seconds}
          format={{ minimumIntegerDigits: 2, useGrouping: false }}
          className={cn("tabular-nums", secondsClassName)}
        />
      </span>
    </NumberFlowGroup>
  );
}
