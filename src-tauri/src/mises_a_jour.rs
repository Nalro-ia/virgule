//! Mises à jour automatiques signées (module officiel `tauri-plugin-updater`).
//!
//! - L'adresse consultée est un fichier `latest.json` joint à la dernière version publiée
//!   sur GitHub (voir `plugins.updater` dans tauri.conf.json). Seule cette liste est lue :
//!   aucune donnée n'est envoyée.
//! - Chaque installeur de mise à jour est signé avec la clé privée du projet ; la clé
//!   publique est inscrite dans tauri.conf.json. Une mise à jour dont la signature ne
//!   correspond pas est refusée.
//! - Rien n'est installé sans l'accord de l'utilisateur (bouton « Installer »).

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_updater::UpdaterExt;

#[derive(Serialize)]
pub struct MiseAJour {
    pub version: String,
    pub notes: Option<String>,
}

/// Cherche une version plus récente ; `None` si Virgule est à jour.
#[tauri::command]
pub async fn maj_verifier(app: AppHandle) -> Result<Option<MiseAJour>, String> {
    let mise_a_jour = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?;
    Ok(mise_a_jour.map(|m| MiseAJour {
        version: m.version,
        notes: m.body,
    }))
}

/// Télécharge, vérifie la signature, installe, puis relance Virgule.
#[tauri::command]
pub async fn maj_installer(app: AppHandle) -> Result<(), String> {
    let Some(mise_a_jour) = app
        .updater()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| e.to_string())?
    else {
        return Err("Aucune mise à jour disponible.".into());
    };
    mise_a_jour
        .download_and_install(|_, _| {}, || {})
        .await
        .map_err(|e| format!("Mise à jour impossible : {e}"))?;
    app.restart();
}
