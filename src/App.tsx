import * as Tooltip from "@radix-ui/react-tooltip";
import { MotionConfig } from "motion/react";
import { MainWindow } from "./components/main/MainWindow";
import { FloatingPillWindow } from "./components/pill/FloatingPillWindow";
import { SnoozeOverlayWindow } from "./components/snooze/SnoozeOverlayWindow";
import { useVesperState } from "./hooks/useVesperState";
import { getWindowLabel } from "./lib/tauri";

export function App() {
  const windowLabel = getWindowLabel();
  const { settings } = useVesperState();

  return (
    <MotionConfig reducedMotion={settings.lowGpuMode ? "always" : "user"}>
      <Tooltip.Provider delayDuration={350}>
        {windowLabel === "pill" ? (
          <FloatingPillWindow />
        ) : windowLabel === "snooze" ? (
          <SnoozeOverlayWindow />
        ) : (
          <MainWindow />
        )}
      </Tooltip.Provider>
    </MotionConfig>
  );
}

export default App;
