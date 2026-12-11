// Format commun des signalements et fusion des sources d'analyse.
//
// Chaque moteur (Grammalecte aujourd'hui ; règles Virgule, LanguageTool et IA demain)
// produit des signalements dans ce format. La fusion les rassemble : un même passage
// signalé par plusieurs sources ne donne qu'une fiche.

export type Famille = "orthographe" | "grammaire" | "conjugaison" | "typographie" | "style";
export type Source = "grammalecte" | "virgule" | "languagetool" | "ia";
/** « haute » : sûre au point d'être appliquée d'office si elle est seule. */
export type Confiance = "haute" | "moyenne" | "basse";

export interface Signalement {
  /** Position du premier caractère, dans le texte complet. */
  debut: number;
  /** Position qui suit le dernier caractère. */
  fin: number;
  famille: Famille;
  /** Identifiant de la règle, propre à chaque source (« ortho » pour un mot inconnu). */
  regle: string;
  message: string;
  /** Suggestions, de la plus probable à la moins probable. */
  suggestions: string[];
  /** Page d'explication externe, s'il y en a une. */
  lien: string;
  sources: Source[];
  confiance: Confiance;
}

export const FAMILLES: { cle: Famille; libelle: string }[] = [
  { cle: "orthographe", libelle: "Orthographe" },
  { cle: "grammaire", libelle: "Grammaire" },
  { cle: "conjugaison", libelle: "Conjugaison" },
  { cle: "typographie", libelle: "Typographie" },
  { cle: "style", libelle: "Style" },
];

export const LIBELLE_SOURCE: Record<Source, string> = {
  grammalecte: "Grammalecte",
  virgule: "Règles Virgule",
  languagetool: "LanguageTool",
  ia: "IA",
};

/** Types de règle Grammalecte, rangés par famille. Les autres types sont typographiques. */
const FAMILLE_PAR_TYPE: Record<string, Famille> = {
  ortho: "orthographe",
  conj: "conjugaison",
  infi: "conjugaison",
  ppas: "conjugaison",
  imp: "conjugaison",
  inte: "conjugaison",
  vmode: "conjugaison",
  gn: "grammaire",
  conf: "grammaire",
  loc: "grammaire",
  bs: "style",
  pleo: "style",
  redon1: "style",
  redon2: "style",
  neg: "style",
  eleu: "style",
};

export function familleDuType(type: string): Famille {
  return FAMILLE_PAR_TYPE[type] ?? "typographie";
}

/** Confiance d'un signalement selon le nombre de sources d'accord et de suggestions. */
export function confiance(nbSources: number, nbSuggestions: number): Confiance {
  if (nbSources >= 2 || nbSuggestions === 1) return "haute";
  return "moyenne";
}

/**
 * Rassemble les signalements de plusieurs sources. Deux signalements sur exactement
 * le même passage n'en font plus qu'un : sources réunies, suggestions mises en commun
 * (celles proposées par plusieurs sources en tête), confiance recalculée.
 */
export function fusionner(listes: Signalement[][]): Signalement[] {
  const parPassage = new Map<string, { signalement: Signalement; votes: Map<string, number> }>();
  for (const liste of listes) {
    for (const s of liste) {
      const cle = `${s.debut}:${s.fin}`;
      const deja = parPassage.get(cle);
      if (!deja) {
        const votes = new Map<string, number>();
        s.suggestions.forEach((x) => votes.set(x, 1));
        parPassage.set(cle, { signalement: { ...s, sources: [...s.sources] }, votes });
        continue;
      }
      const f = deja.signalement;
      for (const source of s.sources) if (!f.sources.includes(source)) f.sources.push(source);
      for (const x of s.suggestions) deja.votes.set(x, (deja.votes.get(x) ?? 0) + 1);
    }
  }
  const resultat: Signalement[] = [];
  for (const { signalement, votes } of parPassage.values()) {
    // Tri stable : à égalité de votes, l'ordre d'arrivée est conservé.
    const suggestions = [...votes.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
    const accordes = signalement.sources.length;
    resultat.push({ ...signalement, suggestions, confiance: confiance(accordes, suggestions.length) });
  }
  return resultat.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
}
