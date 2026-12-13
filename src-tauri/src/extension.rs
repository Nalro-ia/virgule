//! Liaison avec l'extension navigateur (Chrome et Edge), par la messagerie native.
//!
//! Aucun port réseau n'est ouvert. Le navigateur lance `virgule.exe` en mode « pont »
//! (son premier argument est alors l'origine de l'extension, `chrome-extension://…/`) et
//! lui parle par l'entrée et la sortie standard. Le pont relaie chaque message au Virgule
//! déjà ouvert par un canal nommé Windows réservé à l'utilisateur, puis renvoie la réponse.
//!
//! ```text
//! Extension ──messagerie native──▶ virgule.exe (pont) ──canal nommé──▶ Virgule ouvert
//! ```
//!
//! Le navigateur n'accepte de lancer le pont que pour l'identifiant de notre extension
//! (`allowed_origins` du fichier d'enregistrement). Tout est désactivé tant que
//! l'utilisateur n'a pas coché « Extension navigateur » dans les réglages.
//!
//! Format des messages, dans les deux sens et sur les deux liaisons : longueur sur
//! 4 octets (petit-boutiste), puis du JSON en UTF-8.

use std::io::{self, Read, Write};

use serde_json::{Value, json};

/// Nom d'enregistrement auprès des navigateurs (minuscules, chiffres, points).
pub const NOM_HOTE: &str = "io.github.nalro_ia.virgule";

/// Identifiant de l'extension Virgule, tiré de la clé publique de son `manifest.json`.
pub const ID_EXTENSION: &str = "ppdgmincolhjajpnpmhiniokidkapbho";

/// Taille maximale d'un message reçu (le navigateur en envoie au plus 4 Go ; on refuse
/// bien avant). Un texte de 100 000 caractères tient largement.
const TAILLE_MAX: usize = 1024 * 1024;

/// Texte le plus long accepté pour une analyse, en caractères.
pub const TEXTE_MAX: usize = 50_000;

/// Vrai si le navigateur a lancé Virgule pour servir de pont à l'extension.
pub fn est_mode_pont(args: &[String]) -> bool {
    args.get(1)
        .is_some_and(|a| a.starts_with("chrome-extension://"))
}

/// Origine attendue de l'extension, telle que le navigateur la passe au pont.
pub fn origine() -> String {
    format!("chrome-extension://{ID_EXTENSION}/")
}

/// Lit un message (longueur, puis JSON). `Ok(None)` : la liaison est fermée.
pub fn lire_message(entree: &mut impl Read) -> io::Result<Option<Value>> {
    let mut taille = [0u8; 4];
    match entree.read_exact(&mut taille) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e),
    }
    let taille = u32::from_le_bytes(taille) as usize;
    if taille > TAILLE_MAX {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "message trop long",
        ));
    }
    let mut contenu = vec![0u8; taille];
    entree.read_exact(&mut contenu)?;
    serde_json::from_slice(&contenu)
        .map(Some)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, e))
}

/// Écrit un message (longueur, puis JSON).
pub fn ecrire_message(sortie: &mut impl Write, message: &Value) -> io::Result<()> {
    let contenu = serde_json::to_vec(message)?;
    sortie.write_all(&(contenu.len() as u32).to_le_bytes())?;
    sortie.write_all(&contenu)?;
    sortie.flush()
}

/// Réponse d'erreur, avec un code que l'extension traduit en phrase simple.
pub fn erreur(code: &str) -> Value {
    json!({ "erreur": code })
}

/// Nom du canal nommé, propre à la session de l'utilisateur.
#[cfg(windows)]
pub fn nom_canal() -> String {
    let utilisateur: String = std::env::var("USERNAME")
        .unwrap_or_default()
        .chars()
        .filter(|c| c.is_alphanumeric())
        .collect();
    format!(r"\\.\pipe\virgule-extension-{utilisateur}")
}

