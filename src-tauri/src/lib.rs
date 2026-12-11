//! Virgule — partie système de l'application.
//!
//! Le Rust s'occupe de ce que l'interface web ne peut pas faire : le raccourci global,
//! la copie de la sélection dans une autre application, le collage du résultat,
//! l'icône de la zone de notification et l'instance unique. Toute la correction se
//! fait dans l'interface (TypeScript et Grammalecte).

mod systeme;

use std::sync::Mutex;

use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

/// Raccourci global par défaut (configurable plus tard).
const RACCOURCI_LIBELLE: &str = "Ctrl+Alt+R";

fn raccourci() -> Shortcut {
    Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyR)
}

/// État partagé entre le raccourci et les commandes.
#[derive(Default)]
struct Etat {
    /// Fenêtre où coller le résultat (celle qui était active au moment du raccourci).
    fenetre_source: Mutex<isize>,
    /// Message d'erreur si le raccourci n'a pas pu être enregistré.
    erreur_raccourci: Mutex<Option<String>>,
}

#[derive(Clone, Serialize)]
struct Capture {
    /// Texte sélectionné, ou `None` si rien n'était sélectionné.
    texte: Option<String>,
    /// Vrai si la fenêtre d'origine est un terminal (aucune copie tentée).
    terminal: bool,
}

#[derive(Serialize)]
struct Infos {
    raccourci: String,
    erreur_raccourci: Option<String>,
    version: String,
}

fn montrer_fenetre(app: &AppHandle) {
    if let Some(fenetre) = app.get_webview_window("main") {
        let _ = fenetre.unminimize();
        let _ = fenetre.show();
        #[cfg(windows)]
        if let Ok(hwnd) = fenetre.hwnd() {
            systeme::mettre_au_premier_plan(hwnd.0 as isize);
        }
        let _ = fenetre.set_focus();
    }
}

/// Appelé à chaque appui sur le raccourci global, dans un fil à part.
#[cfg(windows)]
fn sur_raccourci(app: AppHandle) {
    let source = systeme::fenetre_active();
    let notre = app
        .get_webview_window("main")
        .and_then(|f| f.hwnd().ok())
        .map(|h| h.0 as isize)
        .unwrap_or(0);
    if source == notre {
        // Raccourci pressé dans Virgule lui-même : on ramène simplement la fenêtre.
        montrer_fenetre(&app);
        return;
    }
    let terminal = systeme::est_terminal(source);
    let texte = systeme::copier_selection(source);
    *app.state::<Etat>().fenetre_source.lock().unwrap() = source;
    montrer_fenetre(&app);
    let _ = app.emit("capture", Capture { texte, terminal });
}

#[tauri::command]
fn infos(etat: State<Etat>, app: AppHandle) -> Infos {
    Infos {
        raccourci: RACCOURCI_LIBELLE.into(),
        erreur_raccourci: etat.erreur_raccourci.lock().unwrap().clone(),
        version: app.package_info().version.to_string(),
    }
}

/// Colle le texte corrigé à la place de la sélection d'origine.
#[tauri::command]
async fn remplacer(texte: String, etat: State<'_, Etat>, app: AppHandle) -> Result<(), String> {
    let source = *etat.fenetre_source.lock().unwrap();
    if source == 0 {
        return Err("Aucune application d'origine : utilise « Copier », puis colle le texte toi-même.".into());
    }
    if let Some(fenetre) = app.get_webview_window("main") {
        let _ = fenetre.hide();
    }
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(move || systeme::coller_dans(source, &texte))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(windows))]
    Err("Le remplacement n'est disponible que sous Windows pour l'instant.".into())
}

#[tauri::command]
fn copier(texte: String) -> Result<(), String> {
    systeme::copier(&texte)
}

#[tauri::command]
fn masquer(app: AppHandle) {
    if let Some(fenetre) = app.get_webview_window("main") {
        let _ = fenetre.hide();
    }
}

#[tauri::command]
fn quitter(app: AppHandle) {
    app.exit(0);
}

fn creer_icone_notification(app: &AppHandle) -> tauri::Result<()> {
    let ouvrir = MenuItem::with_id(app, "ouvrir", "Ouvrir Virgule", true, None::<&str>)?;
    let quitter = MenuItem::with_id(app, "quitter", "Quitter Virgule", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&ouvrir, &quitter])?;
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip(format!("Virgule — {RACCOURCI_LIBELLE} sur un texte sélectionné"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, evenement| match evenement.id.as_ref() {
            "ouvrir" => montrer_fenetre(app),
            "quitter" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|icone, evenement| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = evenement
            {
                montrer_fenetre(icone.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Relancer Virgule ramène la fenêtre existante au lieu d'ouvrir un second exemplaire.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _dossier| {
            montrer_fenetre(app);
        }))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, raccourci_presse, evenement| {
                    if raccourci_presse == &raccourci() && evenement.state() == ShortcutState::Pressed {
                        let app = app.clone();
                        #[cfg(windows)]
                        std::thread::spawn(move || sur_raccourci(app));
                    }
                })
                .build(),
        )
        .manage(Etat::default())
        .setup(|app| {
            let handle = app.handle().clone();
            if let Err(e) = handle.global_shortcut().register(raccourci()) {
                *handle.state::<Etat>().erreur_raccourci.lock().unwrap() = Some(format!(
                    "Le raccourci {RACCOURCI_LIBELLE} est déjà pris par une autre application ({e})."
                ));
            }
            creer_icone_notification(&handle)?;
            montrer_fenetre(&handle);
            Ok(())
        })
        .on_window_event(|fenetre, evenement| {
            // Fermer la fenêtre la masque : Virgule reste actif en arrière-plan.
            if let WindowEvent::CloseRequested { api, .. } = evenement {
                api.prevent_close();
                let _ = fenetre.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![infos, remplacer, copier, masquer, quitter])
        .run(tauri::generate_context!())
        .expect("Virgule n'a pas pu démarrer");
}
