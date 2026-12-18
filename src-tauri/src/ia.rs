//! Dialogue avec les modèles d'IA : Ollama (local) et services compatibles OpenAI
//! (LM Studio, serveur llama.cpp, services en ligne).
//!
//! Les requêtes partent du Rust plutôt que de la fenêtre : pas de blocage CORS, et la
//! clé d'API, lue dans le Gestionnaire d'identification de Windows, n'est jamais
//! transmise à l'interface. La réponse arrive morceau par morceau (flux), relayée à
//! l'interface par un canal Tauri ; une demande en cours peut être annulée.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tauri::State;
use tauri::ipc::Channel;
use tokio::sync::Notify;

/// Nom sous lequel les clés sont rangées dans le coffre de Windows.
const SERVICE_COFFRE: &str = "Virgule";

#[derive(Clone, Copy, Debug, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Fournisseur {
    Ollama,
    Openai,
}

impl Fournisseur {
    fn compte_coffre(self) -> &'static str {
        match self {
            Fournisseur::Ollama => "ollama",
            Fournisseur::Openai => "openai",
        }
    }
}

/// Une demande envoyée par l'interface.
#[derive(Debug, Deserialize)]
pub struct Demande {
    /// Identifiant choisi par l'interface, pour pouvoir annuler.
    id: u32,
    fournisseur: Fournisseur,
    /// Adresse du service, sans « / » final (exemple : http://127.0.0.1:11434).
    adresse: String,
    modele: String,
    /// Consigne (rôle « système »).
    consigne: String,
    /// Texte à traiter (rôle « utilisateur »).
    texte: String,
    temperature: f32,
    /// Longueur maximale de la réponse, en jetons : évite qu'un modèle parte en boucle.
    limite_jetons: u32,
}

/// Morceau de réponse relayé à l'interface.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Morceau {
    Texte { texte: String },
    Fin,
    Erreur { message: String },
}

/// Demandes en cours, annulables par leur identifiant.
#[derive(Default)]
pub struct EnCours(Mutex<HashMap<u32, Arc<Notify>>>);

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(5))
        .build()
        .map_err(|e| e.to_string())
}

fn cle(fournisseur: Fournisseur) -> Option<String> {
    keyring::Entry::new(SERVICE_COFFRE, fournisseur.compte_coffre())
        .ok()?
        .get_password()
        .ok()
}

fn adresse_propre(adresse: &str) -> String {
    adresse.trim().trim_end_matches('/').to_string()
}

/// Traduit une erreur réseau en message compréhensible.
fn message_erreur(e: &reqwest::Error, adresse: &str, fournisseur: Fournisseur) -> String {
    if e.is_connect() {
        match fournisseur {
            Fournisseur::Ollama => {
                format!(
                    "Ollama ne répond pas à {adresse}. Vérifie qu'il est lancé (icône près de l'horloge)."
                )
            }
            Fournisseur::Openai => format!("Le service ne répond pas à {adresse}."),
        }
    } else if e.is_timeout() {
        "Le service met trop de temps à répondre.".into()
    } else {
        format!("Erreur de connexion : {e}")
    }
}

/// Traduit une réponse HTTP en erreur, si elle en est une.
async fn verifier_statut(
    reponse: reqwest::Response,
    modele: &str,
) -> Result<reqwest::Response, String> {
    let statut = reponse.status();
    if statut.is_success() {
        return Ok(reponse);
    }
    let corps = reponse.text().await.unwrap_or_default();
    let detail = serde_json::from_str::<Value>(&corps)
        .ok()
        .and_then(|v| {
            v.pointer("/error/message")
                .or_else(|| v.get("error"))
                .and_then(Value::as_str)
                .map(String::from)
        })
        .unwrap_or_else(|| corps.chars().take(200).collect());
    Err(match statut.as_u16() {
        401 | 403 => "Clé d'API refusée : vérifie-la dans les réglages.".into(),
        404 => format!("Modèle « {modele} » introuvable ({detail})."),
        429 => "Trop de demandes : le service limite l'accès, réessaie dans un instant.".into(),
        _ => format!("Le service a répondu {statut} : {detail}"),
    })
}

