// Dictionnaire hors ligne : clé de recherche, choix des articles et libellés.
// Les données viennent de outils/dictionnaire.py ; src-tauri/src/dictionnaire.rs les lit.

export interface Sens {
  /** Définition. */
  d: string;
  /** Marques d'usage et domaines (« Figuré », « Botanique »). */
  t?: string[];
  /** Exemple, et son auteur s'il y en a un. */
  x?: [string] | [string, string];
}

/** Article d'un mot ; clés courtes, car le fichier en compte 416 000. */
export interface Article {
  m: string;
  /** Nature : « Nom commun », « Verbe »… */
  n: string;
  s: Sens[];
  /** Genre. */
  g?: string;
  /** Invariable. */
  i?: 1;
  /** Prononciation (API). */
  p?: string;
  /** Étymologie. */
  e?: string;
  /** Synonymes, antonymes. */
  y?: string[];
  a?: string[];
  /** Fréquence : occurrences par million de mots (Lexique 4). */
  f?: number;
}

/** Clé de recherche ; doit rester identique à `cle` de outils/dictionnaire.py. */
export function cle(mot: string): string {
  return mot
    .toLowerCase()
    .replace(/’/g, "'")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Mots à chercher : le mot écrit, puis les lemmes de Grammalecte (« mangeait » → « manger »). */
export function motsAChercher(mot: string, lemmes: string[]): string[] {
  const propre = mot.replace(/\s+/g, " ").trim();
  return propre ? [...new Set([propre, ...lemmes.filter((l) => l)])] : [];
}

const egaux = (a: string, b: string) => a.replace(/’/g, "'") === b.replace(/’/g, "'");

/**
 * Articles à montrer. Une clé réunit des mots différents (« cote », « côte », « côté ») :
 * on garde ceux qui s'écrivent comme un mot cherché. À défaut seulement (« ecole »), on
 * montre tous ceux de la clé.
 */
export function choisirArticles(mots: string[], trouves: Article[][]): Article[] {
  const exacts = (m: string, l: Article[]) => {
    const pareils = l.filter((a) => egaux(a.m, m));
    // Majuscule de début de phrase : « Maison » cherche aussi « maison ».
    const minuscule = m.charAt(0).toLowerCase() + m.slice(1);
    return minuscule === m ? pareils : [...l.filter((a) => egaux(a.m, minuscule)), ...pareils];
  };
  let choisis = mots.flatMap((m, i) => exacts(m, trouves[i] ?? []));
  if (!choisis.length) choisis = trouves.flat();
  return [...new Map(choisis.map((a) => [JSON.stringify(a), a])).values()];
}

/** Fréquence en mots simples, d'après les sous-titres de films (Lexique 4). */
export function frequence(f: number | undefined): string {
  if (f === undefined) return "";
  if (f >= 100) return "très courant";
  if (f >= 10) return "courant";
  if (f >= 1) return "assez courant";
  if (f >= 0.1) return "peu courant";
  return "rare";
}

/** Nature, genre et nombre : « Nom commun, féminin ». */
export function nature(a: Article): string {
  return [a.n, a.g, a.i ? "invariable" : ""].filter((x) => x).join(", ");
}
