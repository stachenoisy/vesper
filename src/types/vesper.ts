export type PowerAction =
  | "shutdown"
  | "restart"
  | "sleep"
  | "hibernate"
  | "lock"
  | "displayOff";

export type TriggerMode =
  | "countdown"
  | "networkIdle"
  | "cpuIdle"
  | "processExit";

export type TimerPhase =
  | "idle"
  | "countdown"
  | "monitoring"
  | "snoozeWarning"
  | "executed";

export type UiPhase =
  | "idle"
  | "running"
  | "monitoring"
  | "paused"
  | "snooze_warning"
  | "executed";

export type SetupTab = "timer" | "clock" | "smart";

export type NetworkDirection = "total" | "download" | "upload";

export type HardwareLoadTarget = "cpu" | "gpu" | "both";

export interface SmartTriggerConfig {
  networkEnabled: boolean;
  cpuEnabled: boolean;
  processEnabled: boolean;
  networkDirection: NetworkDirection;
  hardwareTarget: HardwareLoadTarget;
  networkThresholdKbps: number;
  networkGraceSeconds: number;
  cpuThresholdPercent: number;
  cpuGraceSeconds: number;
  targetProcessName: string | null;
}

export interface ProcessInfo {
  name: string;
  pidCount: number;
  memoryMb: number;
}

export interface TelemetrySnapshot {
  networkRxKbps: number;
  networkTxKbps: number;
  networkTotalKbps: number;
  cpuUsagePercent: number;
  gpuUsagePercent: number | null;
  targetProcessRunning: boolean | null;
  idleStreakSeconds: number;
  idleRequiredSeconds: number;
  networkIdleStreak: number;
  cpuIdleStreak: number;
}

export interface AppStateSnapshot {
  phase: TimerPhase;
  action: PowerAction;
  mode: TriggerMode;
  forceClose: boolean;
  dryRun: boolean;
  totalSeconds: number;
  remainingSeconds: number;
  isPaused: boolean;
  pillVisible: boolean;
  snoozeVisible: boolean;
  smartConfig: SmartTriggerConfig;
  targetTimeLabel: string | null;
  triggerReason: string | null;
  lastExecutionMessage: string | null;
  lastError: string | null;
}

export interface UserSettings {
  showSnoozeWarning: boolean;
  lowGpuMode: boolean;
}
