use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SniffArgs {
    pub url: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    /// `host;css selector`，命中时自动点击确认按钮。
    #[serde(default)]
    pub click: String,
    #[serde(default = "default_timeout")]
    pub timeout_ms: u64,
}

fn default_timeout() -> u64 {
    20_000
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveLoginArgs {
    pub provider: String,
    pub login_url: String,
    #[serde(default)]
    pub auth_cookies: Vec<String>,
    #[serde(default)]
    pub cookie_scopes: Vec<String>,
    #[serde(default)]
    pub check_url: String,
    #[serde(default)]
    pub check_referer: String,
    #[serde(default)]
    pub hint: String,
    #[serde(default = "default_login_timeout")]
    pub timeout_ms: u64,
}

fn default_login_timeout() -> u64 {
    180_000
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveLoginResult {
    #[serde(default)]
    pub ok: bool,
    #[serde(default)]
    pub cookie: String,
    #[serde(default)]
    pub nickname: String,
    #[serde(default)]
    pub error: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SniffResult {
    #[serde(default)]
    pub ok: bool,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub headers: HashMap<String, String>,
    #[serde(default)]
    pub via: String,
    #[serde(default)]
    pub error: String,
}
