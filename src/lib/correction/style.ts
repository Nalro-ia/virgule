// Règles de style de Virgule (cahier des charges, 4.6) : répétitions proches, phrases
// longues, et statistiques du texte. Écrites pour le projet ; elles produisent des
// signalements de la famille « style », source « virgule », comme les autres moteurs.

import type { Signalement } from "./signalement.ts";

/** Mots outils : jamais signalés comme répétitions. */
const MOTS_OUTILS = new Set(
  (
    "le la les l un une des du de d au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs " +
    "je j tu il elle on nous vous ils elles me m te t se s lui y en moi toi soi eux " +
    "qui que qu quoi dont où ou et mais donc or ni car si ne n pas plus moins très bien aussi " +
    "à a dans par pour sur sous avec sans chez vers entre comme est sont été être avoir ai as avait ont " +
    "fait faire tout tous toute toutes même cela ça c ceci celui celle ceux celles quand alors puis " +
    "peu trop encore déjà là ici oui non " +
    // Mots de liaison et prépositions longues : leur reprise est normale.
    "après avant depuis selon lors pendant durant parmi contre ainsi également cependant toutefois afin " +
    "plusieurs autre autres chaque tel tels telle telles fois part peut peuvent " +
    // Formes des auxiliaires être et avoir : trop fréquentes pour être des répétitions.
    "suis es sommes êtes étais était étions étiez étaient été étant serai seras sera serons serez seront " +
    "serais serait serions seriez seraient sois soit soyons soyez soient fus fut furent " +
    "avons avez avais avions aviez avaient eu eue eus eues ayant aurai auras aura aurons aurez auront " +
    "aurais aurait aurions auriez auraient aie aies ait ayons ayez aient"
  ).split(" "),
);

/** Nombres en lettres et unités : « vingt-quatre heures sur vingt-quatre », « deux cents euros ». */
const NOMBRE_OU_UNITE =
  /^(?:(?:deux|trois|quatre|cinq|six|sept|huit|neuf|onze|douze|treize|quatorze|quinze|seize|vingts?|trente|quarante|cinquante|soixante|cents?|mille|millions?|milliards?|et|un|une|dix)(?:-|$))+$|^(?:euros?|centimes?|dollars?|heures?|minutes?|secondes?|jours?|semaines?|mois|années?|siècles?|mètres?|kilomètres?|kilos?|grammes?|litres?|pour-cent)$/u;

