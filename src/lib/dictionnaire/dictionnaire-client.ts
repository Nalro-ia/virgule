// Appels au dictionnaire hors ligne (commandes Rust de src-tauri/src/dictionnaire.rs).

import { Channel, invoke } from "@tauri-apps/api/core";
import { dansTauri } from "$lib/reglages.svelte.ts";
import type { InfosModele, Progression } from "$lib/correction/modele-client.ts";
import { choisirArticles, cle, motsAChercher, type Article } from "./dictionnaire.ts";

export async function etatDictionnaire(): Promise<InfosModele> {
  if (!dansTauri) return { installe: false, taille_octets: 0, ancien: false };
  return invoke("dictionnaire_etat");
}

/** Télécharge le dictionnaire ; `avance` reçoit la part reçue (0 à 1). */
export function telechargerDictionnaire(avance: (part: number) => void): Promise<void> {
  return new Promise((resoudre, rejeter) => {
    const canal = new Channel<Progression>();
    canal.onmessage = (p) => {
      if (p.etape === "avance") avance(p.total ? p.recu / p.total : 0);
      else if (p.etape === "fin") resoudre();
      else rejeter(new Error(p.message));
    };
    invoke("dictionnaire_telecharger", { canal }).catch(rejeter);
  });
}

export async function supprimerDictionnaire(): Promise<void> {
  if (dansTauri) await invoke("dictionnaire_supprimer");
}

/** Articles d'un mot ; `lemmes` : ceux que donne Grammalecte. */
export async function definir(mot: string, lemmes: string[]): Promise<Article[]> {
  const mots = motsAChercher(mot, lemmes);
  if (!mots.length) return [];
  return choisirArticles(mots, await invoke<Article[][]>("dictionnaire_chercher", { cles: mots.map(cle) }));
}
