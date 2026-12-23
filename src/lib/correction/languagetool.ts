// Module LanguageTool facultatif : convertit les réponses d'un serveur LanguageTool
// local en signalements Virgule. L'appel passe par le Rust (commande `lt_verifier`,
// qui refuse toute adresse non locale) ; en mode navigateur, par fetch direct.

import { invoke } from "@tauri-apps/api/core";
import type { Famille, Signalement } from "./signalement.ts";
import { SourceNgrammes } from "./ngrammes.ts";

export interface ReglagesLanguageTool {
  actif: boolean;
  adresse: string;
  /** Virgule lance lui-même le serveur, et l'arrête en quittant. */
  demarrage_auto: boolean;
  /** Dossier qui contient languagetool-server.jar (ou son dossier parent). */
  dossier: string;
  /** Mémoire statistique : n-grammes français, interrogés avec l'outil de LanguageTool. */
  ngrammes: boolean;
  /** Dossier des n-grammes ; vide : cherché à côté de LanguageTool (ngrams-fr). */
  dossier_ngrammes: string;
}

export const REGLAGES_LT_PAR_DEFAUT: ReglagesLanguageTool = {
  actif: false,
  adresse: "http://127.0.0.1:8081",
  demarrage_auto: false,
  dossier: "",
  ngrammes: false,
  dossier_ngrammes: "",
};

/** Dossier des n-grammes trouvé (ou null). */
export async function detecterNgrammes(dossierLT: string, dossierNg: string): Promise<string | null> {
  if (!dansTauri) return null;
  return invoke("ngrammes_detecter", { dossierLt: dossierLT, dossierNg });
}

/** Ce que Virgule trouve pour lancer le serveur lui-même (chemins, ou null). */
export async function detecterLanguageTool(dossier: string): Promise<{ java: string | null; serveur: string | null }> {
  if (!dansTauri) return { java: null, serveur: null };
  return invoke("lt_detecter", { dossier });
}

/** Correspondance (partielle) d'une réponse de LanguageTool. */
export interface CorrespondanceLT {
  message: string;
  shortMessage?: string;
  offset: number;
  length: number;
  replacements: { value: string }[];
  rule: { id: string; issueType?: string; category?: { id: string } };
}

const FAMILLE_PAR_CATEGORIE: Record<string, Famille> = {
  TYPOS: "orthographe",
  CASING: "orthographe",
  GRAMMAR: "grammaire",
  CONFUSED_WORDS: "grammaire",
  AGREEMENT: "grammaire",
  PUNCTUATION: "typographie",
  TYPOGRAPHY: "typographie",
  STYLE: "style",
  REDUNDANCY: "style",
  REPETITIONS: "style",
  REPETITIONS_STYLE: "style",
  PLAIN_ENGLISH: "style",
  COLLOQUIALISMS: "style",
};

/** Règles de LanguageTool redondantes avec Virgule ou trop bavardes dans un message courant. */
export const REGLES_LT_DESACTIVEES = [
  "WHITESPACE_RULE", // espaces multiples : Grammalecte s'en charge
  "FRENCH_WHITESPACE", // espaces insécables : seulement en typographie stricte
  "APOS_TYP", // apostrophe typographique : idem
  "FR_SPELLING_RULE", // orthographe : Grammalecte et le dictionnaire personnel s'en chargent
  "EXPLOSER", // « les prix ont explosé » : sens courant, admis par les dictionnaires
  "VOIR_REGARDER", // « voir le match » : juste
  "PLACE_ADJ", // « des personnages très différents » : ordre des mots, affaire de goût
  "J_AIMERAI", // « je souhaiterai » : signale aussi le futur juste ; la règle Virgule, plus étroite, s'en charge
];

/**
 * Écarte les fausses alertes connues de LanguageTool, mesurées sur le corpus de validation.
 * - WRONG_ETRE_VPPA (« se sont souri » → « ont ») : faux après un pronom réfléchi, où
 *   l'auxiliaire « être » est obligatoire.
 */
