// Tri des suggestions d'orthographe.
//
// Grammalecte propose des mots proches, mais pas toujours dans l'ordre le plus utile
// (« vien » → « vie » avant « viens »). On les retrie selon une distance d'édition
// pondérée par les fautes de frappe et d'orthographe les plus courantes en français.

const COUT_ACCENT = 0.3; // e ↔ é : la même lettre, accent oublié ou en trop
const COUT_CASSE = 0.1; // a ↔ A
const COUT_FINALE_MUETTE = 0.6; // lettre finale muette oubliée ou ajoutée (vien → viens)
const COUT_DOUBLE = 0.6; // consonne doublée ou dédoublée (apeler → appeler, personnalité)
const COUT_AN_EN = 0.6; // « an » et « en » se prononcent pareil (répendre → répandre)
const COUT_INVERSION = 0.7; // deux lettres voisines inversées, la faute de frappe la plus courante (dasn → dans)
const FINALES_MUETTES = new Set(["s", "t", "e", "x", "d", "z", "p"]);

function sansAccent(c: string): string {
  return c.normalize("NFD").replace(/\p{M}/gu, "");
}

function coutSubstitution(a: string, b: string): number {
  if (a === b) return 0;
  if (a.toLowerCase() === b.toLowerCase()) return COUT_CASSE;
  if (sansAccent(a).toLowerCase() === sansAccent(b).toLowerCase()) return COUT_ACCENT;
  return 1;
}

function coutAjoutRetrait(c: string, enFin: boolean, voisin?: string): number {
  if (voisin !== undefined && c === voisin && /[bcdfglmnprst]/u.test(c)) return COUT_DOUBLE;
  return enFin && FINALES_MUETTES.has(sansAccent(c).toLowerCase()) ? COUT_FINALE_MUETTE : 1;
}

/**
 * Distance d'édition pondérée (Damerau-Levenshtein restreinte) : ajout, retrait,
 * substitution et inversion de deux lettres voisines.
 */
export function distance(source: string, cible: string): number {
  const a = [...source];
  const b = [...cible];
  const d: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) d[i][0] = d[i - 1][0] + coutAjoutRetrait(a[i - 1], i === a.length);
  for (let j = 1; j <= b.length; j++) d[0][j] = d[0][j - 1] + coutAjoutRetrait(b[j - 1], j === b.length);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(
        d[i - 1][j] + coutAjoutRetrait(a[i - 1], i === a.length && j === b.length, a[i - 2] ?? a[i]),
        d[i][j - 1] + coutAjoutRetrait(b[j - 1], j === b.length && i === a.length, b[j - 2] ?? b[j]),
        d[i - 1][j - 1] +
          (/^[ae]$/u.test(sansAccent(a[i - 1])) && /^[ae]$/u.test(sansAccent(b[j - 1])) && a[i - 1] !== b[j - 1] && /[nm]/u.test(a[i] ?? "") && a[i] === b[j]
            ? COUT_AN_EN
            : coutSubstitution(a[i - 1], b[j - 1])),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + COUT_INVERSION);
      }
    }
  }
  return d[a.length][b.length];
}

/**
 * Trie les suggestions de la plus proche à la plus éloignée du mot fautif. Le tri est
 * stable : à distance égale, l'ordre de Grammalecte (qui tient compte de la fréquence
 * des mots) est conservé. Les suggestions en plusieurs mots passent après les autres.
 */
export function trierSuggestions(mot: string, suggestions: string[]): string[] {
  const notees = suggestions.map((s, rang) => ({
    s,
    rang,
    note: distance(mot, s) + (s.includes(" ") ? 1 : 0),
  }));
  notees.sort((x, y) => x.note - y.note || x.rang - y.rang);
  return notees.map((n) => n.s);
}
