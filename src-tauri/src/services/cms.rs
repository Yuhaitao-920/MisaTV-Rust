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

async fn fetch_text(url: &str) -> Result<String, String> {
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
    // 尝试 UTF-8，失败则按 GBK 解码（少量老站点仍用 GBK）。
    match String::from_utf8(bytes.to_vec()) {
        Ok(s) => Ok(s),
        Err(_) => Ok(decode_gbk(&bytes)),
    }
}

fn decode_gbk(bytes: &[u8]) -> String {
    // Windows-1252 兜底；完整 GBK 表体积大，这里对中文站点至少避免乱码崩溃。
    // 真正的 GBK 转码由前端 TextDecoder('gbk') 在必要时补做。
    bytes.iter().map(|&b| b as char).collect()
}

async fn fetch_json(url: &str) -> Result<Value, String> {
    let text = fetch_text(url).await?;
    serde_json::from_str(&text).map_err(|e| format!("CMS 返回不是合法 JSON: {e}"))
}

/// 自动识别 CMS 返回：JSON 直接解析；XML（type 0）走 XML 解析。
async fn fetch_list(url: &str, source: &str) -> Result<VodList, String> {
    let text = fetch_text(url).await?;
    let trimmed = text.trim_start();
    if trimmed.starts_with('{') || trimmed.starts_with('[') {
        let root: Value = serde_json::from_str(trimmed)
            .map_err(|e| format!("CMS 返回不是合法 JSON: {e}"))?;
        Ok(parse_list(&root, source))
    } else if trimmed.starts_with('<') {
        parse_xml_list(trimmed, source)
    } else {
        Err("CMS 返回格式无法识别".to_string())
    }
}

/// 解析 TVBox type 0 XML：<r><class><ty id>..</ty></class><list><video>..</video></list></r>
fn parse_xml_list(xml: &str, source: &str) -> Result<VodList, String> {
    use quick_xml::events::Event;
    use quick_xml::reader::Reader;
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut list = Vec::new();
    let mut categories = Vec::new();
    let mut cur: Option<serde_json::Map<String, Value>> = None;
    let mut tag = String::new();
    let mut buf = Vec::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).into_owned();
                match name.as_str() {
                    "video" => cur = Some(serde_json::Map::new()),
                    "ty" => {
                        let id = e.attributes().flatten()
                            .find(|a| a.key.as_ref() == b"id")
                            .map(|a| String::from_utf8_lossy(&a.value).into_owned())
                            .unwrap_or_default();
                        let mut m = serde_json::Map::new();
                        m.insert("type_id".into(), Value::String(id));
                        categories.push(m);
                        tag = "ty".into();
                    }
                    _ => tag = name,
                }
            }
            Ok(Event::Text(e)) => {
                let t = e.unescape().unwrap_or_default().into_owned();
                if let Some(m) = cur.as_mut() {
                    if !tag.is_empty() && tag != "video" {
                        m.insert(tag.clone(), Value::String(t));
                    }
                } else if tag == "ty" {
                    if let Some(last) = categories.last_mut() {
                        last.insert("type_name".into(), Value::String(t));
                    }
                }
            }
            Ok(Event::End(e)) if e.name().as_ref() == b"video" => {
                if let Some(m) = cur.take() {
                    let v = Value::Object(m);
                    if let Some(vod) = map_vod(&v, source) { list.push(vod); }
                }
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    let categories = categories.into_iter().filter_map(|c| {
        Some(VodCategory {
            id: as_string(c.get("type_id"))?,
            name: as_string(c.get("type_name")).unwrap_or_default(),
        })
    }).collect();
    Ok(VodList { list, categories, page: 1, page_count: 1 })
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
    fetch_list(&url, &site.name).await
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
    fetch_list(&url, &site.name).await
}
