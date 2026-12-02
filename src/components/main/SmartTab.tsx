import { useCallback, useMemo, useState } from "react";
import NumberFlow from "@number-flow/react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ChevronDown,
  Cpu,
  Download,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import type {
  HardwareLoadTarget,
  NetworkDirection,
  ProcessInfo,
  SmartTriggerConfig,
  TelemetrySnapshot,
} from "../../types/vesper";
import { LIQUID_SPRING } from "../../lib/actions";
import { cn } from "../../lib/utils";
import { GlassSlider, GlassSwitch } from "../ui/GlassPrimitives";

interface SmartTabProps {
  config: SmartTriggerConfig;
  telemetry: TelemetrySnapshot;
  onChangeConfig: (next: SmartTriggerConfig) => void;
  onListProcesses: () => Promise<ProcessInfo[]>;
  switchTint?: string;
  switchGlow?: string;
}

const NET_THRESHOLDS: { label: string; value: number }[] = [
  { label: "50 KB/s", value: 50 },
  { label: "100 KB/s", value: 100 },
  { label: "250 KB/s", value: 250 },
  { label: "500 KB/s", value: 500 },
  { label: "1 MB/s", value: 1024 },
  { label: "5 MB/s", value: 5120 },
];

const CPU_THRESHOLDS: { label: string; value: number }[] = [
  { label: "5%", value: 5 },
  { label: "10%", value: 10 },
  { label: "15%", value: 15 },
  { label: "20%", value: 20 },
  { label: "30%", value: 30 },
];

const GRACE_DURATIONS: { label: string; value: number }[] = [
  { label: "30s", value: 30 },
  { label: "1m", value: 60 },
  { label: "2m", value: 120 },
  { label: "5m", value: 300 },
  { label: "10m", value: 600 },
];

const NET_DIRECTIONS: { id: NetworkDirection; label: string }[] = [
  { id: "total", label: "Total" },
  { id: "download", label: "Download" },
  { id: "upload", label: "Upload" },
];

const HW_TARGETS: { id: HardwareLoadTarget; label: string }[] = [
  { id: "cpu", label: "CPU" },
  { id: "gpu", label: "GPU" },
  { id: "both", label: "Both" },
];

function formatRate(kbps: number): string {
  if (kbps >= 1024) {
    const mb = kbps / 1024;
    return Number.isInteger(mb) ? `${mb} MB/s` : `${mb.toFixed(1)} MB/s`;
  }
  return `${Math.round(kbps)} KB/s`;
}

function formatGrace(seconds: number): string {
  if (seconds >= 60 && seconds % 60 === 0) {
    return `${seconds / 60}m`;
  }
  return `${seconds}s`;
}

