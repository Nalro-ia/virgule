// Accords possibles de chaque jeton du modèle de langue (CamemBERT), d'après le dictionnaire
// de Grammalecte : un octet par jeton, adjectif (bits 0 à 3) et nom (bits 4 à 7).
//
//   node outils/traits-modele.mjs <tokenizer.json du modèle>
//
// Écrit src-tauri/ressources/traits-camembert.bin. À refaire si la version du modèle
// (FICHIERS dans src-tauri/src/modele.rs) ou le dictionnaire de Grammalecte change.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const fichier = process.argv[2];
if (!fichier) {
  console.error("Usage : node outils/traits-modele.mjs <tokenizer.json>");
  process.exit(1);
}
const { moteur } = createRequire(import.meta.url)("./grammalecte-node.cjs").charger();
const vocabulaire = JSON.parse(readFileSync(fichier, "utf8")).model.vocab.map(([jeton]) => jeton.replace(/^▁/, ""));
const traits = Uint8Array.from(vocabulaire, (mot) => (/^\p{Ll}{3,}$/u.test(mot) ? moteur.traitsAccord(mot) : 0));
writeFileSync(new URL("../src-tauri/ressources/traits-camembert.bin", import.meta.url), traits);
console.log(`${traits.length} jetons, dont ${traits.filter(Boolean).length} noms, adjectifs ou participes.`);