export function ecarterFaussesAlertesLT(signalements: Signalement[], texte: string): Signalement[] {
  return signalements
    .filter((s) => {
      if (s.regle === "lt_WRONG_ETRE_VPPA") {
        if (/(?:^|[\s'’])(?:se|s['’]|me|m['’]|te|t['’]|nous|vous)\s*$/iu.test(texte.slice(0, s.debut))) return false;
        // « le tribunal a statué » : avoir est juste, sauf avec un verbe qui se conjugue avec être.
        const [aux, participe = ""] = texte.slice(s.debut, s.fin).replace(/[.,;!?]+$/u, "").split(/\s+/u);
        if (/^(?:a|ai|as|avons|avez|ont|avait|avaient)$/iu.test(aux) && !VERBES_ETRE.test(participe)) return false;
      }
      // « super fluide » : « super » adverbe, en deux mots.
      if (s.regle === "lt_PREFIXES_NON_SEPARES") return !/^(?:super|hyper|ultra|méga|extra)\s/iu.test(texte.slice(s.debut, s.fin));
      // « leurs efforts mêmes » : après le nom, « même » est adjectif et s'accorde.
      if (s.regle === "lt_CONFUSION_MEMES_MEME") return !/(?:^|\s)(?:les|des|ces|leurs|mes|tes|ses|nos|vos)\s+\p{L}+[sx]\s+$/iu.test(texte.slice(0, s.debut));
      // « ce sont de véritables chefs-d'œuvre » : « ce sont » devant un pluriel est juste.
      if (s.regle === "lt_CEST_CE_SONT") return !/^\s+(?:des|les|ces|mes|tes|ses|nos|vos|leurs|de|d['’]|deux|trois|quatre|plusieurs|eux|elles)\s/iu.test(texte.slice(s.fin));
      // « place Bellecour » : nom propre après un nom de lieu.
      if (s.regle === "lt_FR_SPELLING_RULE" && /^\p{Lu}/u.test(texte.slice(s.debut, s.fin))) return !LIEU_AVANT.test(texte.slice(0, s.debut));
      // « mes mails avaient disparu et même mon profil avait été supprimé » : après « et même »,
      // « voire »… le verbe s'accorde avec le dernier sujet, au singulier.
      // « les heures que j'ai dormi » : un verbe sans complément direct ne s'accorde jamais.
      if (s.regle === "lt_QUE_AVOIR" && INTRANSITIFS.test(texte.slice(s.debut, s.fin))) return false;
      // Participe suivi d'un infinitif (« la pièce que nous avons vu jouer ») : il ne s'accorde
      // que si le nom fait l'action. LanguageTool ne le sait pas : on garde l'alerte seulement
      // quand l'infinitif ne peut pas avoir de complément (« les fleurs que j'ai vu éclore »).
      if (/^lt_(?:QUE_AVOIR|D_N_QUE_R_AVOIR_PPA)$/.test(s.regle)) {
        const mot = texte.slice(s.fin).match(/^\s+(\p{L}+)/u)?.[1] ?? "";
        const suite = /^(?:hier|premier|dernier|entier|cher|fier|amer|hiver)$/iu.test(mot) ? "" : mot;
        if (texte.slice(s.debut, s.fin) === "fait" && /(?:er|ir|re)$/u.test(suite)) return false;
        if (/(?:er|ir|re|oir)$/u.test(suite) && !INFINITIFS_SANS_COD.test(suite)) return false;
      }
      // « elle lui a rappelé de beaux souvenirs » : « rappeler quelque chose à quelqu'un » ; seul
      // « se rappeler de » est fautif.
      if (s.regle === "lt_RAPPELER_DE") return !/(?:^|\s)(?:lui|leur)\s+(?:a|avait|aura|aurait|ont|avaient)\s+$/iu.test(texte.slice(0, s.debut));
      // « elles se sont parlé » : verbe qui ne s'accorde jamais à la forme pronominale.
      if (s.regle === "lt_ETRE_VPPA_OU_ADJ" && PRONOMINAUX_INVARIABLES.test(texte.slice(s.debut, s.fin))) {
        return !/(?:^|[\s'’])(?:se|s['’]|nous|vous)\s+\p{L}+\s+(?:\p{L}+\s+)?$/iu.test(texte.slice(0, s.debut));
      }
      // « elle m'avait promis qu'elle viendrait dès qu'elle le pourrait » : concordance au passé.
      if (s.regle === "lt_CONFUSION_FUTUR_CON") {
        const phrase = texte.slice(0, s.debut).split(/[.!?\n]/).pop() ?? "";
        return !/\p{L}(?:rait|raient|rais)\s/u.test(phrase);
      }
      // « elles sont tout étonnées » : devant une voyelle, « tout » reste invariable et l'adjectif est juste.
      if (s.regle === "lt_TOUT_CHAUD") return !/(?:^|\s)tout\s+$/iu.test(texte.slice(0, s.debut)) || !/^[aeiouyàâéèêëîïôûùh]/iu.test(texte.slice(s.debut, s.fin));
      if (s.regle === "lt_ACCORD_SUJET_VERBE" && s.suggestions.length && s.suggestions.every((x) => /nt$/.test(x))) {
        return !SUJET_SINGULIER_GRADATION.test(texte.slice(0, s.debut));
      }
      return true;
    })
    .map((s) => (s.regle === "lt_ACCORD_SUJET_VERBE" ? { ...s, suggestions: passeSimpleDabord(texte.slice(s.debut, s.fin), s.suggestions) } : s));
}

const INTRANSITIFS = /^(?:dormi|duré|régné|existé|ri|souri|nui|plu|menti|suffi|toussé|éternué|vécu|marché|couru|pesé|coûté|valu)$/iu;

const INFINITIFS_SANS_COD =
  /^(?:tomber|éclore|pousser|naître|mourir|venir|partir|arriver|entrer|courir|pleurer|rire|sourire|dormir|danser|grandir|fleurir|briller|disparaître|vieillir|marcher|nager|rouler|couler|trembler|sauter|crier|revenir|s['’]\p{L}+)$/iu;
const VERBES_ETRE =
  /^(?:allée?s?|venue?s?|partie?s?|arrivée?s?|née?s?|morte?s?|restée?s?|devenue?s?|entrée?s?|sortie?s?|montée?s?|descendue?s?|tombée?s?|retournée?s?|revenue?s?|rentrée?s?|parvenue?s?|intervenue?s?|survenue?s?|décédée?s?|demeurée?s?)$/iu;
/** Mot qui annonce un nom propre de lieu ou de personne. */
export const LIEU_AVANT =
  /(?:^|\s)(?:place|rue|avenue|boulevard|quai|cours|impasse|allée|chemin|gare|pont|parc|square|lycée|collège|hôpital|musée|château|église|chez|M\.|Mme|monsieur|madame|famille)\s+$/iu;
const PRONOMINAUX_INVARIABLES = /^(?:parlé|téléphoné|souri|ri|nui|plu|déplu|menti|ressemblé|succédé|suffi|survécu|écrit|dit|demandé|répondu|succombé)$/iu;

const SUJET_SINGULIER_GRADATION =
  /(?:\bet\s+(?:même|surtout|enfin)|\bvoire(?:\s+même)?|\bou\s+même)\s+(?:mon|ma|ton|ta|son|sa|notre|votre|leur|le|la|l['’]|un|une|ce|cet|cette)\s*[^,;.!?]*$/iu;

/**
 * « je alluma » : LanguageTool propose « allume, allumais, allumai ». Dans un récit au passé
 * simple, la bonne forme est le mot plus une lettre (« allumai », « aperçus », « sortit ») :
 * elle passe devant.
 */
export function passeSimpleDabord(mot: string, suggestions: string[]): string[] {
  const passe = suggestions.filter((x) => x.length === mot.length + 1 && x.startsWith(mot) && /[ist]$/.test(x));
  return passe.length ? [...passe, ...suggestions.filter((x) => !passe.includes(x))] : suggestions;
}

export function familleLT(c: CorrespondanceLT): Famille {
  if (c.rule.issueType === "misspelling") return "orthographe";
  if (c.rule.issueType === "typographical") return "typographie";
  if (c.rule.issueType === "style") return "style";
  return FAMILLE_PAR_CATEGORIE[c.rule.category?.id ?? ""] ?? "grammaire";
}

/** Signalements Virgule à partir des correspondances de LanguageTool. */
export function versSignalements(correspondances: CorrespondanceLT[], decalage = 0): Signalement[] {
  return correspondances
    .filter((c) => c.length > 0)
    .map((c) => ({
      debut: decalage + c.offset,
      fin: decalage + c.offset + c.length,
      famille: familleLT(c),
      regle: `lt_${c.rule.id}`,
      message: c.message,
      suggestions: c.replacements.slice(0, 5).map((r) => r.value),
      lien: "",
      sources: ["languagetool" as const],
      confiance: "moyenne" as const,
    }));
}

export const dansTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

function desactivees(typographieStricte: boolean): string {
  return REGLES_LT_DESACTIVEES.filter((r) => !(typographieStricte && (r === "FRENCH_WHITESPACE" || r === "APOS_TYP"))).join(",");
}

async function demander(adresse: string, texte: string, typographieStricte: boolean): Promise<{ matches: CorrespondanceLT[]; software?: { version?: string } }> {
  if (dansTauri) return invoke("lt_verifier", { adresse, texte, desactivees: desactivees(typographieStricte) });
  // Mode navigateur (développement) : le serveur doit avoir été lancé avec --allow-origin.
  const corps = new URLSearchParams({ text: texte, language: "fr", disabledRules: desactivees(typographieStricte) });
  const r = await fetch(`${adresse.replace(/\/+$/, "")}/v2/check`, { method: "POST", body: corps }).catch(() => {
    throw new Error(`LanguageTool ne répond pas à ${adresse}. Le serveur est-il lancé ?`);
  });
  if (!r.ok) throw new Error(`LanguageTool a répondu « ${r.status} ».`);
  return r.json();
}

/**
 * Analyse par LanguageTool, avec un cache par texte : la même version du texte n'est
 * jamais envoyée deux fois.
 */
export class SourceLanguageTool {
  private cache = new Map<string, Signalement[]>();
  private dossiers = { lt: "", ng: "" };
  private ngrammes = new SourceNgrammes(async (suites) => {
    const r = await invoke<Record<string, number>>("ngrammes_compter", {
      dossierLt: this.dossiers.lt,
      dossierNg: this.dossiers.ng,
      suites,
    });
    return new Map(Object.entries(r));
  });
  /** Dernière erreur de la mémoire statistique (affichée dans les réglages), ou "". */
  erreurNgrammes = "";

  async analyser(texte: string, r: ReglagesLanguageTool, typographieStricte: boolean): Promise<Signalement[]> {
    const avecNgrammes = r.ngrammes && dansTauri;
    const cle = `${typographieStricte}|${avecNgrammes}|${texte}`;
    const deja = this.cache.get(cle);
    if (deja) return deja;
    this.dossiers = { lt: r.dossier, ng: r.dossier_ngrammes };
    // La mémoire statistique tourne en même temps que LanguageTool ; si elle échoue,
    // LanguageTool garde ses résultats.
    const statistique = avecNgrammes
      ? this.ngrammes.analyser(texte).then(
          (s) => ((this.erreurNgrammes = ""), s),
          (e) => ((this.erreurNgrammes = String(e instanceof Error ? e.message : e)), [] as Signalement[]),
        )
      : Promise.resolve([] as Signalement[]);
    const reponse = await demander(r.adresse, texte, typographieStricte);
    const signalements = [
      ...ecarterFaussesAlertesLT(versSignalements(reponse.matches ?? []), texte),
      ...(await statistique),
    ];
    if (this.cache.size > 50) this.cache.clear();
    this.cache.set(cle, signalements);
    return signalements;
  }

  vider() {
    this.cache.clear();
  }
}

/** Version du serveur : teste la connexion depuis les réglages. */
export async function testerLanguageTool(adresse: string): Promise<string> {
  if (dansTauri) return invoke("lt_tester", { adresse });
  const r = await demander(adresse, "Bonjour.", false);
  return r.software?.version ?? "version inconnue";
}

/** Page officielle des n-grammes de LanguageTool (fichier ngrams-fr). */
export async function ouvrirPageNgrammes(): Promise<void> {
  if (dansTauri) await invoke("ouvrir_page_ngrammes");
  else window.open("https://languagetool.org/download/ngram-data/", "_blank");
}

export async function ouvrirPageLanguageTool(): Promise<void> {
  if (dansTauri) await invoke("ouvrir_page_languagetool");
  else window.open("https://dev.languagetool.org/http-server", "_blank");
}
