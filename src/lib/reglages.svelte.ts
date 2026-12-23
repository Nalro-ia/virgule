// Réglages et dictionnaire personnel, partagés par toute l'interface.
//
// Dans l'application, ils sont lus et enregistrés par la partie Rust (fichiers dans le
// dossier de configuration de l'utilisateur). Dans un simple navigateur (essais de
// l'interface avec `npm run dev`), ils sont gardés dans le stockage local.

import { invoke } from "@tauri-apps/api/core";
import { REGLAGES_STYLE_PAR_DEFAUT, type ReglagesStyle } from "$lib/correction/style.ts";
import { REGLAGES_LT_PAR_DEFAUT, type ReglagesLanguageTool } from "$lib/correction/languagetool.ts";

export type Theme = "systeme" | "clair" | "sombre";
export type Accent = "indigo" | "bleu" | "vert" | "rose" | "orange";

/** Même structure que `Reglages` dans src-tauri/src/reglages.rs. */
export interface Reglages {
  theme: Theme;
  raccourci: string;
  regles_ignorees: string[];
  typographie_stricte: boolean;
  /** Accepte les tournures parlées (« j'ai pas ») et les abréviations des messages. */
  langage_familier: boolean;
  liberation_memoire_minutes: number;
  ia: ReglagesIa;
  assistant_vu: boolean;
  style: ReglagesStyle;
  languagetool: ReglagesLanguageTool;
  accent: Accent;
  taille_texte: number;
  demarrage_auto: boolean;
  verifier_mises_a_jour: boolean;
  /** Accepte les demandes de l'extension navigateur (messagerie native, sans port réseau). */
  extension_navigateur: boolean;
  /** Homophones tranchés par le modèle de langue local (CamemBERT, téléchargé à part). */
  modele_homophones: boolean;
}

/** Même structure que `ReglagesIa` dans src-tauri/src/reglages.rs. */
export interface ReglagesIa {
  fournisseur: "ollama" | "openai";
  adresse_ollama: string;
  modele_ollama: string;
  adresse_openai: string;
  modele_openai: string;
  nom_openai: string;
  openai_local: boolean;
}

export const REGLAGES_IA_PAR_DEFAUT: ReglagesIa = {
  fournisseur: "ollama",
  adresse_ollama: "http://127.0.0.1:11434",
  modele_ollama: "",
  adresse_openai: "http://127.0.0.1:1234/v1",
  modele_openai: "",
  nom_openai: "Service compatible OpenAI",
  openai_local: true,
};

export const REGLAGES_PAR_DEFAUT: Reglages = {
  theme: "systeme",
  raccourci: "Ctrl+Alt+R",
  regles_ignorees: [],
  typographie_stricte: false,
  langage_familier: false,
  liberation_memoire_minutes: 10,
  ia: REGLAGES_IA_PAR_DEFAUT,
  assistant_vu: false,
  style: REGLAGES_STYLE_PAR_DEFAUT,
  languagetool: REGLAGES_LT_PAR_DEFAUT,
  accent: "indigo",
  taille_texte: 16,
  demarrage_auto: false,
  verifier_mises_a_jour: true,
  extension_navigateur: false,
  modele_homophones: false,
};

/** Complète des réglages lus (peut-être d'une version plus ancienne) avec les valeurs par défaut. */
function completer(lus: Partial<Reglages>): Reglages {
  return {
    ...REGLAGES_PAR_DEFAUT,
    ...lus,
    ia: { ...REGLAGES_IA_PAR_DEFAUT, ...lus.ia },
    style: { ...REGLAGES_STYLE_PAR_DEFAUT, ...lus.style },
    languagetool: { ...REGLAGES_LT_PAR_DEFAUT, ...lus.languagetool },
  };
}

export const dansTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

class Configuration {
  reglages = $state<Reglages>({ ...REGLAGES_PAR_DEFAUT });
  dictionnaire = $state<string[]>([]);

  readonly motsConnus = $derived(new Set(this.dictionnaire));
  readonly reglesIgnorees = $derived(new Set(this.reglages.regles_ignorees));

  async charger(): Promise<void> {
    if (dansTauri) {
      this.reglages = completer(await invoke<Reglages>("lire_reglages"));
      this.dictionnaire = await invoke<string[]>("lire_dictionnaire");
    } else {
      const r = localStorage.getItem("virgule.reglages");
      const d = localStorage.getItem("virgule.dictionnaire");
      if (r) this.reglages = completer(JSON.parse(r));
      if (d) this.dictionnaire = JSON.parse(d);
    }
  }

  /** Enregistre des réglages modifiés. En cas d'échec (raccourci déjà pris…), rien ne change. */
  async modifier(changements: Partial<Reglages>): Promise<void> {
    const nouveaux = { ...this.reglages, ...changements };
    if (dansTauri) await invoke("enregistrer_reglages", { nouveaux });
    else localStorage.setItem("virgule.reglages", JSON.stringify(nouveaux));
    this.reglages = nouveaux;
  }

  modifierIa(changements: Partial<ReglagesIa>): Promise<void> {
    return this.modifier({ ia: { ...this.reglages.ia, ...changements } });
  }

  async definirDictionnaire(mots: string[]): Promise<void> {
    const propres = [...new Set(mots.map((m) => m.trim()).filter(Boolean))];
    if (dansTauri) await invoke("enregistrer_dictionnaire", { mots: propres });
    else localStorage.setItem("virgule.dictionnaire", JSON.stringify(propres));
    this.dictionnaire = propres;
  }

  ajouterMot(mot: string): Promise<void> {
    return this.definirDictionnaire([...this.dictionnaire, mot]);
  }

  retirerMot(mot: string): Promise<void> {
    return this.definirDictionnaire(this.dictionnaire.filter((m) => m !== mot));
  }

  ignorerRegle(regle: string): Promise<void> {
    return this.modifier({ regles_ignorees: [...new Set([...this.reglages.regles_ignorees, regle])] });
  }

  reactiverRegle(regle: string): Promise<void> {
    return this.modifier({ regles_ignorees: this.reglages.regles_ignorees.filter((r) => r !== regle) });
  }
}

export const configuration = new Configuration();