/// Mode pont : relaie les messages du navigateur vers Virgule ouvert, jusqu'à ce que le
/// navigateur ferme la liaison. Rien d'autre n'est lancé (ni fenêtre, ni moteur).
#[cfg(windows)]
pub fn pont(origine_recue: &str) {
    let mut entree = io::stdin().lock();
    let mut sortie = io::stdout().lock();
    // Double garde : le navigateur a déjà vérifié l'origine avec `allowed_origins`.
    let autorise = origine_recue == origine();
    while let Ok(Some(message)) = lire_message(&mut entree) {
        let reponse = if autorise {
            relayer(&message).unwrap_or_else(|_| erreur("virgule-ferme"))
        } else {
            erreur("origine-refusee")
        };
        if ecrire_message(&mut sortie, &reponse).is_err() {
            break;
        }
    }
}

#[cfg(windows)]
fn relayer(message: &Value) -> io::Result<Value> {
    let mut canal = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(nom_canal())?;
    ecrire_message(&mut canal, message)?;
    lire_message(&mut canal)?.ok_or_else(|| io::Error::from(io::ErrorKind::UnexpectedEof))
}

// ── Côté Virgule : le canal nommé ──────────────────────────────────────────────

#[cfg(windows)]
pub mod serveur {
    use std::collections::HashMap;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::time::Duration;

    use serde::Serialize;
    use serde_json::{Value, json};
    use tauri::{AppHandle, Emitter, Manager};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::windows::named_pipe::{NamedPipeServer, ServerOptions};
    use tokio::sync::oneshot;

    use super::{TAILLE_MAX, TEXTE_MAX, erreur, nom_canal};

    /// Analyses demandées par l'extension, en attente de la réponse de l'interface.
    #[derive(Default)]
    pub struct Attentes {
        prochain: AtomicU64,
        en_cours: Mutex<HashMap<u64, oneshot::Sender<Value>>>,
        lance: AtomicBool,
    }

    #[derive(Clone, Serialize)]
    struct Demande {
        id: u64,
        texte: String,
    }

    /// Délai au-delà duquel l'extension reçoit « délai dépassé » (LanguageTool lent…).
    const DELAI: Duration = Duration::from_secs(20);

    /// Lance le canal nommé, une seule fois par exécution.
    pub fn demarrer(app: &AppHandle) {
        let attentes = app.state::<Attentes>();
        if attentes.lance.swap(true, Ordering::SeqCst) {
            return;
        }
        let app = app.clone();
        tauri::async_runtime::spawn(async move {
            if let Err(e) = ecouter(app).await {
                eprintln!("Canal de l'extension indisponible : {e}");
            }
        });
    }

    fn creer(premier: bool) -> std::io::Result<NamedPipeServer> {
        use windows_sys::Win32::Foundation::LocalFree;
        use windows_sys::Win32::Security::Authorization::{
            ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1,
        };
        use windows_sys::Win32::Security::SECURITY_ATTRIBUTES;

        // Accès complet au système et au propriétaire (l'utilisateur qui a lancé
        // Virgule), à personne d'autre.
        let sddl: Vec<u16> = "D:P(A;;GA;;;SY)(A;;GA;;;OW)"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();
        let mut descripteur = std::ptr::null_mut();
        // SAFETY : chaîne terminée par zéro ; le descripteur est libéré après usage.
        unsafe {
            if ConvertStringSecurityDescriptorToSecurityDescriptorW(
                sddl.as_ptr(),
                SDDL_REVISION_1,
                &mut descripteur,
                std::ptr::null_mut(),
            ) == 0
            {
                return Err(std::io::Error::last_os_error());
            }
            let mut attributs = SECURITY_ATTRIBUTES {
                nLength: size_of::<SECURITY_ATTRIBUTES>() as u32,
                lpSecurityDescriptor: descripteur,
                bInheritHandle: 0,
            };
            let resultat = ServerOptions::new()
                .first_pipe_instance(premier)
                .reject_remote_clients(true)
                .create_with_security_attributes_raw(
                    nom_canal(),
                    (&mut attributs as *mut SECURITY_ATTRIBUTES).cast(),
                );
            LocalFree(descripteur);
            resultat
        }
    }

