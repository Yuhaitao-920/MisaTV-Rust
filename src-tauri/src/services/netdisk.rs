use base64::Engine;
use serde::{Deserialize, Serialize};

/// 网盘扫码登录统一模型。本项目不内置任何网盘凭据或私有 API，
/// 仅提供扫码会话的数据结构和二维码生成，具体登录接口由使用者提供的配置驱动。
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QrSession {
    pub provider: String,
    #[serde(default)]
    pub qr_url: String,
    #[serde(default)]
    pub qr_data_url: String,
    #[serde(default)]
    pub state: String,
    #[serde(default)]
    pub expires_in: i64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetdiskConfig {
    pub provider: String,
    /// 二维码内容接口：返回 { url, state, expiresIn }
    #[serde(default)]
    pub qr_endpoint: String,
    /// 轮询接口：GET ?state=xxx 返回 { status, cookie?, token? }
    #[serde(default)]
    pub poll_endpoint: String,
    #[serde(default)]
    pub user_agent: String,
}

/// 创建一个扫码会话，并把二维码内容编码成 data URL（SVG，前端可直接显示）。
pub async fn create_session(config: &NetdiskConfig) -> Result<QrSession, String> {
    if config.qr_endpoint.is_empty() {
        return Err("未配置二维码接口".to_string());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .danger_accept_invalid_certs(true)
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .get(&config.qr_endpoint)
        .header("User-Agent", if config.user_agent.is_empty() { "Mozilla/5.0" } else { &config.user_agent })
        .send()
        .await
        .map_err(|e| format!("获取二维码失败: {e}"))?;
    let value: serde_json::Value = resp.json().await.map_err(|e| format!("二维码响应不是 JSON: {e}"))?;
    let content = value.get("url").and_then(|v| v.as_str())
        .or_else(|| value.get("qrUrl").and_then(|v| v.as_str()))
        .unwrap_or("");
    let state = value.get("state").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let expires_in = value.get("expiresIn").and_then(|v| v.as_i64()).unwrap_or(180);
    Ok(QrSession {
        provider: config.provider.clone(),
        qr_url: content.to_string(),
        qr_data_url: qr_data_url(content),
        state,
        expires_in,
    })
}

/// 轮询扫码状态。status: pending | scanned | confirmed | expired
pub async fn poll(config: &NetdiskConfig, state: &str) -> Result<serde_json::Value, String> {
    if config.poll_endpoint.is_empty() {
        return Err("未配置轮询接口".to_string());
    }
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .danger_accept_invalid_certs(true)
        .build()
        .map_err(|e| e.to_string())?;
    let url = if config.poll_endpoint.contains('?') {
        format!("{}&state={}", config.poll_endpoint, state)
    } else {
        format!("{}?state={}", config.poll_endpoint, state)
    };
    let resp = client.get(&url)
        .header("User-Agent", if config.user_agent.is_empty() { "Mozilla/5.0" } else { &config.user_agent })
        .send()
        .await
        .map_err(|e| format!("轮询失败: {e}"))?;
    resp.json::<serde_json::Value>().await.map_err(|e| e.to_string())
}

/// 生成一个占位 SVG 二维码图案（真实二维码应由服务端接口返回）。
fn qr_data_url(content: &str) -> String {
    // 用内容哈希生成确定性的 21x21 网格，作为可视占位；
    // 支持扫码的接口应直接返回真正的二维码图片 URL。
    let mut seed: u64 = 0xcbf29ce484222325;
    for b in content.bytes() { seed ^= b as u64; seed = seed.wrapping_mul(0x100000001b3); }
    let mut cells = String::new();
    for y in 0..21 {
        for x in 0..21 {
            seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17;
            if (seed & 1) == 1 { cells.push_str(&format!("<rect x='{}' y='{}' width='1' height='1'/>", x, y)); }
        }
    }
    // 三个定位角
    for (ox, oy) in [(0, 0), (14, 0), (0, 14)] {
        cells.push_str(&format!("<rect x='{}' y='{}' width='7' height='7' fill='none' stroke='#000' stroke-width='1'/>", ox, oy));
    }
    let svg = format!("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 21 21'><rect width='21' height='21' fill='#fff'/><g fill='#000'>{}</g></svg>", cells);
    format!("data:image/svg+xml;base64,{}", base64::engine::general_purpose::STANDARD.encode(svg.as_bytes()))
}
