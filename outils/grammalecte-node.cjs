// Charge Grammalecte (version JavaScript) et l'analyse de Virgule sous Node, pour les
// tests et le corpus de référence.
//
// Le moteur vient de l'extension Firefox : il est écrit pour un « worker » web, où les
// fichiers sont chargés à la suite dans une même portée (importScripts) et les données
// lues par XMLHttpRequest. On reproduit cet environnement dans un contexte isolé de
// Node, sans modifier le moteur, puis on y charge static/analyse-grammalecte.js : c'est
// exactement le code qui tourne dans l'application.

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const RACINE = path.join(__dirname, "..");
const VENDOR = path.join(RACINE, "vendor");

const FICHIERS_MOTEUR = [
  "grammalecte/graphspell/helpers.js",
  "grammalecte/graphspell/str_transform.js",
  "grammalecte/graphspell/char_player.js",
  "grammalecte/graphspell/lexgraph_fr.js",
  "grammalecte/graphspell/ibdawg.js",
  "grammalecte/graphspell/spellchecker.js",
  "grammalecte/text.js",
  "grammalecte/graphspell/tokenizer.js",
  "grammalecte/fr/conj.js",
  "grammalecte/fr/mfsp.js",
  "grammalecte/fr/phonet.js",
  "grammalecte/fr/thesaurus.js",
  "grammalecte/fr/cregex.js",
  "grammalecte/fr/gc_options.js",
  "grammalecte/fr/gc_functions.js",
  "grammalecte/fr/gc_rules.js",
  "grammalecte/fr/gc_rules_graph.js",
  "grammalecte/fr/gc_engine.js",
];

/** XMLHttpRequest minimal et synchrone qui lit les fichiers du moteur sur le disque. */
class FauxXHR {
  open(_methode, chemin) {
    this.chemin = chemin;
  }
  overrideMimeType() {}
  send() {
    this.responseText = fs.readFileSync(path.join(VENDOR, this.chemin), "utf8");
  }
}

/**
 * Charge le moteur ; rend l'objet VirguleGrammalecte (initialiser, analyser,
 * synonymes…) déjà initialisé, avec la durée de chargement.
 */
function charger(reglages = {}) {
  const debut = performance.now();
  const contexte = vm.createContext({
    console: { log() {}, error: console.error, warn: console.warn },
    XMLHttpRequest: FauxXHR,
    performance,
  });
  contexte.self = contexte;
  for (const f of FICHIERS_MOTEUR) {
    vm.runInContext(fs.readFileSync(path.join(VENDOR, f), "utf8"), contexte, { filename: f });
  }
  const analyse = path.join(RACINE, "static", "analyse-grammalecte.js");
  vm.runInContext(fs.readFileSync(analyse, "utf8"), contexte, { filename: "analyse-grammalecte.js" });
  const moteur = contexte.VirguleGrammalecte;
  const { version } = moteur.initialiser(reglages);
  return { moteur, version, duree: performance.now() - debut };
}

module.exports = { charger };
