use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppState {
    pub eula_accepted: bool,
    pub theme: String,
    pub seed: String,
    #[serde(default)]
    pub sites: Vec<String>,
    #[serde(default)]
    pub site_configs: Vec<SiteConfig>,
    #[serde(default)]
    pub live_channels: Vec<LiveChannel>,
    #[serde(default)]
    pub history: Vec<HistoryItem>,
    #[serde(default)]
    pub favorites: Vec<FavoriteItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoryItem {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub cover: Option<String>,
    #[serde(default)]
    pub progress: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteConfig {
    pub key: String,
    pub name: String,
    pub api: String,
    #[serde(default)]
    pub searchable: bool,
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub filterable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Vod {
    #[serde(alias = "vod_id")]
    pub id: String,
    #[serde(alias = "vod_name")]
    pub name: String,
    #[serde(alias = "vod_pic", default)]
    pub cover: Option<String>,
    #[serde(alias = "vod_remarks", default)]
    pub remarks: Option<String>,
    #[serde(alias = "vod_year", default)]
    pub year: Option<String>,
    #[serde(alias = "vod_area", default)]
    pub area: Option<String>,
    #[serde(alias = "vod_actor", default)]
    pub actor: Option<String>,
    #[serde(alias = "vod_director", default)]
    pub director: Option<String>,
    #[serde(alias = "vod_content", default)]
    pub content: Option<String>,
    #[serde(alias = "vod_play_from", default)]
    pub play_from: Option<String>,
    #[serde(alias = "vod_play_url", default)]
    pub play_url: Option<String>,
    #[serde(alias = "type_id", default)]
    pub type_id: Option<String>,
    #[serde(alias = "type_name", default)]
    pub type_name: Option<String>,
    #[serde(default)]
    pub source: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VodCategory {
    #[serde(alias = "type_id")]
    pub id: String,
    #[serde(alias = "type_name")]
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VodList {
    pub list: Vec<Vod>,
    #[serde(default)]
    pub categories: Vec<VodCategory>,
    #[serde(default)]
    pub page: i32,
    #[serde(default)]
    pub page_count: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveChannel {
    pub name: String,
    pub url: String,
    #[serde(default)]
    pub group: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FavoriteItem {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub cover: Option<String>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            eula_accepted: false,
            theme: "dark".into(),
            seed: "#a8d99b".into(),
            sites: Vec::new(),
            site_configs: Vec::new(),
            live_channels: Vec::new(),
            history: Vec::new(),
            favorites: Vec::new(),
        }
    }
}
