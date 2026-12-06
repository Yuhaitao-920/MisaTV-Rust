const COMMANDS: &[&str] = &[
    "create",
    "load_file",
    "play",
    "pause",
    "seek",
    "set_rate",
    "set_volume",
    "destroy",
];

fn main() {
    tauri_plugin::Builder::new(COMMANDS)
        .android_path("android")
        .build();
}
