// Écrit docs/REGLES.md à partir du catalogue (src/lib/correction/catalogue.ts) et des
// mesures (src/lib/correction/mesures-regles.json, voir outils/mesurer-regles.mjs).
//
// Usage : npm run catalogue
// Un test (tests/unitaires/catalogue.test.ts) vérifie que le fichier est à jour.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { CATALOGUE, MESURES_REGLES, MOTEURS, SELON_LE_MOT } from "../src/lib/correction/catalogue.ts";
import { GUIDE } from "../src/lib/explications/guide.ts";

export const CHEMIN_DOC = fileURLToPath(new URL("../docs/REGLES.md", import.meta.url));

/** @param {string} t */
const cellule = (t) => t.replace(/\|/g, "\\|").replace(/\n+/g, " ");

/** @param {string} id */
function mesure(id) {
  const m = MESURES_REGLES.regles[id];
  if (!m) return ["—", "—", "—"];
  if (!m.corpus) return ["voir note", "voir note", "voir note"];
  const c = m.corpus;
  return [c.trouvees ? `${c.trouvees} (${c.corrigees} bien corrigée${c.corrigees > 1 ? "s" : ""})` : "0", String(c.fausses), m.wikipedia ? String(m.wikipedia.alertes) : "—"];
}

export function rendreCatalogue() {
  const M = MESURES_REGLES;
  /** @type {string[]} */
  const lignes = [];
  const l = (t = "") => lignes.push(t);
  l("# Catalogue des règles de Virgule");
  l();
  l("<!-- Fichier produit par `npm run catalogue` : ne pas modifier à la main. -->");
  l();
  l("Toutes les règles écrites pour Virgule, rangées par fiche du guide. Pour chacune : son");
  l("identifiant, un exemple de faute, et sa précision mesurée seule (sans les autres sources).");
  l("La liste de référence est `src/lib/correction/catalogue.ts` ; un test refuse une règle");
  l("sans fiche, sans exemples ou sans mesure.");
  l();
  l(`Mesure du ${M.date} (\`node outils/mesurer-regles.mjs --wikipedia <textes.json>\`) :`);
  l(`- **Corpus** : les ${M.sources.corpus.fautes} fautes et ${M.sources.corpus.correctes} phrases correctes de \`tests/corpus\`.`);
  l("  « Trouvées » : la règle touche la faute ; « bien corrigées » : sa suggestion donne la phrase");
  l("  attendue ; « fausses » : alertes sur les phrases correctes.");
  if (M.sources.wikipedia) {
    l(`- **Wikipédia** : alertes sur ${M.sources.wikipedia.phrases.toLocaleString("fr-FR")} phrases d'articles (hors du dépôt).`);
    l("  Wikipédia contient des fautes : une alerte n'est pas forcément fausse, chacune se relit");
    l("  avec `--voir`.");
  }
  l();
  l("Moteurs :");
  for (const [cle, m] of Object.entries(MOTEURS)) {
    const n = CATALOGUE.filter((e) => e.moteur === cle).length;
    l(`- **${m.nom}** (\`${m.fichier}\`) : ${n} règle${n > 1 ? "s" : ""}.`);
  }
  l();

  const fiches = [...GUIDE.map((f) => ({ id: f.id, titre: f.titre })), { id: SELON_LE_MOT, titre: "Sources statistiques (fiche selon le mot signalé)" }];
  for (const f of fiches) {
    const regles = CATALOGUE.filter((e) => e.fiche === f.id);
    if (!regles.length) continue;
    l(`## ${f.titre}`);
    l();
    l("| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |");
    l("|---|---|---|---|---|---|");
    for (const e of regles) {
      const [trouvees, fausses, wiki] = mesure(e.id);
      l(`| ${cellule(e.titre)} \`${e.id}\` | ${e.moteur} | ${cellule(e.exemples.fautes[0] ?? "—")} | ${trouvees} | ${fausses} | ${wiki} |`);
    }
    const notes = regles.filter((e) => M.regles[e.id]?.note);
    if (notes.length) {
      l();
      for (const e of notes) l(`- \`${e.id}\` : ${M.regles[e.id]?.note}`);
    }
    l();
  }

  const absentes = CATALOGUE.filter((e) => M.regles[e.id]?.corpus?.trouvees === 0 && e.moteur !== "style");
  if (absentes.length) {
    l("## Règles qu'aucun corpus ne met à l'épreuve");
    l();
    l("Ces règles n'ont trouvé aucune faute des corpus : elles viennent souvent du banc de");
    l("Wikipédia. Il leur manque des cas dans `tests/corpus` pour les surveiller.");
    l();
    l(absentes.map((e) => `\`${e.id}\``).join(", ") + ".");
    l();
  }
  return lignes.join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writeFileSync(CHEMIN_DOC, rendreCatalogue());
  console.log(`docs/REGLES.md : ${CATALOGUE.length} règles.`);
}
