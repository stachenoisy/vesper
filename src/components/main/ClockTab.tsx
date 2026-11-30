import NumberFlow, { NumberFlowGroup } from "@number-flow/react";
import { motion } from "motion/react";
import { CalendarClock, ChevronDown, ChevronUp, RotateCcw } from "lucide-react";
import { computeClockSchedule } from "../../lib/actions";
import { cn } from "../../lib/utils";

interface ClockTabProps {
  targetHour: number;
  targetMinute: number;
  onChangeTime: (hour: number, minute: number) => void;
}

export function ClockTab({
  targetHour,
  targetMinute,
  onChangeTime,
}: ClockTabProps) {
  const schedule = computeClockSchedule(targetHour, targetMinute);

  const stepHour = (delta: number) => {
    const next = (targetHour + delta + 24) % 24;
    onChangeTime(next, targetMinute);
  };

  const stepMinute = (delta: number) => {
    const total = targetHour * 60 + targetMinute + delta;
    const wrapped = ((total % 1440) + 1440) % 1440;
    onChangeTime(Math.floor(wrapped / 60), wrapped % 60);
  };

  const setOffsetHours = (offsetHours: number) => {
    const d = new Date(Date.now() + offsetHours * 3600 * 1000);
    onChangeTime(d.getHours(), d.getMinutes());
  };

  const resetToNow = () => {
    const now = new Date();
    onChangeTime(now.getHours(), now.getMinutes());
  };

  const quickTargets = [
    { label: "+1h", onClick: () => setOffsetHours(1), active: false },
    { label: "+2h", onClick: () => setOffsetHours(2), active: false },
    {
      label: "00:00",
      onClick: () => onChangeTime(0, 0),
      active: targetHour === 0 && targetMinute === 0,
    },
    {
      label: "02:00",
      onClick: () => onChangeTime(2, 0),
      active: targetHour === 2 && targetMinute === 0,
    },
    {
      label: "06:00",
      onClick: () => onChangeTime(6, 0),
      active: targetHour === 6 && targetMinute === 0,
    },
  ];

  return (
    <div className="flex h-full flex-col justify-between px-1 py-1">
      <div className="text-center text-[11px] font-medium tracking-[0.06em] glass-text-muted">
        Scheduled Wall-Clock Time
      </div>

      <div className="my-auto flex flex-col items-center justify-center">
        <NumberFlowGroup>
          <div className="flex items-center gap-2.5">
            {/* Hour */}
            <div className="group flex flex-col items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => stepHour(1)}
                aria-label="Increase hour"
                className="flex h-6 w-14 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronUp className="h-4 w-4" />
              </motion.button>
              <div
                onWheel={(e) => stepHour(e.deltaY < 0 ? 1 : -1)}
                title="Scroll to adjust hour"
                className="cursor-ns-resize px-1 text-[58px] leading-none font-light tracking-[-0.03em] tabular-timer glass-text"
              >
                <NumberFlow
                  value={targetHour}
                  format={{ minimumIntegerDigits: 2, useGrouping: false }}
                  className="tabular-nums"
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => stepHour(-1)}
                aria-label="Decrease hour"
                className="flex h-6 w-14 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.button>
            </div>

            <span className="-mt-1 text-[38px] font-extralight text-white/45">
              :
            </span>

            {/* Minute */}
            <div className="group flex flex-col items-center">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => stepMinute(5)}
                aria-label="Increase minutes"
                className="flex h-6 w-14 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronUp className="h-4 w-4" />
              </motion.button>
              <div
                onWheel={(e) => stepMinute(e.deltaY < 0 ? 1 : -1)}
                title="Scroll to adjust minutes"
                className="cursor-ns-resize px-1 text-[58px] leading-none font-light tracking-[-0.03em] tabular-timer glass-text"
              >
                <NumberFlow
                  value={targetMinute}
                  format={{ minimumIntegerDigits: 2, useGrouping: false }}
                  className="tabular-nums"
                />
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => stepMinute(-5)}
                aria-label="Decrease minutes"
                className="flex h-6 w-14 items-center justify-center rounded-full text-white/70 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/15 hover:text-white"
              >
                <ChevronDown className="h-4 w-4" />
              </motion.button>
            </div>
          </div>
        </NumberFlowGroup>

        <div className="mt-2 flex items-center gap-2">
          <div className="liquid-soft-row inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11.5px] font-medium glass-text-secondary">
            <CalendarClock className="h-3.5 w-3.5 text-white/85" />
            <span>{schedule.isTomorrow ? "Tomorrow" : "Today"}</span>
            <span className="text-white/40">•</span>
            <span className="tabular-nums text-white">
              in {schedule.relativeText}
            </span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={resetToNow}
            title="Reset to current system time"
            className="liquid-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium glass-text-secondary hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Now</span>
          </motion.button>
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 pt-1">
        {quickTargets.map((item) => (
          <motion.button
            key={item.label}
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={item.onClick}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-medium",
              item.active
                ? "liquid-chip-active text-white"
                : "liquid-chip glass-text-secondary hover:text-white"
            )}
          >
            {item.label}
          </motion.button>
        ))}
      </div>
    </div>
  );
}
