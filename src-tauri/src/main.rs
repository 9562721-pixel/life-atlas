// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    #[cfg(debug_assertions)]
    if let Ok(spec) = std::env::var("LIFE_ATLAS_STORAGE_PROBE") {
        match life_atlas_lib::run_storage_probe(&spec) {
            Ok(result) => {
                println!("{result}");
                return;
            }
            Err(error) => {
                eprintln!("{error}");
                std::process::exit(2);
            }
        }
    }
    life_atlas_lib::run();
}
