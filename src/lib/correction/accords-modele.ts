// Accords vérifiés par le modèle de langue local (CamemBERT, commande Rust `modele_accords`,
// voir src-tauri/src/modele.rs) : « une ville situé au nord » → « située ».
//
// Pour chaque nom, adjectif ou participe, on cache le mot et on pose deux questions au
// modèle : quelle forme du mot convient, et quel accord il attend à cette place (d'après la
// probabilité de tous les mots masculins singuliers, féminins pluriels…). Virgule ne propose
// une correction que si les deux réponses concordent nettement. Le modèle ne réécrit rien :
// il choisit entre des formes du même mot.
//
// Garde-fous : rien sur les participes après « avoir » ou un verbe pronominal (leur accord
// suit une règle que l'usage ignore), jamais de changement de genre pour un nom (« chercheuse »)
// ni pour ce qui qualifie une personne dont la phrase ne dit pas le genre (« je suis
// contente »), et un seuil plus haut là où singulier et pluriel sont souvent permis tous les
// deux (« arcs de cercle(s) »).
//
// Même méthode pour les verbes : singulier ou pluriel (« ils propose »), et formes que l'on
// confond (« crée » et « créé », « sortit » et « sorti », « utiliser » et « utilisé »).
//
// Seuils mesurés du 22 au 24 décembre 2026 (docs/DEVELOPPEMENT.md).

import type { Signalement } from "./signalement.ts";

/** Mot à vérifier dans une phrase (static/analyse-grammalecte.js, `candidatsAccord`). */
export interface Candidat {
  debut: number;
  /** Le mot écrit, puis ses autres formes. */
  mots: string[];
  /** Accords possibles de chaque mot : adjectif (bits 0 à 3), nom (bits 4 à 7) ; ou forme verbale (bits 8 à 11). */
  traits: number[];
}

export interface QuestionAccord {
  avant: string;
  apres: string;
  mots: string[];
  traits: number[];
}

export interface ReponseAccord {
  /** Chaque forme est un seul jeton du modèle : comparaison plus sûre. */
  entier: boolean;
  /** Pour chaque autre forme : écart sur le mot, écart sur l'accord, probabilité comptée. */
  formes: [number, number, number][];
}

/** Donne les mots à vérifier de chaque phrase (moteur Grammalecte). */
export type Chercheur = (phrases: string[]) => Promise<Candidat[][]>;
/** Interroge le modèle ; null quand rien ne contredit le mot écrit. */
export type Verificateur = (questions: QuestionAccord[]) => Promise<(ReponseAccord | null)[]>;

/** Écarts minimaux, en logarithme naturel : [sur le mot, sur l'accord]. */
const SEUIL_ENTIER = [2, 1.5];
const SEUIL_DECOUPE = [2, 1.5];
const SEUIL_LIBRE = [4, 3.5];
const SEUIL_APRES_COLLECTIF = [3, 2.5];
const SEUIL_VERBE = [2, 1.5];
const SEUIL_VERBE_DECOUPE = [2.5, 2.5];
/** Part minimale des formes verbales comparées parmi les mots attendus. */
const PART_MIN_VERBE = 0.05;
/** Part minimale des mots accordables parmi ceux que le modèle attend à cette place. */
const PART_MIN = 0.15;
/** Écart à partir duquel un mot nom ou adjectif, employé comme adjectif, peut changer de genre. */
const GENRE_NET = 3;

/** Mots envoyés au modèle à la fois : les résultats arrivent au fur et à mesure. */
const LOT = 8;

const L = "[\\p{L}\\p{N}_]";
const AVOIR =
  "(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aura|auront|aurait|auraient|aurai|auras|eu|eut|eurent|ait|aient|avoir|ayant)";
