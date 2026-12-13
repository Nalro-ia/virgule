// Fenêtre de l'icône : état de la liaison avec Virgule, et choix des sites où corriger.

import "./exclusions.js";
import { message, motifDuSite } from "./commun.js";

const { siteExclu } = globalThis.virguleExclusions;

const $ = (id) => document.getElementById(id);
const envoyer = (demande) => chrome.runtime.sendMessage(demande);

async function injecter(onglet) {
  await chrome.scripting.executeScript({ target: { tabId: onglet.id }, files: ["exclusions.js", "contenu.js"] });
}

async function afficher() {
  const [onglet] = await chrome.tabs.query({ active: true, currentWindow: true });
  const motif = onglet?.url ? motifDuSite(onglet.url) : null;

  const ping = await envoyer({ type: "ping" });
  const etat = $("etat");
  if (ping?.ok) {
    etat.textContent = `Virgule ${ping.version} est prêt.`;
    etat.classList.remove("erreur");
  } else {
    etat.textContent = message(ping?.erreur);
    etat.classList.add("erreur");
  }

  if (!motif) {
    $("special").hidden = false;
    return;
  }
  const nomDuSite = new URL(onglet.url).hostname;
  if (siteExclu(nomDuSite)) {
    $("exclu").hidden = false;
    return;
  }
  $("site").hidden = false;
  $("nom-site").textContent = nomDuSite;
  const { actif } = await envoyer({ type: "site-actif", adresse: onglet.url });
  $("inactif").hidden = actif;
  $("actif").hidden = !actif;

  $("une-fois").onclick = async () => {
    await injecter(onglet);
    window.close();
  };
  $("toujours").onclick = async () => {
    // Le navigateur demande l'accord pour ce site seulement.
    if (!(await chrome.permissions.request({ origins: [motif] }))) return;
    await envoyer({ type: "site-ajoute", motif });
    await injecter(onglet);
    window.close();
  };
  $("retirer").onclick = async () => {
    await envoyer({ type: "site-retire", motif });
    await chrome.tabs.reload(onglet.id);
    window.close();
  };
}

afficher();
