// Source d'analyse Grammalecte : dialogue avec le fil d'analyse
// (static/worker-grammalecte.js) et conversion au format commun.
//
// Le fil peut être arrêté pour libérer la mémoire (`liberer`) : il est relancé tout
// seul à la prochaine analyse. Les résultats déjà calculés restent en cache.

import { confiance, familleDuType, type Signalement } from "./signalement.ts";
import { trierSuggestions } from "./suggestions.ts";
import type { Candidat } from "./accords-modele.ts";
import { preparerSecondePasse, reunirPasses } from "./seconde-passe.ts";

/** Erreur telle que la rend static/analyse-grammalecte.js. */
export interface ErreurBrute {
  debut: number;
  fin: number;
  type: string;
  regle: string;
  message: string;
  suggestions: string[];
  /** Suggestion à garder en tête malgré le tri (passé simple reconstitué). */
  prioritaire?: string;
  /** Suggestions que le mot d'avant réclame (« je » : la 1re personne). */
  favorables?: string[];
  lien: string;
  /** Faute certaine, correction devinée : jamais appliquée d'office. */
  prudent?: boolean;
}

export interface ReglagesMoteur {
  typographieStricte: boolean;
}

/**
 * Grammalecte propose l'apostrophe typographique (’). Si l'utilisateur écrit avec
 * l'apostrophe droite ('), on lui propose la même, pour ne pas mélanger les deux.
 */
function harmoniserApostrophes(suggestions: string[], paragraphe: string): string[] {
  if (paragraphe.includes("’")) return suggestions;
  return [...new Set(suggestions.map((s) => s.replaceAll("’", "'")))];
}

