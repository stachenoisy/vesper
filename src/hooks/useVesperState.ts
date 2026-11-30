import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AppStateSnapshot,
  PowerAction,
  ProcessInfo,
  SmartTriggerConfig,
  TelemetrySnapshot,
  TriggerMode,
  UiPhase,
  UserSettings,
} from "../types/vesper";
import * as tauri from "../lib/tauri";

const DEFAULT_SMART_CONFIG: SmartTriggerConfig = {
  networkEnabled: false,
  cpuEnabled: false,
  processEnabled: false,
  networkDirection: "total",
  hardwareTarget: "cpu",
  networkThresholdKbps: 100,
  networkGraceSeconds: 30,
  cpuThresholdPercent: 10,
  cpuGraceSeconds: 30,
  targetProcessName: null,
};

const DEFAULT_SETTINGS: UserSettings = {
  showSnoozeWarning: true,
  lowGpuMode: false,
};

const INITIAL_STATE: AppStateSnapshot = {
  phase: "idle",
  action: "shutdown",
  mode: "countdown",
  forceClose: false,
  dryRun: false,
  totalSeconds: 1800,
  remainingSeconds: 0,
  isPaused: false,
  pillVisible: false,
  snoozeVisible: false,
  smartConfig: DEFAULT_SMART_CONFIG,
  targetTimeLabel: null,
  triggerReason: null,
  lastExecutionMessage: null,
  lastError: null,
};

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  networkRxKbps: 0,
  networkTxKbps: 0,
  networkTotalKbps: 0,
  cpuUsagePercent: 0,
  gpuUsagePercent: null,
  targetProcessRunning: null,
  idleStreakSeconds: 0,
  idleRequiredSeconds: 0,
  networkIdleStreak: 0,
  cpuIdleStreak: 0,
};

function deriveUiPhase(state: AppStateSnapshot): UiPhase {
  if (state.phase === "idle") return "idle";
  if (state.phase === "executed") return "executed";
  if (state.phase === "monitoring") return "monitoring";
  if (state.isPaused) return "paused";
  if (state.phase === "snoozeWarning") return "snooze_warning";
  return "running";
}

export function useVesperState(options?: { subscribeTelemetry?: boolean }) {
  const subscribeTelemetry = options?.subscribeTelemetry ?? false;

  const [state, setState] = useState<AppStateSnapshot>(INITIAL_STATE);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [telemetry, setTelemetry] =
    useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.lowGpu = settings.lowGpuMode
      ? "true"
      : "false";
  }, [settings.lowGpuMode]);

  useEffect(() => {
    if (!tauri.isTauriRuntime()) {
      setHydrated(true);
      return;
    }

    let cancelled = false;
    let unlistenState: (() => void) | undefined;
    let unlistenSettings: (() => void) | undefined;
    let unlistenTelemetry: (() => void) | undefined;

    Promise.all([tauri.getState(), tauri.getSettings()])
      .then(([snapshot, userSettings]) => {
        if (!cancelled) {
          setState(snapshot);
          setSettings(userSettings);
          setHydrated(true);
        }
      })
      .catch(() => {
        if (!cancelled) setHydrated(true);
      });

    tauri
      .subscribeStateSync((snapshot) => {
        if (!cancelled) setState(snapshot);
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlistenState = fn;
      });

    tauri
      .subscribeSettingsSync((userSettings) => {
        if (!cancelled) setSettings(userSettings);
      })
      .then((fn) => {
        if (cancelled) fn();
        else unlistenSettings = fn;
      });

    if (subscribeTelemetry) {
      tauri
        .subscribeTelemetry((sample) => {
          if (!cancelled) setTelemetry(sample);
        })
        .then((fn) => {
          if (cancelled) fn();
          else unlistenTelemetry = fn;
        });
    }

    return () => {
      cancelled = true;
      unlistenState?.();
      unlistenSettings?.();
      unlistenTelemetry?.();
    };
  }, [subscribeTelemetry]);

  const uiPhase = useMemo(() => deriveUiPhase(state), [state]);
  const isActive =
    state.phase === "countdown" ||
    state.phase === "monitoring" ||
    state.phase === "snoozeWarning";

  const startTimer = useCallback(
    async (durationSeconds: number, action: PowerAction, forceClose: boolean) => {
      const next = await tauri.startTimer(durationSeconds, action, forceClose);
      setState(next);
      return next;
    },
    []
  );

  const startClockSchedule = useCallback(
    async (
      durationSeconds: number,
      scheduledTimeLabel: string,
      action: PowerAction,
      forceClose: boolean
    ) => {
      const next = await tauri.startClockSchedule(
        durationSeconds,
        scheduledTimeLabel,
        action,
        forceClose
      );
      setState(next);
      return next;
    },
    []
  );

  const startSmartTrigger = useCallback(
    async (
      mode: TriggerMode,
      action: PowerAction,
      forceClose: boolean,
      config: SmartTriggerConfig
    ) => {
      const next = await tauri.startSmartTrigger(
        mode,
        action,
        forceClose,
        config
      );
      setState(next);
      return next;
    },
    []
  );

  const pauseResumeTimer = useCallback(async () => {
    const next = await tauri.pauseResumeTimer();
    setState(next);
    return next;
  }, []);

  const extendTimer = useCallback(async (extraSeconds = 900) => {
    const next = await tauri.extendTimer(extraSeconds);
    setState(next);
    return next;
  }, []);

  const cancelTimer = useCallback(async () => {
    const next = await tauri.cancelTimer();
    setState(next);
    return next;
  }, []);

  const updatePreferences = useCallback(
    async (patch: {
      action?: PowerAction;
      forceClose?: boolean;
      dryRun?: boolean;
      smartConfig?: SmartTriggerConfig;
    }) => {
      const next = await tauri.updatePreferences(patch);
      setState(next);
      return next;
    },
    []
  );

  const updateSettings = useCallback(
    async (patch: { showSnoozeWarning?: boolean; lowGpuMode?: boolean }) => {
      const next = await tauri.updateSettings(patch);
      setSettings(next);
      return next;
    },
    []
  );

  const setTelemetryActive = useCallback(async (active: boolean) => {
    await tauri.setTelemetryActive(active);
  }, []);

  const listRunningProcesses = useCallback(async (): Promise<ProcessInfo[]> => {
    return tauri.listRunningProcesses();
  }, []);

  const togglePillWindow = useCallback(async (visible?: boolean) => {
    const next = await tauri.togglePillWindow(visible);
    setState(next);
    return next;
  }, []);

  const hideToTray = useCallback(async () => {
    await tauri.hideToTray();
  }, []);

  const quitApp = useCallback(async () => {
    await tauri.quitApp();
  }, []);

  const showMainWindow = useCallback(async () => {
    await tauri.showMainWindow();
  }, []);

  return {
    state,
    settings,
    telemetry,
    hydrated,
    uiPhase,
    isActive,
    actions: {
      startTimer,
      startClockSchedule,
      startSmartTrigger,
      pauseResumeTimer,
      extendTimer,
      cancelTimer,
      updatePreferences,
      updateSettings,
      setTelemetryActive,
      listRunningProcesses,
      togglePillWindow,
      hideToTray,
      quitApp,
      showMainWindow,
    },
  };
}
