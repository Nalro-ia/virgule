// Accords possibles de chaque jeton du modèle de langue (CamemBERT), d'après le dictionnaire
// de Grammalecte : deux octets par jeton (petit-boutiste), adjectif (bits 0 à 3), nom (bits
// 4 à 7) et forme verbale (bits 8 à 11, mots entiers seulement).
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
const vocabulaire = JSON.parse(readFileSync(fichier, "utf8")).model.vocab.map(([jeton]) => jeton);
const traits = vocabulaire.map((jeton) => {
  const mot = jeton.replace(/^▁/, "");
  const accords = /^\p{Ll}{3,}$/u.test(mot) ? moteur.traitsAccord(mot) : 0;
  const verbe = jeton !== mot && /^\p{Ll}+$/u.test(mot) ? moteur.traitsVerbe(mot) : 0;
  return accords | (verbe << 8);
});
const octets = Buffer.alloc(traits.length * 2);
traits.forEach((t, i) => octets.writeUInt16LE(t, i * 2));
writeFileSync(new URL("../src-tauri/ressources/traits-camembert.bin", import.meta.url), octets);
console.log(`${traits.length} jetons, dont ${traits.filter((t) => t & 255).length} noms, adjectifs ou participes et ${traits.filter((t) => t >> 8).length} formes verbales.`);
