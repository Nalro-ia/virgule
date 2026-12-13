// Garde-fous de l'IA (cahier des charges, 4.5 et 8).
//
// - Références : les nombres, dates, heures, liens, adresses e-mail et codes doivent
//   survivre à la correction ; sinon l'utilisateur est alerté.
// - Langue : un texte anglais ne reçoit pas de correction française.
// - Secrets : avant un envoi en ligne, un texte qui ressemble à un mot de passe ou à
//   une clé demande confirmation.
// - Reformulation : en relecture, une modification qui change plus qu'une faute n'est
//   pas gardée d'office.

import { distance } from "../correction/suggestions.ts";

const MOTIFS_REFERENCES: RegExp[] = [
  /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/gi, // liens
  /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, // adresses e-mail
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, // dates 12/03/2026
  /\b\d{1,2} ?h ?\d{2}\b|\b\d{1,2}:\d{2}\b/gi, // heures 14h30, 14:30
  /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{2,}\b/g, // codes AB-123, REF2026
  /\d+(?:[   ]\d{3})*(?:[.,]\d+)?/g, // nombres 1 250,50
];

/** Forme comparable d'une référence (espaces et séparateurs neutralisés). */
function normaliser(reference: string, chiffresSeuls = false): string {
  const r = reference.toLowerCase().replace(/[\s  ]/g, "").replace(/(\d)h(\d)/, "$1:$2");
  // Traduction : « 12 500,50 » devient « 12,500.50 » en anglais ; seuls les chiffres comptent.
  return chiffresSeuls && /^[\d.,:]+$/.test(r) ? r.replace(/[.,:]/g, "") : r;
}

/** Références d'un texte, avec leur nombre d'apparitions. */
export function references(texte: string, chiffresSeuls = false): Map<string, { exemple: string; nombre: number }> {
  const trouvees = new Map<string, { exemple: string; nombre: number }>();
  let reste = texte;
  for (const motif of MOTIFS_REFERENCES) {
    for (const m of reste.matchAll(motif)) {
      const cle = normaliser(m[0], chiffresSeuls);
      const deja = trouvees.get(cle);
      if (deja) deja.nombre++;
      else trouvees.set(cle, { exemple: m[0], nombre: 1 });
    }
    // Une référence reconnue n'est pas recomptée par les motifs suivants (le nombre d'une date…).
    reste = reste.replace(motif, (x) => " ".repeat(x.length));
  }
  return trouvees;
}

/**
 * Références présentes avant et absentes (ou moins nombreuses) après. Pour une
 * traduction, `chiffresSeuls` ignore les séparateurs des nombres, qui changent d'une langue à l'autre.
 */
export function referencesPerdues(avant: string, apres: string, chiffresSeuls = false): string[] {
  const a = references(avant, chiffresSeuls);
  const b = references(apres, chiffresSeuls);
  const perdues: string[] = [];
  for (const [cle, { exemple, nombre }] of a) {
    if ((b.get(cle)?.nombre ?? 0) < nombre) perdues.push(exemple);
  }
  return perdues;
}

const MOTS_FRANCAIS = new Set(
  "le la les un une des de du et est sont que qui ne pas pour dans sur avec ce cette il elle nous vous ils elles je tu on au aux mais ou donc car par plus se sa son ses leur très bien a été être avoir fait".split(" "),
);
const MOTS_ANGLAIS = new Set(
  "the and is are was were to of in that it for on with as this be at by from have has had not but or you we they he she will would can could an my your our their what which there been do does did".split(" "),
);

