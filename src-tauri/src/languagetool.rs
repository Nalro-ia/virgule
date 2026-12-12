//! Module LanguageTool facultatif (« Analyse renforcée ») : interroge un serveur
//! LanguageTool qui tourne sur cette machine. Virgule refuse toute adresse qui ne soit
//! pas locale : l'analyse a lieu à chaque frappe, le texte ne doit pas partir en ligne.

use std::time::Duration;

use reqwest::Url;
use serde_json::Value;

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

#[cfg(test)]
mod tests {
    use super::*;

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
