// Seconde passe Grammalecte : quand un nom n'est pas accordé (« Les enfant dorme »),
// Grammalecte ne voit pas le sujet au pluriel et laisse passer le verbe. On corrige
// provisoirement le nombre des noms, on réanalyse le paragraphe, et on garde les
// nouvelles fautes de conjugaison, replacées dans le texte d'origine.

import type { ErreurBrute } from "./grammalecte.ts";

export interface Preparation {
  /** Paragraphe avec les noms mis au pluriel. */
  texte: string;
  /** Ajouts faits : position dans le texte corrigé, et longueur ajoutée. */
  ajouts: { position: number; longueur: number }[];
}

/** Une faute d'accord de nombre dont la suggestion ajoute seulement un « s » ou un « x ». */
function ajoutPluriel(e: ErreurBrute, paragraphe: string): string | null {
  if (e.type !== "gn" || e.suggestions.length === 0) return null;
  const mot = paragraphe.slice(e.debut, e.fin);
  const s = e.suggestions[0];
  return s === `${mot}s` || s === `${mot}x` ? s.slice(mot.length) : null;
}

/** Prépare la seconde passe ; `null` si aucun nom n'est à mettre au pluriel. */
export function preparerSecondePasse(paragraphe: string, erreurs: ErreurBrute[]): Preparation | null {
  const fixes = erreurs
    .map((e) => ({ e, ajout: ajoutPluriel(e, paragraphe) }))
    .filter((x): x is { e: ErreurBrute; ajout: string } => x.ajout !== null)
    .sort((a, b) => a.e.fin - b.e.fin);
  if (!fixes.length) return null;
  let texte = "";
  let curseur = 0;
  const ajouts: Preparation["ajouts"] = [];
  for (const { e, ajout } of fixes) {
    if (e.fin < curseur) continue;
    texte += paragraphe.slice(curseur, e.fin);
    ajouts.push({ position: texte.length, longueur: ajout.length });
    texte += ajout;
    curseur = e.fin;
  }
  texte += paragraphe.slice(curseur);
  return { texte, ajouts };
}

/** Position dans le paragraphe d'origine ; `null` si elle tombe dans un ajout. */
function versOrigine(position: number, ajouts: Preparation["ajouts"]): number | null {
  let decalage = 0;
  for (const a of ajouts) {
    if (position <= a.position) break;
    if (position < a.position + a.longueur) return null;
    decalage += a.longueur;
  }
  return position - decalage;
}

/**
 * Fautes de conjugaison trouvées par la seconde passe et absentes de la première,
 * replacées dans le paragraphe d'origine.
 */
export function erreursSecondePasse(
  preparation: Preparation,
  premieres: ErreurBrute[],
  secondes: ErreurBrute[],
): ErreurBrute[] {
  const nouvelles: ErreurBrute[] = [];
  for (const e of secondes) {
    if (e.type !== "conj") continue;
    const debut = versOrigine(e.debut, preparation.ajouts);
    const fin = versOrigine(e.fin, preparation.ajouts);
    if (debut === null || fin === null || fin <= debut) continue;
    if (premieres.some((p) => p.debut < fin && debut < p.fin)) continue;
    nouvelles.push({ ...e, debut, fin, regle: `${e.regle}__seconde_passe` });
  }
  return nouvelles;
}

/** Version synchrone pour les outils (corpus) : première passe, puis seconde si utile. */
export function analyserAvecSecondePasse(
  paragraphe: string,
  analyser: (p: string) => ErreurBrute[],
): ErreurBrute[] {
  const premieres = analyser(paragraphe);
  const prep = preparerSecondePasse(paragraphe, premieres);
  return prep ? [...premieres, ...erreursSecondePasse(prep, premieres, analyser(prep.texte))] : premieres;
}
