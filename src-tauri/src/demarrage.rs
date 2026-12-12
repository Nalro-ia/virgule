//! Démarrage automatique avec Windows (réglage « Lancer Virgule au démarrage »).
//!
//! Une valeur « Virgule » dans `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run`
//! lance l'application à l'ouverture de session, avec l'argument `--arriere-plan` : la
//! fenêtre reste cachée, seule l'icône de notification apparaît. Aucun droit
//! d'administrateur n'est nécessaire.

/// Argument passé au lancement automatique : ne pas montrer la fenêtre.
pub const ARG_ARRIERE_PLAN: &str = "--arriere-plan";

/// Ligne de commande enregistrée : chemin de l'exécutable entre guillemets, puis l'argument.
pub fn commande(exe: &str) -> String {
    format!("\"{exe}\" {ARG_ARRIERE_PLAN}")
}

#[cfg(windows)]
mod windows {
    use windows_sys::Win32::Foundation::ERROR_FILE_NOT_FOUND;
    use windows_sys::Win32::System::Registry::{
        HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_SZ, RegCloseKey, RegDeleteValueW,
        RegOpenKeyExW, RegSetValueExW,
    };

    fn large(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    const CLE_RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    const NOM: &str = "Virgule";

    pub fn appliquer(actif: bool) -> Result<(), String> {
        let mut cle: HKEY = std::ptr::null_mut();
        let chemin = large(CLE_RUN);
        // SAFETY : appels Win32 avec des chaînes terminées par zéro qui vivent pendant l'appel.
        unsafe {
            if RegOpenKeyExW(
                HKEY_CURRENT_USER,
                chemin.as_ptr(),
                0,
                KEY_SET_VALUE,
                &mut cle,
            ) != 0
            {
                return Err("Impossible d'ouvrir la clé de démarrage de Windows.".into());
            }
            let nom = large(NOM);
            let resultat = if actif {
                let exe = std::env::current_exe().map_err(|e| e.to_string())?;
                let valeur = large(&super::commande(&exe.to_string_lossy()));
                RegSetValueExW(
                    cle,
                    nom.as_ptr(),
                    0,
                    REG_SZ,
                    valeur.as_ptr().cast(),
                    (valeur.len() * 2) as u32,
                )
            } else {
                match RegDeleteValueW(cle, nom.as_ptr()) {
                    ERROR_FILE_NOT_FOUND => 0,
                    code => code,
                }
            };
            RegCloseKey(cle);
            if resultat != 0 {
                return Err("Impossible de modifier le démarrage automatique.".into());
            }
        }
        Ok(())
    }
}

/// Active ou retire le lancement de Virgule à l'ouverture de session.
pub fn appliquer(actif: bool) -> Result<(), String> {
    #[cfg(windows)]
    return windows::appliquer(actif);
    #[cfg(not(windows))]
    {
        let _ = actif;
        Err("Le démarrage automatique n'est disponible que sous Windows pour l'instant.".into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn commande_entre_guillemets() {
        assert_eq!(
            commande(r"C:\Program Files\Virgule\virgule.exe"),
            r#""C:\Program Files\Virgule\virgule.exe" --arriere-plan"#
        );
    }
}
