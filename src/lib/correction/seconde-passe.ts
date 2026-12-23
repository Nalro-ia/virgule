// Seconde passe Grammalecte : on retouche provisoirement le paragraphe, on le réanalyse,
// et on garde les nouvelles fautes de conjugaison et de mode, replacées dans le texte
// d'origine. Retouches :
// - un nom pas accordé (« Les enfant dorme ») : Grammalecte ne voit pas le sujet au
//   pluriel et laisse passer le verbe ; on met le nom au pluriel ;
// - un « que » qui demande le subjonctif sans que Grammalecte le voie (« il faut que tu
//   ailles le voir et que tu lui dis », « je ne crois pas qu'il peut ») : on glisse
//   « il faut » devant, ce que Grammalecte sait vérifier ;
// - un mot inconnu ou confondu dont la correction est claire (« Jai pas dormis », « elle c'est
//   trompé ») : tant qu'il reste, Grammalecte ne comprend pas la suite de la phrase.

import type { ErreurBrute } from "./grammalecte.ts";
import { distance, trierSuggestions } from "./suggestions.ts";

/** Un morceau remplacé : sa place dans le paragraphe d'origine, puis dans le texte retouché. */
interface Retouche {
  debut: number;
  fin: number;
  debutTexte: number;
  finTexte: number;
  /** Mot inconnu deviné : trop incertain pour commander un accord. */
  devine?: string;
}

export interface Preparation {
  /** Phrases retouchées (noms mis au pluriel, mots rétablis, « il faut » ajouté). */
  texte: string;
  /** Où elles commencent dans le paragraphe d'origine. */
  depart: number;
  retouches: Retouche[];
}

/** Une faute d'accord de nombre dont la suggestion ajoute seulement un « s » ou un « x ». */
function ajoutPluriel(e: ErreurBrute, paragraphe: string): string | null {
  if (e.type !== "gn" || e.suggestions.length === 0 || /^au$/i.test(paragraphe.slice(e.debut, e.fin))) return null;
  const mot = paragraphe.slice(e.debut, e.fin);
  const s = e.suggestions[0];
  return s === `${mot}s` || s === `${mot}x` ? s.slice(mot.length) : null;
}

/** Types de fautes gardés à la seconde passe. */
const RELUES = new Set(["conj", "vmode", "ppas", "infi"]);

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

/** Écart maximal entre un mot inconnu et sa correction pour s'y fier. */
const ECART_CLAIR = 0.7;

/** Remplacement assez sûr pour relire la phrase avec (rien n'est corrigé dans le texte de l'utilisateur). */
function remplacementClair(e: ErreurBrute, paragraphe: string): string | null {
  const mot = paragraphe.slice(e.debut, e.fin);
  if (e.type === "ortho") {
    if (e.prioritaire) return e.prioritaire;
    if (/^\p{Lu}/u.test(mot) && !/(?:^|[.!?…]\s+)$/u.test(paragraphe.slice(0, e.debut))) return null; // un nom propre
    const s = trierSuggestions(mot, e.suggestions, e.favorables)[0];
    return s && !s.includes(" ") && distance(mot, s) <= ECART_CLAIR ? s : null;
  }
  // « on » pris pour « ont » : souvent l'effet d'une autre faute (« On ta dit »).
  if ((e.type === "conf" || /_conf_c_s_/.test(e.regle)) && e.suggestions.length === 1 && !/ont_on_/.test(e.regle)) return e.suggestions[0] || null;
  const ajout = ajoutPluriel(e, paragraphe);
  return ajout === null ? null : mot + ajout;
}

