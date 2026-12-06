use serde_json::Value;

use crate::models::{SiteConfig, Vod, VodCategory, VodList};

fn as_string(value: Option<&Value>) -> Option<String> {
    match value {
        Some(Value::String(s)) => Some(s.clone()),
        Some(Value::Number(n)) => Some(n.to_string()),
        _ => None,
    }
}

fn as_bool(value: Option<&Value>) -> bool {
    match value {
        Some(Value::Bool(b)) => *b,
        Some(Value::Number(n)) => n.as_i64().unwrap_or(0) != 0,
        Some(Value::String(s)) => s == "1" || s.eq_ignore_ascii_case("true"),
        _ => false,
    }
}

/// 解析 TVBox JSON 订阅。支持多仓 urls 数组，api 中多地址用 + 分隔时取第一个。
pub fn parse_subscription(text: &str) -> Result<Vec<SiteConfig>, String> {
    let root: Value = serde_json::from_str(text.trim()).map_err(|e| format!("订阅 JSON 解析失败: {e}"))?;
    let urls = root
        .get("urls")
        .and_then(Value::as_array)
        .ok_or_else(|| "订阅中没有 urls 数组".to_string())?;

    let mut sites = Vec::new();
    for item in urls {
        let name = as_string(item.get("name")).unwrap_or_default();
        let raw_api = as_string(item.get("api")).unwrap_or_default();
        if name.is_empty() || raw_api.is_empty() {
            continue;
        }
        let api = raw_api.split('+').next().unwrap_or(&raw_api).trim().to_string();
        if api.is_empty() {
            continue;
        }
        let key = as_string(item.get("key")).unwrap_or_else(|| name.clone());
        sites.push(SiteConfig {
            key,
            name,
            api,
            searchable: as_bool(item.get("searchable")),
            enabled: true,
            filterable: as_bool(item.get("filterable")),
        });
    }
    Ok(sites)
}

fn build_url(api: &str, params: &[(String, String)]) -> Result<String, String> {
    let mut url = reqwest::Url::parse(api).map_err(|e| format!("站点地址无效: {e}"))?;
    {
        let mut query = url.query_pairs_mut();
        for (k, v) in params {
            query.append_pair(k, v);
        }
    }
    Ok(url.to_string())
}

async fn fetch_json(url: &str) -> Result<Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .get(url)
        .header("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36")
        .send()
        .await
        .map_err(|e| format!("请求失败: {e}"))?;
    let bytes = response.bytes().await.map_err(|e| e.to_string())?;
    // 少量站点返回 GBK；这里先按 UTF-8 容错解码，后续阶段补 GBK 转换。
    let text = String::from_utf8_lossy(&bytes);
    serde_json::from_str(&text).map_err(|e| format!("CMS 返回不是合法 JSON: {e}"))
}

fn map_vod(item: &Value, source: &str) -> Option<Vod> {
    let id = as_string(item.get("vod_id"))?;
    let name = as_string(item.get("vod_name")).unwrap_or_default();
    if name.is_empty() {
        return None;
    }
    Some(Vod {
        id,
        name,
        cover: as_string(item.get("vod_pic")),
        remarks: as_string(item.get("vod_remarks")),
        year: as_string(item.get("vod_year")),
        area: as_string(item.get("vod_area")),
        actor: as_string(item.get("vod_actor")),
        director: as_string(item.get("vod_director")),
        content: as_string(item.get("vod_content")),
        play_from: as_string(item.get("vod_play_from")),
        play_url: as_string(item.get("vod_play_url")),
        type_id: as_string(item.get("type_id")),
        type_name: as_string(item.get("type_name")),
        source: Some(source.to_string()),
    })
}

fn parse_list(root: &Value, source: &str) -> VodList {
    let list = root
        .get("list")
        .and_then(Value::as_array)
        .map(|arr| arr.iter().filter_map(|v| map_vod(v, source)).collect())
        .unwrap_or_default();

    let categories = root
        .get("class")
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(|c| {
                    Some(VodCategory {
                        id: as_string(c.get("type_id"))?,
                        name: as_string(c.get("type_name")).unwrap_or_default(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let page = root.get("page").and_then(Value::as_i64).unwrap_or(1) as i32;
    let page_count = root
        .get("pagecount")
        .and_then(Value::as_i64)
        .unwrap_or(1) as i32;

    VodList {
        list,
        categories,
        page,
        page_count,
    }
}

pub async fn fetch_home(site: &SiteConfig, type_id: Option<&str>, page: i32) -> Result<VodList, String> {
    let mut params = vec![
        ("ac".to_string(), "list".to_string()),
        ("pg".to_string(), page.to_string()),
    ];
    if let Some(tid) = type_id {
        if !tid.is_empty() {
            params.push(("tid".to_string(), tid.to_string()));
        }
    }
    let url = build_url(&site.api, &params)?;
    let root = fetch_json(&url).await?;
    Ok(parse_list(&root, &site.name))
}

pub async fn search(site: &SiteConfig, keyword: &str) -> Result<VodList, String> {
    if !site.searchable {
        return Err("该站点不支持搜索".to_string());
    }
    let url = build_url(
        &site.api,
        &[
            ("ac".to_string(), "search".to_string()),
            ("wd".to_string(), keyword.to_string()),
        ],
    )?;
    let root = fetch_json(&url).await?;
    Ok(parse_list(&root, &site.name))
}
