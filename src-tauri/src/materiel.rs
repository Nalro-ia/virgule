//! Détection du matériel (cahier des charges, 5.1) : cartes graphiques, mémoire vive,
//! présence d'Ollama. Sert à proposer un palier et des modèles adaptés.
//!
//! Les cartes graphiques sont lues dans le registre de Windows (classe « Display ») :
//! `HardwareInformation.qwMemorySize` donne la mémoire dédiée exacte, y compris
//! au-delà de 4 Go, sans dépendre d'un outil du fabricant.

use serde::Serialize;

#[derive(Clone, Debug, Serialize, PartialEq)]
pub struct CarteGraphique {
    pub nom: String,
    /// « NVIDIA », « AMD », « Intel », ou le fournisseur du pilote.
    pub fabricant: String,
    /// Mémoire graphique dédiée, en octets (0 si inconnue ou partagée).
    pub memoire: u64,
}

#[derive(Clone, Debug, Serialize)]
pub struct Materiel {
    pub cartes: Vec<CarteGraphique>,
    /// Mémoire vive totale, en octets.
    pub memoire_vive: u64,
    /// Ollama trouvé sur le disque (même s'il n'est pas lancé).
    pub ollama_installe: bool,
}

/// Nom de fabricant lisible à partir du nom de la carte et du fournisseur du pilote.
pub fn fabricant(nom: &str, fournisseur: &str) -> String {
    let texte = format!("{nom} {fournisseur}").to_lowercase();
    if texte.contains("nvidia") || texte.contains("geforce") || texte.contains("quadro") {
        "NVIDIA".into()
    } else if texte.contains("amd") || texte.contains("radeon") || texte.contains("advanced micro")
    {
        "AMD".into()
    } else if texte.contains("intel") {
        "Intel".into()
    } else {
        fournisseur.trim().to_string()
    }
}

/// Cartes virtuelles (bureau à distance, pilote de base) : sans intérêt pour l'IA.
fn est_virtuelle(nom: &str) -> bool {
    let n = nom.to_lowercase();
    [
        "basic display",
        "basic render",
        "remote",
        "virtual",
        "parsec",
        "hyper-v",
    ]
    .iter()
    .any(|m| n.contains(m))
}

