import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Maximize2, Pause, Play, Plus, X } from "lucide-react";
import { useVesperState } from "../../hooks/useVesperState";
import { getActionMeta, LIQUID_SPRING } from "../../lib/actions";
import { startWindowDrag } from "../../lib/tauri";
import { cn } from "../../lib/utils";
import { CountdownDigits } from "../ui/GlassPrimitives";

export function FloatingPillWindow() {
  const { state, isActive, actions } = useVesperState();
  const [expanded, setExpanded] = useState(false);
  const leaveTimerRef = useRef<number | null>(null);

  const actionMeta = getActionMeta(state.action);
  const ActionIcon = actionMeta.icon;

  const isMonitoring = state.phase === "monitoring";
  const isWarning = state.phase === "snoozeWarning";
  const isPaused = state.isPaused;

  const statusDotClass = !isActive
    ? "bg-white/45"
    : isPaused
      ? "bg-amber-300"
      : isWarning
        ? "bg-rose-400"
        : isMonitoring
          ? "bg-sky-400"
          : "bg-emerald-400";

  const handlePointerEnter = () => {
    if (leaveTimerRef.current !== null) {
      window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setExpanded(true);
  };

  const handlePointerLeave = () => {
    leaveTimerRef.current = window.setTimeout(() => {
      setExpanded(false);
    }, 150);
  };

  const handleBodyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button")) return;
    void startWindowDrag();
  };

  return (
    <div className="flex h-full w-full items-center justify-center p-2">
      <motion.div
        initial={false}
        animate={{
          width: expanded ? 302 : 172,
          height: expanded ? 46 : 42,
        }}
        transition={LIQUID_SPRING}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onPointerDown={handleBodyPointerDown}
        className="liquid-smoked-capsule flex cursor-grab items-center justify-between overflow-hidden rounded-full px-2 active:cursor-grabbing"
      >
        {/* Left: Colored Translucent Semantic Badge + Clean Tabular Text */}
        <div className="relative z-10 flex min-w-0 items-center gap-2">
          <div
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-clip-padding"
            style={{
              background: actionMeta.badgeBg,
              borderColor: actionMeta.borderColor,
            }}
          >
            <ActionIcon className="h-3.5 w-3.5 text-white" />
          </div>

          {state.phase === "countdown" || state.phase === "snoozeWarning" ? (
            <div className="flex items-center gap-1.5">
              <span
                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDotClass)}
              />
              <CountdownDigits
                totalSeconds={state.remainingSeconds}
                className="text-[13px] font-semibold tracking-tight"
              />
            </div>
          ) : isMonitoring ? (
            <div className="flex items-center gap-1.5">
              <span
                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDotClass)}
              />
              <span className="truncate text-[12.5px] font-medium glass-text">
                Watching
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span
                className={cn("h-1.5 w-1.5 shrink-0 rounded-full", statusDotClass)}
              />
              <span className="truncate text-[12.5px] font-medium glass-text">
                Ready
              </span>
            </div>
          )}
        </div>

        {/* Right: Subtle Expand Icon OR Hover-Expanded Translucent Controls */}
        <div className="relative z-10 flex shrink-0 items-center">
          <AnimatePresence mode="wait" initial={false}>
            {!expanded ? (
              <motion.div
                key="compact-right"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.14 }}
                className="pl-1"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-white/80">
                  <Maximize2 className="h-3 w-3" />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="expanded-controls"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={LIQUID_SPRING}
                className="flex items-center gap-1"
              >
                {(state.phase === "countdown" ||
                  state.phase === "snoozeWarning") && (
                  <>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => void actions.extendTimer(900)}
                      title="Add 15 minutes"
                      className="liquid-pill-btn flex h-7 items-center gap-0.5 rounded-full px-2.5 text-[10.5px] font-semibold glass-text"
                    >
                      <Plus className="h-3 w-3" />
                      <span>15m</span>
                    </motion.button>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => void actions.pauseResumeTimer()}
                      aria-label={isPaused ? "Resume timer" : "Pause timer"}
                      title={isPaused ? "Resume" : "Pause"}
                      className="liquid-pill-btn flex h-7 w-7 items-center justify-center rounded-full glass-text"
                    >
                      {isPaused ? (
                        <Play className="h-3 w-3 fill-current" />
                      ) : (
                        <Pause className="h-3 w-3" />
                      )}
                    </motion.button>
                  </>
                )}

                {isActive && (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.07 }}
                    whileTap={{ scale: 0.94 }}
                    onClick={() => void actions.cancelTimer()}
                    aria-label="Cancel active timer"
                    title="Cancel"
                    className="liquid-pill-btn flex h-7 w-7 items-center justify-center rounded-full glass-text-secondary hover:border-rose-400/35 hover:bg-rose-500/25 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </motion.button>
                )}

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.07 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => void actions.showMainWindow()}
                  aria-label="Open main Vesper window"
                  title="Expand to Main"
                  className="liquid-lens flex h-7 w-7 items-center justify-center rounded-full text-white"
                >
                  <Maximize2 className="h-3 w-3" />
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
