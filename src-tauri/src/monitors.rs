use std::collections::HashMap;
use sysinfo::{
    CpuRefreshKind, Networks, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System,
};

use crate::state::{
    AppState, HardwareLoadTarget, NetworkDirection, PowerAction, ProcessInfo, TimerPhase,
};

#[derive(Debug, Clone)]
pub struct TelemetrySample {
    pub rx_kbps: f64,
    pub tx_kbps: f64,
    pub total_kbps: f64,
    pub cpu_usage_percent: f32,
    pub gpu_usage_percent: Option<f32>,
    pub target_process_running: Option<bool>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SmartTriggerEval {
    Idle {
        streak: u32,
        required: u32,
    },
    EnteredSnoozeWarning {
        streak: u32,
        required: u32,
    },
    ExecuteImmediately {
        action: PowerAction,
        force_close: bool,
        dry_run: bool,
    },
}

#[cfg(windows)]
mod pdh_gpu {
    use std::collections::HashMap;
    use std::mem::size_of;
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Performance::{
        PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData, PdhGetFormattedCounterArrayW,
        PdhOpenQueryW, PDH_CSTATUS_NEW_DATA, PDH_CSTATUS_VALID_DATA, PDH_FMT_COUNTERVALUE_ITEM_W,
        PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
    };

    /// RAII wrapper around a Windows PDH query for `\GPU Engine(*)\Utilization Percentage`.
    pub struct PdhGpuMonitor {
        query: PDH_HQUERY,
        counter: PDH_HCOUNTER,
    }

    // SAFETY: `PDH_HQUERY` and `PDH_HCOUNTER` wrap Win32 PDH opaque handles rather than Rust
    // thread-local pointers, and `PdhGpuMonitor` is owned exclusively by `SystemMonitor` inside
    // the single `spawn_engine_loop` Tokio task with serialized `&mut self` access.
    unsafe impl Send for PdhGpuMonitor {}

    impl Drop for PdhGpuMonitor {
        fn drop(&mut self) {
            if !self.query.is_invalid() {
                // SAFETY: `self.query` is a valid PDH query handle opened by `PdhOpenQueryW`.
                unsafe {
                    let _ = PdhCloseQuery(self.query);
                }
                self.query = PDH_HQUERY::default();
            }
        }
    }

    impl PdhGpuMonitor {
        pub fn try_new() -> Option<Self> {
            let mut query = PDH_HQUERY::default();
            // SAFETY: `PCWSTR::null()` selects real-time datasource; `query` receives the handle.
            let open_status = unsafe { PdhOpenQueryW(PCWSTR::null(), 0, &mut query) };
            if open_status != 0 || query.is_invalid() {
                return None;
            }

            let mut monitor = Self {
                query,
                counter: PDH_HCOUNTER::default(),
            };
            let mut counter = PDH_HCOUNTER::default();
            // SAFETY: `monitor.query` is open and the counter path is a valid static wide string.
            let add_status = unsafe {
                PdhAddEnglishCounterW(
                    monitor.query,
                    w!(r"\GPU Engine(*)\Utilization Percentage"),
                    0,
                    &mut counter,
                )
            };
            if add_status != 0 || counter.is_invalid() {
                return None;
            }

            monitor.counter = counter;
            // Baseline collection required before rate-based GPU Engine counters return values.
            // SAFETY: `monitor.query` is an open PDH query with an active counter.
            unsafe {
                let _ = PdhCollectQueryData(monitor.query);
            }
            Some(monitor)
        }

        pub fn prime(&mut self) {
            // SAFETY: `self.query` is a valid open PDH query handle.
            unsafe {
                let _ = PdhCollectQueryData(self.query);
            }
        }

