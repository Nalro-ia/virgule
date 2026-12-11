// Envoi des demandes aux modèles d'IA.
//
// Dans l'application, tout passe par le Rust (src-tauri/src/ia.rs) : pas de blocage
// CORS, et la clé d'API reste dans le coffre de Windows. Dans un simple navigateur
// (essais de l'interface), seul Ollama est joignable, directement.

import { Channel, invoke } from "@tauri-apps/api/core";
import type { ReglagesIa } from "$lib/reglages.svelte.ts";
import { dansTauri } from "$lib/reglages.svelte.ts";
import { limiteJetons } from "$lib/ia/consignes.ts";

export type Fournisseur = "ollama" | "openai";

export interface Connexion {
  fournisseur: Fournisseur;
  adresse: string;
  modele: string;
  /** Nom affiché : « Ollama » ou le nom donné au service. */
  nom: string;
  /** Faux si le texte quitte la machine (service en ligne). */
  local: boolean;
}

export function connexion(r: ReglagesIa): Connexion {
  if (r.fournisseur === "openai") {
    return { fournisseur: "openai", adresse: r.adresse_openai, modele: r.modele_openai, nom: r.nom_openai || "Service", local: r.openai_local };
  }
  return { fournisseur: "ollama", adresse: r.adresse_ollama, modele: r.modele_ollama, nom: "Ollama", local: true };
}

type Morceau = { type: "texte"; texte: string } | { type: "fin" } | { type: "erreur"; message: string };

let prochainId = 1;

export interface Envoi {
  id: number;
  /** Réponse complète ; rejetée en cas d'erreur, résolue avec le texte reçu en cas d'annulation. */
  reponse: Promise<string>;
}

/** Envoie une demande ; `surTexte` reçoit la réponse au fil de l'eau. */
export function envoyer(
  c: Connexion,
  consigne: string,
  texte: string,
  temperature: number,
  surTexte: (recu: string) => void,
): Envoi {
  const id = prochainId++;
  if (!dansTauri) return { id, reponse: envoyerDepuisNavigateur(id, c, consigne, texte, temperature, surTexte) };

  const reponse = new Promise<string>((resoudre, rejeter) => {
    let recu = "";
    const canal = new Channel<Morceau>();
    canal.onmessage = (m) => {
      if (m.type === "texte") {
        recu += m.texte;
        surTexte(recu);
      } else if (m.type === "fin") resoudre(recu);
      else rejeter(new Error(m.message));
    };
    const demande = { id, fournisseur: c.fournisseur, adresse: c.adresse, modele: c.modele, consigne, texte, temperature, limite_jetons: limiteJetons(texte) };
    invoke("ia_envoyer", { demande, canal }).catch(rejeter);
  });
  return { id, reponse };
}

const annulations = new Map<number, AbortController>();

export function annuler(id: number): void {
  if (dansTauri) invoke("ia_annuler", { id });
  else annulations.get(id)?.abort();
}

async function envoyerDepuisNavigateur(
  id: number,
  c: Connexion,
  consigne: string,
  texte: string,
  temperature: number,
  surTexte: (recu: string) => void,
): Promise<string> {
  if (c.fournisseur !== "ollama") throw new Error("Dans le navigateur, seul Ollama est disponible.");
  const controle = new AbortController();
  annulations.set(id, controle);
  let recu = "";
  try {
    const r = await fetch(`${c.adresse.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      signal: controle.signal,
      body: JSON.stringify({
        model: c.modele,
        stream: true,
        keep_alive: "10m",
        options: { temperature, num_predict: limiteJetons(texte) },
        messages: [
          { role: "system", content: consigne },
          { role: "user", content: texte },
        ],
      }),
    });
    if (!r.ok || !r.body) throw new Error(`Ollama a répondu ${r.status}`);
    const lecteur = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let tampon = "";
    for (;;) {
      const { value, done } = await lecteur.read();
      if (done) break;
      tampon += value;
      const lignes = tampon.split("\n");
      tampon = lignes.pop() ?? "";
      for (const ligne of lignes) {
        if (!ligne.trim()) continue;
        const morceau = JSON.parse(ligne);
        if (morceau.message?.content) {
          recu += morceau.message.content;
          surTexte(recu);
        }
      }
    }
    return recu;
  } catch (e) {
    if (controle.signal.aborted) return recu;
    throw e instanceof TypeError ? new Error(`Ollama ne répond pas à ${c.adresse}.`) : e;
  } finally {
    annulations.delete(id);
  }
}

/** Modèles disponibles ; échoue avec un message clair si le service ne répond pas. */
export async function listerModeles(fournisseur: Fournisseur, adresse: string): Promise<string[]> {
  if (dansTauri) return invoke<string[]>("ia_modeles", { fournisseur, adresse });
  if (fournisseur !== "ollama") throw new Error("Dans le navigateur, seul Ollama est disponible.");
  try {
    const r = await fetch(`${adresse.replace(/\/$/, "")}/api/tags`);
    const json = await r.json();
    return (json.models ?? []).map((m: { name: string }) => m.name).sort();
  } catch {
    throw new Error(`Ollama ne répond pas à ${adresse}.`);
  }
}

export async function enregistrerCle(fournisseur: Fournisseur, cle: string): Promise<void> {
  await invoke("ia_enregistrer_cle", { fournisseur, cle });
}

export async function clePresente(fournisseur: Fournisseur): Promise<boolean> {
  return dansTauri ? invoke<boolean>("ia_cle_presente", { fournisseur }) : false;
}
