// Constantes et petites fonctions partagées par le service de fond et la fenêtre de l'icône.

/** Nom sous lequel Virgule s'inscrit auprès du navigateur (voir src-tauri/src/extension.rs). */
export const NOM_HOTE = "io.github.nalro_ia.virgule";

/** Phrases simples pour chaque code d'erreur renvoyé par Virgule ou par le navigateur. */
export const MESSAGES = {
  "virgule-ferme": "Ouvre Virgule sur ton ordinateur pour corriger.",
  desactivee: "Dans Virgule, coche « Corriger aussi dans Chrome et Edge » (Réglages › Général).",
  "non-installe": "Virgule n'est pas installé, ou l'option « Corriger aussi dans Chrome et Edge » n'est pas cochée dans ses réglages.",
  "trop-long": "Texte trop long pour être corrigé ici : ouvre-le dans Virgule.",
  "delai-depasse": "Virgule a mis trop de temps à répondre.",
  "site-exclu": "Pour ta sécurité, Virgule ne corrige pas sur ce site.",
};

export function message(code) {
  return MESSAGES[code] ?? "Virgule n'a pas pu corriger ce texte.";
}

/** Motif d'autorisation d'un site : « https://exemple.fr/* ». `null` pour les pages spéciales. */
export function motifDuSite(adresse) {
  try {
    const u = new URL(adresse);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return `${u.protocol}//${u.hostname}/*`;
  } catch {
    return null;
  }
}
