use tauri::{Manager, State};

use crate::{
    models::{AppState, FavoriteItem, HistoryItem, SiteConfig, Vod, VodList},
    services::{self, cms},
    state::StateStore,
};

#[tauri::command]
pub fn get_state(store: State<'_, StateStore>) -> AppState {
    store.snapshot()
}

#[tauri::command]
pub fn set_state(store: State<'_, StateStore>, patch: serde_json::Value) -> Result<AppState, String> {
    store.patch(patch)
}

#[tauri::command]
pub fn open_external(app: tauri::AppHandle, url: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn import_subscription(store: State<'_, StateStore>, text: String) -> Result<usize, String> {
    let body = if text.trim_start().starts_with("http://") || text.trim_start().starts_with("https://") {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(20))
            .build()
            .map_err(|e| e.to_string())?;
        let response = client
            .get(&text)
            .header("User-Agent", "Mozilla/5.0 (Linux; Android 13)")
            .send()
            .await
            .map_err(|e| format!("下载订阅失败: {e}"))?;
        response.text().await.map_err(|e| e.to_string())?
    } else {
        text
    };

    let sites = cms::parse_subscription(&body)?;
    let mut next = store.snapshot();
    for site in &sites {
        if let Some(existing) = next.site_configs.iter_mut().find(|s| s.key == site.key) {
            *existing = site.clone();
        } else {
            next.site_configs.push(site.clone());
        }
    }
    next.sites = next.site_configs.iter().map(|s| s.name.clone()).collect();

    // 完整 TVBox 配置附带直播源与加固壳地址，一并导入
    let lives = cms::parse_lives(&body);
    if !lives.is_empty() {
        // 合并而非覆盖：保留用户已有频道，按 url 去重
        for ch in lives {
            if !next.live_channels.iter().any(|c| c.url == ch.url) {
                next.live_channels.push(ch);
            }
        }
    }
    if let Ok(root) = serde_json::from_str::<serde_json::Value>(body.trim()) {
        if let Some(spider) = root.get("spider").and_then(serde_json::Value::as_str) {
            if !spider.is_empty() {
                next.spider_url = spider.to_string();
            }
        }
    }

    let count = sites.len();
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(count)
}

#[tauri::command]
pub fn import_live(store: State<'_, StateStore>, text: String) -> Result<usize, String> {
    let channels = services::live::parse_subscription(&text);
    let mut next = store.snapshot();
    next.live_channels = channels;
    let count = next.live_channels.len();
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(count)
}

#[tauri::command]
pub fn toggle_favorite(store: State<'_, StateStore>, vod: Vod) -> Result<bool, String> {
    let mut next = store.snapshot();
    let existed = next.favorites.iter().any(|f| f.id == vod.id);
    if existed {
        next.favorites.retain(|f| f.id != vod.id);
    } else {
        next.favorites.push(FavoriteItem {
            id: vod.id,
            title: vod.name,
            cover: vod.cover,
        });
    }
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(!existed)
}