        pub fn sample(&mut self) -> Option<f32> {
            // SAFETY: `self.query` is a valid open PDH query handle.
            if unsafe { PdhCollectQueryData(self.query) } != 0 {
                return None;
            }

            let mut buf_size: u32 = 0;
            let mut item_count: u32 = 0;
            // SAFETY: Passing `None` queries the required buffer size in `buf_size`.
            let status = unsafe {
                PdhGetFormattedCounterArrayW(
                    self.counter,
                    PDH_FMT_DOUBLE,
                    &mut buf_size,
                    &mut item_count,
                    None,
                )
            };

            if (status != PDH_MORE_DATA && status != 0) || buf_size == 0 {
                return None;
            }

            let item_size = size_of::<PDH_FMT_COUNTERVALUE_ITEM_W>();
            let vec_len = (buf_size as usize).div_ceil(item_size).max(1);
            let mut buffer: Vec<PDH_FMT_COUNTERVALUE_ITEM_W> = vec![Default::default(); vec_len];

            // SAFETY: `buffer` is properly aligned for `PDH_FMT_COUNTERVALUE_ITEM_W` and has
            // capacity `vec_len * item_size >= buf_size` bytes.
            let fill_status = unsafe {
                PdhGetFormattedCounterArrayW(
                    self.counter,
                    PDH_FMT_DOUBLE,
                    &mut buf_size,
                    &mut item_count,
                    Some(buffer.as_mut_ptr()),
                )
            };
            if fill_status != 0 || item_count == 0 {
                return None;
            }

            let count = (item_count as usize).min(buffer.len());
            let mut per_engine: HashMap<String, f64> = HashMap::new();

            for item in &buffer[..count] {
                let cstatus = item.FmtValue.CStatus;
                if cstatus != PDH_CSTATUS_VALID_DATA && cstatus != PDH_CSTATUS_NEW_DATA {
                    continue;
                }
                // SAFETY: `CStatus` is valid and `PDH_FMT_DOUBLE` populates `Anonymous.doubleValue`.
                let val = unsafe { item.FmtValue.Anonymous.doubleValue };
                if !val.is_finite() || val < 0.0 {
                    continue;
                }

                let engine_key = if !item.szName.is_null() {
                    // SAFETY: PDH guarantees `item.szName` is a null-terminated wide string inside `buffer`.
                    let full = unsafe { item.szName.to_string() }.unwrap_or_default();
                    if let Some(idx) = full.find("luid_") {
                        full[idx..].to_string()
                    } else {
                        full
                    }
                } else {
                    "gpu".to_string()
                };

                *per_engine.entry(engine_key).or_insert(0.0) += val;
            }

            if per_engine.is_empty() {
                return None;
            }

            let max_engine = per_engine
                .into_values()
                .fold(0.0_f64, f64::max)
                .clamp(0.0, 100.0);

            Some(((max_engine as f32) * 10.0).round() / 10.0)
        }
    }
}

pub struct SystemMonitor {
    sys: System,
    networks: Networks,
    #[cfg(windows)]
    gpu_monitor: Option<pdh_gpu::PdhGpuMonitor>,
}

impl SystemMonitor {
    pub fn new() -> Self {
        let mut sys = System::new_with_specifics(
            RefreshKind::nothing().with_cpu(CpuRefreshKind::nothing().with_usage()),
        )
        .expect("failed to initialize sysinfo::System");
        sys.refresh_cpu_usage();
        let networks =
            Networks::new_with_refreshed_list().expect("failed to initialize sysinfo::Networks");
        Self {
            sys,
            networks,
            #[cfg(windows)]
            gpu_monitor: pdh_gpu::PdhGpuMonitor::try_new(),
        }
    }

    /// Resets delta baselines before resuming active telemetry after an idle period.
    pub fn prime_baseline(&mut self) {
        self.sys.refresh_cpu_usage();
        self.networks.refresh(true);
        #[cfg(windows)]
        if let Some(gpu) = self.gpu_monitor.as_mut() {
            gpu.prime();
        }
    }

