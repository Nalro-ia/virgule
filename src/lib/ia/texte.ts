// Préparation des textes envoyés à l'IA et nettoyage de ses réponses.

/** Bloc de texte envoyé au modèle, avec les espaces et sauts de ligne qui l'entourent. */
export interface Bloc {
  /** Espaces et retours à la ligne avant le texte (rendus tels quels). */
  avant: string;
  texte: string;
  /** Espaces et retours à la ligne après le texte. */
  apres: string;
}

/** Taille visée d'un bloc : assez court pour un petit modèle, assez long pour le contexte. */
export const TAILLE_BLOC = 1500;

/**
 * Découpe un texte en blocs d'au plus `taille` caractères, sans couper un paragraphe
 * (sauf s'il dépasse seul la taille, auquel cas il est coupé entre deux phrases).
 * Les espaces autour de chaque bloc sont mis de côté : le modèle les perdrait.
 * `assembler(blocs, textes)` reconstitue le texte.
 *
 * `parParagraphe` : un bloc par paragraphe, sans regroupement. Pour la relecture : un
 * petit modèle à qui l'on confie plusieurs paragraphes en saute parfois un entier.
 */
export function decouper(texte: string, taille = TAILLE_BLOC, parParagraphe = false): Bloc[] {
  // Paragraphes, chacun suivi de ses retours à la ligne.
  const morceaux: string[] = [];
  for (const paragraphe of texte.match(/[^\n]*\n*/g) ?? []) {
    if (!paragraphe) continue;
    if (paragraphe.length <= taille) {
      morceaux.push(paragraphe);
      continue;
    }
    // Paragraphe trop long : découpe entre les phrases.
    let courant = "";
    for (const phrase of paragraphe.match(/[^.!?…]+[.!?…]*\s*/g) ?? [paragraphe]) {
      if (courant && courant.length + phrase.length > taille) {
        morceaux.push(courant);
        courant = "";
      }
      courant += phrase;
    }
    if (courant) morceaux.push(courant);
  }

  const groupes: string[] = [];
  let courant = "";
  for (const m of morceaux) {
    if (courant && (parParagraphe || courant.length + m.length > taille)) {
      groupes.push(courant);
      courant = "";
    }
    courant += m;
  }
  if (courant) groupes.push(courant);

  return groupes.map((g) => {
    const [, avant, coeur, apres] = g.match(/^(\s*)([\s\S]*?)(\s*)$/) ?? ["", "", g, ""];
    return { avant, texte: coeur, apres };
  });
}

export function assembler(blocs: Bloc[], textes: string[]): string {
  return blocs.map((b, i) => b.avant + (b.texte ? textes[i] : "") + b.apres).join("");
}

/** Préambules que les modèles ajoutent malgré la consigne (« Voici le texte corrigé : »). */
const PREAMBULE =
  /^(?:voici|voilà|texte|version)\b[^\n]{0,60}?(?:corrigé|révisé|reformulé|réécrit|modifié|amélioré|final)[^\n]{0,40}?:\s*\n+/i;

/** Préambules de traduction (« Voici la traduction en anglais : », « Here is the translation: »). */
const PREAMBULE_TRADUCTION =
  /^(?:(?:voici|voilà)\s+(?:la\s+)?traduction|here(?:'s| is) the (?:\w+ )?translation|translation)\b[^\n]{0,50}?:\s*\n+/i;

/**
 * Nettoie une réponse de modèle : retire les blocs de code, un préambule, les
 * guillemets ajoutés autour du texte et les espaces en trop. Si le texte d'origine
 * commençait ou finissait par des guillemets, ils sont gardés.
 */
export function nettoyerReponse(reponse: string, original: string): string {
  let r = reponse.replace(/\r\n/g, "\n").trim();
  const bloc = r.match(/^```[\w-]*\n([\s\S]*?)\n?```$/);
  if (bloc) r = bloc[1].trim();
  r = r.replace(PREAMBULE, "").replace(PREAMBULE_TRADUCTION, "").trim();
  const paires: [string, string][] = [
    ['"', '"'],
    ["« ", " »"],
    ["«", "»"],
    ["“", "”"],
  ];
  for (const [ouvrant, fermant] of paires) {
    if (r.startsWith(ouvrant) && r.endsWith(fermant) && !original.trim().startsWith(ouvrant.trim())) {
      r = r.slice(ouvrant.length, r.length - fermant.length).trim();
      break;
    }
  }
  return r || original;
}
