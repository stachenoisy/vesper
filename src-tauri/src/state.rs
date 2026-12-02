use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PowerAction {
    Shutdown,
    Restart,
    Sleep,
    Hibernate,
    Lock,
    DisplayOff,
}

impl PowerAction {
    pub fn display_label(self) -> &'static str {
        match self {
            Self::Shutdown => "Shut Down",
            Self::Restart => "Restart",
            Self::Sleep => "Sleep",
            Self::Hibernate => "Hibernate",
            Self::Lock => "Lock",
            Self::DisplayOff => "Display Off",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TriggerMode {
    Countdown,
    NetworkIdle,
    CpuIdle,
    ProcessExit,
}

impl TriggerMode {
    pub fn display_label(self) -> &'static str {
        match self {
            Self::Countdown => "Timer",
            Self::NetworkIdle => "Network Idle",
            Self::CpuIdle => "CPU Idle",
            Self::ProcessExit => "Process Exit",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum NetworkDirection {
    #[default]
    Total,
    Download,
    Upload,
}

impl NetworkDirection {
    pub fn display_label(self) -> &'static str {
        match self {
            Self::Total => "Network Idle",
            Self::Download => "Download Idle",
            Self::Upload => "Upload Idle",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum HardwareLoadTarget {
    #[default]
    Cpu,
    Gpu,
    Both,
}

impl HardwareLoadTarget {
    pub fn display_label(self) -> &'static str {
        match self {
            Self::Cpu => "CPU Idle",
            Self::Gpu => "GPU Idle",
            Self::Both => "CPU & GPU Idle",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum TimerPhase {
    Idle,
    Countdown,
    Monitoring,
    SnoozeWarning,
    Executed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SmartTriggerConfig {
    #[serde(default)]
    pub network_enabled: bool,
    #[serde(default)]
    pub cpu_enabled: bool,
    #[serde(default)]
    pub process_enabled: bool,
    #[serde(default)]
    pub network_direction: NetworkDirection,
    #[serde(default)]
    pub hardware_target: HardwareLoadTarget,
    pub network_threshold_kbps: f64,
    pub network_grace_seconds: u32,
    pub cpu_threshold_percent: f32,
    pub cpu_grace_seconds: u32,
    pub target_process_name: Option<String>,
}

impl Default for SmartTriggerConfig {
    fn default() -> Self {
        Self {
            network_enabled: false,
            cpu_enabled: false,
            process_enabled: false,
            network_direction: NetworkDirection::Total,
            hardware_target: HardwareLoadTarget::Cpu,
            network_threshold_kbps: 100.0,
            network_grace_seconds: 30,
            cpu_threshold_percent: 10.0,
            cpu_grace_seconds: 30,
            target_process_name: None,
        }
    }
}

impl SmartTriggerConfig {
    pub fn enabled_count(&self) -> usize {
        usize::from(self.network_enabled)
            + usize::from(self.cpu_enabled)
            + usize::from(self.process_enabled)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub name: String,
    pub pid_count: usize,
    pub memory_mb: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TelemetrySnapshot {
    pub network_rx_kbps: f64,
    pub network_tx_kbps: f64,
    pub network_total_kbps: f64,
    pub cpu_usage_percent: f32,
    pub gpu_usage_percent: Option<f32>,
    pub target_process_running: Option<bool>,
    pub idle_streak_seconds: u32,
    pub idle_required_seconds: u32,
    pub network_idle_streak: u32,
    pub cpu_idle_streak: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppStateSnapshot {
    pub phase: TimerPhase,
    pub action: PowerAction,
    pub mode: TriggerMode,
    pub force_close: bool,
    pub dry_run: bool,
    pub total_seconds: u64,
    pub remaining_seconds: u64,
    pub is_paused: bool,
    pub pill_visible: bool,
    pub snooze_visible: bool,
    pub smart_config: SmartTriggerConfig,
    pub target_time_label: Option<String>,
    pub trigger_reason: Option<String>,
    pub last_execution_message: Option<String>,
    pub last_error: Option<String>,
}

impl AppStateSnapshot {
    pub fn is_active(&self) -> bool {
        matches!(
            self.phase,
            TimerPhase::Countdown | TimerPhase::Monitoring | TimerPhase::SnoozeWarning
        )
    }

    pub fn tray_status_text(&self) -> String {
        let action_label = self.action.display_label();
        match self.phase {
            TimerPhase::Idle => "Idle - No active timer".to_string(),
            TimerPhase::Countdown => {
                if self.is_paused {
                    format!(
                        "Paused - {} ({})",
                        action_label,
                        format_duration(self.remaining_seconds)
                    )
                } else {
                    format!(
                        "{} in {}",
                        action_label,
                        format_duration(self.remaining_seconds)
                    )
                }
            }
            TimerPhase::Monitoring => {
                let count = self.smart_config.enabled_count();
                let trigger = if count > 1 {
                    format!("Watching {count} triggers")
                } else if self.smart_config.process_enabled || self.mode == TriggerMode::ProcessExit
                {
                    let proc_name = self
                        .smart_config
                        .target_process_name
                        .as_deref()
                        .unwrap_or("Process");
                    format!("Watching {proc_name}")
                } else if self.smart_config.cpu_enabled || self.mode == TriggerMode::CpuIdle {
                    format!(
                        "Watching {}",
                        self.smart_config.hardware_target.display_label()
                    )
                } else {
                    format!(
                        "Watching {}",
                        self.smart_config.network_direction.display_label()
                    )
                };
                format!("{trigger} - {action_label}")
            }
            TimerPhase::SnoozeWarning => {
                if self.is_paused {
                    format!(
                        "Paused Warning - {} ({})",
                        action_label,
                        format_duration(self.remaining_seconds)
                    )
                } else {
                    format!(
                        "Final Warning: {} in {}",
                        action_label,
                        format_duration(self.remaining_seconds)
                    )
                }
            }
            TimerPhase::Executed => format!("Completed - {action_label}"),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum TickOutcome {
    NoOp,
    Ticked,
    EnteredSnoozeWarning,
    TriggerAction {
        action: PowerAction,
        force_close: bool,
        dry_run: bool,
    },
}

#[derive(Debug, Clone)]
pub struct AppState {
    pub phase: TimerPhase,
    pub action: PowerAction,
    pub mode: TriggerMode,
    pub force_close: bool,
    pub dry_run: bool,
    pub total_seconds: u64,
    pub remaining_seconds: u64,
    pub is_paused: bool,
    pub pill_visible: bool,
    pub snooze_visible: bool,
    pub smart_config: SmartTriggerConfig,
    pub idle_streak_seconds: u32,
    pub network_idle_streak: u32,
    pub cpu_idle_streak: u32,
    pub target_time_label: Option<String>,
    pub trigger_reason: Option<String>,
    pub last_execution_message: Option<String>,
    pub last_error: Option<String>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            phase: TimerPhase::Idle,
            action: PowerAction::Shutdown,
            mode: TriggerMode::Countdown,
            force_close: false,
            dry_run: cfg!(debug_assertions),
            total_seconds: 1800,
            remaining_seconds: 0,
            is_paused: false,
            pill_visible: false,
            snooze_visible: false,
            smart_config: SmartTriggerConfig::default(),
            idle_streak_seconds: 0,
            network_idle_streak: 0,
            cpu_idle_streak: 0,
            target_time_label: None,
            trigger_reason: None,
            last_execution_message: None,
            last_error: None,
        }
    }
}

impl AppState {
    pub fn snapshot(&self) -> AppStateSnapshot {
        AppStateSnapshot {
            phase: self.phase,
            action: self.action,
            mode: self.mode,
            force_close: self.force_close,
            dry_run: cfg!(debug_assertions) && self.dry_run,
            total_seconds: self.total_seconds,
            remaining_seconds: self.remaining_seconds,
            is_paused: self.is_paused,
            pill_visible: self.pill_visible,
            snooze_visible: self.snooze_visible,
            smart_config: self.smart_config.clone(),
            target_time_label: self.target_time_label.clone(),
            trigger_reason: self.trigger_reason.clone(),
            last_execution_message: self.last_execution_message.clone(),
            last_error: self.last_error.clone(),
        }
    }

    pub fn is_active(&self) -> bool {
        matches!(
            self.phase,
            TimerPhase::Countdown | TimerPhase::Monitoring | TimerPhase::SnoozeWarning
        )
    }

    pub fn start_countdown(
        &mut self,
        duration_seconds: u64,
        action: PowerAction,
        force_close: bool,
        show_snooze_warning: bool,
    ) {
        let clamped = duration_seconds.max(1);
        self.action = action;
        self.force_close = force_close;
        self.mode = TriggerMode::Countdown;
        self.total_seconds = clamped;
        self.remaining_seconds = clamped;
        self.is_paused = false;
        self.idle_streak_seconds = 0;
        self.network_idle_streak = 0;
        self.cpu_idle_streak = 0;
        self.target_time_label = None;
        self.trigger_reason = None;
        self.last_execution_message = None;
        self.last_error = None;

        if clamped <= 60 && show_snooze_warning {
            self.phase = TimerPhase::SnoozeWarning;
            self.snooze_visible = true;
        } else {
            self.phase = TimerPhase::Countdown;
            self.snooze_visible = false;
        }
    }

    pub fn start_clock_schedule(
        &mut self,
        duration_seconds: u64,
        scheduled_time_label: String,
        action: PowerAction,
        force_close: bool,
        show_snooze_warning: bool,
    ) {
        self.start_countdown(duration_seconds, action, force_close, show_snooze_warning);
        let trimmed = scheduled_time_label.trim();
        self.target_time_label = if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        };
    }

    pub fn start_smart_trigger(
        &mut self,
        mode: TriggerMode,
        action: PowerAction,
        force_close: bool,
        mut config: SmartTriggerConfig,
    ) -> Result<(), String> {
        if mode == TriggerMode::Countdown && config.enabled_count() == 0 {
            return Err("Smart trigger requires at least one enabled criterion".to_string());
        }

        if config.enabled_count() == 0 {
            match mode {
                TriggerMode::NetworkIdle => config.network_enabled = true,
                TriggerMode::CpuIdle => config.cpu_enabled = true,
                TriggerMode::ProcessExit => config.process_enabled = true,
                TriggerMode::Countdown => {}
            }
        }

        if config.enabled_count() == 0 {
            return Err("Enable at least one Smart Trigger condition".to_string());
        }

        let cleaned_process = config
            .target_process_name
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        if config.process_enabled && cleaned_process.is_none() {
            return Err("Select a target process before arming Process Watchdog".to_string());
        }

        let primary_mode = if mode != TriggerMode::Countdown {
            mode
        } else if config.network_enabled {
            TriggerMode::NetworkIdle
        } else if config.cpu_enabled {
            TriggerMode::CpuIdle
        } else {
            TriggerMode::ProcessExit
        };

        self.action = action;
        self.force_close = force_close;
        self.mode = primary_mode;
        self.smart_config = SmartTriggerConfig {
            network_enabled: config.network_enabled,
            cpu_enabled: config.cpu_enabled,
            process_enabled: config.process_enabled,
            network_direction: config.network_direction,
            hardware_target: config.hardware_target,
            network_threshold_kbps: config.network_threshold_kbps.max(1.0),
            network_grace_seconds: config.network_grace_seconds.max(1),
            cpu_threshold_percent: config.cpu_threshold_percent.clamp(1.0, 99.0),
            cpu_grace_seconds: config.cpu_grace_seconds.max(1),
            target_process_name: cleaned_process,
        };
        self.phase = TimerPhase::Monitoring;
        self.total_seconds = 60;
        self.remaining_seconds = 0;
        self.is_paused = false;
        self.snooze_visible = false;
        self.idle_streak_seconds = 0;
        self.network_idle_streak = 0;
        self.cpu_idle_streak = 0;
        self.target_time_label = None;
        self.trigger_reason = None;
        self.last_execution_message = None;
        self.last_error = None;
        Ok(())
    }

    pub fn enter_snooze_warning_with_reason(&mut self, reason: Option<String>) {
        let was_monitoring = self.phase == TimerPhase::Monitoring;
        self.phase = TimerPhase::SnoozeWarning;
        self.remaining_seconds = 60;
        self.total_seconds = if was_monitoring {
            60
        } else {
            self.total_seconds.max(60)
        };
        self.is_paused = false;
        self.snooze_visible = true;
        self.idle_streak_seconds = 0;
        self.network_idle_streak = 0;
        self.cpu_idle_streak = 0;
        self.trigger_reason = reason;
    }

    pub fn toggle_pause(&mut self) -> bool {
        if matches!(
            self.phase,
            TimerPhase::Countdown | TimerPhase::SnoozeWarning
        ) {
            self.is_paused = !self.is_paused;
            true
        } else {
            false
        }
    }

    pub fn snooze(&mut self, extra_seconds: u64, show_snooze_warning: bool) {
        if !self.is_active() {
            return;
        }
        let extra = extra_seconds.max(1);
        self.remaining_seconds = self.remaining_seconds.saturating_add(extra);
        self.total_seconds = self.total_seconds.max(self.remaining_seconds);
        self.is_paused = false;
        self.trigger_reason = None;
        self.target_time_label = None;
        self.idle_streak_seconds = 0;
        self.network_idle_streak = 0;
        self.cpu_idle_streak = 0;

        if self.remaining_seconds > 60 || !show_snooze_warning {
            self.phase = TimerPhase::Countdown;
            self.mode = TriggerMode::Countdown;
            self.snooze_visible = false;
        } else {
            self.phase = TimerPhase::SnoozeWarning;
            self.snooze_visible = true;
        }
    }

    pub fn reset_to_idle(&mut self) {
        self.phase = TimerPhase::Idle;
        self.remaining_seconds = 0;
        self.is_paused = false;
        self.snooze_visible = false;
        self.idle_streak_seconds = 0;
        self.network_idle_streak = 0;
        self.cpu_idle_streak = 0;
        self.target_time_label = None;
        self.trigger_reason = None;
    }

    pub fn cancel(&mut self) {
        self.reset_to_idle();
        self.last_execution_message = None;
        self.last_error = None;
    }

    pub fn tick_one_second(&mut self, show_snooze_warning: bool) -> TickOutcome {
        if !matches!(
            self.phase,
            TimerPhase::Countdown | TimerPhase::SnoozeWarning
        ) || self.is_paused
        {
            return TickOutcome::NoOp;
        }

        if self.remaining_seconds > 1 {
            self.remaining_seconds -= 1;
            if self.phase == TimerPhase::Countdown
                && self.remaining_seconds <= 60
                && show_snooze_warning
            {
                self.phase = TimerPhase::SnoozeWarning;
                self.snooze_visible = true;
                return TickOutcome::EnteredSnoozeWarning;
            }
            return TickOutcome::Ticked;
        }

        self.reset_to_idle();
        TickOutcome::TriggerAction {
            action: self.action,
            force_close: self.force_close,
            dry_run: cfg!(debug_assertions) && self.dry_run,
        }
    }
}

pub fn format_duration(seconds: u64) -> String {
    let hours = seconds / 3600;
    let minutes = (seconds % 3600) / 60;
    let secs = seconds % 60;
    if hours > 0 {
        format!("{hours:02}:{minutes:02}:{secs:02}")
    } else {
        format!("{minutes:02}:{secs:02}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_dry_run_and_smart_triggers_off() {
        let state = AppState::default();
        assert_eq!(state.dry_run, cfg!(debug_assertions));
        assert_eq!(state.phase, TimerPhase::Idle);
        assert!(!state.smart_config.network_enabled);
        assert!(!state.smart_config.cpu_enabled);
        assert!(!state.smart_config.process_enabled);
        assert_eq!(state.smart_config.enabled_count(), 0);
    }

    #[test]
    fn countdown_transitions_into_snooze_warning_at_60s() {
        let mut state = AppState::default();
        state.start_countdown(62, PowerAction::Sleep, false, true);
        assert_eq!(state.phase, TimerPhase::Countdown);
        assert!(!state.snooze_visible);

        assert_eq!(state.tick_one_second(true), TickOutcome::Ticked);
        assert_eq!(state.remaining_seconds, 61);

        assert_eq!(
            state.tick_one_second(true),
            TickOutcome::EnteredSnoozeWarning
        );
        assert_eq!(state.remaining_seconds, 60);
        assert_eq!(state.phase, TimerPhase::SnoozeWarning);
        assert!(state.snooze_visible);
    }

    #[test]
    fn countdown_skips_snooze_overlay_when_warning_disabled() {
        let mut state = AppState::default();
        state.start_countdown(62, PowerAction::Sleep, false, false);
        assert_eq!(state.phase, TimerPhase::Countdown);
        assert!(!state.snooze_visible);

        assert_eq!(state.tick_one_second(false), TickOutcome::Ticked);
        assert_eq!(state.tick_one_second(false), TickOutcome::Ticked);
        assert_eq!(state.remaining_seconds, 60);
        assert_eq!(state.phase, TimerPhase::Countdown);
        assert!(!state.snooze_visible);
    }

    #[test]
    fn clock_schedule_sets_target_time_label() {
        let mut state = AppState::default();
        state.start_clock_schedule(3600, "02:45".to_string(), PowerAction::Shutdown, true, true);
        assert_eq!(state.phase, TimerPhase::Countdown);
        assert_eq!(state.target_time_label.as_deref(), Some("02:45"));

        state.snooze(900, true);
        assert_eq!(state.target_time_label, None);
    }

    #[test]
    fn snooze_adds_time_and_exits_warning_when_above_60s() {
        let mut state = AppState::default();
        state.start_countdown(30, PowerAction::Shutdown, true, true);
        assert_eq!(state.phase, TimerPhase::SnoozeWarning);
        assert!(state.snooze_visible);

        state.snooze(900, true);
        assert_eq!(state.remaining_seconds, 930);
        assert_eq!(state.phase, TimerPhase::Countdown);
        assert!(!state.snooze_visible);
    }

    #[test]
    fn pause_and_cancel_behave_correctly() {
        let mut state = AppState::default();
        state.start_countdown(120, PowerAction::Lock, false, true);
        assert!(state.toggle_pause());
        assert!(state.is_paused);
        assert_eq!(state.tick_one_second(true), TickOutcome::NoOp);
        assert_eq!(state.remaining_seconds, 120);

        state.cancel();
        assert_eq!(state.phase, TimerPhase::Idle);
        assert_eq!(state.remaining_seconds, 0);
        assert!(!state.is_paused);
    }

    #[test]
    fn tick_reaches_trigger_action_at_zero() {
        let mut state = AppState::default();
        state.start_countdown(1, PowerAction::DisplayOff, true, true);
        assert_eq!(state.phase, TimerPhase::SnoozeWarning);
        let outcome = state.tick_one_second(true);
        assert_eq!(
            outcome,
            TickOutcome::TriggerAction {
                action: PowerAction::DisplayOff,
                force_close: true,
                dry_run: cfg!(debug_assertions),
            }
        );
        assert_eq!(state.phase, TimerPhase::Idle);
        assert_eq!(state.remaining_seconds, 0);
        assert!(!state.is_active());
        assert!(!state.snooze_visible);
    }
}
