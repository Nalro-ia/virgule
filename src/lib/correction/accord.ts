// Accord d'un synonyme avec le mot qu'il remplace : un nom ou un adjectif au pluriel
// donne un synonyme au pluriel (« meubles » → « mobiliers », pas « mobilier »).

/** Pluriel régulier d'un mot simple ; `null` pour une expression de plusieurs mots. */
export function pluriel(mot: string): string | null {
  if (!mot || /\s/.test(mot)) return null;
  if (/[sxz]$/i.test(mot)) return mot;
  if (/(au|eau|eu)$/i.test(mot) && !/^(pneu|bleu|landau|sarrau|émeu)$/i.test(mot)) return `${mot}x`;
  if (/al$/i.test(mot) && !/^(bal|carnaval|chacal|festival|récital|régal|cal|naval|banal|fatal|natal|final|glacial)$/i.test(mot)) {
    return `${mot.slice(0, -2)}aux`;
  }
  return `${mot}s`;
}

/**
 * Forme du synonyme à insérer. `natures` : descriptions du mot d'origine données par le
 * lexicographe (« nom, masculin pluriel »…) ; `connu` dit si une forme existe.
 * Renvoie la forme et, si l'accord n'a pas pu se faire, un avertissement.
 */
export async function accorderSynonyme(
  synonyme: string,
  natures: string[],
  connu: (forme: string) => boolean | Promise<boolean>,
): Promise<{ forme: string; avertissement?: string }> {
  const auPluriel = natures.length > 0 && natures.every((n) => /pluriel/.test(n) || /verbe/.test(n)) && natures.some((n) => /pluriel/.test(n));
  if (!auPluriel) return { forme: synonyme };
  const p = pluriel(synonyme);
  if (p && p !== synonyme && (await connu(p))) return { forme: p };
  if (p === synonyme) return { forme: synonyme };
  return { forme: synonyme, avertissement: `le mot remplacé était au pluriel : vérifie l'accord de « ${synonyme} ».` };
}