/** Prépare la seconde passe ; `null` s'il n'y a rien à retoucher. */
export function preparerSecondePasse(paragraphe: string, erreurs: ErreurBrute[]): Preparation | null {
  const fixes = [
    ...erreurs.flatMap((e) => {
      const par = remplacementClair(e, paragraphe);
      return par === null ? [] : [{ debut: e.debut, fin: e.fin, par, devine: e.type === "ortho" ? par : undefined }];
    }),
    ...positionsQueSubjonctif(paragraphe).map((position) => ({ debut: position, fin: position, par: "il faut ", devine: undefined })),
  ].sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  if (!fixes.length) return null;
  // Seules les phrases retouchées sont relues : la seconde passe reste rapide sur un long paragraphe.
  const bornes = [...paragraphe.matchAll(/[.!?…]\s+(?=[\p{Lu}«"])/gu)].map((m) => m.index + m[0].length);
  const depart = bornes.findLast((b) => b <= fixes[0].debut) ?? 0;
  const arrivee = bornes.find((b) => b >= fixes[fixes.length - 1].fin) ?? paragraphe.length;
  let texte = "";
  let curseur = depart;
  const retouches: Retouche[] = [];
  for (const { debut, fin, par, devine } of fixes) {
    if (debut < curseur) continue;
    // Deux fautes collées : la seconde vient souvent de la première (« ma demander » : m'a demandé).
    const precedente = retouches.at(-1);
    if (precedente && precedente.fin < debut && debut < fin && /^\s$/.test(paragraphe.slice(precedente.fin, debut)) && !erreurs.some((e) => e.type === "ortho" && e.debut === debut)) continue;
    texte += paragraphe.slice(curseur, debut);
    retouches.push({ debut, fin, debutTexte: texte.length, finTexte: texte.length + par.length, devine });
    texte += par;
    curseur = fin;
  }
  texte += paragraphe.slice(curseur, arrivee);
  return { texte, depart, retouches };
}

/** Place d'une faute dans le paragraphe d'origine ; `null` si elle touche une retouche. */
function versOrigine(debut: number, fin: number, { depart, retouches }: Preparation): { debut: number; fin: number } | null {
  let decalage = -depart;
  for (const r of retouches) {
    if (debut < r.finTexte && r.debutTexte < fin) return null;
    if (r.finTexte <= debut) decalage += r.finTexte - r.debutTexte - (r.fin - r.debut);
  }
  return { debut: debut - decalage, fin: fin - decalage };
}

/**
 * Fautes de grammaire trouvées par la seconde passe et absentes de la première,
 * replacées dans le paragraphe d'origine.
 */
export function erreursSecondePasse(
  preparation: Preparation,
  premieres: ErreurBrute[],
  secondes: ErreurBrute[],
): ErreurBrute[] {
  const nouvelles: ErreurBrute[] = [];
  for (const e of secondes) {
    if (!RELUES.has(e.type)) continue;
    if (e.type === "ppas" && preparation.retouches.some((r) => r.devine && e.message.includes(`« ${r.devine} »`))) continue;
    const place = versOrigine(e.debut, e.fin, preparation);
    if (!place || place.fin <= place.debut) continue;
    const { debut, fin } = place;
    if (premieres.some((p) => p.debut < fin && debut < p.fin)) continue;
    // Futur ou conditionnel après une opinion niée (« je ne pense pas qu'il gagnera ») : admis.
    if (e.type === "vmode" && /r(?:ai|as|a|ons|ez|ont|ais|ait|ions|iez|aient)$/u.test(preparation.texte.slice(e.debut, e.fin))) continue;
    nouvelles.push({ ...e, debut, fin, regle: e.regle.startsWith("virgule_") ? e.regle : `${e.regle}__seconde_passe` });
  }
  return nouvelles;
}

/** Vrai si deux erreurs se touchent. */
const chevauche = (a: ErreurBrute, b: ErreurBrute) => a.debut < b.fin && b.debut < a.fin;

/**
 * Bilan des deux passes. Une faute de grammaire vue différemment à la seconde passe prend sa
 * place : la première lisait une phrase incomprise (« Jai pas dormis » : « dormit », puis « dormi »).
 * Collée à un mot rétabli et disparue ensuite, elle n'existait pas (« ils on mangé »).
 */
export function reunirPasses(preparation: Preparation, premieres: ErreurBrute[], secondes: ErreurBrute[]): ErreurBrute[] {
  const revues = erreursSecondePasse(preparation, premieres.filter((e) => !revisable(e, preparation)), secondes).filter(
    // Même faute, même correction : la première suffit.
    (r) => !premieres.some((e) => e.debut === r.debut && e.fin === r.fin && e.suggestions[0] === r.suggestions[0]),
  );
  const illusoire = (e: ErreurBrute) => {
    const r = preparation.retouches.find((x) => x.fin > x.debut && x.fin === e.debut - 1);
    if (!r) return false;
    const debut = r.finTexte + 1;
    return !secondes.some((s) => s.debut < debut + e.fin - e.debut && s.fin > debut);
  };
  return [...premieres.filter((e) => !revisable(e, preparation) || !(revues.some((r) => chevauche(r, e)) || illusoire(e))), ...revues];
}

/** Faute de grammaire de la première passe qui n'a pas servi de retouche. */
const revisable = (e: ErreurBrute, preparation: Preparation) =>
  (RELUES.has(e.type) || e.type === "conf") && !preparation.retouches.some((r) => r.debut < e.fin && e.debut < r.fin);

/** Version synchrone pour les outils (corpus) : première passe, puis seconde si utile. */
export function analyserAvecSecondePasse(
  paragraphe: string,
  analyser: (p: string) => ErreurBrute[],
): ErreurBrute[] {
  const premieres = analyser(paragraphe);
  const prep = preparerSecondePasse(paragraphe, premieres);
  return prep ? reunirPasses(prep, premieres, analyser(prep.texte)) : premieres;
}