export function SmartTab({
  config,
  telemetry,
  onChangeConfig,
  onListProcesses,
  switchTint,
  switchGlow,
}: SmartTabProps) {
  const [expandedCard, setExpandedCard] = useState<"net" | "hw" | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [processes, setProcesses] = useState<ProcessInfo[]>([]);
  const [loadingProcesses, setLoadingProcesses] = useState(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const fetchProcesses = useCallback(async () => {
    setLoadingProcesses(true);
    setProcessError(null);
    try {
      const list = await onListProcesses();
      setProcesses(list);
    } catch (err) {
      setProcessError(
        err instanceof Error ? err.message : "Unable to query running apps"
      );
    } finally {
      setLoadingProcesses(false);
    }
  }, [onListProcesses]);

  const openPicker = () => {
    setPickerOpen(true);
    void fetchProcesses();
  };

  const filteredProcesses = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return processes;
    return processes.filter((p) => p.name.toLowerCase().includes(q));
  }, [processes, query]);

  const netDirectionLabel =
    NET_DIRECTIONS.find((d) => d.id === config.networkDirection)?.label ??
    "Total";
  const hwTargetLabel =
    config.hardwareTarget === "both"
      ? "CPU & GPU"
      : (HW_TARGETS.find((t) => t.id === config.hardwareTarget)?.label ??
        "CPU");

  const netDrawerOpen = config.networkEnabled && expandedCard === "net";
  const hwDrawerOpen = config.cpuEnabled && expandedCard === "hw";

  return (
    <div className="relative h-full">
      <AnimatePresence mode="wait" initial={false}>
        {pickerOpen ? (
          <motion.div
            key="process-picker"
            initial={{ opacity: 0, y: 8, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.985 }}
            transition={LIQUID_SPRING}
            className="liquid-soft-row flex h-full flex-col rounded-[20px] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="liquid-pill-btn flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium glass-text"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Back</span>
              </button>
              <span className="text-[11.5px] font-semibold glass-text">
                Select Running App
              </span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => void fetchProcesses()}
                aria-label="Refresh running processes"
                className="liquid-pill-btn flex h-6 w-6 items-center justify-center rounded-full glass-text"
              >
                <RefreshCw
                  className={cn("h-3 w-3", loadingProcesses && "animate-spin")}
                />
              </motion.button>
            </div>

            <div className="relative mb-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-white/55" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter running application..."
                className="w-full rounded-full bg-white/[0.1] py-1.5 pr-3 pl-8 text-xs text-white placeholder-white/50 outline-none transition focus:bg-white/[0.15]"
              />
            </div>

            <div className="vesper-scroll flex-1 space-y-1 overflow-y-auto pr-1">
              {loadingProcesses && processes.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs glass-text-muted">
                  Scanning active applications...
                </div>
              ) : processError ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-rose-200">
                  {processError}
                </div>
              ) : filteredProcesses.length === 0 ? (
                <div className="flex h-full items-center justify-center text-xs glass-text-muted">
                  No matching processes
                </div>
              ) : (
                filteredProcesses.map((proc) => {
                  const isSelected =
                    config.targetProcessName?.toLowerCase() ===
                    proc.name.toLowerCase();
                  return (
                    <button
                      key={proc.name}
                      type="button"
                      onClick={() => {
                        onChangeConfig({
                          ...config,
                          processEnabled: true,
                          targetProcessName: proc.name,
                        });
                        setPickerOpen(false);
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left transition",
                        isSelected
                          ? "liquid-chip-active text-white"
                          : "bg-white/[0.06] text-white/85 hover:bg-white/[0.14]"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-300" />
                        <span className="truncate text-[11.5px] font-medium">
                          {proc.name}
                        </span>
                        {proc.pidCount > 1 && (
                          <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[9.5px] text-white/75">
                            ×{proc.pidCount}
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 text-[10.5px] text-white/65 tabular-nums">
                        {proc.memoryMb.toFixed(0)} MB
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="smart-cards"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={LIQUID_SPRING}
            className="vesper-scroll flex h-full flex-col gap-2 overflow-y-auto pr-0.5"
          >
            {/* Card 1: Network Idle */}
            <div
              className={cn(
                "liquid-soft-row shrink-0 rounded-[18px] px-3 py-2.5 transition-colors",
                config.networkEnabled && "border-white/[0.18] bg-white/[0.08]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white/[0.09] text-white">
                    <Download className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold glass-text">
                      <span>Network Idle</span>
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full transition-colors",
                          config.networkEnabled
                            ? "bg-emerald-300"
                            : "bg-white/25"
                        )}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-[10px] glass-text-muted tabular-nums">
                      <span>↓ {Math.round(telemetry.networkRxKbps)}</span>
                      <span>·</span>
                      <span>↑ {Math.round(telemetry.networkTxKbps)} KB/s</span>
                    </div>
                  </div>
                </div>

                <GlassSwitch
                  checked={config.networkEnabled}
                  onCheckedChange={(checked) => {
                    onChangeConfig({ ...config, networkEnabled: checked });
                    setExpandedCard(checked ? "net" : null);
                  }}
                  ariaLabel="Toggle Network Idle trigger"
                  accentTint={switchTint}
                  accentGlow={switchGlow}
                />
              </div>

              {config.networkEnabled && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCard((prev) => (prev === "net" ? null : "net"))
                    }
                    className="mt-2 flex w-full items-center justify-between rounded-xl bg-white/[0.05] px-2.5 py-1 text-[10.5px] glass-text-secondary transition hover:bg-white/[0.09]"
                  >
                    <span className="tabular-nums">
                      {netDirectionLabel} &lt;{" "}
                      {formatRate(config.networkThresholdKbps)} ·{" "}
                      {formatGrace(config.networkGraceSeconds)}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 transition-transform",
                        netDrawerOpen && "rotate-180"
                      )}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {netDrawerOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={LIQUID_SPRING}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2 pt-2.5">
                          <div className="flex items-center gap-1">
                            {NET_DIRECTIONS.map((dir) => (
                              <button
                                key={dir.id}
                                type="button"
                                onClick={() =>
                                  onChangeConfig({
                                    ...config,
                                    networkDirection: dir.id,
                                  })
                                }
                                className={cn(
                                  "flex-1 rounded-full py-1 text-[10.5px] font-medium",
                                  config.networkDirection === dir.id
                                    ? "liquid-chip-active text-white"
                                    : "liquid-chip glass-text-secondary"
                                )}
                              >
                                {dir.label}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1">
                              {NET_THRESHOLDS.map((preset) => (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() =>
                                    onChangeConfig({
                                      ...config,
                                      networkThresholdKbps: preset.value,
                                    })
                                  }
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums",
                                    Math.round(config.networkThresholdKbps) ===
                                      preset.value
                                      ? "liquid-chip-active text-white"
                                      : "liquid-chip glass-text-secondary"
                                  )}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                            <GlassSlider
                              value={Math.min(
                                5120,
                                Math.max(10, config.networkThresholdKbps)
                              )}
                              min={10}
                              max={5120}
                              step={10}
                              onValueChange={(val) =>
                                onChangeConfig({
                                  ...config,
                                  networkThresholdKbps: val,
                                })
                              }
                              ariaLabel="Network threshold KB/s"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] glass-text-muted">
                              Sustain:
                            </span>
                            <div className="flex items-center gap-1">
                              {GRACE_DURATIONS.map((g) => (
                                <button
                                  key={g.value}
                                  type="button"
                                  onClick={() =>
                                    onChangeConfig({
                                      ...config,
                                      networkGraceSeconds: g.value,
                                    })
                                  }
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums",
                                    config.networkGraceSeconds === g.value
                                      ? "liquid-chip-active text-white"
                                      : "liquid-chip glass-text-secondary"
                                  )}
                                >
                                  {g.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>

            {/* Card 2: Hardware Load (CPU / GPU) */}
            <div
              className={cn(
                "liquid-soft-row shrink-0 rounded-[18px] px-3 py-2.5 transition-colors",
                config.cpuEnabled && "border-white/[0.18] bg-white/[0.08]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-white/[0.09] text-white">
                    <Cpu className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold glass-text">
                      <span>Hardware Load</span>
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full transition-colors",
                          config.cpuEnabled ? "bg-sky-300" : "bg-white/25"
                        )}
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[10px] glass-text-muted tabular-nums">
                      <span>
                        CPU{" "}
                        <strong className="font-medium text-white/85">
                          <NumberFlow
                            value={Math.round(telemetry.cpuUsagePercent)}
                            className="tabular-nums"
                          />
                          %
                        </strong>
                      </span>
                      <span>·</span>
                      <span>
                        GPU{" "}
                        <strong className="font-medium text-white/85">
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
                        </strong>
                      </span>
                    </div>
                  </div>
                </div>

                <GlassSwitch
                  checked={config.cpuEnabled}
                  onCheckedChange={(checked) => {
                    onChangeConfig({ ...config, cpuEnabled: checked });
                    setExpandedCard(checked ? "hw" : null);
                  }}
                  ariaLabel="Toggle Hardware Load trigger"
                  accentTint={switchTint}
                  accentGlow={switchGlow}
                />
              </div>

              {config.cpuEnabled && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCard((prev) => (prev === "hw" ? null : "hw"))
                    }
                    className="mt-2 flex w-full items-center justify-between rounded-xl bg-white/[0.05] px-2.5 py-1 text-[10.5px] glass-text-secondary transition hover:bg-white/[0.09]"
                  >
                    <span className="tabular-nums">
                      {hwTargetLabel} &lt;{" "}
                      {Math.round(config.cpuThresholdPercent)}% ·{" "}
                      {formatGrace(config.cpuGraceSeconds)}
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3 w-3 transition-transform",
                        hwDrawerOpen && "rotate-180"
                      )}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {hwDrawerOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={LIQUID_SPRING}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2 pt-2.5">
                          <div className="flex items-center gap-1">
                            {HW_TARGETS.map((target) => (
                              <button
                                key={target.id}
                                type="button"
                                onClick={() =>
                                  onChangeConfig({
                                    ...config,
                                    hardwareTarget: target.id,
                                  })
                                }
                                className={cn(
                                  "flex-1 rounded-full py-1 text-[10.5px] font-medium",
                                  config.hardwareTarget === target.id
                                    ? "liquid-chip-active text-white"
                                    : "liquid-chip glass-text-secondary"
                                )}
                              >
                                {target.id === "both"
                                  ? "Both (CPU & GPU)"
                                  : target.label}
                              </button>
                            ))}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap gap-1">
                              {CPU_THRESHOLDS.map((preset) => (
                                <button
                                  key={preset.value}
                                  type="button"
                                  onClick={() =>
                                    onChangeConfig({
                                      ...config,
                                      cpuThresholdPercent: preset.value,
                                    })
                                  }
                                  className={cn(
                                    "rounded-full px-2.5 py-0.5 text-[10px] font-medium tabular-nums",
                                    Math.round(config.cpuThresholdPercent) ===
                                      preset.value
                                      ? "liquid-chip-active text-white"
                                      : "liquid-chip glass-text-secondary"
                                  )}
                                >
                                  {preset.label}
                                </button>
                              ))}
                            </div>
                            <GlassSlider
                              value={Math.min(
                                80,
                                Math.max(1, config.cpuThresholdPercent)
                              )}
                              min={1}
                              max={80}
                              step={1}
                              onValueChange={(val) =>
                                onChangeConfig({
                                  ...config,
                                  cpuThresholdPercent: val,
                                })
                              }
                              ariaLabel="Hardware load threshold percent"
                            />
                          </div>

                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] glass-text-muted">
                              Sustain:
                            </span>
                            <div className="flex items-center gap-1">
                              {GRACE_DURATIONS.map((g) => (
                                <button
                                  key={g.value}
                                  type="button"
                                  onClick={() =>
                                    onChangeConfig({
                                      ...config,
                                      cpuGraceSeconds: g.value,
                                    })
                                  }
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums",
                                    config.cpuGraceSeconds === g.value
                                      ? "liquid-chip-active text-white"
                                      : "liquid-chip glass-text-secondary"
                                  )}
                                >
                                  {g.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>

            {/* Card 3: Process Watchdog */}
            <div
              className={cn(
                "liquid-soft-row shrink-0 rounded-[18px] px-3 py-2.5 transition-colors",
                config.processEnabled && "border-white/[0.18] bg-white/[0.08]"
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-white/[0.09] text-white">
                    <Terminal className="h-3.5 w-3.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold glass-text">
                      <span>App Exit Watchdog</span>
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full transition-colors",
                          config.processEnabled && config.targetProcessName
                            ? "bg-emerald-300"
                            : "bg-white/25"
                        )}
                      />
                    </div>
                    <div className="text-[10px] leading-tight glass-text-muted">
                      Trigger when selected app closes
                    </div>
                  </div>
                </div>
                <GlassSwitch
                  checked={config.processEnabled}
                  onCheckedChange={(checked) => {
                    if (checked && !config.targetProcessName) {
                      openPicker();
                    } else {
                      onChangeConfig({ ...config, processEnabled: checked });
                    }
                  }}
                  ariaLabel="Toggle App Exit Watchdog trigger"
                  accentTint={switchTint}
                  accentGlow={switchGlow}
                />
              </div>

              {config.processEnabled && (
                <div className="mt-2 flex items-center justify-between rounded-xl bg-white/[0.05] px-2.5 py-1.5 text-[11px]">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        config.targetProcessName
                          ? "bg-emerald-300"
                          : "bg-white/30"
                      )}
                    />
                    <span className="truncate font-medium glass-text-secondary">
                      {config.targetProcessName ?? "No app selected"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={openPicker}
                    className="liquid-chip shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium glass-text"
                  >
                    {config.targetProcessName ? "Change" : "Select"}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