/// Extrait le texte d'une ligne du flux, selon le fournisseur. `None` : rien à relayer.
/// `Some(Err(()))` : fin du flux.
fn texte_de_ligne(fournisseur: Fournisseur, ligne: &str) -> Option<Result<String, ()>> {
    let ligne = ligne.trim();
    if ligne.is_empty() {
        return None;
    }
    match fournisseur {
        // Ollama : une ligne JSON par morceau, `done: true` à la fin.
        Fournisseur::Ollama => {
            let v: Value = serde_json::from_str(ligne).ok()?;
            if v.get("done").and_then(Value::as_bool) == Some(true) {
                return Some(Err(()));
            }
            v.pointer("/message/content")
                .and_then(Value::as_str)
                .map(|t| Ok(t.to_string()))
        }
        // OpenAI : événements « data: {…} », puis « data: [DONE] ».
        Fournisseur::Openai => {
            let donnees = ligne.strip_prefix("data:")?.trim();
            if donnees == "[DONE]" {
                return Some(Err(()));
            }
            let v: Value = serde_json::from_str(donnees).ok()?;
            v.pointer("/choices/0/delta/content")
                .and_then(Value::as_str)
                .map(|t| Ok(t.to_string()))
        }
    }
}

async fn executer(
    demande: &Demande,
    canal: &Channel<Morceau>,
    arret: Arc<Notify>,
) -> Result<(), String> {
    let adresse = adresse_propre(&demande.adresse);
    let messages = json!([
        { "role": "system", "content": demande.consigne },
        { "role": "user", "content": demande.texte },
    ]);
    let client = client()?;
    let requete = match demande.fournisseur {
        Fournisseur::Ollama => client.post(format!("{adresse}/api/chat")).json(&json!({
            "model": demande.modele,
            "messages": messages,
            "stream": true,
            // Réponse directe pour les modèles qui « réfléchissent » (qwen3.5…).
            "think": false,
            "keep_alive": "10m",
            "options": { "temperature": demande.temperature, "num_predict": demande.limite_jetons },
        })),
        Fournisseur::Openai => {
            let mut r = client
                .post(format!("{adresse}/chat/completions"))
                .json(&json!({
                    "model": demande.modele,
                    "messages": messages,
                    "stream": true,
                    "temperature": demande.temperature,
                "max_tokens": demande.limite_jetons,
                }));
            if let Some(cle) = cle(Fournisseur::Openai) {
                r = r.bearer_auth(cle);
            }
            r
        }
    };

    let reponse = tokio::select! {
        r = requete.send() => r.map_err(|e| message_erreur(&e, &adresse, demande.fournisseur))?,
        _ = arret.notified() => return Ok(()),
    };
    let mut flux = verifier_statut(reponse, &demande.modele)
        .await?
        .bytes_stream();
    let mut tampon: Vec<u8> = Vec::new();
    loop {
        let paquet = tokio::select! {
            p = flux.next() => p,
            _ = arret.notified() => return Ok(()),
        };
        let Some(paquet) = paquet else { break };
        tampon.extend_from_slice(
            &paquet.map_err(|e| message_erreur(&e, &adresse, demande.fournisseur))?,
        );
        // Les lignes peuvent arriver coupées : on ne traite que les lignes complètes.
        while let Some(fin) = tampon.iter().position(|&o| o == b'\n') {
            let ligne: Vec<u8> = tampon.drain(..=fin).collect();
            match texte_de_ligne(demande.fournisseur, &String::from_utf8_lossy(&ligne)) {
                Some(Ok(texte)) if !texte.is_empty() => {
                    let _ = canal.send(Morceau::Texte { texte });
                }
                Some(Err(())) => return Ok(()),
                _ => {}
            }
        }
    }
    if let Some(Ok(texte)) = texte_de_ligne(demande.fournisseur, &String::from_utf8_lossy(&tampon))
    {
        let _ = canal.send(Morceau::Texte { texte });
    }
    Ok(())
}

/// Avancement d'un téléchargement de modèle, relayé à l'interface.
#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum Avancement {
    Etape {
        statut: String,
        fait: u64,
        total: u64,
    },
    Fin,
    Erreur {
        message: String,
    },
}

