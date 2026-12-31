//! Modèle de langue local (CamemBERT, Inria, licence MIT) pour trancher les homophones et
//! vérifier les accords.
//!
//! Pour « Le paracétamol et stable », on masque le mot douteux et on demande au modèle
//! la probabilité de chaque candidat (« et », « est ») à cette place. L'interface compare
//! ensuite les deux (src/lib/correction/homophones-modele.ts). Le modèle ne réécrit rien :
//! il choisit seulement entre deux orthographes.
//!
//! Pour un accord (« une ville situé »), il répond à deux questions : quelle forme du mot
//! convient (« situé », « située »…), et quel accord il attend à cette place, d'après la
//! probabilité de tous les mots masculins singuliers, féminins pluriels, etc. L'interface ne
//! signale que si les deux concordent (src/lib/correction/accords-modele.ts).
//!
//! Le modèle (camembert-base compressé par `outils/modele-camembert.py`, 113 Mo) n'est pas dans
//! l'installeur : il est téléchargé à la demande, à une version figée, et vérifié par son
//! empreinte SHA-256 avant d'être utilisé. Le modèle d'avant la 1.9, moins sûr, reste utilisable
//! tant qu'on ne l'a pas remplacé. Le moteur qui le fait tourner,
//! ONNX Runtime (Microsoft, licence MIT), vient de même du paquet officiel publié sur PyPI ;
//! il n'est chargé qu'à la première analyse, si bien que Virgule démarre sans lui.

use std::collections::hash_map::Entry;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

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

const MODELE: &str = "camembert-virgule-2.onnx";
/// Modèle des versions 1.5 à 1.8 : il calcule toutes les places, sans « positions ».
const PREMIER: &str = "model_quantized.onnx";
/// Modèles des versions précédentes (nom, taille), du plus récent au plus ancien : ils servent
/// tant que le nouveau n'est pas téléchargé. `camembert-virgule.onnx` : version 1.9.
const ANCIENS: [(&str, u64); 2] = [
    ("camembert-virgule.onnx", 113_068_139),
    (PREMIER, 112_015_087),
];

