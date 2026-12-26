use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::PathBuf;

#[derive(Clone, Serialize, Deserialize, Default)]
pub struct Account {
    pub username: String,
    pub email: String,
    pub logged_in: bool,
}

#[derive(Clone, Serialize, Deserialize)]
pub struct BrowserState {
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_engine")]
    pub engine: String,
    #[serde(default = "default_preset")]
    pub icon_preset: String,
    #[serde(default)]
    pub auto_open_search_tabs: bool,
    #[serde(default = "default_ai_endpoint")]
    pub ai_endpoint: String,
    #[serde(default)]
    pub tabs: Vec<Value>,
    #[serde(default)]
    pub active_tab: usize,
    #[serde(default)]
    pub account: Account,
    #[serde(default)]
    pub passwords: Vec<Value>,
    #[serde(default)]
    pub history: Vec<Value>,
    #[serde(default)]
    pub bookmarks: Vec<Value>,
}

fn default_theme() -> String {
    "dark".to_string()
}

fn default_engine() -> String {
    "drimf".to_string()
}

fn default_preset() -> String {
    "drimf_pulse".to_string()
}

fn default_ai_endpoint() -> String {
    "http://127.0.0.1:11434/api/generate".to_string()
}

impl Default for BrowserState {
    fn default() -> Self {
        Self {
            theme: default_theme(),
            engine: default_engine(),
            icon_preset: default_preset(),
            auto_open_search_tabs: false,
            ai_endpoint: default_ai_endpoint(),
            tabs: Vec::new(),
            active_tab: 0,
            account: Account::default(),
            passwords: Vec::new(),
            history: Vec::new(),
            bookmarks: Vec::new(),
        }
    }
}

fn state_file_path() -> PathBuf {
    let appdata = std::env::var_os("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    appdata.join("DrimfBrowser").join("state.json")
}

pub fn load_state() -> BrowserState {
    let path = state_file_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return BrowserState::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_state_to_disk(state: &BrowserState) -> Result<(), String> {
    let path = state_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(state).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())
}
