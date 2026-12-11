// Shubietah Board & Schematic desktop app: a window that shows the same pages as the website,
// served from inside the app. No network access is needed; files are read by the page itself.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Shubietah Board & Schematic");
}