const FICHIERS: [Fichier; 3] = [
    Fichier {
        url: "https://huggingface.co/Xenova/camembert-base/resolve/c74ca76d8310cfe6ccf9fc51671716e494a66179/tokenizer.json",
        nom: "tokenizer.json",
        taille: 2_418_800,
        sha256: "8a10e1cc766d776b0682caa224bb8592b8cea4735128676b5164d5997bc33474",
        extraire: None,
    },
    Fichier {
        url: "https://github.com/Nalro-IA/virgule/releases/download/modele-2/camembert-virgule-2.onnx",
        nom: MODELE,
        taille: 113_279_016,
        sha256: "0d795ad58a540546ec5a1156200fe10401e7570939a0e4ae953814b570e4f8aa",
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
/// Pour un accord, la phrase suffit : un contexte plus court va plus vite.
const JETONS_MAX_ACCORD: usize = 100;
/// Phrase lue d'un coup à la recherche de mots étonnants.
const JETONS_MAX_PHRASE: usize = 300;
/// Un mot étonne quand sa log-probabilité, phrase lue telle quelle, passe sous ce seuil (98 %).
const SURPRISE_MIN: f32 = -0.02;
/// En dessous de ces probabilités, un mot ou un geste ne sera jamais signalé : inutile de l'envoyer.
const FAUTE_MIN: f32 = 0.2;
const GESTE_MIN: f32 = 0.05;
/// Gestes gardés pour un mot, du plus au moins probable.
const GESTES_MAX: usize = 6;

/// Accords possibles de chaque jeton du modèle : adjectif (bits 0 à 3), nom (bits 4 à 7),
/// forme verbale (bits 8 à 11), sur deux octets petit-boutistes.
/// Fichier produit par `node outils/traits-modele.mjs`, lié à la version figée ci-dessus.
static TRAITS: &[u8] = include_bytes!("../ressources/traits-camembert.bin");
/// En dessous, l'accord attendu ne justifie jamais une alerte : inutile d'aller plus loin.
const ACCORD_MIN: f32 = 1.0;

fn traits_vocabulaire() -> Vec<u16> {
    TRAITS
        .as_chunks::<2>()
        .0
        .iter()
        .map(|&o| u16::from_le_bytes(o))
        .collect()
}

struct Moteur {
    // L'environnement d'ONNX Runtime doit vivre aussi longtemps que la session.
    _environnement: ort::environment::Environment,
    session: Session,
    /// Le modèle ne calcule que les places demandées (entrée « positions »).
    par_places: bool,
    jetons: Tokenizer,
    debut: u32,
    fin: u32,
    masque: u32,
    traits: Vec<u16>,
    /// Gestes du modèle entraîné à trouver les fautes (genre, mot), dans l'ordre de sa sortie
    /// « gestes » ; vide pour un modèle qui n'en a pas.
    gestes: Vec<(String, String)>,
    /// Dernière place masquée : l'accord et la forme verbale d'un même mot se suivent.
    derniere: Option<(Vec<u32>, Vec<u32>, Vec<f32>)>,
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

fn present(d: &Path, nom: &str, taille: u64) -> bool {
    fs::metadata(d.join(nom)).is_ok_and(|m| m.len() == taille)
}

/// Le modèle à charger : le nouveau, sinon le plus récent des anciens ; `None` s'il manque un fichier.
fn modele_dans(d: &Path) -> Option<&'static str> {
    let la = |f: &Fichier| present(d, f.nom, f.taille_finale());
    if !FICHIERS.iter().filter(|f| f.nom != MODELE).all(la) {
        return None;
    }
    if FICHIERS.iter().all(la) {
        return Some(MODELE);
    }
    ANCIENS
        .iter()
        .find(|(nom, taille)| present(d, nom, *taille))
        .map(|(nom, _)| *nom)
}

#[derive(Serialize)]
pub struct InfosModele {
    pub(crate) installe: bool,
    /// Ce qu'il reste à télécharger, ou la taille totale si rien n'est installé.
    pub(crate) taille_octets: u64,
    /// Une version plus récente peut remplacer celle du disque.
    pub(crate) ancien: bool,
}

/// Le modèle est-il téléchargé ?
#[tauri::command]
pub fn modele_etat(app: AppHandle) -> Result<InfosModele, String> {
    let modele = modele_dans(&dossier(&app)?);
    let ancien = modele.is_some_and(|m| m != MODELE);
    Ok(InfosModele {
        installe: modele.is_some(),
        taille_octets: FICHIERS
            .iter()
            .filter(|f| !ancien || f.nom == MODELE)
            .map(|f| f.taille)
            .sum(),
        ancien,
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

/// Un seul téléchargement à la fois : la mise à jour automatique et le bouton des réglages
/// écriraient sinon le même fichier.
static EN_COURS: AtomicBool = AtomicBool::new(false);

/// Télécharge le modèle ; l'avancement arrive par le canal, terminé par `Fin` ou `Erreur`.
#[tauri::command]
pub async fn modele_telecharger(app: AppHandle, canal: Channel<Progression>) -> Result<(), String> {
    if EN_COURS.swap(true, Ordering::SeqCst) {
        return Err("Le modèle est déjà en cours de téléchargement.".into());
    }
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
            if !present(&d, f.nom, f.taille_finale()) {
                telecharger_fichier(&client, f, &d, deja, total, &canal).await?;
            }
            deja += f.taille;
        }
        // Le nouveau modèle est là : on oublie les anciens, en mémoire et sur le disque.
        *app.state::<EtatModele>().0.lock().unwrap() = None;
        for (nom, _) in ANCIENS {
            let _ = fs::remove_file(d.join(nom));
        }
        Ok::<(), String>(())
    }
    .await;
    EN_COURS.store(false, Ordering::SeqCst);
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
    ouvrir(
        d,
        modele_dans(d).ok_or("Le modèle de langue n'est pas téléchargé.")?,
    )
}

fn ouvrir(d: &Path, modele: &str) -> Result<Moteur, String> {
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
        // Sans attente active : un quart de calcul en moins, presque aussi rapide.
        .with_intra_op_spinning(false)
        .map_err(|e| erreur(e.to_string()))?
        .commit_from_file(d.join(modele))
        .map_err(|e| erreur(e.to_string()))?;
    let gestes = session
        .metadata()
        .ok()
        .and_then(|m| m.custom("gestes"))
        .and_then(|g| serde_json::from_str(&g).ok())
        .unwrap_or_default();
    Ok(Moteur {
        par_places: modele != PREMIER,
        gestes,
        _environnement: environnement,
        session,
        jetons,
        debut,
        fin,
        masque,
        traits: traits_vocabulaire(),
        derniere: None,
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
        let jetons_mots: Vec<Option<u32>> = q
            .mots
            .iter()
            .map(|m| self.jeton_mot(m))
            .collect::<Result<_, _>>()?;
        let ligne = &self.passer(&avant, &[self.masque], &apres)?[0];
        Ok(jetons_mots
            .iter()
            .map(|j| j.map(|j| ligne[j as usize]))
            .collect())
    }

    /// Un passage du modèle sur `avant + milieu + apres` : log-probabilités de tout le
    /// vocabulaire à chaque place de `milieu`.
    fn passer(
        &mut self,
        avant: &[u32],
        milieu: &[u32],
        apres: &[u32],
    ) -> Result<Vec<Vec<f32>>, String> {
        let ids: Vec<i64> = std::iter::once(&self.debut)
            .chain(avant)
            .chain(milieu)
            .chain(apres)
            .chain(std::iter::once(&self.fin))
            .map(|&i| i as i64)
            .collect();
        let premiere = avant.len() + 1;
        let par_places = self.par_places;
        let places = (premiere..premiere + milieu.len())
            .map(|p| p as i64)
            .collect();
        let sorties = self.lancer(ids, places)?;
        let (forme, logits) = sorties["logits"]
            .try_extract_tensor::<f32>()
            .map_err(|e| e.to_string())?;
        let vocab = forme[2] as usize;
        let debut = if par_places { 0 } else { premiere };
        Ok(logits
            .chunks_exact(vocab)
            .skip(debut)
            .take(milieu.len())
            .map(log_softmax)
            .collect())
    }

    /// Exécute le modèle sur ces jetons, pour les seules `places` demandées s'il sait le faire.
    fn lancer(
        &mut self,
        ids: Vec<i64>,
        places: Vec<i64>,
    ) -> Result<ort::session::SessionOutputs<'_>, String> {
        let n = ids.len();
        let entree = Tensor::from_array(([1usize, n], ids)).map_err(|e| e.to_string())?;
        let attention =
            Tensor::from_array(([1usize, n], vec![1i64; n])).map_err(|e| e.to_string())?;
        let mut entrees = ort::inputs!["input_ids" => entree, "attention_mask" => attention];
        if self.par_places {
            let places = Tensor::from_array(([places.len()], places)).map_err(|e| e.to_string())?;
            entrees.push(("positions".into(), places.into()));
        }
        self.session
            .run(entrees)
            .map_err(|e| format!("Le modèle a échoué : {e}"))
    }

    /// Lit la phrase une fois ; pour chaque mot douteux, la probabilité d'une faute, le mot que
    /// le modèle attend et les gestes possibles. Rien si le modèle n'a pas appris à le faire.
    fn fautes(&mut self, phrase: &str) -> Result<Vec<Faute>, String> {
        if self.gestes.is_empty() {
            return Ok(Vec::new());
        }
        let mut ids = self.coder(phrase)?;
        let jetons: Vec<_> = ids
            .iter()
            .map(|&i| self.jetons.id_to_token(i).unwrap_or_default())
            .collect();
        let mut mots = debuts_de_mots(phrase, &jetons);
        ids.truncate(JETONS_MAX_PHRASE);
        mots.retain(|m| m.0 < ids.len());
        if mots.is_empty() {
            return Ok(Vec::new());
        }
        let entree = std::iter::once(&self.debut)
            .chain(&ids)
            .chain(std::iter::once(&self.fin))
            .map(|&i| i as i64)
            .collect();
        let places = mots.iter().map(|m| m.0 as i64 + 1).collect();
        // Copie des noms : la session reste empruntée tant que ses sorties servent.
        let noms = self.gestes.clone();
        let sorties = self.lancer(entree, places)?;
        let lire = |nom: &str| {
            sorties[nom]
                .try_extract_tensor::<f32>()
                .map(|(forme, x)| (forme[2] as usize, x))
                .map_err(|e| e.to_string())
        };
        let (vocab, logits) = lire("logits")?;
        let (_, fautes) = lire("fautes")?;
        let (genres, gestes) = lire("gestes")?;
        let mut trouvees = Vec::new();
        for (n, (i, debut, mot)) in mots.into_iter().enumerate() {
            let mut g: Vec<(usize, f32)> = gestes[n * genres..(n + 1) * genres]
                .iter()
                .copied()
                .enumerate()
                .filter(|&(k, p)| p >= GESTE_MIN && noms[k].0 != "rien")
                .collect();
            if fautes[n] < FAUTE_MIN && g.is_empty() {
                continue;
            }
            g.sort_by(|a, b| b.1.total_cmp(&a.1));
            g.truncate(GESTES_MAX);
            let ligne = &logits[n * vocab..(n + 1) * vocab];
            let ecrit = ids[i] as usize;
            let (mieux, note) = ligne
                .iter()
                .copied()
                .enumerate()
                .filter(|&(k, _)| k != ecrit)
                .max_by(|a, b| a.1.total_cmp(&b.1))
                .unwrap_or((ecrit, ligne[ecrit]));
            trouvees.push((debut, mot, fautes[n], mieux, note - ligne[ecrit], g));
        }
        drop(sorties);
        Ok(trouvees
            .into_iter()
            .map(|(debut, mot, p, mieux, ecart, g)| Faute {
                debut,
                mot,
                p,
                forme: self
                    .jetons
                    .id_to_token(mieux as u32)
                    .unwrap_or_default()
                    .replace('▁', ""),
                ecart,
                gestes: g
                    .into_iter()
                    .map(|(k, p)| (noms[k].0.clone(), noms[k].1.clone(), p))
                    .collect(),
            })
            .collect())
    }

    /// Jetons d'un mot à sa place : après une apostrophe, il ne commence pas par une espace.
    fn jetons_en_place(&self, mot: &str, colle: bool) -> Result<Vec<u32>, String> {
        if !colle {
            return self.coder(&format!(" {mot}"));
        }
        let prefixe = self.coder("a'")?.len();
        Ok(self.coder(&format!("a'{mot}"))?.split_off(prefixe))
    }

    fn accorder(&mut self, q: &QuestionAccord) -> Result<Option<ReponseAccord>, String> {
        if q.mots.len() < 2 || q.mots.len() != q.traits.len() {
            return Ok(None);
        }
        let colle = q.avant.ends_with(['\'', '’']);
        let mut avant = self.coder(q.avant.trim_end())?;
        let mut apres = self.coder(&q.apres)?;
        if avant.len() > JETONS_MAX_ACCORD {
            avant.drain(..avant.len() - JETONS_MAX_ACCORD);
        }
        apres.truncate(JETONS_MAX_ACCORD);
        let ligne = match self.derniere.take() {
            Some((a, p, ligne)) if a == avant && p == apres => ligne,
            _ => self.passer(&avant, &[self.masque], &apres)?.remove(0),
        };
        let reponse = self.comparer(q, colle, &avant, &apres, &ligne);
        self.derniere = Some((avant, apres, ligne));
        reponse
    }

    /// Lit la phrase telle quelle, une seule fois, puis masque les seuls mots qui étonnent.
    fn surprises(&mut self, phrase: &str) -> Result<Vec<Surprise>, String> {
        if !self.par_places {
            return Ok(Vec::new());
        }
        let mut ids = self.coder(phrase)?;
        let jetons: Vec<String> = ids
            .iter()
            .map(|&i| self.jetons.id_to_token(i).unwrap_or_default().to_string())
            .collect();
        // Chaque suite sans espace commence par un seul jeton « ▁… » : on retrouve ainsi sa place.
        let mut suites = Vec::new();
        let (mut place, mut dedans) = (0, false);
        for (i, c) in phrase.char_indices() {
            let blanc = c.is_whitespace();
            if !blanc && !dedans {
                suites.push((place, &phrase[i..]));
            }
            dedans = !blanc;
            place += c.len_utf16();
        }
        if jetons.iter().filter(|j| j.starts_with('▁')).count() != suites.len() {
            return Ok(Vec::new());
        }
        ids.truncate(JETONS_MAX_PHRASE);
        let mut mots = Vec::new();
        let mut suites = suites.into_iter();
        for (i, jeton) in jetons.iter().enumerate().take(ids.len()) {
            let Some(mot) = jeton.strip_prefix('▁') else {
                continue;
            };
            let (debut, reste) = suites.next().unwrap();
            let entier = !mot.is_empty()
                && mot.chars().all(char::is_alphabetic)
                && reste.starts_with(mot)
                && !reste[mot.len()..].starts_with(char::is_alphanumeric);
            // Un mot connu du modèle en minuscules (« Se » en début de phrase, pas un nom propre).
            if entier && self.jeton_en_minuscules(mot).is_some() {
                mots.push((i, debut, mot.to_string()));
            }
        }
        if mots.is_empty() {
            return Ok(Vec::new());
        }
        let lignes = self.passer(&[], &ids, &[])?;
        let mut out = Vec::new();
        for (i, debut, mot) in mots {
            let ecrit = ids[i] as usize;
            if lignes[i][ecrit] > SURPRISE_MIN {
                continue;
            }
            let proches: Vec<(String, u32)> = mots_proches(&mot.to_lowercase())
                .into_iter()
                .filter_map(|m| self.jeton_en_minuscules(&m).map(|j| (m, j)))
                .collect();
            if proches.is_empty() {
                continue;
            }
            let ligne = &self.passer(&ids[..i], &[self.masque], &ids[i + 1..])?[0];
            let mut formes: Vec<(String, f32)> = proches
                .into_iter()
                .map(|(m, j)| (m, ligne[j as usize] - ligne[ecrit]))
                .collect();
            formes.sort_by(|a, b| b.1.total_cmp(&a.1));
            formes.truncate(3);
            out.push(Surprise { debut, mot, formes });
        }
        Ok(out)
    }

    /// Jeton d'un mot entier du vocabulaire, écrit en minuscules.
    fn jeton_en_minuscules(&self, mot: &str) -> Option<u32> {
        self.jetons.token_to_id(&format!("▁{}", mot.to_lowercase()))
    }

    /// Les deux écarts de chaque forme, d'après la `ligne` du mot masqué.
    fn comparer(
        &mut self,
        q: &QuestionAccord,
        colle: bool,
        avant: &[u32],
        apres: &[u32],
        ligne: &[f32],
    ) -> Result<Option<ReponseAccord>, String> {
        // 1. L'accord attendu à cette place.
        let accords: Vec<(f32, f32)> = q.traits[1..]
            .iter()
            .map(|&t| ecart_accord(ligne, &self.traits, q.traits[0], t))
            .collect();
        if accords.iter().all(|a| a.0 < ACCORD_MIN) {
            return Ok(None);
        }

        // 2. La forme du mot. Un mot en plusieurs jetons demande un passage de plus : le début
        // commun aux formes reste visible, la suite est masquée.
        let formes: Vec<Vec<u32>> = q
            .mots
            .iter()
            .map(|m| self.jetons_en_place(m, colle))
            .collect::<Result<_, _>>()?;
        if formes.iter().any(Vec::is_empty) {
            return Ok(None);
        }
        let entier = formes.iter().all(|f| f.len() == 1);
        let notes: Vec<f32> = if entier {
            formes.iter().map(|f| ligne[f[0] as usize]).collect()
        } else {
            let commun = debut_commun(&formes);
            let debut = formes[0][..commun].to_vec();
            let mut passages: HashMap<usize, Vec<Vec<f32>>> = HashMap::new();
            let mut notes = Vec::with_capacity(formes.len());
            for f in &formes {
                let reste = &f[commun..];
                if let Entry::Vacant(place) = passages.entry(reste.len()) {
                    let mut milieu = debut.clone();
                    milieu.extend(std::iter::repeat_n(self.masque, reste.len()));
                    let mut lignes = self.passer(avant, &milieu, apres)?;
                    place.insert(lignes.split_off(commun));
                }
                let lignes = &passages[&reste.len()];
                notes.push(reste.iter().zip(lignes).map(|(&j, l)| l[j as usize]).sum());
            }
            notes
        };
        Ok(Some(ReponseAccord {
            entier,
            formes: accords
                .iter()
                .zip(&notes[1..])
                .map(|(&(accord, masse), note)| (note - notes[0], accord, masse))
                .collect(),
        }))
    }
}

fn log_softmax(ligne: &[f32]) -> Vec<f32> {
    let max = ligne.iter().cloned().fold(f32::NEG_INFINITY, f32::max);
    let somme: f32 = ligne.iter().map(|x| (x - max).exp()).sum();
    let norme = max + somme.ln();
    ligne.iter().map(|x| x - norme).collect()
}

/// Mots (suites de lettres) qui commencent avec un jeton : numéro du jeton, position UTF-16, mot.
/// Le découpage ne donne pas les positions : on suit le texte jeton par jeton, en repartant à
/// chaque espace (jeton « ▁… »).
fn debuts_de_mots(phrase: &str, jetons: &[impl AsRef<str>]) -> Vec<(usize, usize, String)> {
    let suites: Vec<usize> = phrase
        .char_indices()
        .filter(|&(i, c)| {
            !c.is_whitespace() && !phrase[..i].ends_with(|p: char| !p.is_whitespace())
        })
        .map(|(i, _)| i)
        .collect();
    if jetons
        .iter()
        .filter(|j| j.as_ref().starts_with('▁'))
        .count()
        != suites.len()
    {
        return Vec::new();
    }
    let mut suites = suites.into_iter();
    let mut mots = Vec::new();
    let mut ici = None; // octet où commence le jeton, si on le sait
    for (n, jeton) in jetons.iter().map(AsRef::as_ref).enumerate() {
        let lettres = match jeton.strip_prefix('▁') {
            Some(reste) => {
                ici = suites.next();
                reste
            }
            None => jeton,
        };
        let Some(i) = ici.filter(|&i| phrase[i..].starts_with(lettres)) else {
            ici = None; // caractère récrit par le découpage (« … ») : on attend la suite suivante
            continue;
        };
        if lettres.starts_with(char::is_alphabetic) && !phrase[..i].ends_with(char::is_alphabetic) {
            let mot = phrase[i..]
                .chars()
                .take_while(|c| c.is_alphabetic())
                .collect();
            mots.push((n, phrase[..i].encode_utf16().count(), mot));
        }
        ici = Some(i + lettres.len());
    }
    mots
}

/// Un mot douteux, lu par le modèle entraîné à trouver les fautes.
#[derive(Serialize, Debug)]
pub struct Faute {
    /// Position dans la phrase, en unités UTF-16 (celles de JavaScript).
    debut: usize,
    mot: String,
    /// Probabilité d'une faute.
    p: f32,
    /// Le mot attendu, et son avance sur le mot écrit (logarithme naturel).
    forme: String,
    ecart: f32,
    /// Autres corrections (genre, mot ajouté ou mis, probabilité), de la plus à la moins probable.
    gestes: Vec<(String, String, f32)>,
}

/// Mots douteux de chaque phrase (rien avec un modèle qui n'a pas appris à les trouver).
#[tauri::command]
pub async fn modele_fautes(
    app: AppHandle,
    phrases: Vec<String>,
) -> Result<Vec<Vec<Faute>>, String> {
    avec_moteur(app, move |m| phrases.iter().map(|p| m.fautes(p)).collect()).await
}

/// Mots proches de `mot` : une lettre en plus, en moins, changée, ou deux lettres inversées.
fn mots_proches(mot: &str) -> HashSet<String> {
    const LETTRES: &str = "abcdefghijklmnopqrstuvwxyzàâçéèêëîïôùûœ";
    let l: Vec<char> = mot.chars().collect();
    let mut out = HashSet::new();
    for i in 0..=l.len() {
        let (a, b) = l.split_at(i);
        let mut ajouter = |milieu: &[char], fin: &[char]| {
            out.insert(a.iter().chain(milieu).chain(fin).collect::<String>());
        };
        for c in LETTRES.chars() {
            ajouter(&[c], b);
            if !b.is_empty() {
                ajouter(&[c], &b[1..]);
            }
        }
        if !b.is_empty() {
            ajouter(&[], &b[1..]);
        }
        if b.len() > 1 {
            ajouter(&[b[1], b[0]], &b[2..]);
        }
    }
    out.remove(mot);
    out.remove("");
    out
}

/// Un mot qui étonne le modèle, et l'avance des mots proches (logarithme naturel).
#[derive(Serialize, Debug)]
pub struct Surprise {
    /// Position dans la phrase, en unités UTF-16 (celles de JavaScript).
    debut: usize,
    mot: String,
    formes: Vec<(String, f32)>,
}

/// Mots étonnants de chaque phrase (rien avec le premier modèle, trop imprécis pour cela).
#[tauri::command]
pub async fn modele_surprises(
    app: AppHandle,
    phrases: Vec<String>,
) -> Result<Vec<Vec<Surprise>>, String> {
    avec_moteur(app, move |m| {
        phrases.iter().map(|p| m.surprises(p)).collect()
    })
    .await
}

/// Nombre de premiers jetons communs à toutes les formes (chacune garde au moins un jeton).
fn debut_commun(formes: &[Vec<u32>]) -> usize {
    let max = formes.iter().map(Vec::len).min().unwrap_or(1) - 1;
    (0..max)
        .take_while(|&k| formes.iter().all(|f| f[k] == formes[0][k]))
        .count()
}

/// Écart entre l'accord d'une autre forme et celui du mot écrit, et la probabilité totale des
/// mots comptés. Un mot à la fois nom et adjectif garde le plus prudent des deux calculs.
fn ecart_accord(ligne: &[f32], vocabulaire: &[u16], ecrit: u16, autre: u16) -> (f32, f32) {
    let mut resultat: Option<(f32, f32)> = None;
    for decalage in [0, 4, 8] {
        let (e, a) = ((ecrit >> decalage) & 15, (autre >> decalage) & 15);
        let (seul_autre, seul_ecrit) = (a & !e, e & !a);
        if e == 0 || a == 0 || seul_autre == 0 || seul_ecrit == 0 {
            continue;
        }
        let (mut pour, mut contre) = (0f32, 0f32);
        for (log, t) in ligne.iter().zip(vocabulaire) {
            let t = t >> decalage;
            match (t & seul_autre != 0, t & seul_ecrit != 0) {
                (true, false) => pour += log.exp(),
                (false, true) => contre += log.exp(),
                _ => {}
            }
        }
        let ecart = (pour + 1e-7).ln() - (contre + 1e-7).ln();
        if resultat.is_none_or(|(r, _)| ecart < r) {
            resultat = Some((ecart, pour + contre));
        }
    }
    resultat.unwrap_or((-9.0, 0.0))
}

/// Un mot à vérifier : `mots[0]` est écrit dans le texte, les suivants sont ses autres formes.
#[derive(Deserialize)]
pub struct QuestionAccord {
    avant: String,
    apres: String,
    mots: Vec<String>,
    /// Accords possibles de chaque mot, codés comme `TRAITS`.
    traits: Vec<u16>,
}

#[derive(Serialize)]
pub struct ReponseAccord {
    /// Chaque forme est un seul jeton : comparaison plus sûre.
    entier: bool,
    /// Pour chaque autre forme : écart sur le mot, écart sur l'accord, probabilité comptée.
    formes: Vec<(f32, f32, f32)>,
}

/// Vérifie des accords ; `None` quand rien ne contredit le mot écrit.
#[tauri::command]
pub async fn modele_accords(
    app: AppHandle,
    questions: Vec<QuestionAccord>,
) -> Result<Vec<Option<ReponseAccord>>, String> {
    avec_moteur(app, move |m| {
        questions.iter().map(|q| m.accorder(q)).collect()
    })
    .await
}

/// Exécute `travail` hors du fil de l'interface, modèle chargé (à la première demande).
async fn avec_moteur<T: Send + 'static>(
    app: AppHandle,
    travail: impl FnOnce(&mut Moteur) -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    let d = dossier(&app)?;
    tauri::async_runtime::spawn_blocking(move || {
        let etat = app.state::<EtatModele>();
        let mut garde = etat.0.lock().unwrap();
        if garde.is_none() {
            *garde = Some(charger(&d)?);
        }
        travail(garde.as_mut().unwrap())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Répond à une série de questions (chargement du modèle à la première).
#[tauri::command]
pub async fn modele_comparer(
    app: AppHandle,
    questions: Vec<Question>,
) -> Result<Vec<Vec<Option<f32>>>, String> {
    avec_moteur(app, move |m| {
        questions.iter().map(|q| m.repondre(q)).collect()
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Avec le modèle téléchargé : `MODELE_ESSAI=<dossier> cargo test --release -- --ignored modele_vrai`.
    #[test]
    #[ignore]
    fn modele_vrai() {
        let d = PathBuf::from(std::env::var("MODELE_ESSAI").expect("MODELE_ESSAI"));
        let mut m = ouvrir(&d, MODELE).unwrap();
        let q = Question {
            avant: "Le paracétamol".into(),
            apres: " stable dans l'eau.".into(),
            mots: vec!["et".into(), "est".into()],
        };
        let r = m.repondre(&q).unwrap();
        let (et, est) = (r[0].unwrap(), r[1].unwrap());
        assert!(est - et > 5.0, "et {et}, est {est}");
        // Mesures : `HOMOPHONES_ESSAI=<questions.json>`, réponses dans `<questions.json>.rust.json`.
        if let Ok(f) = std::env::var("HOMOPHONES_ESSAI") {
            let qs: Vec<Question> = serde_json::from_str(&fs::read_to_string(&f).unwrap()).unwrap();
            let t = std::time::Instant::now();
            let r: Vec<_> = qs.iter().map(|q| m.repondre(q).unwrap()).collect();
            println!("{} questions en {:?}", qs.len(), t.elapsed());
            fs::write(format!("{f}.rust.json"), serde_json::to_string(&r).unwrap()).unwrap();
        }
    }

    /// Notes de référence du test (questions et réponses calculées en Python) :
    /// `MODELE_ESSAI=<dossier> ACCORDS_ESSAI=<questions.json> cargo test --release -- --ignored accords_vrais`.
    /// Écrit les réponses à côté, dans `<questions.json>.rust.json`.
    #[test]
    #[ignore]
    fn accords_vrais() {
        let d = PathBuf::from(std::env::var("MODELE_ESSAI").expect("MODELE_ESSAI"));
        let mut m = ouvrir(&d, MODELE).unwrap();
        let q = QuestionAccord {
            avant: "La troisième".into(),
            apres: " de la série Lakers-Celtics a attiré du monde.".into(),
            mots: vec!["rencontres".into(), "rencontre".into()],
            traits: vec![8 << 4, 2 << 4],
        };
        let r = m.accorder(&q).unwrap().expect("accord");
        assert!(r.formes[0].0 > 2.0 && r.formes[0].1 > 2.0, "{:?}", r.formes);
        // Forme verbale : « trois circuits effectuer par » → « effectués ».
        let q = QuestionAccord {
            avant: "Durant la saison, trois circuits".into(),
            apres: " par des navettes électriques avaient été mis en place.".into(),
            mots: vec!["effectuer".into(), "effectués".into()],
            traits: vec![8 << 8, 4 << 8],
        };
        let r = m.accorder(&q).unwrap().expect("forme verbale");
        assert!(r.formes[0].0 > 2.0 && r.formes[0].1 > 1.5, "{:?}", r.formes);
        if let Ok(f) = std::env::var("ACCORDS_ESSAI") {
            let qs: Vec<QuestionAccord> =
                serde_json::from_str(&fs::read_to_string(&f).unwrap()).unwrap();
            let t = std::time::Instant::now();
            let r: Vec<_> = qs.iter().map(|q| m.accorder(q).unwrap()).collect();
            println!("{} questions en {:?}", qs.len(), t.elapsed());
            fs::write(format!("{f}.rust.json"), serde_json::to_string(&r).unwrap()).unwrap();
        }
    }

    /// `MODELE_ESSAI=<dossier> SURPRISES_ESSAI=<phrases.json> cargo test --release -- --ignored surprises_vraies`.
    #[test]
    #[ignore]
    fn surprises_vraies() {
        let d = PathBuf::from(std::env::var("MODELE_ESSAI").expect("MODELE_ESSAI"));
        let mut m = ouvrir(&d, MODELE).unwrap();
        // L'emoji compte pour deux unités UTF-16.
        let r = m
            .surprises("😀 Cette page est considérée comme nue ébauche de travail.")
            .unwrap();
        let s = r.iter().find(|s| s.mot == "nue").expect("nue");
        assert_eq!((s.debut, s.formes[0].0.as_str()), (35, "une"), "{r:?}");
        assert!(s.formes[0].1 > 5.0, "{r:?}");
        if let Ok(f) = std::env::var("SURPRISES_ESSAI") {
            let ps: Vec<String> = serde_json::from_str(&fs::read_to_string(&f).unwrap()).unwrap();
            let t = std::time::Instant::now();
            let r: Vec<_> = ps.iter().map(|p| m.surprises(p).unwrap()).collect();
            println!("{} phrases en {:?}", ps.len(), t.elapsed());
            fs::write(format!("{f}.rust.json"), serde_json::to_string(&r).unwrap()).unwrap();
        }
    }

    /// Modèle à quatre sorties : `MODELE_ESSAI=<dossier> FAUTES_ESSAI=<phrases.json> cargo test --release -- --ignored fautes_vraies`.
    #[test]
    #[ignore]
    fn fautes_vraies() {
        let d = PathBuf::from(std::env::var("MODELE_ESSAI").expect("MODELE_ESSAI"));
        let mut m = ouvrir(&d, MODELE).unwrap();
        let r = m.fautes("😀 Je sais pas ou il habite.").unwrap();
        let f = r.iter().find(|f| f.mot == "sais").expect("sais");
        assert_eq!(f.debut, 6, "{r:?}");
        assert_eq!(
            (f.gestes[0].0.as_str(), f.gestes[0].1.as_str()),
            ("ajouter", "ne")
        );
        assert!(r.iter().any(|f| f.mot == "ou" && f.forme == "où"), "{r:?}");
        if let Ok(f) = std::env::var("FAUTES_ESSAI") {
            let ps: Vec<String> = serde_json::from_str(&fs::read_to_string(&f).unwrap()).unwrap();
            let t = std::time::Instant::now();
            let r: Vec<_> = ps.iter().map(|p| m.fautes(p).unwrap()).collect();
            println!("{} phrases en {:?}", ps.len(), t.elapsed());
            fs::write(format!("{f}.rust.json"), serde_json::to_string(&r).unwrap()).unwrap();
        }
    }

    #[test]
    fn place_des_mots() {
        let mots = |p: &str, j: &[&str]| -> Vec<(usize, usize, String)> { debuts_de_mots(p, j) };
        let m = |n, d, t: &str| (n, d, t.to_string());
        assert_eq!(
            mots(
                "😀 L'ami  est là.",
                &["▁", "<unk>", "▁L", "'", "ami", "▁est", "▁là", "."]
            ),
            [
                m(2, 3, "L"),
                m(4, 5, "ami"),
                m(5, 10, "est"),
                m(6, 14, "là")
            ]
        );
        // Un mot en plusieurs jetons compte une fois ; après un caractère récrit, on reprend au mot suivant.
        assert_eq!(
            mots("ou…bien donc", &["▁o", "u", "...", "bien", "▁donc"]),
            [m(0, 0, "ou"), m(4, 8, "donc")]
        );
        // Découpage inattendu : rien plutôt qu'une position fausse.
        assert!(mots("un deux", &["▁un"]).is_empty());
    }

    #[test]
    fn voisins_d_un_mot() {
        let v = mots_proches("pas");
        for m in ["par", "as", "pass", "aps", "pays", "pâs"] {
            assert!(v.contains(m), "{m}");
        }
        assert!(!v.contains("pas") && !v.contains("pour"));
        assert!(!mots_proches("a").contains(""));
    }

    #[test]
    fn accord_attendu() {
        // Vocabulaire : adjectif ms, adjectif fs, nom ms, adjectif ms ou fs.
        let voc = [1u16, 2, 1 << 4, 3];
        let ligne = [0.1f32.ln(), 0.6f32.ln(), 0.2f32.ln(), 0.1f32.ln()];
        let (e, p) = ecart_accord(&ligne, &voc, 1, 2);
        assert!((e - 6f32.ln()).abs() < 1e-3 && (p - 0.7).abs() < 1e-3);
        // Rien à comparer : même accord, ou mot sans traits.
        assert_eq!(ecart_accord(&ligne, &voc, 1, 1).0, -9.0);
        assert_eq!(ecart_accord(&ligne, &voc, 0, 2).0, -9.0);
        assert_eq!(debut_commun(&[vec![5, 6, 7], vec![5, 6, 8, 9]]), 2);
        assert_eq!(debut_commun(&[vec![5], vec![5, 6]]), 0);
    }

    #[test]
    fn traits_du_vocabulaire() {
        // Une valeur par jeton du modèle figé.
        let traits = traits_vocabulaire();
        assert_eq!(traits.len(), 32_005);
        assert!(traits.iter().filter(|&&t| t & 255 != 0).count() > 10_000);
        assert!(traits.iter().filter(|&&t| t >> 8 != 0).count() > 4_000);
    }

    #[test]
    fn fichiers_attendus() {
        assert!(
            FICHIERS
                .iter()
                .all(|f| f.sha256.len() == 64 && f.taille > 0)
        );
        assert!(modele_dans(Path::new("dossier-qui-n-existe-pas")).is_none());
        // Un ancien modèle sert encore, le plus récent d'abord ; le nouveau passe devant dès qu'il est là.
        let d = std::env::temp_dir().join(format!("virgule-modele-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let creer = |nom: &str, taille: u64| {
            fs::File::create(d.join(nom))
                .unwrap()
                .set_len(taille)
                .unwrap()
        };
        let [recent, premier] = ANCIENS;
        creer(premier.0, premier.1);
        assert_eq!(modele_dans(&d), None);
        for f in FICHIERS.iter().filter(|f| f.nom != MODELE) {
            creer(f.nom, f.taille_finale());
        }
        assert_eq!(modele_dans(&d), Some(premier.0));
        creer(recent.0, recent.1);
        assert_eq!(modele_dans(&d), Some(recent.0));
        let f = FICHIERS.iter().find(|f| f.nom == MODELE).unwrap();
        creer(MODELE, f.taille - 1);
        assert_eq!(modele_dans(&d), Some(recent.0));
        creer(MODELE, f.taille);
        assert_eq!(modele_dans(&d), Some(MODELE));
        fs::remove_dir_all(&d).unwrap();
    }
}