    async fn ecouter(app: AppHandle) -> std::io::Result<()> {
        let mut serveur = creer(true)?;
        loop {
            serveur.connect().await?;
            let client = serveur;
            serveur = creer(false)?;
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = servir(app, client).await;
            });
        }
    }

    async fn servir(app: AppHandle, mut client: NamedPipeServer) -> std::io::Result<()> {
        let mut taille = [0u8; 4];
        client.read_exact(&mut taille).await?;
        let taille = u32::from_le_bytes(taille) as usize;
        if taille > TAILLE_MAX {
            return Ok(());
        }
        let mut contenu = vec![0u8; taille];
        client.read_exact(&mut contenu).await?;
        let reponse = match serde_json::from_slice::<Value>(&contenu) {
            Ok(message) => traiter(&app, message).await,
            Err(_) => erreur("message-illisible"),
        };
        let contenu = serde_json::to_vec(&reponse)?;
        client
            .write_all(&(contenu.len() as u32).to_le_bytes())
            .await?;
        client.write_all(&contenu).await?;
        client.flush().await
    }

    async fn traiter(app: &AppHandle, message: Value) -> Value {
        let etat = app.state::<crate::Etat>();
        if !etat.reglages.lock().unwrap().extension_navigateur {
            return erreur("desactivee");
        }
        match message.get("type").and_then(Value::as_str) {
            Some("ping") => json!({
                "ok": true,
                "version": app.package_info().version.to_string(),
            }),
            Some("analyse") => {
                let Some(texte) = message.get("texte").and_then(Value::as_str) else {
                    return erreur("message-illisible");
                };
                if texte.chars().count() > TEXTE_MAX {
                    return erreur("trop-long");
                }
                analyser(app, texte.to_owned()).await
            }
            _ => erreur("message-inconnu"),
        }
    }

    /// Confie le texte à l'interface (Grammalecte, règles, LanguageTool), puis attend.
    async fn analyser(app: &AppHandle, texte: String) -> Value {
        let attentes = app.state::<Attentes>();
        let id = attentes.prochain.fetch_add(1, Ordering::SeqCst);
        let (envoi, reception) = oneshot::channel();
        attentes.en_cours.lock().unwrap().insert(id, envoi);
        if app
            .emit("extension-analyse", Demande { id, texte })
            .is_err()
        {
            attentes.en_cours.lock().unwrap().remove(&id);
            return erreur("virgule-ferme");
        }
        match tokio::time::timeout(DELAI, reception).await {
            Ok(Ok(resultat)) => resultat,
            _ => {
                attentes.en_cours.lock().unwrap().remove(&id);
                erreur("delai-depasse")
            }
        }
    }

    /// L'interface renvoie le résultat d'une analyse demandée par l'extension.
    #[tauri::command]
    pub fn extension_repondre(id: u64, resultat: Value, attentes: tauri::State<Attentes>) {
        if let Some(envoi) = attentes.en_cours.lock().unwrap().remove(&id) {
            let _ = envoi.send(resultat);
        }
    }
}

// ── Enregistrement auprès de Chrome et d'Edge ──────────────────────────────────

/// Contenu du fichier d'enregistrement lu par le navigateur.
pub fn manifeste(exe: &str) -> Value {
    json!({
        "name": NOM_HOTE,
        "description": "Virgule — correcteur français local",
        "path": exe,
        "type": "stdio",
        "allowed_origins": [origine()],
    })
}