/** Convertit une erreur d'un paragraphe en signalement, décalé à sa place dans le texte. */
export function versSignalement(e: ErreurBrute, paragraphe: string, decalage: number): Signalement {
  const proposees = harmoniserApostrophes(e.suggestions, paragraphe);
  let suggestions = e.type === "ortho" ? trierSuggestions(paragraphe.slice(e.debut, e.fin), proposees, e.favorables && harmoniserApostrophes(e.favorables, paragraphe)) : proposees;
  // « Reykjavik » → « Reykjavík » : en pleine phrase, un nom propre inconnu n'est pas une faute sûre.
  const nomPropre = e.type === "ortho" && /^\p{Lu}\p{Ll}/u.test(paragraphe.slice(e.debut, e.fin)) && /[\p{L},'’] ?$/u.test(paragraphe.slice(0, e.debut));
  if (e.prioritaire) suggestions = [e.prioritaire, ...suggestions.filter((x) => x !== e.prioritaire)];
  return {
    debut: e.debut + decalage,
    fin: e.fin + decalage,
    // « de Aya », « le Olympique » : devant un nom propre, l'élision est une affaire de goût.
    famille: e.type === "eleu" && /^\s*\p{Lu}/u.test(paragraphe.slice(e.debut).replace(/^\S+/, "")) ? "style" : familleDuType(e.type),
    regle: e.regle,
    message: e.message,
    suggestions,
    lien: e.lien,
    sources: ["grammalecte"],
    confiance: e.prudent || nomPropre ? "moyenne" : confiance(1, suggestions.length),
    ...(e.prioritaire ? { prioritaire: e.prioritaire } : {}),
    ...(e.prudent ? { prudent: true } : {}),
  };
}

type Attente = { resoudre: (v: any) => void; rejeter: (e: Error) => void };

const TAILLE_CACHE = 2000;

export class SourceGrammalecte {
  private fil: Worker | null = null;
  private demarrage: Promise<void> | null = null;
  private attentes = new Map<number, Attente>();
  private prochainId = 1;
  /** Résultat par paragraphe : seul un paragraphe modifié est réanalysé. */
  private cache = new Map<string, ErreurBrute[]>();
  private reglages: ReglagesMoteur = { typographieStricte: false };
  version = "";
  dureeChargement = 0;

  get chargee(): boolean {
    return this.fil !== null;
  }

  private demander<T>(commande: string, donnees?: unknown): Promise<T> {
    const fil = this.fil;
    if (!fil) return Promise.reject(new Error("Moteur arrêté"));
    const id = this.prochainId++;
    return new Promise<T>((resoudre, rejeter) => {
      this.attentes.set(id, { resoudre, rejeter });
      fil.postMessage({ id, commande, donnees });
    });
  }

  /** Lance le fil d'analyse et charge le moteur (environ une seconde). */
  demarrer(): Promise<void> {
    if (this.demarrage) return this.demarrage;
    this.demarrage = (async () => {
      const debut = performance.now();
      this.fil = new Worker("/worker-grammalecte.js");
      this.fil.onmessage = (e) => {
        const { id, resultat, erreur } = e.data;
        const attente = this.attentes.get(id);
        if (!attente) return;
        this.attentes.delete(id);
        if (erreur) attente.rejeter(new Error(erreur));
        else attente.resoudre(resultat);
      };
      const { version } = await this.demander<{ version: string }>("init", this.reglages);
      this.version = version;
      this.dureeChargement = performance.now() - debut;
    })();
    this.demarrage.catch(() => this.liberer());
    return this.demarrage;
  }

  /** Arrête le fil d'analyse pour rendre sa mémoire au système. */
  liberer(): void {
    this.fil?.terminate();
    this.fil = null;
    this.demarrage = null;
    for (const a of this.attentes.values()) a.rejeter(new Error("Moteur arrêté"));
    this.attentes.clear();
  }

  async definirReglages(reglages: ReglagesMoteur): Promise<void> {
    if (reglages.typographieStricte === this.reglages.typographieStricte) return;
    this.reglages = { ...reglages };
    this.cache.clear(); // les résultats en cache dépendaient des anciennes options
    if (this.fil) await this.demander("options", this.reglages);
  }

  /** Analyse le texte complet ; rend les signalements et le temps d'analyse effectif. */
  async analyser(texte: string): Promise<{ signalements: Signalement[]; duree: number; nouveaux: number }> {
    const paragraphes = texte.split("\n");
    const manquants = [...new Set(paragraphes.filter((p) => p.trim() && !this.cache.has(p)))];
    let duree = 0;
    if (manquants.length) {
      await this.demarrer();
      const r = await this.demander<{ paragraphes: ErreurBrute[][]; duree: number }>("analyser", {
        paragraphes: manquants,
      });
      duree = r.duree;
      // Seconde passe pour les paragraphes où une faute claire cache la suite (seconde-passe.ts).
      const preps = manquants.map((p, i) => preparerSecondePasse(p, r.paragraphes[i]));
      const aRevoir = preps.flatMap((prep, i) => (prep ? [i] : []));
      if (aRevoir.length) {
        const r2 = await this.demander<{ paragraphes: ErreurBrute[][]; duree: number }>("analyser", {
          paragraphes: aRevoir.map((i) => preps[i]!.texte),
        });
        aRevoir.forEach((i, k) => {
          r.paragraphes[i] = reunirPasses(preps[i]!, r.paragraphes[i], r2.paragraphes[k]);
        });
        duree += r2.duree;
      }
      if (this.cache.size + manquants.length > TAILLE_CACHE) this.cache.clear();
      manquants.forEach((p, i) => this.cache.set(p, r.paragraphes[i]));
    }
    const signalements: Signalement[] = [];
    let decalage = 0;
    for (const p of paragraphes) {
      for (const e of this.cache.get(p) ?? []) signalements.push(versSignalement(e, p, decalage));
      decalage += p.length + 1;
    }
    return { signalements, duree, nouveaux: manquants.length };
  }

  async synonymes(mot: string): Promise<[string, string[]][]> {
    await this.demarrer();
    return this.demander("synonymes", { mot });
  }

  /** Tableau de conjugaison ; `null` si le mot n'est pas un verbe connu. */
  async conjuguer(mot: string, formes: FormesConjugaison = {}): Promise<Conjugaison | null> {
    await this.demarrer();
    return this.demander("conjuguer", { mot, formes });
  }

  /** Natures possibles d'un mot (nom, verbe…), avec leur lemme. */
  async analyserMot(mot: string): Promise<{ lemme: string; description: string }[]> {
    await this.demarrer();
    return this.demander("analyserMot", { mot });
  }

  /** Mots de chaque phrase dont l'accord peut être vérifié par le modèle de langue. */
  async candidatsAccord(phrases: string[]): Promise<Candidat[][]> {
    await this.demarrer();
    return this.demander("candidatsAccord", { phrases });
  }
}

export interface FormesConjugaison {
  pronominal?: boolean;
  negatif?: boolean;
  /** Temps composés (passé composé, plus-que-parfait…). */
  composes?: boolean;
  interrogatif?: boolean;
  feminin?: boolean;
}

export interface Conjugaison {
  verbe: string;
  /** Autres infinitifs possibles pour la forme demandée (« allions » : allier, aller). */
  autres: string[];
  info: string;
  pronominalPossible: boolean;
  /** Clés de Grammalecte : t_ipre (titre), ipre1…ipre6 (formes), etc. */
  table: Record<string, string>;
}