    pub fn sample(&mut self, elapsed_secs: f64, watch_process: Option<&str>) -> TelemetrySample {
        let dt = elapsed_secs.max(0.1);

        self.sys.refresh_cpu_usage();
        let cpu_usage_percent = self.sys.global_cpu_usage();

        self.networks.refresh(true);
        let mut rx_bytes: u64 = 0;
        let mut tx_bytes: u64 = 0;
        for (iface_name, data) in &self.networks {
            if iface_name
                .to_string_lossy()
                .to_ascii_lowercase()
                .contains("loopback")
            {
                continue;
            }
            rx_bytes = rx_bytes.saturating_add(data.received());
            tx_bytes = tx_bytes.saturating_add(data.transmitted());
        }

        let rx_kbps = (rx_bytes as f64 / 1024.0) / dt;
        let tx_kbps = (tx_bytes as f64 / 1024.0) / dt;
        let total_kbps = rx_kbps + tx_kbps;

        #[cfg(windows)]
        let gpu_usage_percent = self.gpu_monitor.as_mut().and_then(|gpu| gpu.sample());
        #[cfg(not(windows))]
        let gpu_usage_percent: Option<f32> = None;

        let target_process_running = watch_process.map(|target| {
            self.sys.refresh_processes_specifics(
                ProcessesToUpdate::All,
                true,
                ProcessRefreshKind::nothing(),
            );
            let target_lower = target.trim().to_ascii_lowercase();
            self.sys
                .processes()
                .values()
                .any(|proc_| proc_.name().to_string_lossy().to_ascii_lowercase() == target_lower)
        });

        TelemetrySample {
            rx_kbps: round_1_decimal(rx_kbps),
            tx_kbps: round_1_decimal(tx_kbps),
            total_kbps: round_1_decimal(total_kbps),
            cpu_usage_percent: round_1_decimal_f32(cpu_usage_percent),
            gpu_usage_percent,
            target_process_running,
        }
    }
}

impl Default for SystemMonitor {
    fn default() -> Self {
        Self::new()
    }
}

pub fn list_running_processes() -> Vec<ProcessInfo> {
    let Ok(mut sys) = System::new_with_specifics(
        RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing().with_memory()),
    ) else {
        return Vec::new();
    };
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_memory(),
    );

    let mut grouped: HashMap<String, (String, usize, u64)> = HashMap::new();
    for process in sys.processes().values() {
        let raw_name = process.name().to_string_lossy().trim().to_string();
        if raw_name.is_empty() {
            continue;
        }
        let lower = raw_name.to_ascii_lowercase();
        if !lower.ends_with(".exe") {
            continue;
        }

        let mem_bytes = process.memory();
        let entry = grouped.entry(lower).or_insert((raw_name, 0, 0));
        entry.1 += 1;
        entry.2 = entry.2.saturating_add(mem_bytes);
    }

    let mut result: Vec<ProcessInfo> = grouped
        .into_values()
        .map(|(name, pid_count, mem_bytes)| ProcessInfo {
            name,
            pid_count,
            memory_mb: round_1_decimal(mem_bytes as f64 / (1024.0 * 1024.0)),
        })
        .collect();

    result.sort_by(|a, b| {
        b.memory_mb.total_cmp(&a.memory_mb).then_with(|| {
            a.name
                .to_ascii_lowercase()
                .cmp(&b.name.to_ascii_lowercase())
        })
    });

    result
}

fn trigger_met(
    state: &mut AppState,
    reason: String,
    streak: u32,
    required: u32,
    show_snooze_warning: bool,
) -> SmartTriggerEval {
    if show_snooze_warning {
        state.enter_snooze_warning_with_reason(Some(reason));
        SmartTriggerEval::EnteredSnoozeWarning { streak, required }
    } else {
        state.reset_to_idle();
        SmartTriggerEval::ExecuteImmediately {
            action: state.action,
            force_close: state.force_close,
            dry_run: cfg!(debug_assertions) && state.dry_run,
        }
    }
}