#[cfg(windows)]
mod registre {
    use windows_sys::Win32::Foundation::ERROR_FILE_NOT_FOUND;
    use windows_sys::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ, RegCloseKey,
        RegCreateKeyExW, RegDeleteKeyW, RegSetValueExW,
    };

    use super::NOM_HOTE;

    /// Clés lues par Chrome et par Edge (et les navigateurs qui reprennent celle de Chrome).
    const NAVIGATEURS: [&str; 2] = [
        r"Software\Google\Chrome\NativeMessagingHosts",
        r"Software\Microsoft\Edge\NativeMessagingHosts",
    ];

    fn large(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    pub fn inscrire(fichier: &str) -> Result<(), String> {
        let valeur = large(fichier);
        for base in NAVIGATEURS {
            let chemin = large(&format!(r"{base}\{NOM_HOTE}"));
            let mut cle: HKEY = std::ptr::null_mut();
            // SAFETY : chaînes terminées par zéro, valides pendant les appels.
            unsafe {
                if RegCreateKeyExW(
                    HKEY_CURRENT_USER,
                    chemin.as_ptr(),
                    0,
                    std::ptr::null(),
                    REG_OPTION_NON_VOLATILE,
                    KEY_SET_VALUE,
                    std::ptr::null(),
                    &mut cle,
                    std::ptr::null_mut(),
                ) != 0
                {
                    return Err("Impossible d'enregistrer l'extension auprès du navigateur.".into());
                }
                let code = RegSetValueExW(
                    cle,
                    std::ptr::null(),
                    0,
                    REG_SZ,
                    valeur.as_ptr().cast(),
                    (valeur.len() * 2) as u32,
                );
                RegCloseKey(cle);
                if code != 0 {
                    return Err("Impossible d'enregistrer l'extension auprès du navigateur.".into());
                }
            }
        }
        Ok(())
    }

    pub fn retirer() -> Result<(), String> {
        for base in NAVIGATEURS {
            let chemin = large(&format!(r"{base}\{NOM_HOTE}"));
            // SAFETY : chaîne terminée par zéro, valide pendant l'appel.
            let code = unsafe { RegDeleteKeyW(HKEY_CURRENT_USER, chemin.as_ptr()) };
            if code != 0 && code != ERROR_FILE_NOT_FOUND {
                return Err("Impossible de retirer l'extension du navigateur.".into());
            }
        }
        Ok(())
    }
}

/// Inscrit (ou retire) Virgule auprès de Chrome et d'Edge. L'inscription écrit le fichier
/// d'enregistrement dans le dossier local de Virgule, puis une clé par navigateur dans
/// `HKEY_CURRENT_USER` (aucun droit d'administrateur).
pub fn appliquer(app: &tauri::AppHandle, actif: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        use tauri::Manager;
        if !actif {
            return registre::retirer();
        }
        let dossier = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("extension");
        std::fs::create_dir_all(&dossier).map_err(|e| e.to_string())?;
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let fichier = dossier.join(format!("{NOM_HOTE}.json"));
        let contenu = serde_json::to_string_pretty(&manifeste(&exe.to_string_lossy()))
            .map_err(|e| e.to_string())?;
        std::fs::write(&fichier, contenu).map_err(|e| e.to_string())?;
        registre::inscrire(&fichier.to_string_lossy())
    }
    #[cfg(not(windows))]
    {
        let _ = (app, actif);
        Err("L'extension navigateur n'est disponible que sous Windows pour l'instant.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mode_pont_reconnu() {
        let args = |a: &[&str]| a.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert!(est_mode_pont(&args(&[
            "virgule.exe",
            "chrome-extension://abc/",
            "--parent-window=0"
        ])));
        assert!(!est_mode_pont(&args(&["virgule.exe", "--arriere-plan"])));
        assert!(!est_mode_pont(&args(&["virgule.exe"])));
    }

    #[test]
    fn message_aller_retour() {
        let mut tampon = Vec::new();
        let message = json!({ "type": "analyse", "texte": "Ils mange." });
        ecrire_message(&mut tampon, &message).unwrap();
        assert_eq!(&tampon[..4], &(tampon.len() as u32 - 4).to_le_bytes());
        let lu = lire_message(&mut tampon.as_slice()).unwrap();
        assert_eq!(lu, Some(message));
        assert_eq!(lire_message(&mut [].as_slice()).unwrap(), None);
    }

    #[test]
    fn message_trop_long_refuse() {
        let entete = ((TAILLE_MAX + 1) as u32).to_le_bytes();
        assert!(lire_message(&mut entete.as_slice()).is_err());
    }

    #[test]
    fn manifeste_limite_a_notre_extension() {
        let m = manifeste(r"C:\Virgule\virgule.exe");
        assert_eq!(m["name"], NOM_HOTE);
        assert_eq!(m["type"], "stdio");
        assert_eq!(
            m["allowed_origins"],
            json!([format!("chrome-extension://{ID_EXTENSION}/")])
        );
    }
}
