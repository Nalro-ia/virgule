// Seconde passe Grammalecte : on retouche provisoirement le paragraphe, on le réanalyse,
// et on garde les nouvelles fautes de conjugaison et de mode, replacées dans le texte
// d'origine. Trois retouches :
// - un nom pas accordé (« Les enfant dorme ») : Grammalecte ne voit pas le sujet au
//   pluriel et laisse passer le verbe ; on met le nom au pluriel ;
// - un « que » qui demande le subjonctif sans que Grammalecte le voie (« il faut que tu
//   ailles le voir et que tu lui dis », « je ne crois pas qu'il peut ») : on glisse
//   « il faut » devant, ce que Grammalecte sait vérifier ;
// - « elle c'est trompé » : une fois « s'est » rétabli, le participe se vérifie.

import type { ErreurBrute } from "./grammalecte.ts";

export interface Preparation {
  /** Paragraphe retouché (noms mis au pluriel, « il faut » ajouté). */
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

/** Ce qui annonce le subjonctif pour un « que » coordonné plus loin dans la phrase. */
const DECLENCHEUR_SUBJONCTIF =
  /(?:(?:^|[,;] ?)bien|(?:^|[^\p{L}])(?<!sans )(?<!même )(?:faut|faudrait|faudra|fallait|pour|afin|avant|sans|moins|veux|veut|voulons|voulez|veulent|voudrais|voudrait|souhaite|souhaites|souhaitons|souhaitez|souhaitent|souhaiterais|souhaiterait|aimerais|aimerait|exige|exigent|demande|demandent|important|nécessaire|essentiel|indispensable|préférable|mieux|doute|doutes|doutent|attends|attend|attendre|ordonne|propose|suggère|regrette|crains|craint|peur|content|contente|heureux|heureuse|ravi|ravie|dommage|normal|possible|impossible|temps)) qu(?:e |'|’)/iu;

/** « que » à faire précéder de « il faut » : la position de « que » dans le paragraphe. */
function positionsQueSubjonctif(paragraphe: string): number[] {
  const positions: number[] = [];
  // Coordination : « … il faut que A et que B » (même phrase).
  for (const m of paragraphe.matchAll(/(?<=(?:^|[^\p{L}])(?:et|ou|mais|puis),? )qu(?=e |'|’)/giu)) {
    const debutPhrase = Math.max(0, ...[".", "!", "?", ";"].map((c) => paragraphe.lastIndexOf(c, m.index) + 1));
    if (DECLENCHEUR_SUBJONCTIF.test(paragraphe.slice(debutPhrase, m.index))) positions.push(m.index);
  }
  // Opinion niée ou doute : « je ne crois pas qu'il peut », « je doute qu'il vient ».
  for (const m of paragraphe.matchAll(/(?<=(?:^|[^\p{L}])(?:ne (?:crois|croit|croyons|croyez|croient|pense|penses|pensons|pensez|pensent|suis|sommes|trouve|trouvons) (?:pas|plus|guère)(?: (?:sûr|sûre|sûrs|certain|certaine|certains))?|(?<!sans |se |me |te |nous |vous )(?:doute|doutes|doutons|doutez|doutent)) )qu(?=e |'|’)/giu)) {
    positions.push(m.index);
  }
  return positions;
}

/** « c' » pris pour « s' » : même longueur, les positions ne bougent pas. */
function cPourS(e: ErreurBrute, paragraphe: string): boolean {
  return /^c['’]$/iu.test(paragraphe.slice(e.debut, e.fin)) && /^s['’]$/iu.test(e.suggestions[0] ?? "");
}

/** Prépare la seconde passe ; `null` s'il n'y a rien à retoucher. */
export function preparerSecondePasse(paragraphe: string, erreurs: ErreurBrute[]): Preparation | null {
  const fixes = [
    ...erreurs
      .map((e) => ({ position: e.fin, ajout: ajoutPluriel(e, paragraphe) }))
      .filter((x): x is { position: number; ajout: string } => x.ajout !== null),
    ...positionsQueSubjonctif(paragraphe).map((position) => ({ position, ajout: "il faut " })),
  ].sort((a, b) => a.position - b.position);
  const cEnS = erreurs.filter((e) => cPourS(e, paragraphe));
  for (const e of cEnS) paragraphe = `${paragraphe.slice(0, e.debut)}s${paragraphe.slice(e.debut + 1)}`;
  if (!fixes.length && !cEnS.length) return null;
  let texte = "";
  let curseur = 0;
  const ajouts: Preparation["ajouts"] = [];
  for (const { position, ajout } of fixes) {
    if (position < curseur) continue;
    texte += paragraphe.slice(curseur, position);
    ajouts.push({ position: texte.length, longueur: ajout.length });
    texte += ajout;
    curseur = position;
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
    if (e.type !== "conj" && e.type !== "vmode" && e.type !== "ppas") continue;
    const debut = versOrigine(e.debut, preparation.ajouts);
    const fin = versOrigine(e.fin, preparation.ajouts);
    if (debut === null || fin === null || fin <= debut) continue;
    if (premieres.some((p) => p.debut < fin && debut < p.fin)) continue;
    // Futur ou conditionnel après une opinion niée (« je ne pense pas qu'il gagnera ») : admis.
    if (e.type === "vmode" && /r(?:ai|as|a|ons|ez|ont|ais|ait|ions|iez|aient)$/u.test(preparation.texte.slice(e.debut, e.fin))) continue;
    nouvelles.push({ ...e, debut, fin, regle: e.regle.startsWith("virgule_") ? e.regle : `${e.regle}__seconde_passe` });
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