#[tauri::command]
pub fn record_history(store: State<'_, StateStore>, vod: Vod, progress: f64) -> Result<(), String> {
    let mut next = store.snapshot();
    next.history.retain(|h| h.id != vod.id);
    next.history.insert(
        0,
        HistoryItem {
            id: vod.id,
            title: vod.name,
            cover: vod.cover,
            progress,
        },
    );
    next.history.truncate(300);
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

#[tauri::command]
pub fn clear_history(store: State<'_, StateStore>) -> Result<(), String> {
    let mut next = store.snapshot();
    next.history.clear();
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

#[tauri::command]
pub fn record_search(store: State<'_, StateStore>, keyword: String) -> Result<(), String> {
    let keyword = keyword.trim().to_string();
    if keyword.is_empty() {
        return Ok(());
    }
    let mut next = store.snapshot();
    next.search_history.retain(|k| k != &keyword);
    next.search_history.insert(0, keyword);
    next.search_history.truncate(50);
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

#[tauri::command]
pub fn clear_search_history(store: State<'_, StateStore>) -> Result<(), String> {
    let mut next = store.snapshot();
    next.search_history.clear();
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

/// 导出完整状态为 JSON 备份（包含站点、收藏、历史、设置）。
#[tauri::command]
pub fn export_backup(store: State<'_, StateStore>) -> Result<String, String> {
    serde_json::to_string_pretty(&store.snapshot()).map_err(|e| e.to_string())
}

/// 从 JSON 备份恢复状态；仅覆盖已知字段，未知字段忽略。
#[tauri::command]
pub fn import_backup(store: State<'_, StateStore>, json: String) -> Result<usize, String> {
    let value: serde_json::Value =
        serde_json::from_str(&json).map_err(|e| format!("备份 JSON 解析失败: {e}"))?;
    let _: AppState = serde_json::from_value(value.clone())
        .map_err(|e| format!("备份结构不兼容: {e}"))?;
    store.patch(value)?;
    Ok(1)
}

#[tauri::command]
pub fn list_sites(store: State<'_, StateStore>) -> Vec<SiteConfig> {
    store
        .snapshot()
        .site_configs
        .into_iter()
        .filter(|s| s.enabled)
        .collect()
}

#[tauri::command]
pub async fn fetch_home<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    store: State<'_, StateStore>,
    site_key: Option<String>,
    type_id: Option<String>,
    page: Option<i32>,
) -> Result<VodList, String> {
    let state = store.snapshot();
    let sites: Vec<SiteConfig> = state
        .site_configs
        .into_iter()
        .filter(|s| s.enabled && site_key.as_ref().is_none_or(|k| &s.key == k))
        .collect();
    let spider_url = state.spider_url.clone();

    let mut result = VodList {
        list: Vec::new(),
        categories: Vec::new(),
        page: page.unwrap_or(1),
        page_count: 1,
    };

    for site in sites {
        let part = if site.site_type == 3 || site.api.starts_with("csp_") {
            if spider_url.is_empty() {
                continue;
            }
            services::spider_runtime::fetch_home(
                &app, &site, &spider_url, type_id.as_deref(), result.page,
            ).await
        } else {
            cms::fetch_home(&site, type_id.as_deref(), result.page).await
        };
        match part {
            Ok(part) => {
                if result.categories.is_empty() {
                    result.categories = part.categories;
                }
                result.page_count = result.page_count.max(part.page_count);
                result.list.extend(part.list);
            }
            Err(_) => continue,
        }
    }
    Ok(result)
}

#[tauri::command]
pub async fn search_vods<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    store: State<'_, StateStore>,
    keyword: String,
) -> Result<Vec<Vod>, String> {
    let keyword = keyword.trim().to_string();
    if keyword.is_empty() {
        return Ok(Vec::new());
    }
    let state = store.snapshot();
    let spider_url = state.spider_url.clone();
    let sites: Vec<SiteConfig> = state
        .site_configs
        .into_iter()
        .filter(|s| s.enabled && s.searchable)
        .collect();

    // 蜘蛛站点与直接 API 站点分别处理（蜘蛛需要 AppHandle 加载 JAR）
    let mut all = Vec::new();
    for site in &sites {
        let part = if site.site_type == 3 || site.api.starts_with("csp_") {
            if spider_url.is_empty() { continue; }
            services::spider_runtime::search(&app, site, &spider_url, &keyword).await
        } else {
            cms::search(site, &keyword).await
        };
        if let Ok(part) = part { all.extend(part.list); }
    }

    let mut seen = std::collections::HashSet::new();
    all.retain(|vod| {
        let key = format!("{}|{}", vod.name, vod.year.clone().unwrap_or_default());
        seen.insert(key)
    });
    Ok(all)
}

// ---------- 阶段5：网盘 / WebDAV / BT ----------

#[tauri::command]
pub async fn netdisk_qr(config: services::netdisk::NetdiskConfig) -> Result<services::netdisk::QrSession, String> {
    services::netdisk::create_session(&config).await
}

#[tauri::command]
pub async fn netdisk_poll(config: services::netdisk::NetdiskConfig, state: String) -> Result<serde_json::Value, String> {
    services::netdisk::poll(&config, &state).await
}

/// 内置网盘服务商列表（对齐上游 MisaTV 的 driveProviderNames）。
#[tauri::command]
pub fn netdisk_providers() -> Vec<services::netdisk::ProviderInfo> {
    services::netdisk::providers()
}

/// 网盘分享免转存取链（夸克/UC），只返回直链，不转存到用户网盘。
#[tauri::command]
pub async fn netdisk_resolve(provider: String, share_url: String, cookie: String) -> Result<Vec<services::netdisk::ShareFile>, String> {
    services::netdisk::resolve_share(&provider, &share_url, &cookie).await
}

#[tauri::command]
pub fn save_netdisk(store: State<'_, StateStore>, account: crate::models::NetdiskAccount) -> Result<(), String> {
    let mut next = store.snapshot();
    next.netdisks.retain(|a| a.provider != account.provider);
    next.netdisks.push(account);
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

#[tauri::command]
pub async fn webdav_list(config: services::webdav::WebDavConfig, path: Option<String>) -> Result<Vec<services::webdav::WebDavEntry>, String> {
    services::webdav::list(&config, path.as_deref()).await
}

#[tauri::command]
pub fn save_webdav(store: State<'_, StateStore>, account: crate::models::WebDavAccount) -> Result<(), String> {
    let mut next = store.snapshot();
    next.webdavs.retain(|a| a.name != account.name);
    next.webdavs.push(account);
    store.patch(serde_json::to_value(next).map_err(|e| e.to_string())?)?;
    Ok(())
}

#[tauri::command]
pub fn parse_magnet(uri: String) -> Result<services::bt::BtInfo, String> {
    services::bt::parse_magnet(&uri)
}

#[tauri::command]
pub async fn probe_range(url: String) -> Result<services::bt::BtStream, String> {
    services::bt::probe_range(&url).await
}

// ---------- 阶段6：蜘蛛运行时 / Syncplay / EPG ----------

#[tauri::command]
pub fn spider_runtimes() -> Vec<services::spider::RuntimeInfo> {
    services::spider::detect()
}

#[tauri::command]
pub async fn spider_execute(
    config: services::spider::SpiderConfig,
    app: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    services::spider::execute(&config, &dir).await
}

#[tauri::command]
pub fn spider_shell_info() -> services::spider::jar::ShellInfo {
    services::spider::jar::shell_info()
}

#[tauri::command]
pub async fn epg_fetch(url: String, channel: Option<String>) -> Result<Vec<services::epg::Programme>, String> {
    services::epg::fetch(&url, channel.as_deref()).await
}

#[tauri::command]
pub fn epg_parse(xml: String, channel: Option<String>) -> Result<Vec<services::epg::Programme>, String> {
    services::epg::parse_xmltv(&xml, channel.as_deref())
}

#[tauri::command]
pub fn sync_create(
    state: State<'_, services::sync::SyncState>,
    name: String,
    media: String,
    user: String,
) -> services::sync::SyncRoom {
    state.create(name, media, user)
}

#[tauri::command]
pub fn sync_join(
    state: State<'_, services::sync::SyncState>,
    id: String,
    user: String,
) -> Result<services::sync::SyncRoom, String> {
    state.join(&id, user)
}

#[tauri::command]
pub fn sync_command(
    state: State<'_, services::sync::SyncState>,
    cmd: services::sync::SyncCommand,
) -> Result<services::sync::SyncRoom, String> {
    state.command(cmd)
}

#[tauri::command]
pub fn sync_list(state: State<'_, services::sync::SyncState>) -> Vec<services::sync::SyncRoom> {
    state.list()
}

#[tauri::command]
pub fn sync_position(state: State<'_, services::sync::SyncState>, id: String) -> Option<f64> {
    state.current_position(&id)
}
