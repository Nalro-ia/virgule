//! Accès à Windows : fenêtre active, touches simulées, presse-papiers.
//!
//! Les poignées de fenêtre (HWND) sont manipulées sous forme d'entiers (`isize`) pour
//! pouvoir circuler entre les fils d'exécution.

use std::thread::sleep;
use std::time::{Duration, Instant};

#[cfg(windows)]
use windows_sys::Win32::{
    System::DataExchange::GetClipboardSequenceNumber,
    System::Threading::{AttachThreadInput, GetCurrentThreadId},
    UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, SendInput,
        VK_CONTROL, VK_LWIN, VK_MENU, VK_RWIN, VK_SHIFT,
    },
    UI::WindowsAndMessaging::{
        BringWindowToTop, GetClassNameW, GetForegroundWindow, GetWindowThreadProcessId, IsIconic,
        SW_RESTORE, SetForegroundWindow, ShowWindow,
    },
};

/// Classes de fenêtre des terminaux : on n'y simule jamais Ctrl+C, qui interromprait
/// la commande en cours.
const CLASSES_TERMINAL: &[&str] = &[
    "ConsoleWindowClass",            // console Windows classique
    "CASCADIA_HOSTING_WINDOW_CLASS", // Windows Terminal
    "mintty",                        // Git Bash, Cygwin
    "PuTTY",
    "VirtualConsoleClass", // ConEmu
];

#[cfg(windows)]
pub fn fenetre_active() -> isize {
    unsafe { GetForegroundWindow() as isize }
}

#[cfg(windows)]
fn classe_fenetre(hwnd: isize) -> String {
    let mut tampon = [0u16; 256];
    let n = unsafe { GetClassNameW(hwnd as _, tampon.as_mut_ptr(), tampon.len() as i32) };
    String::from_utf16_lossy(&tampon[..n.max(0) as usize])
}

#[cfg(windows)]
pub fn est_terminal(hwnd: isize) -> bool {
    let classe = classe_fenetre(hwnd);
    CLASSES_TERMINAL.iter().any(|c| *c == classe)
}

/// Attend que Ctrl, Alt, Maj et Windows soient relâchés : sinon la touche simulée
/// arriverait combinée avec eux (Ctrl+Alt+C au lieu de Ctrl+C).
#[cfg(windows)]
pub fn attendre_relachement(delai_max: Duration) {
    let debut = Instant::now();
    let enfoncee = |vk: u16| unsafe { (GetAsyncKeyState(vk as i32) as u16 & 0x8000) != 0 };
    while debut.elapsed() < delai_max {
        if ![VK_CONTROL, VK_MENU, VK_SHIFT, VK_LWIN, VK_RWIN]
            .iter()
            .any(|&vk| enfoncee(vk))
        {
            return;
        }
        sleep(Duration::from_millis(10));
    }
}

#[cfg(windows)]
fn touche(vk: u16, relachee: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: if relachee { KEYEVENTF_KEYUP } else { 0 },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

/// Simule Ctrl + une lettre (« C » pour copier, « V » pour coller).
#[cfg(windows)]
pub fn ctrl_plus(lettre: u8) {
    let vk = lettre.to_ascii_uppercase() as u16;
    let sequence = [
        touche(VK_CONTROL, false),
        touche(vk, false),
        touche(vk, true),
        touche(VK_CONTROL, true),
    ];
    unsafe {
        SendInput(
            sequence.len() as u32,
            sequence.as_ptr(),
            std::mem::size_of::<INPUT>() as i32,
        );
    }
}

#[cfg(windows)]
pub fn numero_presse_papiers() -> u32 {
    unsafe { GetClipboardSequenceNumber() }
}

/// Met une fenêtre au premier plan. Windows refuse `SetForegroundWindow` à un processus
/// qui n'a pas reçu la dernière action de l'utilisateur : on rattache brièvement notre
/// fil à celui de la fenêtre active pour lever ce refus.
#[cfg(windows)]
pub fn mettre_au_premier_plan(hwnd: isize) {
    unsafe {
        let cible = hwnd as _;
        if IsIconic(cible) != 0 {
            ShowWindow(cible, SW_RESTORE);
        }
        let active = GetForegroundWindow();
        let fil_actif = GetWindowThreadProcessId(active, std::ptr::null_mut());
        let notre_fil = GetCurrentThreadId();
        let rattache = fil_actif != 0 && fil_actif != notre_fil;
        if rattache {
            AttachThreadInput(notre_fil, fil_actif, 1);
        }
        BringWindowToTop(cible);
        SetForegroundWindow(cible);
        if rattache {
            AttachThreadInput(notre_fil, fil_actif, 0);
        }
    }
}

fn lire_presse_papiers() -> Option<String> {
    arboard::Clipboard::new().ok()?.get_text().ok()
}

fn ecrire_presse_papiers(texte: &str) -> Result<(), String> {
    arboard::Clipboard::new()
        .and_then(|mut p| p.set_text(texte.to_owned()))
        .map_err(|e| format!("Le presse-papiers est indisponible : {e}"))
}

fn restaurer_presse_papiers(ancien: Option<String>) {
    if let Ok(mut p) = arboard::Clipboard::new() {
        let _ = match ancien {
            Some(texte) => p.set_text(texte),
            None => p.clear(),
        };
    }
}

/// Copie la sélection de la fenêtre active et rend son texte, sans toucher durablement
/// au presse-papiers. `None` si rien n'était sélectionné.
#[cfg(windows)]
pub fn copier_selection(hwnd: isize) -> Option<String> {
    if est_terminal(hwnd) {
        return None;
    }
    attendre_relachement(Duration::from_secs(2));
    let ancien = lire_presse_papiers();
    let numero = numero_presse_papiers();
    ctrl_plus(b'C');
    // Si le numéro de séquence ne change pas dans la seconde, rien n'était sélectionné.
    let debut = Instant::now();
    while numero_presse_papiers() == numero {
        if debut.elapsed() > Duration::from_millis(1000) {
            return None;
        }
        sleep(Duration::from_millis(15));
    }
    sleep(Duration::from_millis(30)); // laisse l'application finir d'écrire
    let texte = lire_presse_papiers();
    restaurer_presse_papiers(ancien);
    texte.filter(|t| !t.is_empty())
}

/// Colle `texte` dans la fenêtre `hwnd` à la place de sa sélection, puis remet le
/// presse-papiers d'origine.
#[cfg(windows)]
pub fn coller_dans(hwnd: isize, texte: &str) -> Result<(), String> {
    let ancien = lire_presse_papiers();
    ecrire_presse_papiers(texte)?;
    mettre_au_premier_plan(hwnd);
    sleep(Duration::from_millis(120));
    ctrl_plus(b'V');
    sleep(Duration::from_millis(300)); // laisse l'application lire le presse-papiers
    restaurer_presse_papiers(ancien);
    Ok(())
}

pub fn copier(texte: &str) -> Result<(), String> {
    ecrire_presse_papiers(texte)
}
