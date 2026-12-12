//! Module LanguageTool facultatif (« Analyse renforcée ») : interroge un serveur
//! LanguageTool qui tourne sur cette machine. Virgule refuse toute adresse qui ne soit
//! pas locale : l'analyse a lieu à chaque frappe, le texte ne doit pas partir en ligne.

use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use reqwest::Url;
use serde::Serialize;
use serde_json::Value;

use crate::reglages::ReglagesLanguageTool;

/// Serveur LanguageTool lancé par Virgule (jamais un serveur lancé par quelqu'un d'autre),
/// avec l'heure de son lancement : il met une dizaine de secondes à être prêt.
static SERVEUR: Mutex<Option<(Child, Instant)>> = Mutex::new(None);
/// Délai maximal de démarrage du serveur.
const DEMARRAGE_MAX: Duration = Duration::from_secs(60);

/// Vrai si l'adresse désigne cette machine (localhost, 127.x.x.x, ::1).
fn adresse_locale(url: &Url) -> bool {
    match url.host_str() {
        Some("localhost") | Some("[::1]") | Some("::1") => true,
        Some(h) => h.starts_with("127."),
        None => false,
    }
}

fn adresse_verifiee(adresse: &str) -> Result<Url, String> {
    let url = Url::parse(adresse.trim().trim_end_matches('/'))
        .map_err(|_| format!("Adresse invalide : {adresse}"))?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("L'adresse doit commencer par http:// ou https://.".into());
    }
    if !adresse_locale(&url) {
        return Err(
            "Pour ta confidentialité, Virgule n'utilise qu'un serveur LanguageTool installé sur cet ordinateur (adresse en 127.0.0.1 ou localhost)."
                .into(),
        );
    }
    Ok(url)
}

/// Corps de requête encodé comme un formulaire.
fn formulaire(paires: &[(&str, &str)]) -> String {
    let mut u = Url::parse("http://x/").expect("adresse fixe valide");
    {
        let mut q = u.query_pairs_mut();
        for (cle, valeur) in paires {
            q.append_pair(cle, valeur);
        }
    }
    u.query().unwrap_or_default().to_string()
}

/// Analyse un texte : renvoie la réponse brute de LanguageTool (`matches`, etc.).
#[tauri::command]
pub async fn lt_verifier(
    adresse: String,
    texte: String,
    desactivees: String,
) -> Result<Value, String> {
    let base = adresse_verifiee(&adresse)?;
    attendre_serveur(&base).await;
    let url = format!("{}/v2/check", base.as_str().trim_end_matches('/'));
    let mut paires = vec![("text", texte.as_str()), ("language", "fr")];
    if !desactivees.is_empty() {
        paires.push(("disabledRules", desactivees.as_str()));
    }
    let reponse = reqwest::Client::new()
        .post(&url)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(formulaire(&paires))
        .timeout(Duration::from_secs(20))
        .send()
        .await
        .map_err(|e| {
            if e.is_connect() {
                format!(
                    "LanguageTool ne répond pas à {}. Le serveur est-il lancé ?",
                    base.as_str()
                )
            } else if e.is_timeout() {
                "LanguageTool a mis trop de temps à répondre.".into()
            } else {
                format!("LanguageTool : {e}")
            }
        })?;
    if !reponse.status().is_success() {
        return Err(format!("LanguageTool a répondu « {} ».", reponse.status()));
    }
    reponse
        .json()
        .await
        .map_err(|e| format!("Réponse de LanguageTool illisible : {e}"))
}

/// Version du serveur : sert à tester la connexion depuis les réglages.
#[tauri::command]
pub async fn lt_tester(adresse: String) -> Result<String, String> {
    let v = lt_verifier(adresse, "Bonjour.".into(), String::new()).await?;
    Ok(v.pointer("/software/version")
        .and_then(Value::as_str)
        .unwrap_or("version inconnue")
        .to_string())
}

/// Ouvre la page officielle de téléchargement de LanguageTool dans le navigateur.
#[tauri::command]
pub fn ouvrir_page_languagetool() -> Result<(), String> {
    std::process::Command::new("explorer")
        .arg("https://dev.languagetool.org/http-server")
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Ouverture du navigateur impossible : {e}"))
}

// ── Démarrage automatique du serveur ──────────────────────────────────────────

fn port(url: &Url) -> u16 {
    url.port_or_known_default().unwrap_or(8081)
}

/// Vrai si un serveur écoute déjà sur ce port de la machine.
fn port_ouvert(port: u16) -> bool {
    let adresse = SocketAddr::from(([127, 0, 0, 1], port));
    TcpStream::connect_timeout(&adresse, Duration::from_millis(300)).is_ok()
}

/// Si Virgule vient de lancer le serveur, attend qu'il accepte les connexions.
async fn attendre_serveur(base: &Url) {
    let p = port(base);
    loop {
        let en_demarrage = {
            let mut serveur = SERVEUR.lock().unwrap();
            match serveur.as_mut() {
                Some((enfant, debut)) => {
                    enfant.try_wait().ok().flatten().is_none() && debut.elapsed() < DEMARRAGE_MAX
                }
                None => false,
            }
        };
        if !en_demarrage || port_ouvert(p) {
            return;
        }
        tokio::time::sleep(Duration::from_millis(400)).await;
    }
}

