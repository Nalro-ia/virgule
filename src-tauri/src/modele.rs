//! Modèle de langue local (CamemBERT, Inria, licence MIT) pour trancher les homophones.
//!
//! Pour « Le paracétamol et stable », on masque le mot douteux et on demande au modèle
//! la probabilité de chaque candidat (« et », « est ») à cette place. L'interface compare
//! ensuite les deux (src/lib/correction/homophones-modele.ts). Le modèle ne réécrit rien :
//! il choisit seulement entre deux orthographes.
//!
//! Le modèle (version ONNX compressée de Xenova/camembert-base, 112 Mo) n'est pas dans
//! l'installeur : il est téléchargé à la demande depuis Hugging Face, à une version figée,
//! et vérifié par son empreinte SHA-256 avant d'être utilisé. Le moteur qui le fait tourner,
//! ONNX Runtime (Microsoft, licence MIT), vient de même du paquet officiel publié sur PyPI ;
//! il n'est chargé qu'à la première analyse, si bien que Virgule démarre sans lui.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use futures_util::StreamExt;
use ort::session::Session;
use ort::session::builder::GraphOptimizationLevel;
use ort::value::Tensor;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tokenizers::{EncodeOptions, Tokenizer};

/// Un fichier à télécharger, à une adresse figée : il ne peut pas changer sous nos pieds.
pub(crate) struct Fichier {
    pub(crate) url: &'static str,
    /// Nom du fichier gardé sur le disque.
    pub(crate) nom: &'static str,
    /// Taille et empreinte de ce qui est téléchargé.
    pub(crate) taille: u64,
    pub(crate) sha256: &'static str,
    /// Pour une archive : le fichier à en extraire, et sa taille.
    pub(crate) extraire: Option<(&'static str, u64)>,
}

impl Fichier {
    fn taille_finale(&self) -> u64 {
        self.extraire.map_or(self.taille, |(_, t)| t)
    }
}

const FICHIERS: [Fichier; 3] = [
    Fichier {
        url: "https://huggingface.co/Xenova/camembert-base/resolve/c74ca76d8310cfe6ccf9fc51671716e494a66179/tokenizer.json",
        nom: "tokenizer.json",
        taille: 2_418_800,
        sha256: "8a10e1cc766d776b0682caa224bb8592b8cea4735128676b5164d5997bc33474",
        extraire: None,
    },
    Fichier {
        url: "https://huggingface.co/Xenova/camembert-base/resolve/c74ca76d8310cfe6ccf9fc51671716e494a66179/onnx/model_quantized.onnx",
        nom: "model_quantized.onnx",
        taille: 112_015_087,
        sha256: "f649e5b16ffa6dc61f67f19e4b80cad53a853b5407a57139cff6741f55820783",
        extraire: None,
    },
    Fichier {
        url: "https://files.pythonhosted.org/packages/a9/3e/27039badc39a1b01628b6b40b1ff1bf4a886e6dfb2f311c483606b7c86f7/onnxruntime-1.32.0-cp312-cp312-win_amd64.whl",
        nom: "onnxruntime.dll",
        taille: 16_698_767,
        sha256: "efe7456952c243a05a53d5b8732953625144642c2f3989094277f6217f0c0c40",
        extraire: Some(("onnxruntime/capi/onnxruntime.dll", 22_668_640)),
    },
];

/// Au-delà, le texte autour du mot est raccourci (le modèle lit au plus 512 jetons).
const JETONS_MAX_COTE: usize = 200;

struct Moteur {
    // L'environnement d'ONNX Runtime doit vivre aussi longtemps que la session.
    _environnement: ort::environment::Environment,
    session: Session,
    jetons: Tokenizer,
    debut: u32,
    fin: u32,
    masque: u32,
}

/// Modèle chargé en mémoire (environ 200 Mo), ou rien tant qu'il n'a pas servi.
#[derive(Default)]
pub struct EtatModele(Mutex<Option<Moteur>>);

fn dossier(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_local_data_dir()
        .map(|d| d.join("modeles").join("camembert-base"))
        .map_err(|e| format!("Dossier des modèles introuvable : {e}"))
}

fn installe_dans(d: &Path) -> bool {
    FICHIERS.iter().all(|f| {
        fs::metadata(d.join(f.nom))
            .map(|m| m.len() == f.taille_finale())
            .unwrap_or(false)
    })
}

#[derive(Serialize)]
pub struct InfosModele {
    pub(crate) installe: bool,
    pub(crate) taille_octets: u64,
}

/// Le modèle est-il téléchargé ?
#[tauri::command]
pub fn modele_etat(app: AppHandle) -> Result<InfosModele, String> {
    Ok(InfosModele {
        installe: installe_dans(&dossier(&app)?),
        taille_octets: FICHIERS.iter().map(|f| f.taille).sum(),
    })
}

#[derive(Clone, Serialize)]
#[serde(tag = "etape", rename_all = "camelCase")]
pub enum Progression {
    Avance { recu: u64, total: u64 },
    Fin,
    Erreur { message: String },
}

pub(crate) async fn telecharger_fichier(
    client: &reqwest::Client,
    f: &Fichier,
    d: &Path,
    deja: u64,
    total: u64,
    canal: &Channel<Progression>,
) -> Result<(), String> {
    let cible = d.join(f.nom);
    let partiel = d.join(format!("{}.partiel", f.nom));
    let reponse = client
        .get(f.url)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Téléchargement impossible : {e}"))?;
    let mut sortie =
        fs::File::create(&partiel).map_err(|e| format!("Écriture impossible : {e}"))?;
    let mut empreinte = Sha256::new();
    let mut recu = 0u64;
    let mut flux = reponse.bytes_stream();
    while let Some(morceau) = flux.next().await {
        let morceau = morceau.map_err(|e| format!("Téléchargement interrompu : {e}"))?;
        empreinte.update(&morceau);
        sortie
            .write_all(&morceau)
            .map_err(|e| format!("Écriture impossible : {e}"))?;
        recu += morceau.len() as u64;
        let _ = canal.send(Progression::Avance {
            recu: deja + recu,
            total,
        });
    }
    drop(sortie);
    let obtenue: String = empreinte
        .finalize()
        .iter()
        .map(|o| format!("{o:02x}"))
        .collect();
    if recu != f.taille || obtenue != f.sha256 {
        let _ = fs::remove_file(&partiel);
        return Err(format!(
            "Le fichier {} reçu n'est pas celui attendu (empreinte différente) : il a été supprimé.",
            f.nom
        ));
    }
    let Some((membre, taille)) = f.extraire else {
        return fs::rename(&partiel, &cible).map_err(|e| format!("Écriture impossible : {e}"));
    };
    // Archive (paquet PyPI) : on n'en garde que le fichier utile.
    let extrait = (|| {
        let mut archive =
            zip::ZipArchive::new(fs::File::open(&partiel).map_err(|e| e.to_string())?)
                .map_err(|e| e.to_string())?;
        let mut entree = archive.by_name(membre).map_err(|e| e.to_string())?;
        let mut sortie = fs::File::create(&cible).map_err(|e| e.to_string())?;
        let n = std::io::copy(&mut entree, &mut sortie).map_err(|e| e.to_string())?;
        if n != taille {
            return Err(format!("taille inattendue ({n} octets)"));
        }
        Ok::<(), String>(())
    })();
    let _ = fs::remove_file(&partiel);
    extrait.map_err(|e| {
        let _ = fs::remove_file(&cible);
        format!("Extraction de {} impossible : {e}", f.nom)
    })
}

/// Télécharge le modèle ; l'avancement arrive par le canal, terminé par `Fin` ou `Erreur`.
#[tauri::command]
pub async fn modele_telecharger(app: AppHandle, canal: Channel<Progression>) -> Result<(), String> {
    let resultat = async {
        let d = dossier(&app)?;
        fs::create_dir_all(&d).map_err(|e| format!("Création du dossier impossible : {e}"))?;
        let client = reqwest::Client::builder()
            .user_agent("Virgule")
            .build()
            .map_err(|e| e.to_string())?;
        let total: u64 = FICHIERS.iter().map(|f| f.taille).sum();
        let mut deja = 0;
        for f in &FICHIERS {
            let present = fs::metadata(d.join(f.nom))
                .map(|m| m.len() == f.taille_finale())
                .unwrap_or(false);
            if !present {
                telecharger_fichier(&client, f, &d, deja, total, &canal).await?;
            }
            deja += f.taille;
        }
        Ok::<(), String>(())
    }
    .await;
    let _ = canal.send(match resultat {
        Ok(()) => Progression::Fin,
        Err(message) => Progression::Erreur { message },
    });
    Ok(())
}

/// Supprime le modèle du disque (et de la mémoire).
#[tauri::command]
pub fn modele_supprimer(app: AppHandle, etat: State<'_, EtatModele>) -> Result<(), String> {
    *etat.0.lock().unwrap() = None;
    let d = dossier(&app)?;
    if d.exists() {
        fs::remove_dir_all(&d).map_err(|e| format!("Suppression impossible : {e}"))?;
    }
    Ok(())
}

/// Rend la mémoire du modèle (il sera rechargé à la prochaine demande).
#[tauri::command]
pub fn modele_liberer(etat: State<'_, EtatModele>) {
    *etat.0.lock().unwrap() = None;
}

fn charger(d: &Path) -> Result<Moteur, String> {
    if !installe_dans(d) {
        return Err("Le modèle des homophones n'est pas téléchargé.".into());
    }
    let jetons = tokenizers::from_file(d.join("tokenizer.json"))
        .map_err(|e| format!("Découpage du modèle illisible : {e}"))?;
    let id = |t: &str| {
        jetons
            .token_to_id(t)
            .ok_or_else(|| format!("Jeton {t} absent du modèle."))
    };
    let (debut, fin, masque) = (id("<s>")?, id("</s>")?, id("<mask>")?);
    let erreur = |e: String| format!("Chargement du modèle impossible : {e}");
    // Aucune télémétrie : ONNX Runtime n'envoie rien.
    let environnement = ort::init_from(d.join("onnxruntime.dll"))
        .map_err(|e| {
            erreur(format!(
                "{e}. Le « Redistribuable Visual C++ » de Microsoft est peut-être absent de ce PC."
            ))
        })?
        .with_name("virgule")
        .with_telemetry(false)
        .build()
        .map_err(|e| erreur(e.to_string()))?;
    let session = Session::builder(&environnement)
        .map_err(|e| erreur(e.to_string()))?
        .with_optimization_level(GraphOptimizationLevel::Level3)
        .map_err(|e| erreur(e.to_string()))?
        .with_intra_threads(4)
        .map_err(|e| erreur(e.to_string()))?
        .commit_from_file(d.join("model_quantized.onnx"))
        .map_err(|e| erreur(e.to_string()))?;
    Ok(Moteur {
        _environnement: environnement,
        session,
        jetons,
        debut,
        fin,
        masque,
    })
}

/// Une question : le texte avant et après le mot douteux, et les mots candidats.
#[derive(Deserialize)]
pub struct Question {
    avant: String,
    apres: String,
    mots: Vec<String>,
}

impl Moteur {
    fn coder(&self, texte: &str) -> Result<Vec<u32>, String> {
        if texte.trim().is_empty() {
            return Ok(Vec::new());
        }
        self.jetons
            .encode(texte, &EncodeOptions::no_specials())
            .wait()
            .map(|e| e.first().map(|x| x.ids().to_vec()).unwrap_or_default())
            .map_err(|e| format!("Découpage impossible : {e}"))
    }

