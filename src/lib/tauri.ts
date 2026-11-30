import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import type {
  AppStateSnapshot,
  PowerAction,
  ProcessInfo,
  SmartTriggerConfig,
  TelemetrySnapshot,
  TriggerMode,
  UserSettings,
} from "../types/vesper";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function getWindowLabel(): string {
  if (isTauriRuntime()) {
    try {
      return getCurrentWebviewWindow().label;
    } catch {
      // Fallback below
    }
  }
  const params = new URLSearchParams(window.location.search);
  return params.get("window") ?? "main";
}

export async function startWindowDrag(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWebviewWindow().startDragging();
}

export async function getState(): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("get_state");
}

export async function getSettings(): Promise<UserSettings> {
  return invoke<UserSettings>("get_settings");
}

export async function updateSettings(patch: {
  showSnoozeWarning?: boolean;
  lowGpuMode?: boolean;
}): Promise<UserSettings> {
  return invoke<UserSettings>("update_settings", patch);
}

export async function setTelemetryActive(active: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_telemetry_active", { active });
}

export async function startTimer(
  durationSeconds: number,
  action: PowerAction,
  forceClose: boolean
): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("start_timer", {
    durationSeconds,
    action,
    forceClose,
  });
}

export async function startClockSchedule(
  durationSeconds: number,
  scheduledTimeLabel: string,
  action: PowerAction,
  forceClose: boolean
): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("start_clock_schedule", {
    durationSeconds,
    scheduledTimeLabel,
    action,
    forceClose,
  });
}

export async function startSmartTrigger(
  mode: TriggerMode,
  action: PowerAction,
  forceClose: boolean,
  config: SmartTriggerConfig
): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("start_smart_trigger", {
    mode,
    action,
    forceClose,
    config,
  });
}

export async function pauseResumeTimer(): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("pause_resume_timer");
}

export async function extendTimer(
  extraSeconds: number
): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("extend_timer", { extraSeconds });
}

export async function cancelTimer(): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("cancel_timer");
}

export async function updatePreferences(patch: {
  action?: PowerAction;
  forceClose?: boolean;
  dryRun?: boolean;
  smartConfig?: SmartTriggerConfig;
}): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("update_preferences", patch);
}

export async function listRunningProcesses(): Promise<ProcessInfo[]> {
  return invoke<ProcessInfo[]>("list_running_processes");
}

export async function togglePillWindow(
  visible?: boolean
): Promise<AppStateSnapshot> {
  return invoke<AppStateSnapshot>("toggle_pill_window", {
    visible: visible ?? null,
  });
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("hide_to_tray");
}

export async function quitApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quit_app");
}

export async function showMainWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("show_main_window");
}

export function subscribeStateSync(
  callback: (snapshot: AppStateSnapshot) => void
): Promise<UnlistenFn> {
  return listen<AppStateSnapshot>("vesper://state-sync", (event) => {
    callback(event.payload);
  });
}

export function subscribeTelemetry(
  callback: (telemetry: TelemetrySnapshot) => void
): Promise<UnlistenFn> {
  return listen<TelemetrySnapshot>("vesper://telemetry", (event) => {
    callback(event.payload);
  });
}

export function subscribeSettingsSync(
  callback: (settings: UserSettings) => void
): Promise<UnlistenFn> {
  return listen<UserSettings>("vesper://settings-sync", (event) => {
    callback(event.payload);
  });
}
