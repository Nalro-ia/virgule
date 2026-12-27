//! Virgule — partie système de l'application.
//!
//! Le Rust s'occupe de ce que l'interface web ne peut pas faire : le raccourci global,
//! la copie de la sélection dans une autre application, le collage du résultat,
//! l'icône de la zone de notification, l'instance unique et l'enregistrement des
//! réglages. Toute la correction se fait dans l'interface (TypeScript et Grammalecte).

mod demarrage;
mod dictionnaire;
pub mod extension;
mod ia;
mod languagetool;
mod materiel;
mod mises_a_jour;
mod modele;
mod reglages;
mod systeme;

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use reglages::Reglages;
use serde::Serialize;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent, Wry};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// État partagé entre le raccourci, l'icône de notification et les commandes.
struct Etat {
    /// Fenêtre où coller le résultat (celle qui était active au moment du raccourci).
    fenetre_source: Mutex<isize>,
    /// Raccourci actuellement enregistré auprès de Windows, s'il a pu l'être.
    raccourci: Mutex<Option<Shortcut>>,
    /// Message d'erreur si le raccourci n'a pas pu être enregistré.
    erreur_raccourci: Mutex<Option<String>>,
    /// En pause, le raccourci global est ignoré.
    en_pause: AtomicBool,
    /// Réglages en mémoire (copie de `reglages.json`).
    reglages: Mutex<Reglages>,
    /// Entrée « Mettre en pause » du menu, dont le libellé change.
    entree_pause: Mutex<Option<MenuItem<Wry>>>,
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
    erreur_raccourci: Option<String>,
    version: String,
    en_pause: bool,
}

/// Transforme « Ctrl+Alt+R » en raccourci. Au moins Ctrl ou Alt est exigé, pour ne pas
/// détourner une touche ordinaire dans toutes les applications.
fn analyser_raccourci(libelle: &str) -> Result<Shortcut, String> {
    let morceaux: Vec<String> = libelle
        .split('+')
        .map(|m| m.trim().to_lowercase())
        .collect();
    if !morceaux
        .iter()
        .any(|m| m == "ctrl" || m == "control" || m == "alt")
    {
        return Err("Le raccourci doit contenir Ctrl ou Alt.".into());
    }
    libelle
        .parse::<Shortcut>()
        .map_err(|_| format!("Raccourci non reconnu : « {libelle} »."))
}

/// Enregistre le raccourci auprès de Windows, à la place du précédent.
fn enregistrer_raccourci(app: &AppHandle, libelle: &str) -> Result<(), String> {
    let nouveau = analyser_raccourci(libelle)?;
    let etat = app.state::<Etat>();
    let ancien = *etat.raccourci.lock().unwrap();
    if ancien == Some(nouveau) {
        return Ok(());
    }
    let gestion = app.global_shortcut();
    if let Some(ancien) = ancien {
        let _ = gestion.unregister(ancien);
    }
    match gestion.register(nouveau) {
        Ok(()) => {
            *etat.raccourci.lock().unwrap() = Some(nouveau);
            *etat.erreur_raccourci.lock().unwrap() = None;
            Ok(())
        }
        Err(e) => {
            // On remet l'ancien raccourci, pour ne pas laisser Virgule sans raccourci.
            if let Some(ancien) = ancien {
                let _ = gestion.register(ancien);
            }
            Err(format!(
                "Le raccourci {libelle} est déjà pris par une autre application ({e})."
            ))
        }
    }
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
        let _ = app.emit("fenetre-montree", ());
    }
}

