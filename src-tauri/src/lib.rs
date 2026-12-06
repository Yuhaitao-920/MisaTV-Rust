mod commands;
mod models;
mod state;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_mpv::init())
        .setup(|app| {
            let dir = app.path().app_data_dir().expect("app data dir unavailable");
            app.manage(state::StateStore::load(dir.join("state.json")));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::set_state,
            commands::open_external,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MisaTV-Rust");
}
