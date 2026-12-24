//! Dictionnaire hors ligne : définitions du Wiktionnaire et fréquences de Lexique (CC BY-SA 4.0).
//!
//! Le fichier, fabriqué par outils/dictionnaire.py, n'est pas dans l'installeur (il en
//! quadruplerait la taille) : il est téléchargé à la demande depuis les publications du
//! projet, à une version figée, et vérifié par son empreinte SHA-256. C'est une archive ZIP
//! de petits blocs triés : chercher un mot ne décompresse que le sien, et la mémoire ne
//! garde que l'index (quelques dizaines de Ko).

use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Deserialize;
use serde_json::Value;
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use zip::ZipArchive;

use crate::modele::{Fichier, InfosModele, Progression, telecharger_fichier};

const FICHIER: Fichier = Fichier {
    url: "https://github.com/Nalro-IA/virgule/releases/download/dictionnaire-1/dictionnaire.zip",
    nom: "dictionnaire.zip",
    taille: 31_599_944,
    sha256: "9f25baadca31d539485abbf1124011a730a1bd33a505e4aa89790d8ddb1712b3",
    extraire: None,
};

/// Version du format que ce code sait lire (champ `version` de index.json).
const VERSION: u32 = 1;

#[derive(Deserialize)]
struct Index {
    version: u32,
    /// Première clé de chaque bloc, dans l'ordre.
    blocs: Vec<String>,
}

struct Dictionnaire {
    archive: ZipArchive<File>,
    blocs: Vec<String>,
}

/// Dictionnaire ouvert, ou rien tant qu'il n'a pas servi.
#[derive(Default)]
pub struct EtatDictionnaire(Mutex<Option<Dictionnaire>>);

impl Dictionnaire {
    fn ouvrir(chemin: &Path) -> Result<Self, String> {
        let erreur = |e: String| format!("Dictionnaire illisible : {e}");
        let fichier = File::open(chemin).map_err(|e| erreur(e.to_string()))?;
        let mut archive = ZipArchive::new(fichier).map_err(|e| erreur(e.to_string()))?;
        let index: Index = lire_membre(&mut archive, "index.json").map_err(erreur)?;
        if index.version != VERSION {
            return Err(erreur(format!("version {} inconnue", index.version)));
        }
        Ok(Self {
            archive,
            blocs: index.blocs,
        })
    }

    /// Articles d'une clé (mot en minuscules, sans accent) ; vide si le mot est absent.
    fn chercher(&mut self, cle: &str) -> Result<Vec<Value>, String> {
        // Le bloc est le dernier dont la première clé ne dépasse pas la clé cherchée.
        let rang = self
            .blocs
            .partition_point(|premiere| premiere.as_str() <= cle);
        if rang == 0 {
            return Ok(Vec::new());
        }
        let mut bloc: HashMap<String, Vec<Value>> =
            lire_membre(&mut self.archive, &format!("{:04}.json", rang - 1))?;
        Ok(bloc.remove(cle).unwrap_or_default())
    }
}

fn lire_membre<T: serde::de::DeserializeOwned>(
    archive: &mut ZipArchive<File>,
    nom: &str,
) -> Result<T, String> {
    let mut texte = String::new();
    archive
        .by_name(nom)
        .map_err(|e| e.to_string())?
        .read_to_string(&mut texte)
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&texte).map_err(|e| e.to_string())
}

fn dossier(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("dictionnaire"))
        .map_err(|e| format!("Dossier du dictionnaire introuvable : {e}"))
}

fn installe_dans(d: &Path) -> bool {
    fs::metadata(d.join(FICHIER.nom)).is_ok_and(|m| m.len() == FICHIER.taille)
}

/// Le dictionnaire est-il téléchargé ?
#[tauri::command]
pub fn dictionnaire_etat(app: AppHandle) -> Result<InfosModele, String> {
    Ok(InfosModele {
        installe: installe_dans(&dossier(&app)?),
        taille_octets: FICHIER.taille,
        ancien: false,
    })
}