    /// Jeton unique d'un mot candidat (en minuscules), s'il en a un.
    fn jeton_mot(&self, mot: &str) -> Result<Option<u32>, String> {
        let ids = self.coder(&format!(" {}", mot.to_lowercase()))?;
        Ok((ids.len() == 1).then(|| ids[0]))
    }

    /// Log-probabilité de chaque candidat à la place du masque (`None` : mot de plusieurs jetons).
    fn repondre(&mut self, q: &Question) -> Result<Vec<Option<f32>>, String> {
        let mut avant = self.coder(q.avant.trim_end())?;
        let mut apres = self.coder(&q.apres)?;
        if avant.len() > JETONS_MAX_COTE {
            avant.drain(..avant.len() - JETONS_MAX_COTE);
        }
        apres.truncate(JETONS_MAX_COTE);
        let position = avant.len() + 1;
        let mut ids: Vec<i64> = Vec::with_capacity(avant.len() + apres.len() + 3);
        ids.push(self.debut as i64);
        ids.extend(avant.iter().map(|&i| i as i64));
        ids.push(self.masque as i64);
        ids.extend(apres.iter().map(|&i| i as i64));
        ids.push(self.fin as i64);
        let jetons_mots: Vec<Option<u32>> = q
            .mots
            .iter()
            .map(|m| self.jeton_mot(m))
            .collect::<Result<_, _>>()?;
        let n = ids.len();
        let entree = Tensor::from_array(([1usize, n], ids)).map_err(|e| e.to_string())?;
        let attention =
            Tensor::from_array(([1usize, n], vec![1i64; n])).map_err(|e| e.to_string())?;
        let sorties = self
            .session
            .run(ort::inputs!["input_ids" => entree, "attention_mask" => attention])
            .map_err(|e| format!("Le modèle a échoué : {e}"))?;
        let (forme, logits) = sorties["logits"]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let vocab = forme[2] as usize;
        let ligne = &logits[position * vocab..(position + 1) * vocab];
        // Log-softmax de la ligne du masque.
        let max = ligne.iter().cloned().fold(f32::NEG_INFINITY, f32::max);
        let somme: f32 = ligne.iter().map(|x| (x - max).exp()).sum();
        let norme = max + somme.ln();
        Ok(jetons_mots
            .iter()
            .map(|j| j.map(|j| ligne[j as usize] - norme))
            .collect())
    }
}

/// Répond à une série de questions (chargement du modèle à la première).
#[tauri::command]
pub async fn modele_comparer(
    app: AppHandle,
    questions: Vec<Question>,
) -> Result<Vec<Vec<Option<f32>>>, String> {
    let d = dossier(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let etat = app.state::<EtatModele>();
        let mut garde = etat.0.lock().unwrap();
        if garde.is_none() {
            *garde = Some(charger(&d)?);
        }
        let moteur = garde.as_mut().unwrap();
        questions.iter().map(|q| moteur.repondre(q)).collect()
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Avec le modèle téléchargé : `MODELE_ESSAI=<dossier> cargo test -- --ignored modele_vrai`.
    #[test]
    #[ignore]
    fn modele_vrai() {
        let d = PathBuf::from(std::env::var("MODELE_ESSAI").expect("MODELE_ESSAI"));
        let mut m = charger(&d).unwrap();
        let q = Question {
            avant: "Le paracétamol".into(),
            apres: " stable dans l'eau.".into(),
            mots: vec!["et".into(), "est".into()],
        };
        let r = m.repondre(&q).unwrap();
        let (et, est) = (r[0].unwrap(), r[1].unwrap());
        assert!(est - et > 5.0, "et {et}, est {est}");
    }

    #[test]
    fn fichiers_attendus() {
        assert!(
            FICHIERS
                .iter()
                .all(|f| f.sha256.len() == 64 && f.taille > 0)
        );
        assert!(!installe_dans(Path::new("dossier-qui-n-existe-pas")));
    }
}