/** Vrai si le texte est probablement en anglais (assez de mots, nettement plus anglais que français). */
export function estAnglais(texte: string): boolean {
  const mots = texte.toLowerCase().match(/[a-zàâçéèêëîïôûùüÿœ']+/g) ?? [];
  if (mots.length < 6) return false;
  let fr = 0;
  let en = 0;
  for (const m of mots) {
    if (MOTS_FRANCAIS.has(m)) fr++;
    if (MOTS_ANGLAIS.has(m)) en++;
  }
  return en >= 3 && en > fr * 2;
}

const MOTIFS_SECRETS: { motif: RegExp; nature: string }[] = [
  { motif: /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}/, nature: "une clé d'API" },
  { motif: /\bgh[pousr]_[A-Za-z0-9]{20,}/, nature: "un jeton GitHub" },
  { motif: /\bAKIA[0-9A-Z]{16}\b/, nature: "une clé AWS" },
  { motif: /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/, nature: "un jeton de connexion" },
  { motif: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, nature: "une clé privée" },
  { motif: /\b(?:mot de passe|mdp|password|passwd|pwd)\s*[:=]\s*\S+/i, nature: "un mot de passe" },
  { motif: /\b(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[a-z])(?=[A-Za-z0-9+/_-]*[A-Z])[A-Za-z0-9+/_-]{32,}\b/, nature: "une suite qui ressemble à une clé" },
];

// Mots très courants propres à chaque langue (les mots ambigus entre langues sont écartés).
const MOTS_LANGUES: Record<"es" | "de" | "it", Set<string>> = {
  es: new Set("el los las una unos del y es son por para pero muy está están este esta yo nosotros ellos hay fue ser tiene más como su sus usted ustedes nuestro nuestra gracias también porque cuando donde todo año".split(" ")),
  de: new Set("der die das und ist sind nicht ein eine einen dem den des zu mit auf für von im ich du wir es auch wie aber oder wenn dass bei nach noch nur hat haben wird".split(" ")),
  it: new Set("il lo gli della di e è sono che non per nel alla come più anche io noi loro questo questa ho ha hanno essere molto".split(" ")),
};

/**
 * Langue du texte quand elle est nettement reconnue (`fr`, `en`, `es`, `de`, `it`),
 * sinon `null` (texte trop court ou mélangé). Le français l'emporte en cas de doute :
 * un texte français ne doit jamais perdre sa correction.
 */
export function langueDuTexte(texte: string): "fr" | "en" | "es" | "de" | "it" | null {
  const mots = texte.toLowerCase().match(/[a-zàâçéèêëîïôûùüÿœäößñíóúì']+/g) ?? [];
  if (mots.length < 6) return null;
  const scores = { fr: 0, en: 0, es: 0, de: 0, it: 0 };
  for (const m of mots) {
    if (MOTS_FRANCAIS.has(m)) scores.fr++;
    if (MOTS_ANGLAIS.has(m)) scores.en++;
    for (const l of ["es", "de", "it"] as const) if (MOTS_LANGUES[l].has(m)) scores[l]++;
  }
  const [meilleure, score] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0] as [keyof typeof scores, number];
  if (score < 3) return null;
  if (meilleure === "fr") return "fr";
  return score > scores.fr * 1.5 ? meilleure : null;
}

/** Nature du premier secret apparent du texte, ou `null`. */
export function secretApparent(texte: string): string | null {
  return MOTIFS_SECRETS.find((s) => s.motif.test(texte))?.nature ?? null;
}

/**
 * Une modification de relecture qui ressemble à une reformulation : un mot supprimé
 * (« je descendis » → « descendis »), plusieurs mots ajoutés, ou un passage trop
 * différent (« alluma » → « allai allumer », « ce moment » → « cet instant »). La
 * relecture ne devrait que corriger : ces modifications sont proposées, pas imposées.
 */
export function ressembleAReformulation(m: { avant: string; apres: string }): boolean {
  const lettres = /\p{L}/u;
  const avant = m.avant.trim();
  const apres = m.apres.trim();
  if (!apres) return lettres.test(avant);
  if (!avant) return apres.split(/\s+/).length > 1;
  return distance(avant.toLowerCase(), apres.toLowerCase()) > Math.max(3, Math.max(avant.length, apres.length) / 2);
}

/**
 * Indices des modifications de relecture à ne pas garder d'office : celles qui ressemblent
 * à une reformulation, et leurs voisines proches dans la même phrase. Une reformulation
 * arrive souvent en plusieurs morceaux (« ne réponda pas » → « ne m'a pas répondu ») :
 * n'en garder qu'une partie casserait la phrase.
 */
export function modificationsDouteuses(texte: string, liste: { debutAvant: number; finAvant: number; avant: string; apres: string }[]): Set<number> {
  const douteuses = new Set(liste.flatMap((m, i) => (ressembleAReformulation(m) ? [i] : [])));
  const voisines = (a: number, b: number) => {
    const entre = texte.slice(liste[a].finAvant, liste[b].debutAvant);
    return entre.length <= 20 && !/[.!?…\n]/.test(entre);
  };
  // Voisines directes seulement : pas de réaction en chaîne sur toute la phrase.
  const voisinesDouteuses = [...douteuses].flatMap((i) => [i - 1, i + 1].filter((j) => j >= 0 && j < liste.length && voisines(Math.min(i, j), Math.max(i, j))));
  for (const j of voisinesDouteuses) douteuses.add(j);
  return douteuses;
}
