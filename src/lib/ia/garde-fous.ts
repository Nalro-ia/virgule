// Garde-fous de l'IA (cahier des charges, 4.5 et 8).
//
// - Références : les nombres, dates, heures, liens, adresses e-mail et codes doivent
//   survivre à la correction ; sinon l'utilisateur est alerté.
// - Langue : un texte anglais ne reçoit pas de correction française.
// - Secrets : avant un envoi en ligne, un texte qui ressemble à un mot de passe ou à
//   une clé demande confirmation.

const MOTIFS_REFERENCES: RegExp[] = [
  /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/gi, // liens
  /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, // adresses e-mail
  /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, // dates 12/03/2026
  /\b\d{1,2} ?h ?\d{2}\b|\b\d{1,2}:\d{2}\b/gi, // heures 14h30, 14:30
  /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9][A-Z0-9-]{2,}\b/g, // codes AB-123, REF2026
  /\d+(?:[   ]\d{3})*(?:[.,]\d+)?/g, // nombres 1 250,50
];

/** Forme comparable d'une référence (espaces et séparateurs neutralisés). */
function normaliser(reference: string): string {
  return reference.toLowerCase().replace(/[\s  ]/g, "").replace(/(\d)h(\d)/, "$1:$2");
}

/** Références d'un texte, avec leur nombre d'apparitions. */
export function references(texte: string): Map<string, { exemple: string; nombre: number }> {
  const trouvees = new Map<string, { exemple: string; nombre: number }>();
  let reste = texte;
  for (const motif of MOTIFS_REFERENCES) {
    for (const m of reste.matchAll(motif)) {
      const cle = normaliser(m[0]);
      const deja = trouvees.get(cle);
      if (deja) deja.nombre++;
      else trouvees.set(cle, { exemple: m[0], nombre: 1 });
    }
    // Une référence reconnue n'est pas recomptée par les motifs suivants (le nombre d'une date…).
    reste = reste.replace(motif, (x) => " ".repeat(x.length));
  }
  return trouvees;
}

/** Références présentes avant et absentes (ou moins nombreuses) après. */
export function referencesPerdues(avant: string, apres: string): string[] {
  const a = references(avant);
  const b = references(apres);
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

/** Nature du premier secret apparent du texte, ou `null`. */
export function secretApparent(texte: string): string | null {
  return MOTIFS_SECRETS.find((s) => s.motif.test(texte))?.nature ?? null;
}