async fn telecharger(
    adresse: &str,
    modele: &str,
    canal: &Channel<Avancement>,
    arret: Arc<Notify>,
) -> Result<(), String> {
    let adresse = adresse_propre(adresse);
    let requete = client()?
        .post(format!("{adresse}/api/pull"))
        .json(&json!({ "model": modele, "stream": true }));
    let reponse = tokio::select! {
        r = requete.send() => r.map_err(|e| message_erreur(&e, &adresse, Fournisseur::Ollama))?,
        _ = arret.notified() => return Ok(()),
    };
    let mut flux = verifier_statut(reponse, modele).await?.bytes_stream();
    let mut tampon: Vec<u8> = Vec::new();
    loop {
        let paquet = tokio::select! {
            p = flux.next() => p,
            _ = arret.notified() => return Ok(()),
        };
        let Some(paquet) = paquet else { return Ok(()) };
        tampon.extend_from_slice(
            &paquet.map_err(|e| message_erreur(&e, &adresse, Fournisseur::Ollama))?,
        );
        while let Some(fin) = tampon.iter().position(|&o| o == b'\n') {
            let ligne: Vec<u8> = tampon.drain(..=fin).collect();
            let Ok(v) = serde_json::from_slice::<Value>(&ligne) else {
                continue;
            };
            if let Some(erreur) = v.get("error").and_then(Value::as_str) {
                return Err(format!("Téléchargement impossible : {erreur}"));
            }
            let statut = v
                .get("status")
                .and_then(Value::as_str)
                .unwrap_or_default()
                .to_string();
            let fait = v.get("completed").and_then(Value::as_u64).unwrap_or(0);
            let total = v.get("total").and_then(Value::as_u64).unwrap_or(0);
            let _ = canal.send(Avancement::Etape {
                statut,
                fait,
                total,
            });
        }
    }
}

// ── Commandes ──────────────────────────────────────────────────────────────────

/// Envoie une demande ; la réponse arrive par le canal, terminée par `Fin` ou `Erreur`.
#[tauri::command]
pub async fn ia_envoyer(
    demande: Demande,
    canal: Channel<Morceau>,
    en_cours: State<'_, EnCours>,
) -> Result<(), String> {
    let arret = Arc::new(Notify::new());
    en_cours.0.lock().unwrap().insert(demande.id, arret.clone());
    let resultat = executer(&demande, &canal, arret).await;
    en_cours.0.lock().unwrap().remove(&demande.id);
    let _ = canal.send(match resultat {
        Ok(()) => Morceau::Fin,
        Err(message) => Morceau::Erreur { message },
    });
    Ok(())
}

#[tauri::command]
pub fn ia_annuler(id: u32, en_cours: State<EnCours>) {
    if let Some(arret) = en_cours.0.lock().unwrap().remove(&id) {
        // notify_one garde le signal même si personne n'attend encore.
        arret.notify_one();
    }
}

