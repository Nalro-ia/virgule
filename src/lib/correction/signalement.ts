// Format commun des signalements et fusion des sources d'analyse.
//
// Chaque moteur (Grammalecte aujourd'hui ; règles Virgule, LanguageTool et IA demain)
// produit des signalements dans ce format. La fusion les rassemble : un même passage
// signalé par plusieurs sources ne donne qu'une fiche.

import { type Registre, horsRegistre } from "./registre.ts";

export type Famille = "orthographe" | "grammaire" | "conjugaison" | "typographie" | "style";
export type Source = "grammalecte" | "virgule" | "languagetool" | "ia" | "modele";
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
  /**
   * Suggestion sûre, reconstituée par Virgule (« réponda » → « répondit ») : elle reste en
   * tête à la fusion, même si les autres sources votent pour une autre.
   */
  prioritaire?: string;
  /**
   * Deux sources au moins votent pour la première suggestion, une seule au plus pour chaque
   * autre. Réservé à la grammaire et à la conjugaison, à nombre de mots égal : devant un mot
   * inconnu, les sources devinent et se trompent ensemble (« rapel » → « rappe »).
   */
  accord?: boolean;
  /** Faute certaine, correction devinée : jamais appliquée d'office. */
  prudent?: boolean;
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
  modele: "Modèle de langue",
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
  neg: "grammaire",
  eleu: "orthographe",
};

export function familleDuType(type: string): Famille {
  return FAMILLE_PAR_TYPE[type] ?? "typographie";
}

/** Confiance d'un signalement selon le nombre de sources d'accord et de suggestions. */
export function confiance(nbSources: number, nbSuggestions: number): Confiance {
  if (nbSources >= 2 || nbSuggestions === 1) return "haute";
  return "moyenne";
}

const RANG_CONFIANCE: Record<Confiance, number> = { basse: 0, moyenne: 1, haute: 2 };

/** Une règle générique (mot inconnu du dictionnaire) cède la place à une règle précise. */
const generique = (s: Signalement) => s.regle === "ortho";

/** Fautes trouvées par le modèle seul : il se tait dès qu'une autre source a parlé du même passage. */
const DISCRETES = /^modele_(?:fautes|gestes|ne)$/;

