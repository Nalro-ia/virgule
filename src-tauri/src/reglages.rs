//! Réglages et dictionnaire personnel, enregistrés dans le dossier de configuration de
//! l'utilisateur (sous Windows : `%APPDATA%\<identifiant de l'application>`).
//!
//! - `reglages.json` : les réglages ; un champ absent ou illisible reprend sa valeur par
//!   défaut, pour qu'une ancienne version du fichier reste toujours lisible.
//! - `dictionnaire.txt` : un mot par ligne, modifiable à la main.

use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const FICHIER_REGLAGES: &str = "reglages.json";
const FICHIER_DICTIONNAIRE: &str = "dictionnaire.txt";

/// Raccourci global proposé au premier lancement.
pub const RACCOURCI_PAR_DEFAUT: &str = "Ctrl+Alt+R";

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Reglages {
    /// « systeme », « clair » ou « sombre ».
    pub theme: String,
    /// Raccourci global, au format « Ctrl+Alt+R ».
    pub raccourci: String,
    /// Identifiants des règles Grammalecte que l'utilisateur ne veut plus voir.
    pub regles_ignorees: Vec<String>,
    /// Signale aussi l'apostrophe droite et les espaces insécables manquantes.
    pub typographie_stricte: bool,
    /// Accepte les tournures parlées (« j'ai pas ») et les abréviations des messages.
    pub langage_familier: bool,
    /// Minutes d'inactivité, fenêtre fermée, avant de libérer la mémoire du moteur
    /// (0 = jamais).
    pub liberation_memoire_minutes: u32,
    /// Réglages de l'IA.
    pub ia: ReglagesIa,
    /// Vrai une fois l'assistant de premier lancement terminé (ou passé).
    pub assistant_vu: bool,
    /// Règles de style de Virgule.
    pub style: ReglagesStyle,
    /// Module LanguageTool facultatif.
    pub languagetool: ReglagesLanguageTool,
    /// Couleur d'accent : « indigo », « bleu », « vert », « rose » ou « orange ».
    pub accent: String,
    /// Taille du texte à corriger, en pixels.
    pub taille_texte: u32,
    /// Lance Virgule (fenêtre cachée) à l'ouverture de session Windows.
    pub demarrage_auto: bool,
    /// Vérifie au démarrage si une nouvelle version existe (désactivable : aucune télémétrie).
    pub verifier_mises_a_jour: bool,
    /// Accepte les demandes de l'extension navigateur (Chrome, Edge), par la messagerie
    /// native : aucun port réseau ouvert.
    pub extension_navigateur: bool,
    /// Homophones tranchés par le modèle de langue local (CamemBERT, téléchargé à part).
    pub modele_homophones: bool,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ReglagesLanguageTool {
    pub actif: bool,
    /// Adresse du serveur local.
    pub adresse: String,
    /// Virgule lance lui-même le serveur (et l'arrête en quittant).
    pub demarrage_auto: bool,
    /// Dossier qui contient `languagetool-server.jar` (ou son dossier parent).
    pub dossier: String,
    /// Mémoire statistique : n-grammes français interrogés avec l'outil de LanguageTool.
    pub ngrammes: bool,
    /// Dossier des n-grammes ; vide : cherché à côté de LanguageTool (`ngrams-fr`).
    pub dossier_ngrammes: String,
}

impl Default for ReglagesLanguageTool {
    fn default() -> Self {
        Self {
            actif: false,
            adresse: "http://127.0.0.1:8081".into(),
            demarrage_auto: false,
            dossier: String::new(),
            ngrammes: false,
            dossier_ngrammes: String::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ReglagesStyle {
    /// Signale les mots pleins répétés à peu de distance.
    pub repetitions: bool,
    /// Nombre de mots au-delà duquel une phrase est signalée (0 = désactivé).
    pub phrase_longue: u32,
}

impl Default for ReglagesStyle {
    fn default() -> Self {
        Self {
            repetitions: true,
            phrase_longue: 0,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct ReglagesIa {
    /// « ollama » ou « openai » (tout service compatible OpenAI).
    pub fournisseur: String,
    pub adresse_ollama: String,
    pub modele_ollama: String,
    pub adresse_openai: String,
    pub modele_openai: String,
    /// Nom affiché du service compatible OpenAI (« LM Studio », « Mistral »…).
    pub nom_openai: String,
    /// Vrai si le service compatible OpenAI tourne sur cette machine (LM Studio…) :
    /// le garde-fou d'envoi en ligne ne s'applique pas.
    pub openai_local: bool,
}

impl Default for ReglagesIa {
    fn default() -> Self {
        Self {
            fournisseur: "ollama".into(),
            adresse_ollama: "http://127.0.0.1:11434".into(),
            modele_ollama: String::new(),
            adresse_openai: "http://127.0.0.1:1234/v1".into(),
            modele_openai: String::new(),
            nom_openai: "Service compatible OpenAI".into(),
            openai_local: true,
        }
    }
}

impl Default for Reglages {
    fn default() -> Self {
        Self {
            theme: "systeme".into(),
            raccourci: RACCOURCI_PAR_DEFAUT.into(),
            regles_ignorees: Vec::new(),
            typographie_stricte: false,
            langage_familier: false,
            liberation_memoire_minutes: 10,
            ia: ReglagesIa::default(),
            assistant_vu: false,
            style: ReglagesStyle::default(),
            languagetool: ReglagesLanguageTool::default(),
            accent: "indigo".into(),
            taille_texte: 16,
            demarrage_auto: false,
            verifier_mises_a_jour: true,
            extension_navigateur: false,
            modele_homophones: false,
        }
    }
}

fn dossier(app: &AppHandle) -> Result<PathBuf, String> {
    let dossier = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("Dossier de configuration introuvable : {e}"))?;
    let nouveau = !dossier.exists();
    fs::create_dir_all(&dossier)
        .map_err(|e| format!("Impossible de créer {}: {e}", dossier.display()))?;
    if nouveau {
        reprendre_ancien_dossier(&dossier);
    }
    Ok(dossier)
}

/// Identifiant provisoire utilisé jusqu'à la version 0.6 : ses fichiers sont repris une
/// fois, au premier lancement avec le nouvel identifiant. L'ancien dossier est laissé
/// tel quel (rien n'est supprimé).
const ANCIEN_IDENTIFIANT: &str = "fr.virgule.app";

fn reprendre_ancien_dossier(dossier: &std::path::Path) {
    let Some(parent) = dossier.parent() else {
        return;
    };
    let ancien = parent.join(ANCIEN_IDENTIFIANT);
    if ancien == dossier {
        return;
    }
    for fichier in [FICHIER_REGLAGES, FICHIER_DICTIONNAIRE] {
        let source = ancien.join(fichier);
        if source.is_file() {
            let _ = fs::copy(&source, dossier.join(fichier));
        }
    }
}

/// Écrit d'abord dans un fichier temporaire, puis le renomme : un arrêt brutal pendant
/// l'écriture ne laisse jamais un fichier à moitié écrit.
fn ecrire_sans_risque(chemin: &PathBuf, contenu: &str) -> Result<(), String> {
    let temporaire = chemin.with_extension("tmp");
    fs::write(&temporaire, contenu)
        .map_err(|e| format!("Écriture impossible ({}) : {e}", temporaire.display()))?;
    fs::rename(&temporaire, chemin)
        .map_err(|e| format!("Écriture impossible ({}) : {e}", chemin.display()))
}

pub fn lire(app: &AppHandle) -> Reglages {
    dossier(app)
        .ok()
        .and_then(|d| fs::read_to_string(d.join(FICHIER_REGLAGES)).ok())
        .and_then(|texte| serde_json::from_str(&texte).ok())
        .unwrap_or_default()
}

pub fn ecrire(app: &AppHandle, reglages: &Reglages) -> Result<(), String> {
    let texte = serde_json::to_string_pretty(reglages).map_err(|e| e.to_string())?;
    ecrire_sans_risque(&dossier(app)?.join(FICHIER_REGLAGES), &texte)
}

/// Mots du dictionnaire personnel : lignes non vides, sans doublons, dans l'ordre du fichier.
pub fn lire_dictionnaire(app: &AppHandle) -> Vec<String> {
    let texte = dossier(app)
        .ok()
        .and_then(|d| fs::read_to_string(d.join(FICHIER_DICTIONNAIRE)).ok())
        .unwrap_or_default();
    nettoyer_mots(texte.lines())
}

pub fn ecrire_dictionnaire(app: &AppHandle, mots: &[String]) -> Result<(), String> {
    let mut texte = nettoyer_mots(mots.iter().map(String::as_str)).join("\n");
    texte.push('\n');
    ecrire_sans_risque(&dossier(app)?.join(FICHIER_DICTIONNAIRE), &texte)
}

fn nettoyer_mots<'a>(lignes: impl Iterator<Item = &'a str>) -> Vec<String> {
    let mut mots: Vec<String> = Vec::new();
    for ligne in lignes {
        let mot = ligne.trim();
        if !mot.is_empty() && !mots.iter().any(|m| m == mot) {
            mots.push(mot.to_string());
        }
    }
    mots
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn un_fichier_incomplet_garde_les_valeurs_par_defaut() {
        let r: Reglages = serde_json::from_str(r#"{ "theme": "sombre" }"#).unwrap();
        assert_eq!(r.theme, "sombre");
        assert_eq!(r.raccourci, RACCOURCI_PAR_DEFAUT);
        assert_eq!(r.liberation_memoire_minutes, 10);
    }

    #[test]
    fn les_mots_sont_nettoyes() {
        let mots = nettoyer_mots(["  Tauri ", "", "Svelte", "Tauri"].into_iter());
        assert_eq!(mots, vec!["Tauri", "Svelte"]);
    }
}