/// Evaluates all enabled smart-trigger criteria against the latest telemetry sample.
pub fn evaluate_smart_trigger(
    state: &mut AppState,
    sample: &TelemetrySample,
    show_snooze_warning: bool,
) -> SmartTriggerEval {
    if state.phase != TimerPhase::Monitoring {
        return SmartTriggerEval::Idle {
            streak: 0,
            required: 0,
        };
    }

    let mut best_streak = 0u32;
    let mut best_required = 0u32;
    let mut best_ratio = -1.0f64;

    if state.smart_config.network_enabled {
        let required = state.smart_config.network_grace_seconds.max(1);
        let measured_kbps = match state.smart_config.network_direction {
            NetworkDirection::Total => sample.total_kbps,
            NetworkDirection::Download => sample.rx_kbps,
            NetworkDirection::Upload => sample.tx_kbps,
        };
        if measured_kbps < state.smart_config.network_threshold_kbps {
            state.network_idle_streak = state.network_idle_streak.saturating_add(1);
        } else {
            state.network_idle_streak = 0;
        }

        let streak = state.network_idle_streak;
        if streak >= required {
            let reason = state
                .smart_config
                .network_direction
                .display_label()
                .to_string();
            return trigger_met(state, reason, streak, required, show_snooze_warning);
        }

        let ratio = streak as f64 / required as f64;
        if ratio > best_ratio {
            best_ratio = ratio;
            best_streak = streak;
            best_required = required;
        }
    } else {
        state.network_idle_streak = 0;
    }

    if state.smart_config.cpu_enabled {
        let required = state.smart_config.cpu_grace_seconds.max(1);
        let threshold = state.smart_config.cpu_threshold_percent;
        let below_threshold = match state.smart_config.hardware_target {
            HardwareLoadTarget::Cpu => sample.cpu_usage_percent < threshold,
            HardwareLoadTarget::Gpu => sample
                .gpu_usage_percent
                .map(|gpu| gpu < threshold)
                .unwrap_or(false),
            HardwareLoadTarget::Both => {
                sample.cpu_usage_percent < threshold
                    && sample
                        .gpu_usage_percent
                        .map(|gpu| gpu < threshold)
                        .unwrap_or(true)
            }
        };

        if below_threshold {
            state.cpu_idle_streak = state.cpu_idle_streak.saturating_add(1);
        } else {
            state.cpu_idle_streak = 0;
        }

        let streak = state.cpu_idle_streak;
        if streak >= required {
            let reason = state
                .smart_config
                .hardware_target
                .display_label()
                .to_string();
            return trigger_met(state, reason, streak, required, show_snooze_warning);
        }

        let ratio = streak as f64 / required as f64;
        if ratio > best_ratio {
            best_ratio = ratio;
            best_streak = streak;
            best_required = required;
        }
    } else {
        state.cpu_idle_streak = 0;
    }

    if state.smart_config.process_enabled {
        if sample.target_process_running == Some(false) {
            let reason = state
                .smart_config
                .target_process_name
                .as_deref()
                .map(|name| format!("{name} exited"))
                .unwrap_or_else(|| "Process exited".to_string());
            return trigger_met(state, reason, 1, 1, show_snooze_warning);
        }
        if best_ratio < 0.0 {
            best_streak = 0;
            best_required = 1;
        }
    }

    state.idle_streak_seconds = best_streak;
    SmartTriggerEval::Idle {
        streak: best_streak,
        required: best_required,
    }
}

fn round_1_decimal(val: f64) -> f64 {
    (val * 10.0).round() / 10.0
}

