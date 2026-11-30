import { useEffect, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  Clock,
  Minus,
  PictureInPicture2,
  Settings,
  ShieldCheck,
  Timer,
  X,
  Zap,
} from "lucide-react";
import vesperIcon from "../../assets/vesper-icon.png";
import { useVesperState } from "../../hooks/useVesperState";
import {
  computeClockSchedule,
  getActionMeta,
  LIQUID_SPRING,
  POWER_ACTIONS,
} from "../../lib/actions";
import { startWindowDrag } from "../../lib/tauri";
import { cn } from "../../lib/utils";
import type { SetupTab } from "../../types/vesper";
import { GlassSwitch, GlassTooltip } from "../ui/GlassPrimitives";
import { ActiveView } from "./ActiveView";
import { ClockTab } from "./ClockTab";
import { SmartTab } from "./SmartTab";
import { TimerTab } from "./TimerTab";

const TABS: { id: SetupTab; label: string; icon: typeof Timer }[] = [
  { id: "timer", label: "Timer", icon: Timer },
  { id: "clock", label: "Clock", icon: Clock },
  { id: "smart", label: "Smart", icon: Zap },
];

export function MainWindow() {
  const { state, settings, telemetry, hydrated, isActive, actions } =
    useVesperState({
      subscribeTelemetry: true,
    });
  const [activeTab, setActiveTab] = useState<SetupTab>("timer");
  const [draftDuration, setDraftDuration] = useState<number>(30 * 60);
  const [clockHour, setClockHour] = useState<number>(() => {
    const d = new Date(Date.now() + 3600 * 1000);
    return d.getHours();
  });
  const [clockMinute, setClockMinute] = useState<number>(() => {
    const d = new Date(Date.now() + 3600 * 1000);
    return Math.floor(d.getMinutes() / 5) * 5;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setBannerDismissed(false);
  }, [state.lastExecutionMessage, state.lastError]);

  useEffect(() => {
    const active = !isActive && activeTab === "smart";
    void actions.setTelemetryActive(active);
    return () => {
      void actions.setTelemetryActive(false);
    };
  }, [isActive, activeTab, actions]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen]);

  const activeActionMeta = getActionMeta(state.action);

  const handlePrimaryStart = async () => {
    setLocalError(null);
    try {
      if (activeTab === "timer") {
        await actions.startTimer(draftDuration, state.action, state.forceClose);
      } else if (activeTab === "clock") {
        const schedule = computeClockSchedule(clockHour, clockMinute);
        await actions.startClockSchedule(
          schedule.durationSeconds,
          schedule.formattedTarget,
          state.action,
          state.forceClose
        );
      } else {
        const cfg = state.smartConfig;
        const primaryMode = cfg.networkEnabled
          ? "networkIdle"
          : cfg.cpuEnabled
            ? "cpuIdle"
            : "processExit";
        await actions.startSmartTrigger(
          primaryMode,
          state.action,
          state.forceClose,
          cfg
        );
      }
    } catch (err) {
      setLocalError(typeof err === "string" ? err : "Unable to start timer");
    }
  };

  const smartEnabledCount =
    Number(state.smartConfig.networkEnabled) +
    Number(state.smartConfig.cpuEnabled) +
    Number(state.smartConfig.processEnabled);

  const canStart = activeTab !== "smart" || smartEnabledCount > 0;
  const feedbackText =
    localError ??
    state.lastError ??
    (!bannerDismissed ? state.lastExecutionMessage : null);
  const isErrorBanner = Boolean(localError ?? state.lastError);

  const startButton = (
    <motion.button
      type="button"
      whileHover={canStart ? { scale: 1.02 } : undefined}
      whileTap={canStart ? { scale: 0.97 } : undefined}
      disabled={!canStart}
      onClick={() => void handlePrimaryStart()}
      style={
        {
          "--cta-bg": activeActionMeta.ctaBg,
          "--cta-glow": activeActionMeta.glow,
        } as CSSProperties
      }
      className="liquid-cta group flex items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold tracking-wide glass-text disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span>
        {activeTab === "timer"
          ? "Start Timer"
          : activeTab === "clock"
            ? "Schedule"
            : "Start Monitor"}
      </span>
      {activeTab === "smart" ? (
        <ShieldCheck className="h-3.5 w-3.5 stroke-[1.85] transition-transform group-hover:translate-x-0.5" />
      ) : (
        <ArrowRight className="h-3.5 w-3.5 stroke-[1.85] transition-transform group-hover:translate-x-0.5" />
      )}
    </motion.button>
  );

  return (
    <div className="liquid-glass-shell fixed inset-0 flex h-full w-full flex-col overflow-hidden rounded-[8px] p-5">
      {/* Subtle Static Ambient Glow Matching Selected Power Action (hidden in Low GPU Mode) */}
      {!settings.lowGpuMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(320px 210px at 50% -10%, ${activeActionMeta.ambientGlow} 0%, transparent 78%)`,
          }}
        />
      )}

      {/* Frameless Titlebar */}
      <header className="relative z-20 mb-3 flex h-8 shrink-0 items-center justify-between">
        {/* Full-header Background Drag Field + Truly Centered Absolute Drag Handle */}
        <div
          data-tauri-drag-region
          onMouseDown={(e) => {
            if (e.button === 0) {
              void startWindowDrag();
            }
          }}
          title="Drag window"
          className="group absolute inset-0 z-10 cursor-grab active:cursor-grabbing"
        >
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-1 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/20 transition-colors group-hover:bg-white/40" />
        </div>

        <div
          data-tauri-drag-region="false"
          onMouseDown={(e) => e.stopPropagation()}
          className="relative z-20 flex shrink-0 items-center gap-2"
        >
          <img
            src={vesperIcon}
            alt="Vesper"
            draggable={false}
            className="h-6 w-6 rounded-[6px] border border-white/[0.12] bg-clip-padding object-cover"
          />
          <span className="text-[13px] font-semibold tracking-tight glass-text">
            Vesper
          </span>

          {hydrated && state.dryRun && (
            <GlassTooltip content="Debug safety active: power actions are simulated without turning off your PC">
              <span className="inline-flex cursor-default items-center rounded-full border border-white/[0.16] bg-white/[0.1] bg-clip-padding px-2 py-0.5 text-[10px] font-medium text-amber-200">
                Dry Run
              </span>
            </GlassTooltip>
          )}
        </div>

        {/* Non-draggable Window Controls: Settings, Mini Pill, Minimize, Quit */}
        <div
          data-tauri-drag-region="false"
          onMouseDown={(e) => e.stopPropagation()}
          className="relative z-20 flex shrink-0 items-center gap-1.5"
        >
          <GlassTooltip content="Settings">
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-label="Open Settings"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition",
                settingsOpen
                  ? "liquid-chip-active text-white"
                  : "liquid-pill-btn glass-text-secondary hover:text-white"
              )}
            >
              <Settings className="h-3.5 w-3.5" />
            </motion.button>
          </GlassTooltip>

          <GlassTooltip
            content={
              state.pillVisible ? "Hide Floating Pill" : "Show Floating Pill"
            }
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => void actions.togglePillWindow()}
              aria-label="Toggle Floating Pill"
              className={cn(
                "flex h-7 w-7 items-center justify-center rounded-full transition",
                state.pillVisible
                  ? "liquid-chip-active text-white"
                  : "liquid-pill-btn glass-text-secondary hover:text-white"
              )}
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
            </motion.button>
          </GlassTooltip>

          <GlassTooltip content="Minimize to Tray">
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => void actions.hideToTray()}
              aria-label="Minimize to Tray"
              className="liquid-pill-btn flex h-7 w-7 items-center justify-center rounded-full glass-text-secondary hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </motion.button>
          </GlassTooltip>

          <GlassTooltip content="Quit Vesper">
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.92 }}
              onClick={() => void actions.quitApp()}
              aria-label="Quit Vesper"
              className="liquid-pill-btn flex h-7 w-7 items-center justify-center rounded-full glass-text-secondary hover:border-rose-400/35 hover:bg-rose-500/25 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </motion.button>
          </GlassTooltip>
        </div>
      </header>

      {/* Anchored Settings Popover */}
      <AnimatePresence>
        {settingsOpen && (
          <>
            <div
              data-tauri-drag-region="false"
              onClick={() => setSettingsOpen(false)}
              className="fixed inset-0 z-30"
            />
            <motion.div
              data-tauri-drag-region="false"
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={LIQUID_SPRING}
              className="absolute top-14 right-5 z-40 w-[268px] rounded-[18px] border border-white/[0.14] bg-[#161924]/95 p-3.5 shadow-[0_18px_40px_rgba(0,0,0,0.5)]"
            >
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-tight glass-text">
                  Preferences
                </span>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close Settings"
                  className="rounded-full p-1 text-white/55 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium glass-text">
                      60s Shutdown Reminder
                    </div>
                    <div className="text-[10px] leading-snug glass-text-muted">
                      Show warning overlay before power action
                    </div>
                  </div>
                  <GlassSwitch
                    checked={settings.showSnoozeWarning}
                    onCheckedChange={(checked) =>
                      void actions.updateSettings({
                        showSnoozeWarning: checked,
                      })
                    }
                    ariaLabel="Toggle 60s Shutdown Reminder"
                    accentTint={activeActionMeta.switchTint}
                  />
                </div>

                <div className="h-px bg-white/[0.08]" />

                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-medium glass-text">
                      Low GPU Mode
                    </div>
                    <div className="text-[10px] leading-snug glass-text-muted">
                      Disable acrylic blur &amp; effects to minimize GPU load
                    </div>
                  </div>
                  <GlassSwitch
                    checked={settings.lowGpuMode}
                    onCheckedChange={(checked) =>
                      void actions.updateSettings({ lowGpuMode: checked })
                    }
                    ariaLabel="Toggle Low GPU Mode"
                    accentTint={activeActionMeta.switchTint}
                  />
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Optional Execution / Error Banner */}
      <AnimatePresence initial={false}>
        {feedbackText && !isActive && (
          <motion.div
            initial={{ opacity: 0, height: 0, marginBottom: 0 }}
            animate={{ opacity: 1, height: "auto", marginBottom: 8 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            transition={LIQUID_SPRING}
            className="relative z-10 overflow-hidden"
          >
            <div
              className={cn(
                "flex items-center justify-between gap-2 rounded-full border px-3.5 py-1.5 text-[11px]",
                isErrorBanner
                  ? "border-rose-400/30 bg-rose-500/20 text-rose-100"
                  : "border-emerald-400/30 bg-emerald-500/18 text-emerald-100"
              )}
            >
              <span className="truncate font-medium glass-text">
                {feedbackText}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setBannerDismissed(true);
                }}
                aria-label="Dismiss message"
                className="shrink-0 text-white/70 hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Morphing: Setup vs Active */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <AnimatePresence mode="wait" initial={false}>
          {isActive ? (
            <ActiveView
              key="active-view"
              state={state}
              telemetry={telemetry}
              onPauseResume={() => void actions.pauseResumeTimer()}
              onExtend={(s) => void actions.extendTimer(s)}
              onCancel={() => void actions.cancelTimer()}
              onTogglePill={() => void actions.togglePillWindow()}
              onHideToTray={() => void actions.hideToTray()}
            />
          ) : (
            <motion.div
              key="setup-view"
              initial={{ opacity: 0, y: -8, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.985 }}
              transition={LIQUID_SPRING}
              className="flex min-h-0 flex-1 flex-col justify-between gap-3"
            >
              {/* Clear Dark Segmented Control */}
              <div className="liquid-segmented flex shrink-0 items-center rounded-full p-1">
                {TABS.map((tab) => {
                  const Icon = tab.icon;
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        setActiveTab(tab.id);
                      }}
                      className={cn(
                        "relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 text-xs transition-colors",
                        selected
                          ? "font-semibold glass-text"
                          : "font-medium glass-text-secondary hover:text-white"
                      )}
                    >
                      {selected && (
                        <motion.div
                          layoutId="activeTabLens"
                          transition={LIQUID_SPRING}
                          className="liquid-lens absolute inset-0 -z-10 rounded-full"
                        />
                      )}
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Airy Tab Panel */}
              <div className="min-h-0 flex-1">
                <AnimatePresence mode="wait" initial={false}>
                  {activeTab === "timer" && (
                    <motion.div
                      key="tab-timer"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      transition={LIQUID_SPRING}
                      className="h-full"
                    >
                      <TimerTab
                        durationSeconds={draftDuration}
                        onChangeDuration={setDraftDuration}
                        dryRun={hydrated && state.dryRun}
                      />
                    </motion.div>
                  )}

                  {activeTab === "clock" && (
                    <motion.div
                      key="tab-clock"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      transition={LIQUID_SPRING}
                      className="h-full"
                    >
                      <ClockTab
                        targetHour={clockHour}
                        targetMinute={clockMinute}
                        onChangeTime={(h, m) => {
                          setClockHour(h);
                          setClockMinute(m);
                        }}
                      />
                    </motion.div>
                  )}

                  {activeTab === "smart" && (
                    <motion.div
                      key="tab-smart"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 8 }}
                      transition={LIQUID_SPRING}
                      className="h-full"
                    >
                      <SmartTab
                        config={state.smartConfig}
                        telemetry={telemetry}
                        onChangeConfig={(next) =>
                          void actions.updatePreferences({
                            smartConfig: next,
                          })
                        }
                        onListProcesses={actions.listRunningProcesses}
                        switchTint={activeActionMeta.switchTint}
                        switchGlow={activeActionMeta.glow}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* 6 Translucent Liquid Glass Power Action Squircles */}
              <div className="shrink-0">
                <div className="mb-2 flex items-center justify-between px-0.5 text-[11px] font-medium">
                  <span className="glass-text-muted">Target Action</span>
                  <span className="glass-text">{activeActionMeta.label}</span>
                </div>

                <div className="grid grid-cols-6 gap-1.5">
                  {POWER_ACTIONS.map((item) => {
                    const Icon = item.icon;
                    const selected = state.action === item.id;
                    return (
                      <motion.button
                        key={item.id}
                        type="button"
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() =>
                          void actions.updatePreferences({ action: item.id })
                        }
                        className="relative flex flex-col items-center justify-center gap-1 rounded-[16px] border border-white/[0.07] bg-white/[0.045] px-1 py-2 text-center transition-colors hover:border-white/[0.14] hover:bg-white/[0.11]"
                      >
                        {selected && (
                          <motion.div
                            layoutId="activeActionGlass"
                            transition={LIQUID_SPRING}
                            className="pointer-events-none absolute inset-0 rounded-[16px] border"
                            style={{
                              background: item.tileBg,
                              borderColor: item.borderColor,
                              boxShadow: `inset 0 1px 0 0 rgba(255,255,255,0.42), 0 6px 18px -4px ${item.glow}`,
                            }}
                          />
                        )}
                        <div
                          className={cn(
                            "relative z-10 flex h-6 w-6 items-center justify-center rounded-full",
                            selected
                              ? "bg-white/22 text-white"
                              : "bg-white/[0.06] text-white/70"
                          )}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </div>
                        <span
                          className={cn(
                            "relative z-10 text-[10px] leading-tight font-medium",
                            selected ? "glass-text" : "glass-text-secondary"
                          )}
                        >
                          {item.shortLabel}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* Footer: Antialiased Glass Switch + Jewel-Clean Lens CTA */}
              <div className="flex shrink-0 items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2.5">
                  <GlassSwitch
                    checked={state.forceClose}
                    onCheckedChange={(checked) =>
                      void actions.updatePreferences({ forceClose: checked })
                    }
                    ariaLabel="Toggle Force Close hung applications"
                    accentTint={activeActionMeta.switchTint}
                    accentGlow={activeActionMeta.glow}
                  />
                  <div className="flex flex-col">
                    <span className="text-xs leading-tight font-medium glass-text">
                      Force Close
                    </span>
                    <span className="text-[10px] leading-tight glass-text-muted">
                      Terminate hung apps
                    </span>
                  </div>
                </div>

                {!canStart ? (
                  <GlassTooltip content="Select at least one trigger" side="top">
                    <span className="inline-flex">{startButton}</span>
                  </GlassTooltip>
                ) : (
                  startButton
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