/// Liste les modèles disponibles auprès du fournisseur (vérifie aussi la connexion).
#[tauri::command]
pub async fn ia_modeles(fournisseur: Fournisseur, adresse: String) -> Result<Vec<String>, String> {
    let adresse = adresse_propre(&adresse);
    let client = client()?;
    let requete = match fournisseur {
        Fournisseur::Ollama => client.get(format!("{adresse}/api/tags")),
        Fournisseur::Openai => {
            let r = client.get(format!("{adresse}/models"));
            match cle(Fournisseur::Openai) {
                Some(cle) => r.bearer_auth(cle),
                None => r,
            }
        }
    };
    let reponse = requete
        .timeout(Duration::from_secs(10))
        .send()
        .await
        .map_err(|e| message_erreur(&e, &adresse, fournisseur))?;
    let v: Value = verifier_statut(reponse, "")
        .await?
        .json()
        .await
        .map_err(|e| format!("Réponse illisible : {e}"))?;
    let (liste, champ) = match fournisseur {
        Fournisseur::Ollama => (v.get("models"), "name"),
        Fournisseur::Openai => (v.get("data"), "id"),
    };
    let mut noms: Vec<String> = liste
        .and_then(Value::as_array)
        .map(|l| {
            l.iter()
                .filter_map(|m| m.get(champ)?.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default();
    noms.sort();
    Ok(noms)
}

/// Range une clé d'API dans le coffre de Windows (une clé vide la supprime).
#[tauri::command]
pub fn ia_enregistrer_cle(fournisseur: Fournisseur, cle: String) -> Result<(), String> {
    let entree = keyring::Entry::new(SERVICE_COFFRE, fournisseur.compte_coffre())
        .map_err(|e| e.to_string())?;
    let cle = cle.trim();
    if cle.is_empty() {
        match entree.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("Suppression de la clé impossible : {e}")),
        }
    } else {
        entree
            .set_password(cle)
            .map_err(|e| format!("Enregistrement de la clé impossible : {e}"))
    }
}

/// Indique seulement si une clé existe : la clé elle-même ne quitte jamais le Rust.
#[tauri::command]
pub fn ia_cle_presente(fournisseur: Fournisseur) -> bool {
    cle(fournisseur).is_some()
}

/// Télécharge un modèle dans Ollama ; l'avancement arrive par le canal, terminé par
/// `Fin` ou `Erreur`. Annulable avec `ia_annuler` et le même identifiant.
#[tauri::command]
pub async fn ia_telecharger(
    id: u32,
    adresse: String,
    modele: String,
    canal: Channel<Avancement>,
    en_cours: State<'_, EnCours>,
) -> Result<(), String> {
    let arret = Arc::new(Notify::new());
    en_cours.0.lock().unwrap().insert(id, arret.clone());
    let resultat = telecharger(&adresse, &modele, &canal, arret).await;
    en_cours.0.lock().unwrap().remove(&id);
    let _ = canal.send(match resultat {
        Ok(()) => Avancement::Fin,
        Err(message) => Avancement::Erreur { message },
    });
    Ok(())
}

/// Vrai si le modèle est déjà chargé en mémoire par Ollama (réponse rapide), faux s'il
/// faudra d'abord le charger (plusieurs secondes) ou si Ollama ne répond pas.
#[tauri::command]
pub async fn ia_modele_charge(adresse: String, modele: String) -> bool {
    let adresse = adresse_propre(&adresse);
    let Ok(client) = client() else { return false };
    let Ok(reponse) = client
        .get(format!("{adresse}/api/ps"))
        .timeout(Duration::from_secs(3))
        .send()
        .await
    else {
        return false;
    };
    let Ok(v) = reponse.json::<Value>().await else {
        return false;
    };
    let nom_court = |m: &str| m.strip_suffix(":latest").unwrap_or(m).to_string();
    v.get("models")
        .and_then(Value::as_array)
        .map(|l| {
            l.iter().any(|m| {
                m.get("name").and_then(Value::as_str).map(nom_court) == Some(nom_court(&modele))
            })
        })
        .unwrap_or(false)
}

/// Ouvre une page dans le navigateur ; seules les pages officielles d'Ollama sont permises.
#[tauri::command]
pub fn ouvrir_page_ollama(page: String) -> Result<(), String> {
    let url = match page.as_str() {
        "telechargement" => "https://ollama.com/download/windows",
        "modeles" => "https://ollama.com/library",
        _ => return Err("Page inconnue.".into()),
    };
    std::process::Command::new("explorer")
        .arg(url)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Ouverture du navigateur impossible : {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lignes_ollama() {
        let l = r#"{"message":{"role":"assistant","content":"Bon"},"done":false}"#;
        assert_eq!(
            texte_de_ligne(Fournisseur::Ollama, l),
            Some(Ok("Bon".into()))
        );
        assert_eq!(
            texte_de_ligne(Fournisseur::Ollama, r#"{"done":true}"#),
            Some(Err(()))
        );
        assert_eq!(texte_de_ligne(Fournisseur::Ollama, ""), None);
    }

    #[test]
    fn lignes_openai() {
        let l = r#"data: {"choices":[{"delta":{"content":"jour"}}]}"#;
        assert_eq!(
            texte_de_ligne(Fournisseur::Openai, l),
            Some(Ok("jour".into()))
        );
        assert_eq!(
            texte_de_ligne(Fournisseur::Openai, "data: [DONE]"),
            Some(Err(()))
        );
        assert_eq!(texte_de_ligne(Fournisseur::Openai, ": commentaire"), None);
    }

    #[test]
    fn adresses() {
        assert_eq!(
            adresse_propre(" http://127.0.0.1:11434/ "),
            "http://127.0.0.1:11434"
        );
    }
}