/** Nom propre : majuscule ailleurs qu'en début de phrase (« Paris », « Oxford »). */
function nomPropre(texte: string, m: Mot): boolean {
  if (!/^\p{Lu}/u.test(m.texte)) return false;
  const avant = texte.slice(Math.max(0, m.debut - 20), m.debut).replace(/[\s«"“(—–-]+$/u, "");
  return !(m.debut < 20 && !avant) && !/[.!?…:]$/u.test(avant);
}

/** Lettres d'un mot français (avec apostrophes et traits d'union internes). */
const MOT = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

export interface Mot {
  debut: number;
  fin: number;
  texte: string;
}

export function mots(texte: string): Mot[] {
  return [...texte.matchAll(MOT)].map((m) => ({ debut: m.index, fin: m.index + m[0].length, texte: m[0] }));
}

/** Forme comparable d'un mot : minuscules ; « l'arbre » compte comme « arbre ». */
function forme(mot: string): string {
  return mot.toLowerCase().replace(/^[a-zà-ÿ]{1,2}['’]/u, "");
}

export interface Phrase {
  debut: number;
  fin: number;
  mots: number;
}

/** Découpe en phrases (ponctuation forte ou saut de ligne). */
export function phrases(texte: string): Phrase[] {
  const res: Phrase[] = [];
  for (const m of texte.matchAll(/[^.!?…\n]+[.!?…]*/gu)) {
    const brut = m[0];
    const n = mots(brut).length;
    if (!n) continue;
    const debut = m.index + (brut.length - brut.trimStart().length);
    res.push({ debut, fin: m.index + brut.trimEnd().length, mots: n });
  }
  return res;
}

/**
 * Répétitions proches : un mot plein (hors mots outils, 4 lettres au moins) repris
 * moins de `distance` mots plus loin. Seule la reprise est signalée.
 */
export function repetitions(texte: string, distance = 15): Signalement[] {
  const res: Signalement[] = [];
  const liste = mots(texte);
  const vu = new Map<string, number>(); // forme → rang de la dernière occurrence
  const propres = new Set<string>(); // formes déjà vues comme noms propres
  liste.forEach((m, rang) => {
    const f = forme(m.texte);
    if (f.length < 4 || MOTS_OUTILS.has(f) || /^\d+$/.test(f) || NOMBRE_OU_UNITE.test(f)) return;
    // Les noms propres se répètent forcément : pas de synonyme pour « Paris ».
    if (propres.has(f)) return;
    if (nomPropre(texte, m)) {
      propres.add(f);
      return;
    }
    const avant = vu.get(f);
    if (avant !== undefined && rang - avant <= distance) {
      // Un saut de paragraphe entre les deux occurrences : on ne signale pas.
      if (!texte.slice(liste[avant].fin, m.debut).includes("\n\n")) {
        res.push({
          debut: m.debut,
          fin: m.fin,
          famille: "style",
          regle: "virgule_repetition",
          message: `Répétition : « ${m.texte} » apparaît déjà ${rang - avant === 1 ? "juste avant" : `${rang - avant} mots plus tôt`}. Un synonyme ou un pronom allégerait la phrase.`,
          suggestions: [],
          lien: "",
          sources: ["virgule"],
          confiance: "basse",
        });
      }
    }
    vu.set(f, rang);
  });
  return res;
}

/** Phrases de plus de `seuil` mots. */
export function phrasesLongues(texte: string, seuil: number): Signalement[] {
  return phrases(texte)
    .filter((p) => p.mots > seuil)
    .map((p) => ({
      debut: p.debut,
      fin: p.fin,
      famille: "style" as const,
      regle: "virgule_phrase_longue",
      message: `Phrase longue : ${p.mots} mots (seuil : ${seuil}). La couper en deux la rendrait plus facile à lire.`,
      suggestions: [],
      lien: "",
      sources: ["virgule" as const],
      confiance: "basse" as const,
    }));
}

/** Syllabes approximatives d'un mot français (groupes de voyelles, e muet final retiré). */
export function syllabes(mot: string): number {
  const m = mot.toLowerCase().replace(/['’-]/g, "");
  const groupes = m.match(/[aeiouyàâäéèêëîïôöùûüœæ]+/g)?.length ?? 0;
  const eMuet = /[^aeiouy]es?$|[^aeiouy]ent$/.test(m) && groupes > 1 ? 1 : 0;
  return Math.max(1, groupes - eMuet);
}

export interface Statistiques {
  caracteres: number;
  mots: number;
  phrases: number;
  paragraphes: number;
  /** Mots par phrase, en moyenne. */
  motsParPhrase: number;
  /** Minutes, à 230 mots par minute. */
  lecture: number;
  /** Indice de Kandel et Moles (adaptation française de Flesch), de 0 (difficile) à 100 (facile). */
  lisibilite: number;
  niveau: string;
}

export function statistiques(texte: string): Statistiques {
  const lm = mots(texte);
  const lp = phrases(texte);
  const nbMots = lm.length;
  const nbPhrases = lp.length;
  const motsParPhrase = nbPhrases ? nbMots / nbPhrases : 0;
  const syllabesParMot = nbMots ? lm.reduce((t, m) => t + syllabes(m.texte), 0) / nbMots : 0;
  const brut = nbMots ? 207 - 1.015 * motsParPhrase - 73.6 * syllabesParMot : 0;
  const lisibilite = Math.round(Math.min(100, Math.max(0, brut)));
  return {
    caracteres: texte.length,
    mots: nbMots,
    phrases: nbPhrases,
    paragraphes: texte.split(/\n\s*\n/).filter((p) => p.trim()).length,
    motsParPhrase: Math.round(motsParPhrase * 10) / 10,
    lecture: nbMots / 230,
    lisibilite,
    niveau: !nbMots
      ? "—"
      : lisibilite >= 70
        ? "facile"
        : lisibilite >= 50
          ? "assez facile"
          : lisibilite >= 30
            ? "assez difficile"
            : "difficile",
  };
}

export interface ReglagesStyle {
  repetitions: boolean;
  /** 0 : désactivé. */
  phrase_longue: number;
}

export const REGLAGES_STYLE_PAR_DEFAUT: ReglagesStyle = { repetitions: true, phrase_longue: 0 };

/** Tous les signalements de style selon les réglages. */
export function analyserStyle(texte: string, r: ReglagesStyle): Signalement[] {
  return [...(r.repetitions ? repetitions(texte) : []), ...(r.phrase_longue > 0 ? phrasesLongues(texte, r.phrase_longue) : [])];
}
