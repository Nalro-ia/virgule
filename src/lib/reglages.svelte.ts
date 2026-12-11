// Réglages et dictionnaire personnel, partagés par toute l'interface.
//
// Dans l'application, ils sont lus et enregistrés par la partie Rust (fichiers dans le
// dossier de configuration de l'utilisateur). Dans un simple navigateur (essais de
// l'interface avec `npm run dev`), ils sont gardés dans le stockage local.

import { invoke } from "@tauri-apps/api/core";

export type Theme = "systeme" | "clair" | "sombre";

/** Même structure que `Reglages` dans src-tauri/src/reglages.rs. */
export interface Reglages {
  theme: Theme;
  raccourci: string;
  regles_ignorees: string[];
  typographie_stricte: boolean;
  liberation_memoire_minutes: number;
}

export const REGLAGES_PAR_DEFAUT: Reglages = {
  theme: "systeme",
  raccourci: "Ctrl+Alt+R",
  regles_ignorees: [],
  typographie_stricte: false,
  liberation_memoire_minutes: 10,
};

export const dansTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

class Configuration {
  reglages = $state<Reglages>({ ...REGLAGES_PAR_DEFAUT });
  dictionnaire = $state<string[]>([]);

  readonly motsConnus = $derived(new Set(this.dictionnaire));
  readonly reglesIgnorees = $derived(new Set(this.reglages.regles_ignorees));

  async charger(): Promise<void> {
    if (dansTauri) {
      this.reglages = { ...REGLAGES_PAR_DEFAUT, ...(await invoke<Reglages>("lire_reglages")) };
      this.dictionnaire = await invoke<string[]>("lire_dictionnaire");
    } else {
      const r = localStorage.getItem("virgule.reglages");
      const d = localStorage.getItem("virgule.dictionnaire");
      if (r) this.reglages = { ...REGLAGES_PAR_DEFAUT, ...JSON.parse(r) };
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
