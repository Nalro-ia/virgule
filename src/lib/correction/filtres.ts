// Filtres appliqués aux signalements avant affichage : dictionnaire personnel, règles
// désactivées et fautes ignorées pendant la séance.

import type { Signalement } from "./signalement.ts";

export interface Exclusions {
  /** Mots du dictionnaire personnel. */
  dictionnaire: ReadonlySet<string>;
  /** Identifiants de règles désactivées dans les réglages. */
  reglesIgnorees: ReadonlySet<string>;
  /** Fautes ignorées pendant la séance (voir `cleOccurrence`). */
  occurrencesIgnorees: ReadonlySet<string>;
}

/** Une faute ignorée l'est pour ce mot et cette règle, où qu'ils apparaissent. */
export function cleOccurrence(s: Signalement, texte: string): string {
  return `${s.regle}|${texte.slice(s.debut, s.fin)}`;
}

/**
 * Un mot du dictionnaire personnel est accepté tel qu'il y est écrit, ou avec une
 * majuscule initiale (début de phrase) : « tauri » accepte « Tauri », pas l'inverse.
 */
export function dansDictionnaire(mot: string, dictionnaire: ReadonlySet<string>): boolean {
  if (dictionnaire.has(mot)) return true;
  const minuscule = mot.charAt(0).toLowerCase() + mot.slice(1);
  return minuscule !== mot && dictionnaire.has(minuscule);
}

export function filtrer(signalements: Signalement[], texte: string, exclusions: Exclusions): Signalement[] {
  return signalements.filter((s) => {
    if (exclusions.reglesIgnorees.has(s.regle)) return false;
    if (s.regle === "ortho" && dansDictionnaire(texte.slice(s.debut, s.fin), exclusions.dictionnaire)) return false;
    return !exclusions.occurrencesIgnorees.has(cleOccurrence(s, texte));
  });
}
