import { useState } from "react";
import NumberFlow, { NumberFlowGroup } from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, ChevronUp, SlidersHorizontal } from "lucide-react";
import { cn } from "../../lib/utils";
import { LIQUID_SPRING, splitHMS } from "../../lib/actions";

interface TimerTabProps {
  durationSeconds: number;
  onChangeDuration: (nextSeconds: number) => void;
  dryRun: boolean;
}

const PRESETS = [
  { label: "1m", seconds: 60 },
  { label: "15m", seconds: 15 * 60 },
  { label: "30m", seconds: 30 * 60 },
  { label: "1h", seconds: 60 * 60 },
  { label: "2h", seconds: 2 * 60 * 60 },
];

export function TimerTab({
  durationSeconds,
  onChangeDuration,
  dryRun,
}: TimerTabProps) {
  const [customOpen, setCustomOpen] = useState(false);
  const { hours, minutes, seconds } = splitHMS(durationSeconds);

  const clampDuration = (val: number) => Math.max(5, Math.min(86399, val));

  const adjust = (delta: number) => {
    onChangeDuration(clampDuration(durationSeconds + delta));
  };

  return (
    <div className="flex h-full flex-col justify-between px-1 py-1">
      <div className="text-center text-[11px] font-medium tracking-[0.06em] glass-text-muted">
        Countdown Duration
      </div>

      {/* Airy Floating Tabular Digits — No Wireframe Box */}
      <div className="my-auto flex flex-col items-center justify-center">
        <NumberFlowGroup>
          <div className="flex items-center gap-2">
            {/* Hours */}
            <div className="group flex flex-col items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(3600)}
                aria-label="Increase hours"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronUp className="h-4 w-4" />
              </motion.button>
              <div
                onWheel={(e) => adjust(e.deltaY < 0 ? 3600 : -3600)}
                title="Scroll to adjust hours"
                className="cursor-ns-resize px-1 text-[56px] leading-none font-light tracking-[-0.03em] tabular-timer glass-text"
              >
                <NumberFlow
                  value={hours}
                  format={{ minimumIntegerDigits: 2, useGrouping: false }}
                  className="tabular-nums"
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(-3600)}
                aria-label="Decrease hours"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.button>
              <span className="mt-0.5 text-[10.5px] font-medium glass-text-muted">
                Hours
              </span>
            </div>

            <span className="-mt-5 text-[34px] font-extralight text-white/45">
              :
            </span>

            {/* Minutes */}
            <div className="group flex flex-col items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(60)}
                aria-label="Increase minutes"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronUp className="h-4 w-4" />
              </motion.button>
              <div
                onWheel={(e) => adjust(e.deltaY < 0 ? 60 : -60)}
                title="Scroll to adjust minutes"
                className="cursor-ns-resize px-1 text-[56px] leading-none font-light tracking-[-0.03em] tabular-timer glass-text"
              >
                <NumberFlow
                  value={minutes}
                  format={{ minimumIntegerDigits: 2, useGrouping: false }}
                  className="tabular-nums"
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(-60)}
                aria-label="Decrease minutes"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.button>
              <span className="mt-0.5 text-[10.5px] font-medium glass-text-muted">
                Minutes
              </span>
            </div>

            <span className="-mt-5 text-[34px] font-extralight text-white/45">
              :
            </span>

            {/* Seconds */}
            <div className="group flex flex-col items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(5)}
                aria-label="Increase seconds"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronUp className="h-4 w-4" />
              </motion.button>
              <div
                onWheel={(e) => adjust(e.deltaY < 0 ? 5 : -5)}
                title="Scroll to adjust seconds"
                className="cursor-ns-resize px-1 text-[56px] leading-none font-light tracking-[-0.03em] tabular-timer text-white/72 drop-shadow-[0_1px_6px_rgba(0,0,0,0.24)]"
              >
                <NumberFlow
                  value={seconds}
                  format={{ minimumIntegerDigits: 2, useGrouping: false }}
                  className="tabular-nums"
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => adjust(-5)}
                aria-label="Decrease seconds"
                className="flex h-6 w-12 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.button>
              <span className="mt-0.5 text-[10.5px] font-medium glass-text-muted">
                Seconds
              </span>
            </div>
          </div>
        </NumberFlowGroup>

        <AnimatePresence initial={false}>
          {customOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={LIQUID_SPRING}
              className="mt-2 flex items-center gap-1.5 overflow-hidden"
            >
              {[
                { label: "-5m", delta: -300 },
                { label: "+5m", delta: 300 },
                { label: "+10m", delta: 600 },
              ].map((item) => (
                <motion.button
                  key={item.label}
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => adjust(item.delta)}
                  className="liquid-chip rounded-full px-3 py-1 text-[11px] font-medium glass-text-secondary"
                >
                  {item.label}
                </motion.button>
              ))}
              {dryRun && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={() => onChangeDuration(65)}
                  className="liquid-chip rounded-full px-3 py-1 text-[11px] font-medium text-white/90"
                >
                  65s Test
                </motion.button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Featherlight Translucent Preset Pills */}
      <div className="flex items-center justify-center gap-1.5 pt-1">
        {PRESETS.map((preset) => {
          const active = durationSeconds === preset.seconds;
          return (
            <motion.button
              key={preset.label}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onChangeDuration(preset.seconds)}
              className={cn(
                "rounded-full px-3 py-1.5 text-xs font-medium",
                active
                  ? "liquid-chip-active text-white"
                  : "liquid-chip glass-text-secondary hover:text-white"
              )}
            >
              {preset.label}
            </motion.button>
          );
        })}
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={() => setCustomOpen((prev) => !prev)}
          className={cn(
            "flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium",
            customOpen
              ? "liquid-chip-active text-white"
              : "liquid-chip glass-text-secondary hover:text-white"
          )}
        >
          <SlidersHorizontal className="h-3 w-3" />
          <span>Fine</span>
        </motion.button>
      </div>
    </div>
  );
}
