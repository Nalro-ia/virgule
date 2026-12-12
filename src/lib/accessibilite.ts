// Aides à l'accessibilité au clavier, sous forme d'actions Svelte (`use:`).

const FOCALISABLES =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function elements(racine: HTMLElement): HTMLElement[] {
  return [...racine.querySelectorAll<HTMLElement>(FOCALISABLES)].filter((e) => e.offsetParent !== null || e === document.activeElement);
}

/**
 * Boîte de dialogue modale : place le focus dedans à l'ouverture, garde Tab et
 * Maj+Tab à l'intérieur, et rend le focus à l'élément d'origine à la fermeture.
 */
export function piegeFocus(noeud: HTMLElement) {
  const origine = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  queueMicrotask(() => {
    if (!noeud.contains(document.activeElement)) (elements(noeud)[0] ?? noeud).focus();
  });
  function surTouche(e: KeyboardEvent) {
    if (e.key !== "Tab") return;
    const liste = elements(noeud);
    if (!liste.length) return;
    const premier = liste[0];
    const dernier = liste[liste.length - 1];
    if (e.shiftKey && document.activeElement === premier) {
      e.preventDefault();
      dernier.focus();
    } else if (!e.shiftKey && document.activeElement === dernier) {
      e.preventDefault();
      premier.focus();
    }
  }
  noeud.addEventListener("keydown", surTouche);
  return {
    destroy() {
      noeud.removeEventListener("keydown", surTouche);
      if (origine?.isConnected) origine.focus();
    },
  };
}

/**
 * Menu : focus sur le premier élément à l'ouverture ; flèches haut et bas pour se
 * déplacer ; le focus revient à l'origine à la fermeture.
 */
export function menuClavier(noeud: HTMLElement) {
  const origine = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  queueMicrotask(() => elements(noeud)[0]?.focus());
  function surTouche(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const liste = elements(noeud);
    const i = liste.indexOf(document.activeElement as HTMLElement);
    const suivant = e.key === "ArrowDown" ? (i + 1) % liste.length : (i - 1 + liste.length) % liste.length;
    e.preventDefault();
    liste[suivant]?.focus();
  }
  noeud.addEventListener("keydown", surTouche);
  return {
    destroy() {
      noeud.removeEventListener("keydown", surTouche);
      if (origine?.isConnected) origine.focus();
    },
  };
}
