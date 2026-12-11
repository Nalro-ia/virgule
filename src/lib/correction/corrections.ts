// Application des corrections et choix des corrections « évidentes ».

import type { Signalement } from "./signalement.ts";

export interface Correction {
  debut: number;
  fin: number;
  par: string;
}

/**
 * Signalements applicables d'office : confiance haute, une seule suggestion, sans
 * chevauchement ni voisin immédiat. Grammalecte signale souvent les deux mots d'un
 * désaccord, et appliquer les deux suggestions déplacerait la faute au lieu de la
 * corriger (« ils allait » → « il allaient »).
 */
export function evidentes(signalements: Signalement[]): Signalement[] {
  return signalements.filter(
    (s) =>
      s.confiance === "haute" &&
      s.suggestions.length === 1 &&
      !signalements.some((autre) => autre !== s && autre.debut <= s.fin + 1 && autre.fin + 1 >= s.debut),
  );
}

/** Applique des corrections, de la fin vers le début pour garder les positions valables. */
export function appliquer(texte: string, corrections: Correction[]): string {
  let resultat = texte;
  for (const c of [...corrections].sort((a, b) => b.debut - a.debut)) {
    resultat = resultat.slice(0, c.debut) + c.par + resultat.slice(c.fin);
  }
  return resultat;
}