/// Télécharge le dictionnaire ; l'avancement arrive par le canal, terminé par `Fin` ou `Erreur`.
#[tauri::command]
pub async fn dictionnaire_telecharger(
    app: AppHandle,
    canal: Channel<Progression>,
) -> Result<(), String> {
    let resultat = async {
        let d = dossier(&app)?;
        fs::create_dir_all(&d).map_err(|e| format!("Création du dossier impossible : {e}"))?;
        // Ferme l'ancien fichier : Windows refuse de remplacer un fichier ouvert.
        *app.state::<EtatDictionnaire>().0.lock().unwrap() = None;
        let client = reqwest::Client::builder()
            .user_agent("Virgule")
            .build()
            .map_err(|e| e.to_string())?;
        telecharger_fichier(&client, &FICHIER, &d, 0, FICHIER.taille, &canal).await
    }
    .await;
    let _ = canal.send(match resultat {
        Ok(()) => Progression::Fin,
        Err(message) => Progression::Erreur { message },
    });
    Ok(())
}

/// Supprime le dictionnaire du disque.
#[tauri::command]
pub fn dictionnaire_supprimer(
    app: AppHandle,
    etat: State<'_, EtatDictionnaire>,
) -> Result<(), String> {
    *etat.0.lock().unwrap() = None;
    let d = dossier(&app)?;
    if d.exists() {
        fs::remove_dir_all(&d).map_err(|e| format!("Suppression impossible : {e}"))?;
    }
    Ok(())
}

/// Articles de chaque clé demandée, dans le même ordre.
#[tauri::command]
pub async fn dictionnaire_chercher(
    app: AppHandle,
    cles: Vec<String>,
) -> Result<Vec<Vec<Value>>, String> {
    let d = dossier(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let etat = app.state::<EtatDictionnaire>();
        let mut garde = etat.0.lock().unwrap();
        if garde.is_none() {
            if !installe_dans(&d) {
                return Err("Le dictionnaire n'est pas téléchargé.".into());
            }
            *garde = Some(Dictionnaire::ouvrir(&d.join(FICHIER.nom))?);
        }
        let dictionnaire = garde.as_mut().unwrap();
        cles.iter().map(|c| dictionnaire.chercher(c)).collect()
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    #[test]
    fn cherche_dans_le_bon_bloc() {
        let chemin = std::env::temp_dir().join(format!("virgule-dico-{}.zip", std::process::id()));
        let mut z = zip::ZipWriter::new(File::create(&chemin).unwrap());
        for (nom, contenu) in [
            (
                "index.json",
                r#"{"version":1,"blocs":["abeille","maison"]}"#,
            ),
            (
                "0000.json",
                r#"{"abeille":[{"m":"abeille"}],"ecole":[{"m":"école"}]}"#,
            ),
            ("0001.json", r#"{"maison":[{"m":"maison"},{"m":"Maison"}]}"#),
        ] {
            z.start_file(nom, zip::write::SimpleFileOptions::default())
                .unwrap();
            z.write_all(contenu.as_bytes()).unwrap();
        }
        z.finish().unwrap();
        let mut d = Dictionnaire::ouvrir(&chemin).unwrap();
        assert_eq!(d.chercher("ecole").unwrap()[0]["m"], "école");
        assert_eq!(d.chercher("abeille").unwrap().len(), 1);
        assert_eq!(d.chercher("maison").unwrap().len(), 2);
        // Avant le premier bloc, entre deux clés, après la dernière.
        for absent in ["aa", "lune", "zebre", ""] {
            assert!(d.chercher(absent).unwrap().is_empty(), "{absent}");
        }
        drop(d);
        fs::remove_file(&chemin).unwrap();
    }

    /// Avec le vrai fichier : `DICO_ESSAI=<dictionnaire.zip> cargo test -- --ignored dictionnaire_vrai`.
    #[test]
    #[ignore]
    fn dictionnaire_vrai() {
        let chemin = PathBuf::from(std::env::var("DICO_ESSAI").expect("DICO_ESSAI"));
        assert_eq!(fs::metadata(&chemin).unwrap().len(), FICHIER.taille);
        let mut d = Dictionnaire::ouvrir(&chemin).unwrap();
        // La première clé de chaque bloc se retrouve : l'ordre de Python est celui de Rust.
        for cle in d.blocs.clone() {
            assert!(!d.chercher(&cle).unwrap().is_empty(), "{cle}");
        }
        for mot in [
            "maison",
            "ecole",
            "oeil",
            "aujourd'hui",
            "parce que",
            "zythum",
        ] {
            assert!(!d.chercher(mot).unwrap().is_empty(), "{mot}");
        }
    }

    #[test]
    fn fichier_attendu() {
        assert!(FICHIER.sha256.len() == 64 && FICHIER.taille > 0);
        assert!(!installe_dans(Path::new("dossier-qui-n-existe-pas")));
    }
}
