// Moteur des listes de fautes (tournures.ts, homophones.ts) : listes finies, rangées par famille.
//
// Chaque cas est un motif et sa correction. Pour en ajouter un : une ligne dans la bonne
// liste, un exemple fautif et, s'il existe, un exemple juste qui lui ressemble.
// - Le motif est une expression régulière ; l'apostrophe droite accepte aussi la courbe,
//   les majuscules sont ignorées et le motif commence et finit à un bord de mot.
// - Tout le passage trouvé est remplacé : le contexte va dans (?<=…) ou (?=…).
// - « $1 » reprend un groupe ; « | » sépare plusieurs suggestions, la plus probable d'abord.
// - Un motif ne traverse jamais un saut de ligne : les résultats sont gardés par paragraphe.

import type { RegleVirgule } from "./regles-virgule.ts";

type Par = string | ((m: RegExpExecArray) => string);

export interface CasTournure {
  motif: RegExp;
  suggerer: (m: RegExpExecArray) => string[];
}

export type RegleListe = RegleVirgule & { cas: CasTournure[] };

export function liste(regle: Pick<RegleVirgule, "id" | "titre" | "fiche" | "famille" | "message" | "confiance" | "exemples">, cas: [string, Par][]): RegleListe {
  const compiles = cas.map(([motif, par]): CasTournure => ({
    motif: new RegExp(`(?<![\\p{L}\\p{N}-])(?:${motif.replaceAll("'", "['’]")})(?:(?<=[\\s'’])|(?![\\p{L}\\p{N}'’-]))`, "dgiu"),
    suggerer: (m) => (typeof par === "string" ? par.replace(/\$(\d)/g, (_, n) => m[Number(n)] ?? "") : par(m)).split("|"),
  }));
  return { ...regle, motif: compiles[0].motif, suggerer: () => [], cas: compiles };
}

// ── Morceaux communs ────────────────────────────────────────────────────────

export const DET = "(?:le|la|les|un|une|des|ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs)";
export const SUJET = "(?:je|tu|il|elle|on|nous|vous|ils|elles)";
/** Sujet et pronoms devant le verbe : « je t' », « j' », « tu m' », « on ». */
export const DEVANT_VERBE = `(?:j'|${SUJET} )(?:ne |n')?(?:(?:me|te|se|lui|leur|nous|vous|en) |[mts]')?`;
export const AVOIR = "(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aurai|auras|aura|aurons|aurez|auront|aurais|aurait|auraient|aie|ait)";
/** Fin de la proposition : rien ne complète plus le verbe. */
export const FIN = "(?= *(?:[.,;:!?…)»]|$)| (?:est|était|sera|serait|sont|étaient|et|mais|depuis|hier|ce matin|ce soir|passe|coûte|se trouve|arrive|fonctionne|marche|n'|ne|a|ont)(?![\\p{L}]))";
/** Résultats par paragraphe : seul un paragraphe modifié est relu. */
const MEMOIRE_MAX = 2000;

export interface Trouvaille {
  regle: RegleListe;
  debut: number;
  fin: number;
  suggestions: string[];
}

/** Texte comparé sans la casse ni la forme de l'apostrophe. */
const neutre = (x: string) => x.toLowerCase().replaceAll("’", "'");

function lireParagraphe(p: string, regles: RegleListe[], memoire: Map<string, Trouvaille[]>): Trouvaille[] {
  const deja = memoire.get(p);
  if (deja) return deja;
  const res: Trouvaille[] = [];
  for (const regle of regles) {
    for (const cas of regle.cas) {
      cas.motif.lastIndex = 0;
      for (let m = cas.motif.exec(p); m; m = cas.motif.exec(p)) {
        if (!m[0]) {
          cas.motif.lastIndex++;
          continue;
        }
        const debut = m.index;
        const fin = debut + m[0].length;
        // Deux cas d'une même règle sur le même passage : le premier de la liste l'emporte.
        if (res.some((r) => r.regle === regle && r.debut < fin && r.fin > debut)) continue;
        const suggestions = cas.suggerer(m).filter((x) => neutre(x) !== neutre(m![0]));
        if (suggestions.length) res.push({ regle, debut, fin, suggestions });
      }
    }
  }
  if (memoire.size >= MEMOIRE_MAX) memoire.clear();
  memoire.set(p, res);
  return res;
}

/** Prépare la recherche de toutes ces règles dans un texte entier. */
export function chercheur(regles: RegleListe[]): (texte: string) => Trouvaille[] {
  const memoire = new Map<string, Trouvaille[]>();
  return (texte) => {
    const res: Trouvaille[] = [];
    let depart = 0;
    for (const p of texte.split("\n")) {
      if (p.trim()) for (const t of lireParagraphe(p, regles, memoire)) res.push({ ...t, debut: t.debut + depart, fin: t.fin + depart });
      depart += p.length + 1;
    }
    return res;
  };
}
