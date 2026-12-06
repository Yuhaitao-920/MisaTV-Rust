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
            history: Vec::new(),
            favorites: Vec::new(),
        }
    }
}
