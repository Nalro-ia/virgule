// Service de fond : seul à parler à Virgule (messagerie native), et gardien de la liste des
// sites où l'extension corrige d'elle-même.

import "./exclusions.js";
import { NOM_HOTE, motifDuSite } from "./commun.js";

const { siteExclu } = globalThis.virguleExclusions;
/** Fichiers injectés dans une page : les règles d'exclusion d'abord. */
const SCRIPTS = ["exclusions.js", "contenu.js"];

const ID_SCRIPT = "virgule";

/** Envoie un message à Virgule installé sur le PC et renvoie sa réponse. */
function versVirgule(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendNativeMessage(NOM_HOTE, message, (reponse) => {
      if (chrome.runtime.lastError) {
        // Hôte introuvable : Virgule absent, ou option décochée (inscription retirée).
        resolve({ erreur: "non-installe" });
      } else resolve(reponse ?? { erreur: "virgule-ferme" });
    });
  });
}

async function sitesActifs() {
  const { sites = [] } = await chrome.storage.local.get("sites");
  const { origins = [] } = await chrome.permissions.getAll();
  return sites.filter((s) => origins.includes(s) && !siteExclu(new URL(s.replace("/*", "/")).hostname));
}

/** Script de correction injecté d'office sur les sites choisis « toujours ». */
async function majScripts() {
  const actifs = await sitesActifs();
  await chrome.scripting.unregisterContentScripts({ ids: [ID_SCRIPT] }).catch(() => {});
  if (actifs.length) {
    await chrome.scripting.registerContentScripts([
      { id: ID_SCRIPT, matches: actifs, js: SCRIPTS, runAt: "document_idle", persistAcrossSessions: true },
    ]);
  }
}

async function oublierSite(motif) {
  const { sites = [] } = await chrome.storage.local.get("sites");
  await chrome.storage.local.set({ sites: sites.filter((s) => s !== motif) });
  await chrome.permissions.remove({ origins: [motif] }).catch(() => {});
  await majScripts();
}

chrome.runtime.onInstalled.addListener(majScripts);
chrome.runtime.onStartup.addListener(majScripts);
// Autorisation retirée depuis la page des extensions : le site sort de la liste.
chrome.permissions.onRemoved.addListener(({ origins = [] }) => origins.forEach(oublierSite));

chrome.runtime.onMessage.addListener((demande, expediteur, repondre) => {
  if (expediteur.id !== chrome.runtime.id) return false;
  (async () => {
    switch (demande?.type) {
      case "ping":
        return versVirgule({ type: "ping" });
      case "analyse":
        if (typeof demande.texte !== "string") return { erreur: "message-illisible" };
        return versVirgule({ type: "analyse", texte: demande.texte });
      case "site-ajoute": {
        if (siteExclu(new URL(demande.motif.replace("/*", "/")).hostname)) return { erreur: "site-exclu" };
        const { sites = [] } = await chrome.storage.local.get("sites");
        if (!sites.includes(demande.motif)) await chrome.storage.local.set({ sites: [...sites, demande.motif] });
        await majScripts();
        return { ok: true };
      }
      case "site-retire":
        await oublierSite(demande.motif);
        return { ok: true };
      case "site-actif": {
        const motif = motifDuSite(demande.adresse);
        return { actif: motif !== null && (await sitesActifs()).includes(motif) };
      }
      default:
        return { erreur: "message-inconnu" };
    }
  })().then(repondre);
  return true; // réponse asynchrone
});