const APRES_AVOIR_OU_PRONOMINAL = new RegExp(
  `(?:(?<!${L})${AVOIR}|(?:(?<!${L})se|s['’]|(?<!${L})nous|(?<!${L})vous|(?<!${L})me|(?<!${L})te|m['’]|t['’])\\s*(?:${L}+\\s)?(?:est|sont|était|étaient|être|fut|furent|sera|seront|suis|es|sommes|êtes))(?:\\s+(?:${L}+ment|pas|plus|jamais|déjà|toujours|bien|tous|toutes|été))*\\s*$`,
  "iu",
);
/** Sans article, singulier et pluriel sont souvent permis : « de », « à », « sans », liste… */
const NOMBRE_LIBRE = new RegExp(`(?:(?<!${L})(?:de|en|à|sans|avec|sur|par|sous|pour|entre|après|et|ou)|,|d['’]|[«(\\[:;/])\\s*$`, "iu");
const PERSONNE = new RegExp(`(?<!${L})(?:je|tu|nous|vous|on|me|te)(?!${L})|(?<!${L})[jmt]['’]`, "iu");
/** Proposition qui a son propre sujet (« il est confortable et pas chère ») : aucun doute sur le genre. */
const SUJET_CHOSE = new RegExp(`(?<!${L})(?:ils?|elles?|l['’]une?|l['’]autre)(?!${L})(?![^,;:]*(?<!${L})(?:je|tu|nous|vous|on|me|te)(?!${L}))(?![^,;:]*(?<!${L})[jmt]['’])[^,;:]*$`, "iu");
/** « Camille est content(e) » : le genre d'un prénom ne se devine pas. */
const NOM_PROPRE_ETRE = new RegExp(
  `(?<!${L})[A-ZÉÈÀ][\\p{L}\\p{N}_-]+\\s+(?:n['’])?(?:est|était|fut|sera|serait|a été|avait été|devient|reste|sont)\\s+(?:${L}+ment\\s+|${L}{2,5}\\s+)?$`,
  "u",
);
/** « Une foule de détails restai(en)t » : le verbe suit le nom collectif ou son complément. */
const COLLECTIF =
  /(?<![\p{L}\p{N}])(?:foule|majorité|minorité|multitude|quantité|infinité|série|suite|ensemble|groupe|partie|moitié|tiers|quart|nombre|dizaine|douzaine|vingtaine|trentaine|centaine|milliers?|poignée|totalité|reste|sorte|type|espèce|équipe|bande|troupe|tas|flot|masse|couple|paire|pour cent|%)\s+(?:de|des|du|d['’])/iu;
/** « Une série de » et « le nombre de » demandent le pluriel. */
const DEMANDE_PLURIEL = /(?<![\p{L}\p{N}])(?:série|nombre|ensemble|dizaines?|douzaine|vingtaine|trentaine|centaines?|milliers?|multitude|majorité)\s+(?:de\s+|d['’])$/iu;
const DEGRE = new RegExp(`(?<!${L})(?:est|sont|était|étaient|et|mais)\\s+(?:pas|plus|moins|très|trop|si|assez|aussi)\\s+$`, "iu");
/** Employé comme adjectif : « les derniers pages »… */
const RANG = /^(?:premi|derni)(?:er|ère)s?$/i;
/** … ou collé à un nom (« la lèvre supérieur »), et non « le poste de déléguée », « elle est étudiante ». */
const APRES_NOM = new RegExp(
  `(?<!${L})(?!(?:les|des|une|aux|ces|ses|mes|tes|nos|vos|leurs?|cette|cet|mon|ton|son|notre|votre|chaque|quelques?|plusieurs|certaine?s?|tous|toute?s?|autres?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|avec|sans|pour|par|sur|sous|dans|chez|entre|vers|comme|contre|selon|mais|donc|car|puis|qui|que|dont|elles?|ils|nous|vous|est|sont|était|étaient|fut|furent|sera|seront|être|été|devient|deviennent|devenue?s?|reste|restent|très|plus|moins|aussi|bien|même)\\s)\\p{Ll}{3,}\\s+$`,
  "u",
);
const IGNORES = new Set(["partie", "aura", "auras", "auront"]);

const enNom = (traits: number) => (traits >> 4) & 15;
/** La question porte sur une forme verbale (bits 8 à 11), et non sur un accord. */
const verbal = (c: Candidat) => c.traits[0] >> 8 !== 0;
const genres = (traits: number) => {
  const accords = traits & 15 || enNom(traits);
  return (accords & 5 ? 1 : 0) | (accords & 10 ? 2 : 0);
};

/** Faut-il interroger le modèle sur ce mot ? */
export function aVerifier(phrase: string, c: Candidat): boolean {
  if (verbal(c)) return true;
  return !IGNORES.has(c.mots[0]) && !APRES_AVOIR_OU_PRONOMINAL.test(phrase.slice(0, c.debut));
}

/** Forme à proposer, ou null si le modèle n'est pas assez net. */
export function formeProposee(phrase: string, c: Candidat, r: ReponseAccord | null): string | null {
  if (!r) return null;
  const meilleure = (k: 0 | 1) => r.formes.reduce((b, f, i) => (f[k] > r.formes[b][k] ? i : b), 0);
  const i = meilleure(0);
  const [surMot, surAccord, part] = r.formes[i];
  // Égalité permise : « signé » et « signée » ont le même écart d'accord face à « signer ».
  if (surAccord < r.formes[meilleure(1)][1]) return null;
  if (verbal(c)) {
    // Bits 2 et 3 (participe, infinitif) absents des deux côtés : seul le nombre change.
    const nombre = !(((c.traits[0] | c.traits[i + 1]) >> 8) & 12);
    if (part < PART_MIN_VERBE || (nombre && COLLECTIF.test(phrase.slice(0, c.debut)))) return null;
    const [seuilMot, seuilForme] = r.entier ? SEUIL_VERBE : SEUIL_VERBE_DECOUPE;
    return surMot >= seuilMot && surAccord >= seuilForme ? c.mots[i + 1] : null;
  }
  if (part < PART_MIN) return null;
  const avant = phrase.slice(0, c.debut);
  // « l'autre est moins chère » : après un adverbe de degré, c'est un adjectif et non le nom.
  const nom = enNom(c.traits[0]) !== 0 && !((c.traits[0] & 15) && DEGRE.test(avant));
  const adjectif = (c.traits[0] & 15) !== 0 && surMot >= GENRE_NET && surAccord >= GENRE_NET && (RANG.test(c.mots[0]) || APRES_NOM.test(avant));
  if (!(genres(c.traits[0]) & genres(c.traits[i + 1])) && ((nom && !adjectif) || (PERSONNE.test(avant.slice(-60)) && !SUJET_CHOSE.test(avant)) || NOM_PROPRE_ETRE.test(avant))) return null;
  const [seuilMot, seuilAccord] = nom && NOMBRE_LIBRE.test(avant) ? (DEMANDE_PLURIEL.test(avant) && !((c.traits[i + 1] | (c.traits[i + 1] >> 4)) & 3) ? SEUIL_APRES_COLLECTIF : SEUIL_LIBRE) : r.entier ? SEUIL_ENTIER : SEUIL_DECOUPE;
  return surMot >= seuilMot && surAccord >= seuilAccord ? c.mots[i + 1] : null;
}

/** Phrases du texte, avec leur position. */
export function phrases(texte: string): { debut: number; texte: string }[] {
  return [...texte.matchAll(/[^\n]+?(?:(?<=[.!?])(?=\s)|(?=\n)|$)/g)].flatMap((m) => {
    const net = m[0].trimStart();
    return net.trim() ? [{ debut: m.index + m[0].length - net.length, texte: net }] : [];
  });
}

interface Suivi {
  /** Appelé après chaque lot, avec tous les signalements connus. */
  avance?: (signalements: Signalement[]) => void;
  /** Vrai quand le résultat n'intéresse plus personne (texte modifié, délai passé). */
  perime?: () => boolean;
}

/** Analyse complète, phrase par phrase ; seules les phrases modifiées sont revues. */
export class SourceAccords {
  private candidats = new Map<string, Candidat[]>();
  /** Forme proposée (ou null) par phrase et position. */
  private connus = new Map<string, string | null>();
  /** Mots déjà envoyés au modèle : une autre analyse du même texte attend leur réponse. */
  private enCours = new Map<string, Promise<unknown>>();
  private chercher: Chercheur;
  private verifier: Verificateur;

  constructor(chercher: Chercheur, verifier: Verificateur) {
    this.chercher = chercher;
    this.verifier = verifier;
  }

  async analyser(texte: string, { avance, perime }: Suivi = {}): Promise<Signalement[]> {
    const liste = phrases(texte);
    if (this.connus.size > 50_000 || this.candidats.size > 5_000) {
      this.connus.clear();
      this.candidats.clear();
    }
    const nouvelles = [...new Set(liste.map((p) => p.texte))].filter((p) => !this.candidats.has(p));
    if (nouvelles.length) {
      const trouves = await this.chercher(nouvelles);
      nouvelles.forEach((p, i) => this.candidats.set(p, trouves[i].filter((c) => aVerifier(p, c))));
    }
    const cle = (p: string, c: Candidat) => `${c.debut}${verbal(c) ? "v" : ""}\u0000${p}`;
    const aFaire = [...new Set(liste.map((p) => p.texte))]
      .flatMap((p) => (this.candidats.get(p) ?? []).map((c) => ({ p, c, k: cle(p, c) })))
      .filter(({ k }) => !this.connus.has(k));
    const bilan = () =>
      liste.flatMap((p) =>
        (this.candidats.get(p.texte) ?? []).flatMap((c) => {
          const forme = this.connus.get(cle(p.texte, c));
          return forme ? [signaler(p.debut + c.debut, c.mots[0], forme, verbal(c))] : [];
        }),
      );
    let montres = 0;
    const montrer = () => {
      const s = avance ? bilan() : [];
      if (s.length !== montres) avance?.(s);
      montres = s.length;
    };
    montrer();
    while (!perime?.()) {
      const restants = aFaire.filter(({ k }) => !this.connus.has(k));
      if (!restants.length) break;
      const lot = restants.filter(({ k }) => !this.enCours.has(k)).slice(0, LOT);
      if (lot.length) await this.verifierLot(lot);
      else await this.enCours.get(restants[0].k)!.catch(() => {}); // en cas d'échec, on redemande
      montrer();
    }
    return bilan();
  }

  private async verifierLot(lot: { p: string; c: Candidat; k: string }[]): Promise<void> {
    const demande = this.verifier(
      lot.map(({ p, c }) => ({ avant: p.slice(0, c.debut), apres: p.slice(c.debut + c.mots[0].length), mots: c.mots, traits: c.traits })),
    ).then((reponses) => lot.forEach(({ p, c, k }, i) => this.connus.set(k, formeProposee(p, c, reponses[i] ?? null))));
    for (const { k } of lot) this.enCours.set(k, demande);
    try {
      await demande;
    } finally {
      for (const { k } of lot) this.enCours.delete(k);
    }
  }
}

function signaler(debut: number, ecrit: string, forme: string, verbe: boolean): Signalement {
  const nature: Pick<Signalement, "famille" | "regle"> = verbe
    ? { famille: "conjugaison", regle: "modele_verbes" }
    : { famille: "grammaire", regle: "modele_accords" };
  return {
    debut,
    fin: debut + ecrit.length,
    ...nature,
    message: `${verbe ? "Forme du verbe" : "Accord"} à vérifier : dans cette phrase, « ${forme} » convient bien mieux que « ${ecrit} ».`,
    suggestions: [forme],
    lien: "",
    sources: ["modele"],
    // Jamais « haute » : la correction n'est pas appliquée d'office.
    confiance: "moyenne",
  };
}