fn masquer_fenetre(app: &AppHandle) {
    if let Some(fenetre) = app.get_webview_window("main") {
        let _ = fenetre.hide();
        let _ = app.emit("fenetre-masquee", ());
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

fn basculer_pause(app: &AppHandle) -> bool {
    let etat = app.state::<Etat>();
    let en_pause = !etat.en_pause.fetch_xor(true, Ordering::SeqCst);
    if let Some(entree) = etat.entree_pause.lock().unwrap().as_ref() {
        let _ = entree.set_text(if en_pause {
            "Reprendre"
        } else {
            "Mettre en pause"
        });
    }
    let _ = app.emit("pause", en_pause);
    en_pause
}

// ── Commandes appelées par l'interface ─────────────────────────────────────────

#[tauri::command]
fn infos(etat: State<Etat>, app: AppHandle) -> Infos {
    Infos {
        erreur_raccourci: etat.erreur_raccourci.lock().unwrap().clone(),
        version: app.package_info().version.to_string(),
        en_pause: etat.en_pause.load(Ordering::SeqCst),
    }
}

#[tauri::command]
fn lire_reglages(etat: State<Etat>) -> Reglages {
    etat.reglages.lock().unwrap().clone()
}

/// Enregistre les réglages ; si le raccourci a changé, il est d'abord enregistré
/// auprès de Windows, et rien n'est modifié en cas d'échec.
#[tauri::command]
fn enregistrer_reglages(
    nouveaux: Reglages,
    etat: State<Etat>,
    app: AppHandle,
) -> Result<(), String> {
    let (raccourci_change, demarrage_change, lt_change, extension_change) = {
        let actuels = etat.reglages.lock().unwrap();
        (
            actuels.raccourci != nouveaux.raccourci,
            actuels.demarrage_auto != nouveaux.demarrage_auto,
            actuels.languagetool != nouveaux.languagetool,
            actuels.extension_navigateur != nouveaux.extension_navigateur,
        )
    };
    if raccourci_change {
        enregistrer_raccourci(&app, &nouveaux.raccourci)?;
    }
    if demarrage_change {
        demarrage::appliquer(nouveaux.demarrage_auto)?;
    }
    if extension_change {
        extension::appliquer(&app, nouveaux.extension_navigateur)?;
        #[cfg(windows)]
        if nouveaux.extension_navigateur {
            extension::serveur::demarrer(&app);
        }
    }
    reglages::ecrire(&app, &nouveaux)?;
    let lt = nouveaux.languagetool.clone();
    *etat.reglages.lock().unwrap() = nouveaux;
    if lt_change {
        // Option décochée ou serveur changé : on arrête celui de Virgule, puis on relance si besoin.
        // Un échec (Java ou serveur introuvable) n'empêche pas d'enregistrer : les réglages
        // affichent ce qui manque (commande `lt_detecter`).
        languagetool::arreter();
        let _ = languagetool::demarrer(&lt);
    }
    Ok(())
}

#[tauri::command]
fn lire_dictionnaire(app: AppHandle) -> Vec<String> {
    reglages::lire_dictionnaire(&app)
}

#[tauri::command]
fn enregistrer_dictionnaire(mots: Vec<String>, app: AppHandle) -> Result<(), String> {
    reglages::ecrire_dictionnaire(&app, &mots)
}

/// Colle le texte corrigé à la place de la sélection d'origine.
#[tauri::command]
async fn remplacer(texte: String, etat: State<'_, Etat>, app: AppHandle) -> Result<(), String> {
    let source = *etat.fenetre_source.lock().unwrap();
    if source == 0 {
        return Err(
            "Aucune application d'origine : utilise « Copier », puis colle le texte toi-même."
                .into(),
        );
    }
    masquer_fenetre(&app);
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
    masquer_fenetre(&app);
}

#[tauri::command]
fn mettre_en_pause(app: AppHandle) -> bool {
    basculer_pause(&app)
}

#[tauri::command]
fn quitter(app: AppHandle) {
    languagetool::arreter();
    app.exit(0);
}

// ── Icône de la zone de notification ───────────────────────────────────────────

fn creer_icone_notification(app: &AppHandle) -> tauri::Result<()> {
    let ouvrir = MenuItem::with_id(app, "ouvrir", "Ouvrir Virgule", true, None::<&str>)?;
    let pause = MenuItem::with_id(app, "pause", "Mettre en pause", true, None::<&str>)?;
    let reglages = MenuItem::with_id(app, "reglages", "Réglages…", true, None::<&str>)?;
    let separateur = PredefinedMenuItem::separator(app)?;
    let quitter = MenuItem::with_id(app, "quitter", "Quitter Virgule", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&ouvrir, &pause, &reglages, &separateur, &quitter])?;
    *app.state::<Etat>().entree_pause.lock().unwrap() = Some(pause);

    let raccourci = app
        .state::<Etat>()
        .reglages
        .lock()
        .unwrap()
        .raccourci
        .clone();
    TrayIconBuilder::new()
        .icon(app.default_window_icon().unwrap().clone())
        .tooltip(format!("Virgule — {raccourci} sur un texte sélectionné"))
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, evenement| match evenement.id.as_ref() {
            "ouvrir" => montrer_fenetre(app),
            "pause" => {
                basculer_pause(app);
            }
            "reglages" => {
                montrer_fenetre(app);
                let _ = app.emit("ouvrir-reglages", ());
            }
            "quitter" => {
                languagetool::arreter();
                app.exit(0);
            }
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
        .plugin(tauri_plugin_single_instance::init(
            |app, _args, _dossier| {
                montrer_fenetre(app);
            },
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, raccourci_presse, evenement| {
                    if evenement.state() != ShortcutState::Pressed {
                        return;
                    }
                    let etat = app.state::<Etat>();
                    let attendu = *etat.raccourci.lock().unwrap();
                    if attendu.as_ref() == Some(raccourci_presse)
                        && !etat.en_pause.load(Ordering::SeqCst)
                    {
                        let app = app.clone();
                        #[cfg(windows)]
                        std::thread::spawn(move || sur_raccourci(app));
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(ia::EnCours::default())
        .manage(modele::EtatModele::default())
        .manage(dictionnaire::EtatDictionnaire::default())
        .manage(extension::serveur::Attentes::default())
        .setup(|app| {
            let handle = app.handle().clone();
            let reglages = reglages::lire(&handle);
            let libelle = reglages.raccourci.clone();
            // Réécrit la commande de démarrage : le chemin de l'exécutable a pu changer.
            if reglages.demarrage_auto {
                let _ = demarrage::appliquer(true);
            }
            // Analyse renforcée : Virgule lance le serveur LanguageTool si on le lui a demandé.
            let _ = languagetool::demarrer(&reglages.languagetool);
            app.manage(Etat {
                fenetre_source: Mutex::new(0),
                raccourci: Mutex::new(None),
                erreur_raccourci: Mutex::new(None),
                en_pause: AtomicBool::new(false),
                reglages: Mutex::new(reglages),
                entree_pause: Mutex::new(None),
            });
            if let Err(e) = enregistrer_raccourci(&handle, &libelle) {
                *handle.state::<Etat>().erreur_raccourci.lock().unwrap() = Some(e);
            }
            creer_icone_notification(&handle)?;
            // Extension navigateur : réécrit l'enregistrement (le chemin a pu changer) et
            // ouvre le canal nommé.
            if handle
                .state::<Etat>()
                .reglages
                .lock()
                .unwrap()
                .extension_navigateur
            {
                let _ = extension::appliquer(&handle, true);
                #[cfg(windows)]
                extension::serveur::demarrer(&handle);
            }
            // Lancé avec Windows : seule l'icône de notification apparaît.
            if !std::env::args().any(|a| a == demarrage::ARG_ARRIERE_PLAN) {
                montrer_fenetre(&handle);
            }
            Ok(())
        })
        .on_window_event(|fenetre, evenement| {
            // Fermer la fenêtre la masque : Virgule reste actif en arrière-plan.
            if let WindowEvent::CloseRequested { api, .. } = evenement {
                api.prevent_close();
                masquer_fenetre(fenetre.app_handle());
            }
        })
        .invoke_handler(tauri::generate_handler![
            infos,
            lire_reglages,
            enregistrer_reglages,
            lire_dictionnaire,
            enregistrer_dictionnaire,
            remplacer,
            copier,
            masquer,
            mettre_en_pause,
            quitter,
            ia::ia_envoyer,
            ia::ia_annuler,
            ia::ia_modeles,
            ia::ia_enregistrer_cle,
            ia::ia_cle_presente,
            ia::ia_telecharger,
            ia::ia_modele_charge,
            ia::ouvrir_page_ollama,
            languagetool::lt_verifier,
            languagetool::lt_tester,
            languagetool::ouvrir_page_languagetool,
            languagetool::lt_detecter,
            languagetool::ngrammes_detecter,
            languagetool::ngrammes_compter,
            languagetool::ouvrir_page_ngrammes,
            extension::serveur::extension_repondre,
            materiel::detecter_materiel,
            mises_a_jour::maj_verifier,
            mises_a_jour::maj_installer,
            modele::modele_etat,
            modele::modele_telecharger,
            modele::modele_supprimer,
            modele::modele_liberer,
            modele::modele_comparer,
            modele::modele_accords,
            modele::modele_surprises,
            modele::modele_fautes,
            dictionnaire::dictionnaire_etat,
            dictionnaire::dictionnaire_telecharger,
            dictionnaire::dictionnaire_supprimer,
            dictionnaire::dictionnaire_chercher
        ])
        .build(tauri::generate_context!())
        .expect("Virgule n'a pas pu démarrer")
        .run(|_, evenement| {
            if let tauri::RunEvent::Exit = evenement {
                languagetool::arreter();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raccourcis_acceptes() {
        assert!(analyser_raccourci("Ctrl+Alt+R").is_ok());
        assert!(analyser_raccourci("Ctrl+Shift+F9").is_ok());
        assert!(analyser_raccourci("Alt+Space").is_ok());
    }

    #[test]
    fn raccourcis_refuses() {
        assert!(analyser_raccourci("R").is_err());
        assert!(analyser_raccourci("Shift+R").is_err());
        assert!(analyser_raccourci("Ctrl+Alt+").is_err());
    }
}
