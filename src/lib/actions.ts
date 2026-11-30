import {
  HardDrive,
  Lock,
  MonitorOff,
  Moon,
  Power,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import type { PowerAction } from "../types/vesper";

export const LIQUID_SPRING = {
  type: "spring" as const,
  stiffness: 380,
  damping: 30,
  mass: 0.8,
};

export interface PowerActionMeta {
  id: PowerAction;
  label: string;
  shortLabel: string;
  verb: string;
  accentHex: string;
  tileBg: string;
  ctaBg: string;
  switchTint: string;
  borderColor: string;
  glow: string;
  ambientGlow: string;
  badgeBg: string;
  iconGlow: string;
  icon: LucideIcon;
}

export const POWER_ACTIONS: PowerActionMeta[] = [
  {
    id: "shutdown",
    label: "Shut Down",
    shortLabel: "Shut Down",
    verb: "shut down",
    accentHex: "#FF7878",
    tileBg:
      "linear-gradient(180deg, rgba(255, 92, 92, 0.44) 0%, rgba(224, 46, 68, 0.30) 100%)",
    ctaBg: "rgba(232, 62, 74, 0.82)",
    switchTint: "rgba(232, 62, 74, 0.72)",
    borderColor: "rgba(255, 145, 145, 0.40)",
    glow: "rgba(232, 62, 74, 0.38)",
    ambientGlow: "rgba(255, 76, 86, 0.14)",
    badgeBg: "rgba(255, 86, 92, 0.30)",
    iconGlow: "rgba(255, 100, 100, 0.38)",
    icon: Power,
  },
  {
    id: "restart",
    label: "Restart",
    shortLabel: "Restart",
    verb: "restart",
    accentHex: "#C084FC",
    tileBg:
      "linear-gradient(180deg, rgba(182, 122, 255, 0.44) 0%, rgba(132, 68, 228, 0.30) 100%)",
    ctaBg: "rgba(154, 92, 246, 0.82)",
    switchTint: "rgba(154, 92, 246, 0.72)",
    borderColor: "rgba(208, 168, 255, 0.40)",
    glow: "rgba(154, 92, 246, 0.38)",
    ambientGlow: "rgba(168, 102, 255, 0.14)",
    badgeBg: "rgba(168, 102, 255, 0.30)",
    iconGlow: "rgba(182, 122, 255, 0.38)",
    icon: RotateCcw,
  },
  {
    id: "sleep",
    label: "Sleep",
    shortLabel: "Sleep",
    verb: "go to sleep",
    accentHex: "#818CF8",
    tileBg:
      "linear-gradient(180deg, rgba(118, 132, 255, 0.44) 0%, rgba(72, 84, 224, 0.30) 100%)",
    ctaBg: "rgba(92, 108, 242, 0.82)",
    switchTint: "rgba(92, 108, 242, 0.72)",
    borderColor: "rgba(162, 174, 255, 0.40)",
    glow: "rgba(92, 108, 242, 0.38)",
    ambientGlow: "rgba(108, 122, 255, 0.14)",
    badgeBg: "rgba(108, 122, 255, 0.30)",
    iconGlow: "rgba(128, 140, 255, 0.38)",
    icon: Moon,
  },
  {
    id: "lock",
    label: "Lock",
    shortLabel: "Lock",
    verb: "lock",
    accentHex: "#34D399",
    tileBg:
      "linear-gradient(180deg, rgba(52, 211, 153, 0.42) 0%, rgba(16, 164, 114, 0.28) 100%)",
    ctaBg: "rgba(28, 184, 128, 0.82)",
    switchTint: "rgba(28, 184, 128, 0.72)",
    borderColor: "rgba(110, 231, 183, 0.40)",
    glow: "rgba(28, 184, 128, 0.36)",
    ambientGlow: "rgba(38, 198, 142, 0.13)",
    badgeBg: "rgba(38, 198, 142, 0.28)",
    iconGlow: "rgba(52, 211, 153, 0.36)",
    icon: Lock,
  },
  {
    id: "displayOff",
    label: "Display Off",
    shortLabel: "Screen",
    verb: "turn off displays",
    accentHex: "#FCD34D",
    tileBg:
      "linear-gradient(180deg, rgba(253, 224, 118, 0.36) 0%, rgba(245, 184, 52, 0.22) 100%)",
    ctaBg: "rgba(232, 166, 36, 0.80)",
    switchTint: "rgba(232, 166, 36, 0.72)",
    borderColor: "rgba(253, 224, 130, 0.38)",
    glow: "rgba(232, 166, 36, 0.34)",
    ambientGlow: "rgba(251, 191, 36, 0.12)",
    badgeBg: "rgba(251, 191, 36, 0.26)",
    iconGlow: "rgba(253, 224, 118, 0.36)",
    icon: MonitorOff,
  },
  {
    id: "hibernate",
    label: "Hibernate",
    shortLabel: "Hibernate",
    verb: "hibernate",
    accentHex: "#38BDF8",
    tileBg:
      "linear-gradient(180deg, rgba(56, 189, 248, 0.42) 0%, rgba(14, 132, 206, 0.28) 100%)",
    ctaBg: "rgba(32, 158, 224, 0.82)",
    switchTint: "rgba(32, 158, 224, 0.72)",
    borderColor: "rgba(125, 211, 252, 0.40)",
    glow: "rgba(32, 158, 224, 0.38)",
    ambientGlow: "rgba(42, 178, 246, 0.14)",
    badgeBg: "rgba(42, 178, 246, 0.28)",
    iconGlow: "rgba(56, 189, 248, 0.36)",
    icon: HardDrive,
  },
];

export function getActionMeta(action: PowerAction): PowerActionMeta {
  return POWER_ACTIONS.find((a) => a.id === action) ?? POWER_ACTIONS[0];
}

export function splitHMS(totalSeconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

export function formatClockEta(remainingSeconds: number): string {
  const target = new Date(Date.now() + Math.max(0, remainingSeconds) * 1000);
  return target.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function computeClockSchedule(targetHour: number, targetMinute: number) {
  const now = new Date();
  const target = new Date(now);
  target.setHours(targetHour, targetMinute, 0, 0);

  let isTomorrow = false;
  if (target.getTime() <= now.getTime() + 1000) {
    target.setDate(target.getDate() + 1);
    isTomorrow = true;
  }

  const durationSeconds = Math.max(
    1,
    Math.round((target.getTime() - now.getTime()) / 1000)
  );

  const formattedTarget = target.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  const { hours, minutes } = splitHMS(durationSeconds);
  const relativeText =
    hours > 0 ? `${hours}h ${minutes}m` : `${Math.max(1, minutes)}m`;

  return {
    durationSeconds,
    formattedTarget,
    isTomorrow,
    relativeText,
  };
}
