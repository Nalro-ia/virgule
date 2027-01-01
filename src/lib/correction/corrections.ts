// Application des corrections et choix des corrections « évidentes ».

import type { Signalement } from "./signalement.ts";

export interface Correction {
  debut: number;
  fin: number;
  par: string;
}

/**
 * Correction sans hésitation : confiance haute, et une seule suggestion ou une première
 * suggestion de grammaire pour laquelle deux sources votent, sans rivale (« il a mit » → « mis »).
 */
const nette = (s: Signalement) => s.confiance === "haute" && !s.prudent && (s.suggestions.length === 1 || s.accord === true);

/**
 * Homophone ou mot étonnant vu par le seul modèle à côté d'une faute : il lit la phrase avec cette faute et peut
 * accuser le mot juste (« Tu es faim » → « fin »). Il n'empêche pas de corriger la vraie faute.
 */
const trompeParVoisin = (s: Signalement) => /^modele_(?:homophones|mots|fautes|gestes|ne)$/.test(s.regle) && s.sources.length === 1;

/** Deux retouches de typographie côte à côte (« ! » et la majuscule qui suit) ne se gênent pas. */
const typographieVoisine = (a: Signalement, b: Signalement) =>
  a.famille === "typographie" && b.famille === "typographie" && (a.fin <= b.debut || b.fin <= a.debut);

/**
 * Signalements applicables d'office : correction nette, sans
 * chevauchement ni voisin immédiat. Grammalecte signale souvent les deux mots d'un
 * désaccord, et appliquer les deux suggestions déplacerait la faute au lieu de la
 * corriger (« ils allait » → « il allaient »).
 */
export function evidentes(signalements: Signalement[]): Signalement[] {
  return signalements.filter(
    (s) =>
      nette(s) &&
      !signalements.some((autre) => autre !== s && !typographieVoisine(s, autre) && !(s.sources.length >= 2 && trompeParVoisin(autre)) && autre.debut <= s.fin + 1 && autre.fin + 1 >= s.debut),
  );
}

/** Passage où les sources hésitent : la suite des passes n'y touche pas d'office. */
export interface Passage {
  debut: number;
  fin: number;
}

/** Fautes vues mais laissées à l'utilisateur : plusieurs suggestions, ou une correction peu sûre. */
export function hesitations(signalements: Signalement[]): Passage[] {
  return signalements.filter((s) => !nette(s)).map(({ debut, fin }) => ({ debut, fin }));
}

/** Position des passages après l'application de `corrections`. */
export function decaler(passages: Passage[], corrections: Correction[]): Passage[] {
  return passages.map((p) => {
    const ecart = corrections.filter((c) => c.fin <= p.debut).reduce((n, c) => n + c.par.length - (c.fin - c.debut), 0);
    return { debut: p.debut + ecart, fin: p.fin + ecart };
  });
}

/** Applique des corrections, de la fin vers le début pour garder les positions valables. */
export function appliquer(texte: string, corrections: Correction[]): string {
  let resultat = texte;
  for (const c of [...corrections].sort((a, b) => b.debut - a.debut)) {
    resultat = resultat.slice(0, c.debut) + c.par + resultat.slice(c.fin);
  }
  return resultat;
}
