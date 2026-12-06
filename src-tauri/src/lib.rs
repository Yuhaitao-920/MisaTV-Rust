mod commands;
mod models;
mod services;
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
            services::relay::start();
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_state,
            commands::set_state,
            commands::open_external,
            commands::import_subscription,
            commands::list_sites,
            commands::fetch_home,
            commands::search_vods,
            commands::toggle_favorite,
            commands::record_history,
            commands::clear_history,
            commands::record_search,
            commands::clear_search_history,
            commands::export_backup,
            commands::import_backup,
            commands::import_live,
            commands::netdisk_qr,
            commands::netdisk_poll,
            commands::save_netdisk,
            commands::webdav_list,
            commands::save_webdav,
            commands::parse_magnet,
            commands::probe_range,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MisaTV-Rust");
}
