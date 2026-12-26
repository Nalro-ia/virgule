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

/// Ouvre la page officielle des n-grammes de LanguageTool dans le navigateur.
#[tauri::command]
pub fn ouvrir_page_ngrammes() -> Result<(), String> {
    std::process::Command::new("explorer")
        .arg("https://languagetool.org/download/ngram-data/")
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

// ── Mémoire statistique (n-grammes) ───────────────────────────────────────────

/// Vrai si le dossier est un index de n-grammes LanguageTool (sous-dossier `3grams`).
fn est_index_ngrammes(d: &Path) -> bool {
    d.join("3grams").is_dir()
}

/// Dossier des n-grammes français : celui indiqué, ou trouvé à côté de LanguageTool
/// (`ngrams-fr/fr`, le dossier tel que l'archive officielle le donne).
fn trouver_ngrammes(dossier_lt: &str, dossier_ng: &str) -> Option<PathBuf> {
    let mut candidats = Vec::new();
    for base in [dossier_ng.trim(), dossier_lt.trim()] {
        if base.is_empty() {
            continue;
        }
        let base = Path::new(base);
        candidats.push(base.to_path_buf());
        candidats.push(base.join("fr"));
        if let Ok(entrees) = std::fs::read_dir(base) {
            let mut sous: Vec<PathBuf> = entrees.flatten().map(|e| e.path()).collect();
            sous.sort();
            for d in sous {
                let nom = d
                    .file_name()
                    .map(|n| n.to_string_lossy().to_lowercase())
                    .unwrap_or_default();
                if nom.starts_with("ngram") {
                    candidats.push(d.join("fr"));
                    candidats.push(d);
                }
            }
        }
    }
    candidats.into_iter().find(|d| est_index_ngrammes(d))
}

/// Dossier des n-grammes trouvé, pour l'afficher dans les réglages.
#[tauri::command]
pub fn ngrammes_detecter(dossier_lt: String, dossier_ng: String) -> Option<String> {
    trouver_ngrammes(&dossier_lt, &dossier_ng).map(|p| p.to_string_lossy().into_owned())
}

/// Garde les suites que l'outil de LanguageTool sait compter : 1 à 3 mots, une ligne.
fn suite_valide(s: &str) -> bool {
    let n = s.split(' ').count();
    !s.is_empty() && n <= 3 && !s.contains(['\n', '\r', '\t']) && !s.contains("  ")
}

/// Lit la sortie de NGramStats : une ligne « compte suite » par suite demandée.
fn lire_comptes(sortie: &str) -> std::collections::HashMap<String, u64> {
    sortie
        .lines()
        .filter_map(|l| {
            let (n, suite) = l.split_once(' ')?;
            Some((suite.to_string(), n.parse().ok()?))
        })
        .collect()
}

/// Compte des suites de mots dans les n-grammes, avec l'outil NGramStats de LanguageTool
/// (un seul lancement de Java pour toutes les suites). Rien ne sort de la machine.
#[tauri::command]
pub async fn ngrammes_compter(
    dossier_lt: String,
    dossier_ng: String,
    suites: Vec<String>,
) -> Result<std::collections::HashMap<String, u64>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let java =
            trouver_java().ok_or("Java est introuvable : installe Java 17 ou plus récent.")?;
        let jar = trouver_jar(&dossier_lt)
            .ok_or("LanguageTool est introuvable dans le dossier indiqué.")?;
        let racine = jar.parent().unwrap_or(Path::new(".")).to_path_buf();
        let index = trouver_ngrammes(&dossier_lt, &dossier_ng)
            .ok_or("Les n-grammes français sont introuvables (dossier ngrams-fr).")?;
        let suites: Vec<&str> = suites
            .iter()
            .map(String::as_str)
            .filter(|s| suite_valide(s))
            .collect();
        if suites.is_empty() {
            return Ok(Default::default());
        }
        static NUMERO: std::sync::atomic::AtomicU32 = std::sync::atomic::AtomicU32::new(0);
        let fichier = std::env::temp_dir().join(format!(
            "virgule-ngrammes-{}-{}.txt",
            std::process::id(),
            NUMERO.fetch_add(1, std::sync::atomic::Ordering::Relaxed)
        ));
        std::fs::write(&fichier, suites.join("\n"))
            .map_err(|e| format!("Fichier temporaire : {e}"))?;
        let classes = format!(
            "{};{}",
            racine.join("languagetool.jar").display(),
            racine.join("libs").join("*").display()
        );
        let mut commande = Command::new(java);
        commande
            .args([
                "-Dstdout.encoding=UTF-8",
                "-cp",
                &classes,
                "org.languagetool.dev.NGramStats",
            ])
            .arg(&index)
            .arg(&fichier)
            .stdin(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            commande.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        }
        let sortie = commande.output();
        let _ = std::fs::remove_file(&fichier);
        let sortie = sortie.map_err(|e| format!("Mémoire statistique : {e}"))?;
        if !sortie.status.success() {
            let erreur = String::from_utf8_lossy(&sortie.stderr);
            return Err(format!(
                "Mémoire statistique : {}",
                erreur
                    .lines()
                    .next()
                    .unwrap_or("échec de l'outil NGramStats")
            ));
        }
        Ok(lire_comptes(&String::from_utf8_lossy(&sortie.stdout)))
    })
    .await
    .map_err(|e| format!("Mémoire statistique : {e}"))?
}

#[cfg(test)]
mod tests {

    #[test]
    fn ngrammes_suites_et_comptes() {
        assert!(suite_valide("il a été"));
        assert!(!suite_valide("il a été là"));
        assert!(!suite_valide(""));
        let c = lire_comptes("1630779 il a été\n559 il à été\n0 l' age\n");
        assert_eq!(c.get("il a été"), Some(&1630779));
        assert_eq!(c.get("l' age"), Some(&0));
    }

    /// Avec les vraies données (dossier LT_ESSAI, par exemple E:\\IA\\Virgule\\ressources\\LanguageTool) :
    /// `LT_ESSAI=... cargo test -- --ignored ngrammes_vraies_donnees`.
    #[test]
    #[ignore]
    fn ngrammes_vraies_donnees() {
        let dossier = std::env::var("LT_ESSAI").expect("LT_ESSAI");
        let c = tauri::async_runtime::block_on(ngrammes_compter(
            dossier,
            String::new(),
            vec!["il a été".into(), "il à été".into(), "l' âge de".into()],
        ))
        .unwrap();
        assert!(c["il a été"] > 1_000_000, "{c:?}");
        assert!(c["il à été"] < 10_000, "{c:?}");
        assert!(c["l' âge de"] > 100_000, "{c:?}");
    }

    #[test]
    fn ngrammes_trouves_a_cote_de_languagetool() {
        let racine = std::env::temp_dir().join(format!("virgule-ng-{}", std::process::id()));
        let index = racine.join("ngrams-fr").join("fr");
        std::fs::create_dir_all(index.join("3grams")).unwrap();
        let lt = racine.to_string_lossy().into_owned();
        assert_eq!(trouver_ngrammes(&lt, ""), Some(index.clone()));
        assert_eq!(
            trouver_ngrammes("", &index.to_string_lossy()),
            Some(index.clone())
        );
        assert_eq!(trouver_ngrammes("", ""), None);
        let _ = std::fs::remove_dir_all(&racine);
    }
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