/** Mot à majuscule en pleine phrase, comme dans static/analyse-grammalecte.js (`nomInconnu`). */
const NOM = /^\p{Lu}.*\p{Ll}/u;
const EN_PLEINE_PHRASE = /[\p{L}\p{N},;'’%)»-]\s*$/u;

/** Qui vote : la mémoire statistique est un avis indépendant des règles de LanguageTool. */
const votants = (s: Signalement) => (s.regle === "ngrammes" ? ["ngrammes"] : s.sources);

/** La première correction de l'un figure-t-elle parmi celles de l'autre, une fois appliquées au texte ? */
function memeCorrection(a: Signalement, b: Signalement, texte: string): boolean {
  const debut = Math.min(a.debut, b.debut);
  const fin = Math.max(a.fin, b.fin);
  const resultats = (s: Signalement) => s.suggestions.map((x) => texte.slice(debut, s.debut) + x + texte.slice(s.fin, fin));
  const ra = resultats(a);
  const rb = resultats(b);
  return ra.length > 0 && rb.length > 0 && (rb.includes(ra[0]) || ra.includes(rb[0]));
}

/** « elle c’est » : « s' » et « s’ » sont la même correction, écrite avec l'apostrophe du texte. */
function memeApostrophe(s: Signalement, texte?: string): Signalement {
  if (texte === undefined || !texte.includes("’") || texte.slice(s.debut, s.fin).includes("'") || !s.suggestions.some((x) => x.includes("'"))) return s;
  return { ...s, suggestions: [...new Set(s.suggestions.map((x) => x.replaceAll("'", "’")))] };
}

/**
 * Rassemble les signalements de plusieurs sources.
 *
 * - Même passage, ou passages qui se chevauchent venant de **sources différentes** : une
 *   seule fiche, sur l'union des passages. Deux signalements d'une même source qui se
 *   chevauchent restent séparés (la source les a voulus distincts), sauf s'ils mènent à la
 *   même correction : « deux manière » → « deux manières » et « manière » → « manières ».
 * - Les suggestions sont comparées par le texte qu'elles produisent sur l'union : deux
 *   sources qui mènent au même résultat votent pour la même correction (une voix par
 *   source, la mémoire statistique comptant à part de LanguageTool). Celle qui a le
 *   plus de voix passe en tête ; à égalité, celles de la règle principale d'abord. Une
 *   suggestion `prioritaire` passe avant tout.
 * - Règle principale (message, famille) : une règle précise plutôt que « mot inconnu »,
 *   puis la plus confiante, puis la première source (Grammalecte).
 * - Confiance : haute si deux sources s'accordent sur la première correction, sinon la
 *   plus haute des signalements réunis.
 *
 * `texte` sert à comparer les corrections de passages différents ; sans lui, seuls les
 * passages identiques sont réunis.
 *
 * Avant tout, les mots courants et les remarques étrangères au `registre` choisi
 * (registre.ts) sont écartés.
 */
export function fusionner(listes: Signalement[][], texte?: string, registre: Registre = {}): Signalement[] {
  const garder = (s: Signalement) => texte === undefined || !horsRegistre(s, texte, registre);
  // « Ces pas normal » → « C'est » : l'accord au pluriel réclamé par une autre source (« normaux ») n'a plus lieu d'être.
  const cest = texte === undefined ? [] : listes.flat().filter((s) => /^virgule_ses_(?:cest(?:_2)?|sest)$/.test(s.regle));
  const perime = (s: Signalement) =>
    /^lt_AGREEMENT/.test(s.regle) && cest.some((c) => s.debut > c.fin && /^(?:\s+\p{L}+){0,3}\s+$/u.test(texte!.slice(c.fin, s.debut)));
  // « Ces gens la sont gentils » → « gens-là » : « la » n'est pas un pronom, rien ne s'accorde avec lui (« gentille »).
  const la = texte === undefined ? [] : listes.flat().filter((s) => s.regle === "virgule_gens_la");
  const fauxPronom = (s: Signalement) => s.regle === "lt_LA_VERBE_ADJ" && la.some((c) => s.debut > c.fin && !/[.!?\n]/.test(texte!.slice(c.fin, s.debut)));
  // « Il on mangé » → « Ils ont » : les sources qui ne voient que « on » (modèle, mémoire statistique, LanguageTool) feraient « Il ont ».
  const ilOn = listes.flat().filter((s) => s.regle === "virgule_il_on");
  const moitie = (s: Signalement) => ilOn.some((c) => s.debut < c.fin && c.debut < s.fin && (s.debut > c.debut || /^(?:modele_|ngrammes$)/.test(s.regle)));
  // « va!regarde » : Grammalecte et Virgule corrigent déjà l'espace (et la majuscule) ; LanguageTool referait le même travail.
  const espaces = listes.flat().filter((s) => /^typo_espace_manquant/.test(s.regle));
  const espaceVue = (s: Signalement) => s.regle === "lt_ESPACE_APRES_POINT" && espaces.some((c) => s.debut < c.fin && c.debut < s.fin);
  const gardes = listes.map((liste) => liste.filter((s) => garder(s) && !perime(s) && !fauxPronom(s) && !moitie(s) && !espaceVue(s)));
  const autres = gardes.flat().filter((s) => !DISCRETES.test(s.regle) && s.famille !== "style");
  const muet = (s: Signalement) => DISCRETES.test(s.regle) && autres.some((x) => x.debut < s.fin && s.debut < x.fin);
  // « Ivan Stoyanov » : LanguageTool seul ne sait pas reconnaître un nom ; Grammalecte a déjà fait le tri.
  const nomJuste = (s: Signalement) =>
    s.regle === "lt_FR_SPELLING_RULE" && texte !== undefined && NOM.test(texte.slice(s.debut, s.fin)) && EN_PLEINE_PHRASE.test(texte.slice(0, s.debut)) && !autres.some((x) => x !== s && x.debut < s.fin && s.debut < x.fin);
  const tous = gardes.flatMap((liste, rangSource) => liste.filter((s) => !muet(s) && !nomJuste(s)).map((s) => ({ s: memeApostrophe(s, texte), rangSource })));
  tous.sort((a, b) => a.s.debut - b.s.debut || a.s.fin - b.s.fin);

  // Groupes (signalements triés par position) : un signalement rejoint le groupe ouvert s'il a le même passage qu'un membre,
  // ou s'il le chevauche et vient d'une autre source qu'eux tous, propose la même
  // correction que l'un d'eux, ou n'a rien à proposer sur un passage déjà corrigé.
  const groupes: (typeof tous)[] = [];
  for (const e of tous) {
    const g = groupes[groupes.length - 1];
    if (g) {
      // Une remarque de style ne se mêle pas à une faute : deux fiches distinctes.
      const compatible = g.every((m) => (m.s.famille === "style") === (e.s.famille === "style"));
      const memePassage = compatible && g.some((m) => m.s.debut === e.s.debut && m.s.fin === e.s.fin);
      const finGroupe = Math.max(...g.map((m) => m.s.fin));
      const chevauche =
        compatible &&
        texte !== undefined &&
        e.s.debut < finGroupe &&
        (g.every((m) => !m.s.sources.some((x) => e.s.sources.includes(x))) ||
          g.some((m) => memeCorrection(m.s, e.s, texte)) ||
          (!e.s.suggestions.length && e.s.fin <= finGroupe && g.some((m) => m.s.suggestions.length > 0)));
      if (memePassage || chevauche) {
        g.push(e);
        continue;
      }
    }
    groupes.push([e]);
  }

  return groupes.map((g) => {
    if (g.length === 1) return { ...g[0].s, sources: [...g[0].s.sources] };
    const debut = Math.min(...g.map((m) => m.s.debut));
    const fin = Math.max(...g.map((m) => m.s.fin));
    const principal = [...g].sort(
      (a, b) =>
        Number(generique(a.s)) - Number(generique(b.s)) ||
        RANG_CONFIANCE[b.s.confiance] - RANG_CONFIANCE[a.s.confiance] ||
        a.rangSource - b.rangSource,
    )[0].s;
    const ordonnes = [principal, ...g.map((m) => m.s).filter((x) => x !== principal)];

    // Votes sur le texte produit par chaque suggestion, étendu à l'union des passages.
    const votes = new Map<string, { voix: Set<string>; rang: number }>();
    let rang = 0;
    for (const m of ordonnes) {
      const avant = texte !== undefined ? texte.slice(debut, m.debut) : "";
      const apres = texte !== undefined ? texte.slice(m.fin, fin) : "";
      for (const x of new Set(m.suggestions)) {
        const resultat = avant + x + apres;
        const v = votes.get(resultat) ?? { voix: new Set<string>(), rang: rang++ };
        for (const qui of votants(m)) v.voix.add(qui);
        votes.set(resultat, v);
      }
    }
    const prioritaires = new Set(
      ordonnes.flatMap((m) => (m.prioritaire && texte !== undefined ? [texte.slice(debut, m.debut) + m.prioritaire + texte.slice(m.fin, fin)] : [])),
    );
    const enTete = (x: string) => Number(prioritaires.has(x));
    const classees = [...votes.entries()].sort((a, b) => enTete(b[0]) - enTete(a[0]) || b[1].voix.size - a[1].voix.size || Number(b[1].voix.has("modele")) - Number(a[1].voix.has("modele")) || a[1].rang - b[1].rang);
    const sources: Source[] = [];
    // Sources dans l'ordre habituel (Grammalecte d'abord).
    for (const m of [...g].sort((a, b) => a.rangSource - b.rangSource)) for (const x of m.s.sources) if (!sources.includes(x)) sources.push(x);
    const plusHaute = ordonnes.reduce<Confiance>((c, m) => (RANG_CONFIANCE[m.confiance] > RANG_CONFIANCE[c] ? m.confiance : c), "basse");
    const prudent = g.some((m) => m.s.prudent);
    const mots = (x: string) => x.trim().split(/[\s'’]+/).length;
    const accord =
      texte !== undefined &&
      g.every((m) => m.s.famille === "grammaire" || m.s.famille === "conjugaison") &&
      classees[0]?.[1].voix.size >= 2 &&
      !classees.slice(1).some(([, v]) => v.voix.size >= 2) &&
      mots(classees[0][0]) === mots(texte.slice(debut, fin));
    return {
      ...principal,
      ...(accord ? { accord } : {}),
      ...(prudent ? { prudent } : {}),
      debut,
      fin,
      sources,
      suggestions: classees.map(([x]) => x),
      confiance: classees[0]?.[1].voix.size >= 2 ? "haute" : plusHaute,
    };
  });
}
