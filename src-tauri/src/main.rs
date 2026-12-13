// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Lancé par le navigateur pour l'extension : simple relais, sans fenêtre ni moteur.
    #[cfg(windows)]
    {
        let args: Vec<String> = std::env::args().collect();
        if virgule_lib::extension::est_mode_pont(&args) {
            virgule_lib::extension::pont(&args[1]);
            return;
        }
    }
    virgule_lib::run()
}