fn round_1_decimal_f32(val: f32) -> f32 {
    (val * 10.0).round() / 10.0
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::state::{PowerAction, SmartTriggerConfig, TriggerMode};

    fn base_sample() -> TelemetrySample {
        TelemetrySample {
            rx_kbps: 0.0,
            tx_kbps: 0.0,
            total_kbps: 0.0,
            cpu_usage_percent: 0.0,
            gpu_usage_percent: None,
            target_process_running: None,
        }
    }

    #[test]
    fn network_idle_respects_grace_window_and_resets_on_spike() {
        let mut state = AppState::default();
        let config = SmartTriggerConfig {
            network_enabled: true,
            cpu_enabled: false,
            process_enabled: false,
            network_threshold_kbps: 100.0,
            network_grace_seconds: 3,
            ..Default::default()
        };
        state
            .start_smart_trigger(
                TriggerMode::NetworkIdle,
                PowerAction::Shutdown,
                false,
                config,
            )
            .unwrap();

        let low = TelemetrySample {
            total_kbps: 25.0,
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &low, true),
            SmartTriggerEval::Idle {
                streak: 1,
                required: 3
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &low, true),
            SmartTriggerEval::Idle {
                streak: 2,
                required: 3
            }
        );

        let spike = TelemetrySample {
            total_kbps: 450.0,
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &spike, true),
            SmartTriggerEval::Idle {
                streak: 0,
                required: 3
            }
        );

        assert_eq!(
            evaluate_smart_trigger(&mut state, &low, true),
            SmartTriggerEval::Idle {
                streak: 1,
                required: 3
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &low, true),
            SmartTriggerEval::Idle {
                streak: 2,
                required: 3
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &low, true),
            SmartTriggerEval::EnteredSnoozeWarning {
                streak: 3,
                required: 3
            }
        );
        assert_eq!(state.phase, TimerPhase::SnoozeWarning);
        assert_eq!(state.trigger_reason.as_deref(), Some("Network Idle"));
        assert!(state.snooze_visible);
    }

    #[test]
    fn network_direction_download_ignores_upload_traffic() {
        let mut state = AppState::default();
        let config = SmartTriggerConfig {
            network_enabled: true,
            network_direction: NetworkDirection::Download,
            network_threshold_kbps: 50.0,
            network_grace_seconds: 2,
            ..Default::default()
        };
        state
            .start_smart_trigger(TriggerMode::NetworkIdle, PowerAction::Sleep, false, config)
            .unwrap();

        let upload_only = TelemetrySample {
            rx_kbps: 10.0,
            tx_kbps: 900.0,
            total_kbps: 910.0,
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &upload_only, true),
            SmartTriggerEval::Idle {
                streak: 1,
                required: 2
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &upload_only, true),
            SmartTriggerEval::EnteredSnoozeWarning {
                streak: 2,
                required: 2
            }
        );
        assert_eq!(state.trigger_reason.as_deref(), Some("Download Idle"));
    }

    #[test]
    fn cpu_idle_triggers_snooze_warning_after_grace_seconds() {
        let mut state = AppState::default();
        let config = SmartTriggerConfig {
            network_enabled: false,
            cpu_enabled: true,
            process_enabled: false,
            hardware_target: HardwareLoadTarget::Cpu,
            cpu_threshold_percent: 15.0,
            cpu_grace_seconds: 2,
            ..Default::default()
        };
        state
            .start_smart_trigger(TriggerMode::CpuIdle, PowerAction::Sleep, false, config)
            .unwrap();

        let idle = TelemetrySample {
            cpu_usage_percent: 4.5,
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &idle, true),
            SmartTriggerEval::Idle {
                streak: 1,
                required: 2
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &idle, true),
            SmartTriggerEval::EnteredSnoozeWarning {
                streak: 2,
                required: 2
            }
        );
        assert_eq!(state.phase, TimerPhase::SnoozeWarning);
        assert_eq!(state.remaining_seconds, 60);
        assert_eq!(state.trigger_reason.as_deref(), Some("CPU Idle"));
    }

    #[test]
    fn hardware_target_both_requires_cpu_and_gpu_below_threshold() {
        let mut state = AppState::default();
        let config = SmartTriggerConfig {
            network_enabled: false,
            cpu_enabled: true,
            hardware_target: HardwareLoadTarget::Both,
            cpu_threshold_percent: 10.0,
            cpu_grace_seconds: 2,
            ..Default::default()
        };
        state
            .start_smart_trigger(TriggerMode::CpuIdle, PowerAction::Shutdown, false, config)
            .unwrap();

        let gpu_busy = TelemetrySample {
            cpu_usage_percent: 4.0,
            gpu_usage_percent: Some(68.0),
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &gpu_busy, true),
            SmartTriggerEval::Idle {
                streak: 0,
                required: 2
            }
        );

        let both_idle = TelemetrySample {
            cpu_usage_percent: 4.0,
            gpu_usage_percent: Some(3.0),
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &both_idle, true),
            SmartTriggerEval::Idle {
                streak: 1,
                required: 2
            }
        );
        assert_eq!(
            evaluate_smart_trigger(&mut state, &both_idle, true),
            SmartTriggerEval::EnteredSnoozeWarning {
                streak: 2,
                required: 2
            }
        );
        assert_eq!(state.trigger_reason.as_deref(), Some("CPU & GPU Idle"));
    }

    #[test]
    fn process_exit_executes_immediately_when_snooze_warning_disabled() {
        let mut state = AppState::default();
        let config = SmartTriggerConfig {
            network_enabled: false,
            cpu_enabled: false,
            process_enabled: true,
            target_process_name: Some("blender.exe".to_string()),
            ..Default::default()
        };
        state
            .start_smart_trigger(
                TriggerMode::ProcessExit,
                PowerAction::Hibernate,
                true,
                config,
            )
            .unwrap();

        let running = TelemetrySample {
            target_process_running: Some(true),
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &running, false),
            SmartTriggerEval::Idle {
                streak: 0,
                required: 1
            }
        );

        let exited = TelemetrySample {
            target_process_running: Some(false),
            ..base_sample()
        };
        assert_eq!(
            evaluate_smart_trigger(&mut state, &exited, false),
            SmartTriggerEval::ExecuteImmediately {
                action: PowerAction::Hibernate,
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