#[cfg(windows)]
mod windows {
    use super::*;
    use windows_sys::Win32::System::Registry::{
        HKEY, HKEY_LOCAL_MACHINE, KEY_READ, RRF_RT_ANY, RegCloseKey, RegEnumKeyExW, RegGetValueW,
        RegOpenKeyExW,
    };
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};

    const CLASSE_AFFICHAGE: &str =
        r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}";

    fn large(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Lit une valeur brute (texte ou nombre) sous une clé ; `None` si absente.
    fn valeur(cle: HKEY, nom: &str) -> Option<Vec<u8>> {
        let nom = large(nom);
        let mut taille: u32 = 0;
        // SAFETY : premier appel pour connaître la taille, sans tampon.
        let r = unsafe {
            RegGetValueW(
                cle,
                std::ptr::null(),
                nom.as_ptr(),
                RRF_RT_ANY,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                &mut taille,
            )
        };
        if r != 0 || taille == 0 {
            return None;
        }
        let mut tampon = vec![0u8; taille as usize];
        // SAFETY : le tampon a la taille annoncée par le premier appel.
        let r = unsafe {
            RegGetValueW(
                cle,
                std::ptr::null(),
                nom.as_ptr(),
                RRF_RT_ANY,
                std::ptr::null_mut(),
                tampon.as_mut_ptr().cast(),
                &mut taille,
            )
        };
        if r != 0 {
            return None;
        }
        tampon.truncate(taille as usize);
        Some(tampon)
    }

    fn texte(cle: HKEY, nom: &str) -> Option<String> {
        let octets = valeur(cle, nom)?;
        let mots: Vec<u16> = octets
            .as_chunks::<2>()
            .0
            .iter()
            .map(|c| u16::from_le_bytes(*c))
            .collect();
        let fin = mots.iter().position(|&m| m == 0).unwrap_or(mots.len());
        Some(String::from_utf16_lossy(&mots[..fin]))
    }

    fn nombre(cle: HKEY, nom: &str) -> Option<u64> {
        let o = valeur(cle, nom)?;
        match o.len() {
            8 => Some(u64::from_le_bytes(o[..8].try_into().ok()?)),
            4 => Some(u32::from_le_bytes(o[..4].try_into().ok()?) as u64),
            _ => None,
        }
    }

    pub fn cartes() -> Vec<CarteGraphique> {
        let mut resultat = Vec::new();
        let mut classe: HKEY = std::ptr::null_mut();
        let chemin = large(CLASSE_AFFICHAGE);
        // SAFETY : ouverture en lecture seule, fermée en fin de fonction.
        if unsafe {
            RegOpenKeyExW(
                HKEY_LOCAL_MACHINE,
                chemin.as_ptr(),
                0,
                KEY_READ,
                &mut classe,
            )
        } != 0
        {
            return resultat;
        }
        for index in 0..32u32 {
            let mut nom = [0u16; 256];
            let mut longueur = nom.len() as u32;
            // SAFETY : tampon de 256 caractères, longueur indiquée.
            let r = unsafe {
                RegEnumKeyExW(
                    classe,
                    index,
                    nom.as_mut_ptr(),
                    &mut longueur,
                    std::ptr::null(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                )
            };
            if r != 0 {
                break;
            }
            let mut sous: HKEY = std::ptr::null_mut();
            // SAFETY : `nom` est terminé par un zéro (tampon initialisé à zéro).
            if unsafe { RegOpenKeyExW(classe, nom.as_ptr(), 0, KEY_READ, &mut sous) } != 0 {
                continue;
            }
            if let Some(description) = texte(sous, "DriverDesc") {
                let fournisseur = texte(sous, "ProviderName").unwrap_or_default();
                let memoire = nombre(sous, "HardwareInformation.qwMemorySize")
                    .or_else(|| nombre(sous, "HardwareInformation.MemorySize"))
                    .unwrap_or(0);
                if !est_virtuelle(&description) {
                    resultat.push(CarteGraphique {
                        fabricant: fabricant(&description, &fournisseur),
                        nom: description,
                        memoire,
                    });
                }
            }
            // SAFETY : clé ouverte juste au-dessus.
            unsafe { RegCloseKey(sous) };
        }
        // SAFETY : clé ouverte au début de la fonction.
        unsafe { RegCloseKey(classe) };
        resultat.dedup();
        resultat
    }

    pub fn memoire_vive() -> u64 {
        // SAFETY : structure initialisée à zéro, taille renseignée comme l'exige l'API.
        unsafe {
            let mut etat: MEMORYSTATUSEX = std::mem::zeroed();
            etat.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
            if GlobalMemoryStatusEx(&mut etat) != 0 {
                etat.ullTotalPhys
            } else {
                0
            }
        }
    }
}

fn ollama_installe() -> bool {
    let mut chemins = Vec::new();
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        chemins.push(std::path::PathBuf::from(local).join(r"Programs\Ollama\ollama.exe"));
    }
    if let Ok(programmes) = std::env::var("ProgramFiles") {
        chemins.push(std::path::PathBuf::from(programmes).join(r"Ollama\ollama.exe"));
    }
    if chemins.iter().any(|c| c.exists()) {
        return true;
    }
    // Installé ailleurs mais présent dans le PATH.
    std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).any(|d| d.join("ollama.exe").exists()))
        .unwrap_or(false)
}

#[tauri::command]
pub fn detecter_materiel() -> Materiel {
    #[cfg(windows)]
    let (cartes, memoire_vive) = (windows::cartes(), windows::memoire_vive());
    #[cfg(not(windows))]
    let (cartes, memoire_vive) = (Vec::new(), 0);
    Materiel {
        cartes,
        memoire_vive,
        ollama_installe: ollama_installe(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fabricants() {
        assert_eq!(fabricant("NVIDIA GeForce GTX 1060 6GB", "NVIDIA"), "NVIDIA");
        assert_eq!(
            fabricant("AMD Radeon RX 7800 XT", "Advanced Micro Devices, Inc."),
            "AMD"
        );
        assert_eq!(
            fabricant("Intel(R) UHD Graphics 630", "Intel Corporation"),
            "Intel"
        );
    }

    #[test]
    fn cartes_virtuelles() {
        assert!(est_virtuelle("Microsoft Basic Display Adapter"));
        assert!(!est_virtuelle("NVIDIA GeForce RTX 4070"));
    }

    #[cfg(windows)]
    #[test]
    fn detection_sans_erreur() {
        let m = detecter_materiel();
        assert!(m.memoire_vive > 0);
    }
}
