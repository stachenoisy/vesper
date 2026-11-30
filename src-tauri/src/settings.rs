use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UserSettings {
    #[serde(default = "default_true")]
    pub show_snooze_warning: bool,
    #[serde(default)]
    pub low_gpu_mode: bool,
}

fn default_true() -> bool {
    true
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            show_snooze_warning: true,
            low_gpu_mode: false,
        }
    }
}

fn settings_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join("settings.json"))
}

pub fn load_settings(app: &AppHandle) -> UserSettings {
    let Some(path) = settings_file_path(app) else {
        return UserSettings::default();
    };

    if let Ok(contents) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<UserSettings>(&contents) {
            return parsed;
        }
    }

    let defaults = UserSettings::default();
    let _ = save_settings_to_path(&path, &defaults);
    defaults
}

pub fn save_settings(app: &AppHandle, settings: &UserSettings) -> Result<(), String> {
    let path = settings_file_path(app)
        .ok_or_else(|| "Unable to resolve app config directory".to_string())?;
    save_settings_to_path(&path, settings)
}

fn save_settings_to_path(path: &PathBuf, settings: &UserSettings) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create config directory: {e}"))?;
    }
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Failed to write settings.json: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_enable_snooze_and_disable_low_gpu() {
        let s = UserSettings::default();
        assert!(s.show_snooze_warning);
        assert!(!s.low_gpu_mode);
    }

    #[test]
    fn user_settings_roundtrip_serde() {
        let s = UserSettings {
            show_snooze_warning: false,
            low_gpu_mode: true,
        };
        let json = serde_json::to_string(&s).unwrap();
        let decoded: UserSettings = serde_json::from_str(&json).unwrap();
        assert_eq!(decoded, s);
    }
}
