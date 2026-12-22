// Appels au modèle des homophones (commandes Rust de src-tauri/src/modele.rs).

import { Channel, invoke } from "@tauri-apps/api/core";
import { dansTauri } from "$lib/reglages.svelte.ts";
import { SourceModele, type Question } from "./homophones-modele.ts";

export interface InfosModele {
  installe: boolean;
  taille_octets: number;
}

export type Progression = { etape: "avance"; recu: number; total: number } | { etape: "fin" } | { etape: "erreur"; message: string };

export async function etatModele(): Promise<InfosModele> {
  if (!dansTauri) return { installe: false, taille_octets: 0 };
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

export async function supprimerModele(): Promise<void> {
  if (dansTauri) await invoke("modele_supprimer");
}

/** Rend la mémoire du modèle (rechargé à la prochaine analyse). */
export async function libererModele(): Promise<void> {
  if (dansTauri) await invoke("modele_liberer");
}

/** Source d'analyse branchée sur le modèle local. */
export function sourceModele(): SourceModele {
  return new SourceModele((questions: Question[]) => invoke<(number | null)[][]>("modele_comparer", { questions }));
}
