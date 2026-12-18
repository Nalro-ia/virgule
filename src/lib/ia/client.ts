// Envoi des demandes aux modèles d'IA.
//
// Dans l'application, tout passe par le Rust (src-tauri/src/ia.rs) : pas de blocage
// CORS, et la clé d'API reste dans le coffre de Windows. Dans un simple navigateur
// (essais de l'interface), seul Ollama est joignable, directement.

import { Channel, invoke } from "@tauri-apps/api/core";
import type { ReglagesIa } from "$lib/reglages.svelte.ts";
import { dansTauri } from "$lib/reglages.svelte.ts";
import { limiteJetons } from "$lib/ia/consignes.ts";
import type { Catalogue, Materiel } from "$lib/ia/materiel.ts";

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
        // Les modèles qui « réfléchissent » (qwen3.5…) répondent directement : sans
        // cela, la réponse arrive très lentement, voire vide. Ignoré par les autres.
        think: false,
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

// ── Matériel, catalogue, téléchargement ────────────────────────────────────────


export async function detecterMateriel(): Promise<Materiel | null> {
  return dansTauri ? invoke<Materiel>("detecter_materiel") : null;
}

/** Catalogue des modèles, livré avec Virgule (static/catalogue-modeles.json). */
export async function chargerCatalogue(): Promise<Catalogue> {
  const r = await fetch("/catalogue-modeles.json");
  return r.json();
}

export type Avancement = { type: "etape"; statut: string; fait: number; total: number } | { type: "fin" } | { type: "erreur"; message: string };

/** Télécharge un modèle dans Ollama ; `annuler(id)` l'interrompt. */
export function telechargerModele(adresse: string, modele: string, surAvancement: (a: Avancement & { type: "etape" }) => void): Envoi {
  const id = prochainId++;
  if (!dansTauri) return { id, reponse: telechargerDepuisNavigateur(id, adresse, modele, surAvancement) };
  const reponse = new Promise<string>((resoudre, rejeter) => {
    const canal = new Channel<Avancement>();
    canal.onmessage = (a) => {
      if (a.type === "etape") surAvancement(a);
      else if (a.type === "fin") resoudre(modele);
      else rejeter(new Error(a.message));
    };
    invoke("ia_telecharger", { id, adresse, modele, canal }).catch(rejeter);
  });
  return { id, reponse };
}

async function telechargerDepuisNavigateur(
  id: number,
  adresse: string,
  modele: string,
  surAvancement: (a: Avancement & { type: "etape" }) => void,
): Promise<string> {
  const controle = new AbortController();
  annulations.set(id, controle);
  try {
    const r = await fetch(`${adresse.replace(/\/$/, "")}/api/pull`, {
      method: "POST",
      signal: controle.signal,
      body: JSON.stringify({ model: modele, stream: true }),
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
        const v = JSON.parse(ligne);
        if (v.error) throw new Error(`Téléchargement impossible : ${v.error}`);
        surAvancement({ type: "etape", statut: v.status ?? "", fait: v.completed ?? 0, total: v.total ?? 0 });
      }
    }
    return modele;
  } catch (e) {
    if (controle.signal.aborted) return modele;
    throw e instanceof TypeError ? new Error(`Ollama ne répond pas à ${adresse}.`) : e;
  } finally {
    annulations.delete(id);
  }
}

/** Vrai si Ollama a déjà ce modèle en mémoire (réponse immédiate). */
export async function modeleCharge(adresse: string, modele: string): Promise<boolean> {
  if (dansTauri) return invoke<boolean>("ia_modele_charge", { adresse, modele });
  try {
    const r = await fetch(`${adresse.replace(/\/$/, "")}/api/ps`);
    const court = (m: string) => m.replace(/:latest$/, "");
    return ((await r.json()).models ?? []).some((m: { name: string }) => court(m.name) === court(modele));
  } catch {
    return false;
  }
}

export async function ouvrirPageOllama(page: "telechargement" | "modeles"): Promise<void> {
  if (dansTauri) await invoke("ouvrir_page_ollama", { page });
  else window.open(page === "telechargement" ? "https://ollama.com/download/windows" : "https://ollama.com/library", "_blank");
}

/** Vrai si Ollama répond à cette adresse. */
export async function ollamaRepond(adresse: string): Promise<boolean> {
  try {
    await listerModeles("ollama", adresse);
    return true;
  } catch {
    return false;
  }
}
