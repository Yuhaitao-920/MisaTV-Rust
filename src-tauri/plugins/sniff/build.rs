const COMMANDS: &[&str] = &["sniff", "drive_login"];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
