use tauri::State;

use crate::{models::AppState, state::StateStore};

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
