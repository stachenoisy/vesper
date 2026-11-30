import { useEffect } from "react";
import { motion } from "motion/react";
import { Clock, X } from "lucide-react";
import { useVesperState } from "../../hooks/useVesperState";
import { getActionMeta, LIQUID_SPRING } from "../../lib/actions";
import { CountdownDigits } from "../ui/GlassPrimitives";

export function SnoozeOverlayWindow() {
  const { state, hydrated, actions } = useVesperState();
  const actionMeta = getActionMeta(state.action);
  const ActionIcon = actionMeta.icon;

  const progressRatio = Math.max(0, Math.min(1, state.remainingSeconds / 60));

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        event.preventDefault();
        void actions.extendTimer(900);
      } else if (event.code === "Escape") {
        event.preventDefault();
        void actions.cancelTimer();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [actions]);

  return (
    <div className="flex h-full w-full items-center justify-center p-2.5">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={LIQUID_SPRING}
        className="liquid-snooze-shell flex h-full w-full flex-col justify-between rounded-[26px] px-4 py-3"
      >
        {/* Top Row: Frosted Squircle Icon + Urgent Message + Ultra-Light Countdown */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] border border-white/[0.12] bg-white/[0.08] bg-clip-padding text-[#FF9B85]">
              <ActionIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold tracking-wider text-white/75 uppercase">
                  Imminent {actionMeta.label}
                </span>
                {hydrated && state.dryRun && (
                  <span className="rounded-full border border-white/[0.14] bg-white/[0.09] bg-clip-padding px-1.5 py-0.2 text-[9px] font-medium text-amber-200/90">
                    Dry Run
                  </span>
                )}
              </div>
              <div className="truncate text-[12.5px] font-medium glass-text">
                {state.triggerReason
                  ? `${state.triggerReason} — PC will ${actionMeta.verb}`
                  : `Your PC will ${actionMeta.verb} in`}
              </div>
            </div>
          </div>

          <CountdownDigits
            totalSeconds={state.remainingSeconds}
            className="shrink-0 text-[38px] leading-none font-extralight tracking-[-0.03em]"
          />
        </div>

        {/* Sleek 3px Recessed Glass Track with Luminous Coral-Rose Fluid Fill */}
        <div className="relative z-10 h-[3px] w-full overflow-hidden rounded-full bg-white/[0.10]">
          <div
            className="h-full origin-left rounded-full bg-gradient-to-r from-[#FFAE6B] via-[#FF886B] to-[#FF6464] transition-transform duration-500 ease-linear"
            style={{ transform: `scaleX(${progressRatio})` }}
          />
        </div>

        {/* Bottom Row: Restrained Apple-Grade Frosted Primary + Quiet Dark-Glass Cancel */}
        <div className="relative z-10 grid grid-cols-2 gap-2.5">
          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void actions.extendTimer(900)}
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/95 bg-white/90 bg-clip-padding py-1.5 text-xs font-semibold text-[#0E1015] shadow-[0_6px_18px_-4px_rgba(0,0,0,0.35)] transition-colors hover:bg-white"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>+15m Snooze</span>
            <kbd className="ml-0.5 rounded border border-current/20 px-1.5 py-0.2 text-[10px] font-medium opacity-55">
              Space
            </kbd>
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.015 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => void actions.cancelTimer()}
            className="flex items-center justify-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.06] bg-clip-padding py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12]"
          >
            <X className="h-3.5 w-3.5" />
            <span>Cancel</span>
            <kbd className="ml-0.5 rounded border border-current/20 px-1.5 py-0.2 text-[10px] font-medium opacity-45">
              Esc
            </kbd>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
