// Tri des suggestions d'orthographe.
//
// Grammalecte propose des mots proches, mais pas toujours dans l'ordre le plus utile
// (« vien » → « vie » avant « viens »). On les retrie selon une distance d'édition
// pondérée par les fautes de frappe et d'orthographe les plus courantes en français, la
// fréquence du mot (« duex » → « deux » avant « due ») et ce que demande le mot d'avant
// (« je vien » → « viens » avant « vient »).

import donnees from "./frequences.json" with { type: "json" };

/** Poids de la fréquence, réglé sur 832 vraies fautes de Wikipédia (docs/DEVELOPPEMENT.md). */
const POIDS_FREQUENCE = 0.08;
/** Niveau d'un mot absent de la liste (moins d'une fois par million). */
const NIVEAU_RARE = -2;
/** Avance d'une suggestion que le mot d'avant réclame. */
const AVANCE_CONTEXTE = 0.5;
const COUT_LIGATURE = 0.1; // « soeur » → « sœur »
const COUT_APOSTROPHE = 0.3; // « lecole » → « l'école »
const MAX_SUGGESTIONS = 8;

let niveaux: Map<string, number> | undefined;
/** Fréquence d'un mot : 0 pour une fois par million, +2 chaque fois qu'elle est dix fois plus grande. */
export function niveau(mot: string): number {
  if (!niveaux) {
    niveaux = new Map();
    for (const [n, mots] of Object.entries(donnees.niveaux)) for (const m of mots.split(" ")) niveaux.set(m, Number(n));
  }
  const m = mot.toLowerCase().replace(/’/g, "'");
  return niveaux.get(m) ?? niveaux.get(m.replace(/^\p{L}{1,6}'/u, "")) ?? NIVEAU_RARE;
}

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
  if (c === "'" || c === "’") return COUT_APOSTROPHE;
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
 * Trie les suggestions, la plus probable d'abord : ressemblance, fréquence du mot, et
 * `favorables` (celles que le mot d'avant réclame). Le tri est stable : à note égale,
 * l'ordre de Grammalecte est conservé. Les suggestions en plusieurs mots passent après
 * les autres. Les plus éloignées sont abandonnées.
 */
export function trierSuggestions(mot: string, suggestions: string[], favorables: string[] = []): string[] {
  const ligature = /oe/iu.test(mot) ? mot.replace(/oe/gu, "œ").replace(/O[eE]/gu, "Œ") : null;
  const ecart = (s: string) => Math.min(distance(mot, s), ligature && /œ/iu.test(s) ? COUT_LIGATURE + distance(ligature, s) : Infinity);
  const attendues = new Set(favorables);
  const notees = suggestions.map((s, rang) => ({
    s,
    rang,
    note: ecart(s) + (s.includes(" ") ? 1 : 0) - POIDS_FREQUENCE * niveau(s) - (attendues.has(s) ? AVANCE_CONTEXTE : 0),
  }));
  notees.sort((x, y) => x.note - y.note || x.rang - y.rang);
  return notees.slice(0, MAX_SUGGESTIONS).map((n) => n.s);
}