/// Cherche `java.exe` : JAVA_HOME, puis les dossiers d'installation courants, puis le PATH.
fn trouver_java() -> Option<PathBuf> {
    let mut candidats = Vec::new();
    if let Ok(home) = std::env::var("JAVA_HOME") {
        candidats.push(PathBuf::from(home).join("bin").join("java.exe"));
    }
    for racine in ["ProgramFiles", "ProgramW6432", "LOCALAPPDATA"] {
        let Ok(base) = std::env::var(racine) else {
            continue;
        };
        for editeur in [
            "Eclipse Adoptium",
            "Java",
            "Microsoft",
            "Zulu",
            "Amazon Corretto",
            "Programs\\Eclipse Adoptium",
        ] {
            let Ok(entrees) = std::fs::read_dir(Path::new(&base).join(editeur)) else {
                continue;
            };
            let mut dossiers: Vec<PathBuf> = entrees.flatten().map(|e| e.path()).collect();
            dossiers.sort(); // version la plus récente en dernier
            for d in dossiers.into_iter().rev() {
                candidats.push(d.join("bin").join("java.exe"));
            }
        }
    }
    if let Some(chemin) = std::env::var_os("PATH") {
        for d in std::env::split_paths(&chemin) {
            candidats.push(d.join("java.exe"));
        }
    }
    candidats.into_iter().find(|c| c.is_file())
}

/// `languagetool-server.jar` dans le dossier donné ou dans un de ses sous-dossiers directs
/// (l'archive officielle se décompresse en « LanguageTool-6.6 »).
fn trouver_jar(dossier: &str) -> Option<PathBuf> {
    let dossier = Path::new(dossier.trim());
    if dossier.as_os_str().is_empty() {
        return None;
    }
    let direct = dossier.join("languagetool-server.jar");
    if direct.is_file() {
        return Some(direct);
    }
    let mut sous: Vec<PathBuf> = std::fs::read_dir(dossier)
        .ok()?
        .flatten()
        .map(|e| e.path())
        .collect();
    sous.sort();
    sous.into_iter()
        .rev()
        .map(|d| d.join("languagetool-server.jar"))
        .find(|j| j.is_file())
}

#[derive(Serialize)]
pub struct Detection {
    pub java: Option<String>,
    pub serveur: Option<String>,
}

/// Ce que Virgule trouve pour lancer LanguageTool : Java, et le serveur dans le dossier.
#[tauri::command]
pub fn lt_detecter(dossier: String) -> Detection {
    let texte = |p: PathBuf| p.to_string_lossy().into_owned();
    Detection {
        java: trouver_java().map(texte),
        serveur: trouver_jar(&dossier).map(texte),
    }
}

/// Lance le serveur si les réglages le demandent et qu'aucun serveur n'écoute déjà.
pub fn demarrer(r: &ReglagesLanguageTool) -> Result<(), String> {
    if !(r.actif && r.demarrage_auto) {
        return Ok(());
    }
    let url = adresse_verifiee(&r.adresse)?;
    let p = port(&url);
    {
        let mut serveur = SERVEUR.lock().unwrap();
        if let Some((enfant, _)) = serveur.as_mut() {
            if enfant.try_wait().ok().flatten().is_none() {
                return Ok(()); // déjà lancé par Virgule
            }
            *serveur = None;
        }
    }
    if port_ouvert(p) {
        return Ok(()); // un serveur tourne déjà (lancé à la main, par exemple)
    }
    let java = trouver_java().ok_or("Java est introuvable : installe Java 17 ou plus récent.")?;
    let jar = trouver_jar(&r.dossier)
        .ok_or("languagetool-server.jar est introuvable dans le dossier indiqué.")?;
    let mut commande = Command::new(java);
    commande
        .arg("-cp")
        .arg(&jar)
        .args([
            "org.languagetool.server.HTTPServer",
            "--port",
            &p.to_string(),
        ])
        .current_dir(jar.parent().unwrap_or(Path::new(".")))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const SANS_FENETRE: u32 = 0x0800_0000; // CREATE_NO_WINDOW : pas de console visible
        commande.creation_flags(SANS_FENETRE);
    }
    let enfant = commande
        .spawn()
        .map_err(|e| format!("LanguageTool n'a pas pu démarrer : {e}"))?;
    *SERVEUR.lock().unwrap() = Some((enfant, Instant::now()));
    Ok(())
}

/// Arrête le serveur lancé par Virgule (à la fermeture, ou quand l'option est décochée).
pub fn arreter() {
    if let Some((mut enfant, _)) = SERVEUR.lock().unwrap().take() {
        let _ = enfant.kill();
        let _ = enfant.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn jar_trouve_dans_un_sous_dossier() {
        let racine = std::env::temp_dir().join(format!("virgule-lt-{}", std::process::id()));
        let sous = racine.join("LanguageTool-6.6");
        std::fs::create_dir_all(&sous).unwrap();
        assert!(trouver_jar(racine.to_str().unwrap()).is_none());
        std::fs::write(sous.join("languagetool-server.jar"), b"").unwrap();
        assert_eq!(
            trouver_jar(racine.to_str().unwrap()),
            Some(sous.join("languagetool-server.jar"))
        );
        assert!(trouver_jar("").is_none());
        std::fs::remove_dir_all(&racine).unwrap();
    }

    #[test]
    fn seules_les_adresses_locales_passent() {
        assert!(adresse_verifiee("http://127.0.0.1:8081").is_ok());
        assert!(adresse_verifiee("http://localhost:8081/").is_ok());
        assert!(adresse_verifiee("http://[::1]:8081").is_ok());
        assert!(adresse_verifiee("https://api.languagetool.org").is_err());
        assert!(adresse_verifiee("http://192.168.1.10:8081").is_err());
        assert!(adresse_verifiee("ftp://127.0.0.1").is_err());
    }

    #[test]
    fn formulaire_encode() {
        assert_eq!(
            formulaire(&[("text", "Ça va ?"), ("language", "fr")]),
            "text=%C3%87a+va+%3F&language=fr"
        );
    }
}
