// Appels au modèle de langue des homophones et des accords (commandes Rust de src-tauri/src/modele.rs).

import { Channel, invoke } from "@tauri-apps/api/core";
import { dansTauri } from "$lib/reglages.svelte.ts";
import { SourceAccords, type Chercheur, type QuestionAccord, type ReponseAccord } from "./accords-modele.ts";
import { SourceFautes, type Dictionnaire, type FauteModele } from "./fautes-modele.ts";
import { SourceModele, type Question } from "./homophones-modele.ts";
import { SourceMots, type Surprise } from "./mots-modele.ts";

export interface InfosModele {
  installe: boolean;
  taille_octets: number;
  /** Un modèle plus sûr peut remplacer celui du disque. */
  ancien: boolean;
}

export type Progression = { etape: "avance"; recu: number; total: number } | { etape: "fin" } | { etape: "erreur"; message: string };

export async function etatModele(): Promise<InfosModele> {
  if (!dansTauri) return { installe: false, taille_octets: 0, ancien: false };
  return invoke("modele_etat");
}

/** Télécharge le modèle ; `avance` reçoit la part reçue (0 à 1). */
export function telechargerModele(avance: (part: number) => void): Promise<void> {
  return new Promise((resoudre, rejeter) => {
    const canal = new Channel<Progression>();
    canal.onmessage = (p) => {
      if (p.etape === "avance") avance(p.total ? p.recu / p.total : 0);
      else if (p.etape === "fin") resoudre();
      else rejeter(new Error(p.message));
    };
    invoke("modele_telecharger", { canal }).catch(rejeter);
  });
}

/** Remplace en arrière-plan un modèle d'une version précédente ; l'ancien sert en attendant. */
export async function mettreAJourModele(): Promise<void> {
  if ((await etatModele()).ancien) await telechargerModele(() => {});
}

export async function supprimerModele(): Promise<void> {
  if (dansTauri) await invoke("modele_supprimer");
}

/** Rend la mémoire du modèle (rechargé à la prochaine analyse). */
export async function libererModele(): Promise<void> {
  if (dansTauri) await invoke("modele_liberer");
}

/** Accords vérifiés par le modèle local ; `chercher` donne les mots à vérifier. */
export function sourceAccords(chercher: Chercheur): SourceAccords {
  return new SourceAccords(chercher, (questions: QuestionAccord[]) => invoke<(ReponseAccord | null)[]>("modele_accords", { questions }));
}

/** Mots pris pour un autre, repérés par le modèle local. */
export function sourceMots(): SourceMots {
  return new SourceMots((phrases: string[]) => invoke<Surprise[][]>("modele_surprises", { phrases }));
}

/** Fautes trouvées par le modèle entraîné pour cela ; rien tant que le modèle installé ne sait pas le faire. */
export function sourceFautes(dictionnaire: Dictionnaire): SourceFautes {
  return new SourceFautes((phrases: string[]) => invoke<FauteModele[][]>("modele_fautes", { phrases }), dictionnaire);
}

/** Homophones tranchés par le modèle local. */
export function sourceModele(): SourceModele {
  return new SourceModele((questions: Question[]) => invoke<(number | null)[][]>("modele_comparer", { questions }));
}
