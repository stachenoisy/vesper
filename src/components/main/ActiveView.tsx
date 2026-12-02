import NumberFlow from "@number-flow/react";
import { motion } from "motion/react";
import {
  Cpu,
  Download,
  EyeOff,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  ShieldAlert,
  Terminal,
  X,
} from "lucide-react";
import type { AppStateSnapshot, TelemetrySnapshot } from "../../types/vesper";
import {
  formatClockEta,
  getActionMeta,
  LIQUID_SPRING,
} from "../../lib/actions";
import { cn } from "../../lib/utils";
import { CountdownDigits } from "../ui/GlassPrimitives";

interface ActiveViewProps {
  state: AppStateSnapshot;
  telemetry: TelemetrySnapshot;
  onPauseResume: () => void;
  onExtend: (seconds?: number) => void;
  onCancel: () => void;
  onTogglePill: () => void;
  onHideToTray: () => void;
}

const GAUGE_RADIUS = 42;
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;

export function ActiveView({
  state,
  telemetry,
  onPauseResume,
  onExtend,
  onCancel,
  onTogglePill,
  onHideToTray,
}: ActiveViewProps) {
  const actionMeta = getActionMeta(state.action);
  const ActionIcon = actionMeta.icon;

  const isMonitoring = state.phase === "monitoring";
  const isWarning = state.phase === "snoozeWarning";
  const isPaused = state.isPaused;

  const total = Math.max(1, state.totalSeconds);
  const elapsed = Math.max(0, total - state.remainingSeconds);
  const elapsedPercent = Math.min(100, Math.round((elapsed / total) * 100));
  const strokeOffset =
    GAUGE_CIRCUMFERENCE - (elapsedPercent / 100) * GAUGE_CIRCUMFERENCE;

  const strokeColor = isPaused
    ? "#FCD34D"
    : isWarning || state.remainingSeconds <= 60
      ? "#FF857D"
      : state.remainingSeconds * 100 <= total * 25
        ? "#FBBF24"
        : "rgba(255, 255, 255, 0.92)";

  const etaLabel = state.targetTimeLabel ?? formatClockEta(state.remainingSeconds);

  const statusText = isMonitoring
    ? "Smart Watch Armed"
    : isPaused
      ? "Paused"
      : isWarning
        ? "Final 60s Warning"
        : "Active Countdown";

  const dotClass = isMonitoring
    ? "bg-sky-300"
    : isPaused
      ? "bg-amber-300"
      : isWarning
        ? "bg-rose-400"
        : "bg-emerald-300";

  const networkDirection = state.smartConfig.networkDirection;
  const networkMeasured =
    networkDirection === "download"
      ? telemetry.networkRxKbps
      : networkDirection === "upload"
        ? telemetry.networkTxKbps
        : telemetry.networkTotalKbps;
  const networkTitle =
    networkDirection === "download"
      ? "Download Idle"
      : networkDirection === "upload"
        ? "Upload Idle"
        : "Network Idle";

  const hwTarget = state.smartConfig.hardwareTarget;
  const hwTitle =
    hwTarget === "gpu"
      ? "GPU Idle"
      : hwTarget === "both"
        ? "CPU & GPU Idle"
        : "CPU Idle";

  return (
    <motion.div
      key="active-view"
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.985 }}
      transition={LIQUID_SPRING}
      className="flex flex-1 flex-col justify-between gap-3 overflow-hidden"
    >
      {/* Top Status Strip */}
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-2">
          <span className={cn("h-2 w-2 rounded-full", dotClass)} />
          <span className="text-xs font-semibold tracking-tight glass-text">
            {statusText}
          </span>
        </div>

        <div
          className="inline-flex items-center gap-1.5 rounded-full border bg-clip-padding px-3 py-1 text-[11px] font-medium glass-text"
          style={{
            background: actionMeta.badgeBg,
            borderColor: actionMeta.borderColor,
          }}
        >
          <ActionIcon className="h-3 w-3 text-white" />
          <span>
            {isMonitoring
              ? actionMeta.label
              : `${actionMeta.label} at ${etaLabel}`}
          </span>
        </div>
      </div>

      {/* Main Focal Content */}
      {isMonitoring ? (
        <div className="flex flex-1 flex-col justify-between py-1">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium glass-text-secondary">
              <ShieldAlert className="h-3.5 w-3.5 text-white/90" />
              <span>Evaluating live telemetry every 1s</span>
            </div>
            {state.forceClose && (
              <span className="liquid-chip rounded-full px-2.5 py-0.5 text-[10px] font-medium glass-text-secondary">
                Force Close
              </span>
            )}
          </div>

          <div className="my-auto space-y-2.5">
            {state.smartConfig.networkEnabled && (
              <div className="liquid-soft-row rounded-[18px] p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium glass-text">
                    <Download className="h-3.5 w-3.5 text-emerald-300" />
                    {networkTitle}
                  </span>
                  <span className="text-[11.5px] font-semibold glass-text tabular-nums">
                    <NumberFlow
                      value={Math.round(networkMeasured)}
                      className="tabular-nums"
                    />{" "}
                    <span className="font-normal glass-text-muted">
                      / &lt;{state.smartConfig.networkThresholdKbps} KB/s
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/18">
                    <div
                      className="h-full origin-left rounded-full bg-emerald-300 transition-transform duration-300"
                      style={{
                        transform: `scaleX(${Math.min(
                          1,
                          telemetry.networkIdleStreak /
                            Math.max(1, state.smartConfig.networkGraceSeconds)
                        )})`,
                      }}
                    />
                  </div>
                  <span className="w-14 text-right text-[10.5px] glass-text-secondary tabular-nums">
                    {telemetry.networkIdleStreak}/
                    {state.smartConfig.networkGraceSeconds}s
                  </span>
                </div>
              </div>
            )}

            {state.smartConfig.cpuEnabled && (
              <div className="liquid-soft-row rounded-[18px] p-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium glass-text">
                    <Cpu className="h-3.5 w-3.5 text-sky-300" />
                    {hwTitle}
                  </span>
                  <span className="text-[11.5px] font-semibold glass-text tabular-nums">
                    {hwTarget !== "gpu" && (
                      <>
                        CPU{" "}
                        <NumberFlow
                          value={Math.round(telemetry.cpuUsagePercent)}
                          className="tabular-nums"
                        />
                        %
                      </>
                    )}
                    {hwTarget === "both" && " · "}
                    {hwTarget !== "cpu" && (
                      <>
                        GPU{" "}
                        {telemetry.gpuUsagePercent !== null ? (
                          <>
                            <NumberFlow
                              value={Math.round(telemetry.gpuUsagePercent)}
                              className="tabular-nums"
                            />
                            %
                          </>
                        ) : (
                          "--"
                        )}
                      </>
                    )}{" "}
                    <span className="font-normal glass-text-muted">
                      / &lt;{state.smartConfig.cpuThresholdPercent}%
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/18">
                    <div
                      className="h-full origin-left rounded-full bg-sky-300 transition-transform duration-300"
                      style={{
                        transform: `scaleX(${Math.min(
                          1,
                          telemetry.cpuIdleStreak /
                            Math.max(1, state.smartConfig.cpuGraceSeconds)
                        )})`,
                      }}
                    />
                  </div>
                  <span className="w-14 text-right text-[10.5px] glass-text-secondary tabular-nums">
                    {telemetry.cpuIdleStreak}/
                    {state.smartConfig.cpuGraceSeconds}s
                  </span>
                </div>
              </div>
            )}

            {state.smartConfig.processEnabled && (
              <div className="liquid-soft-row flex items-center justify-between rounded-[18px] p-3 text-xs">
                <div className="flex items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 text-amber-200" />
                  <span className="font-medium glass-text">
                    {state.smartConfig.targetProcessName ?? "Target App"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10.5px] font-medium text-emerald-100">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                  {telemetry.targetProcessRunning === false
                    ? "Exited"
                    : "Running"}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between px-1 text-[11px] glass-text-muted">
            <span>
              Triggers <span className="glass-text">60s Snooze Warning</span>
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onCancel}
              className="rounded-full bg-rose-400/25 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-rose-400/35"
            >
              Cancel Watch
            </motion.button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-between py-1">
          {/* Circular Gauge + Large Remaining Time */}
          <div className="my-auto flex items-center justify-center gap-6 py-2">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={GAUGE_RADIUS}
                  fill="transparent"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="5.5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={GAUGE_RADIUS}
                  fill="transparent"
                  stroke={strokeColor}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={GAUGE_CIRCUMFERENCE}
                  strokeDashoffset={strokeOffset}
                  className="transition-[stroke-dashoffset,stroke] duration-500 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-base font-semibold glass-text tabular-nums">
                  <NumberFlow value={elapsedPercent} className="tabular-nums" />
                  %
                </span>
                <span className="text-[9px] font-medium tracking-wider glass-text-muted uppercase">
                  Elapsed
                </span>
              </div>
            </div>

            <div className="flex min-w-0 flex-col">
              <span className="text-[11px] font-medium glass-text-muted">
                Remaining Time
              </span>
              <CountdownDigits
                totalSeconds={state.remainingSeconds}
                forceHours
                className="my-0.5 text-[38px] leading-tight font-light tracking-[-0.02em]"
              />
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {state.triggerReason && (
                  <span className="rounded-full bg-amber-300/22 px-2.5 py-0.5 text-[10px] font-medium text-amber-100">
                    {state.triggerReason}
                  </span>
                )}
                {state.forceClose && (
                  <span className="liquid-chip rounded-full px-2.5 py-0.5 text-[10px] font-medium glass-text-secondary">
                    Force Close
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Translucent Control Pills */}
          <div className="grid grid-cols-3 gap-2 pt-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => onExtend(900)}
              className="liquid-pill-btn flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium glass-text"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>+15m</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onPauseResume}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium glass-text",
                isPaused ? "liquid-chip-active" : "liquid-pill-btn"
              )}
            >
              {isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={onCancel}
              className="liquid-pill-btn flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-medium glass-text-secondary hover:bg-rose-400/25 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </motion.button>
          </div>
        </div>
      )}

      {/* Footer Companion Controls */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onTogglePill}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium",
            state.pillVisible
              ? "liquid-chip-active text-white"
              : "liquid-pill-btn glass-text-secondary hover:text-white"
          )}
        >
          <PictureInPicture2 className="h-3.5 w-3.5" />
          <span>{state.pillVisible ? "Hide Mini Pill" : "Show Mini Pill"}</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          onClick={onHideToTray}
          className="liquid-pill-btn flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium glass-text-secondary hover:text-white"
        >
          <EyeOff className="h-3.5 w-3.5" />
          <span>Hide to Tray</span>
        </motion.button>
      </div>
    </motion.div>
  );
}
