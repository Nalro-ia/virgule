// Mesure de chaque règle du catalogue (src/lib/correction/catalogue.ts), prise seule.
//
// Usage : node outils/mesurer-regles.mjs [--wikipedia <textes.json>] [--max <n>]
//
// - Corpus du dépôt (tests/corpus/*.json) : pour chaque faute, les règles qui touchent le
//   fragment fautif (« trouvées ») et celles dont une des trois premières suggestions
//   donne la phrase attendue (« corrigées ») ; sur les phrases correctes, les alertes de
//   chaque règle (« fausses »).
// - Wikipédia (option, hors du dépôt) : un fichier JSON [{ texte }] de phrases supposées
//   justes ; on compte les alertes de chaque règle. Une alerte n'est pas forcément
//   fausse (Wikipédia a des fautes) : `--voir` les affiche pour les relire.
//
// Écrit src/lib/correction/mesures-regles.json. Les sources statistiques (n-grammes,
// modèle) demandent leurs données : elles gardent la mesure faite à part (voir
// docs/DEVELOPPEMENT.md) et sont reportées telles quelles.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { CATALOGUE, MESURES_REGLES } from "../src/lib/correction/catalogue.ts";
import { analyserReglesVirgule } from "../src/lib/correction/regles-virgule.ts";
import { REGLAGES_STYLE_PAR_DEFAUT, analyserStyle } from "../src/lib/correction/style.ts";

const require = createRequire(import.meta.url);
const { charger } = require("./grammalecte-node.cjs");

const CORPUS = ["reference", "validation", "difficile", "externe", "externe-2", "externe-3"];
const SORTIE = fileURLToPath(new URL("../src/lib/correction/mesures-regles.json", import.meta.url));

const args = process.argv.slice(2);
const option = (nom) => {
  const i = args.indexOf(nom);
  return i >= 0 ? args[i + 1] : undefined;
};
const voir = args.includes("--voir");
const max = Number(option("--max") ?? Infinity);

const { moteur } = charger();
const ids = new Set(CATALOGUE.map((e) => e.id));

/** Signalements des règles Virgule seules (sans fusion avec Grammalecte). */
function signalements(phrase) {
  const phraseRegles = JSON.parse(JSON.stringify(moteur.analyser(phrase))).filter((e) => ids.has(e.regle));
  return [...analyserReglesVirgule(phrase), ...phraseRegles, ...analyserStyle(phrase, REGLAGES_STYLE_PAR_DEFAUT)];
}

const mesures = {};
const vide = () => ({ corpus: { trouvees: 0, corrigees: 0, fausses: 0 }, wikipedia: null });
for (const e of CATALOGUE) mesures[e.id] = vide();

let nbFautes = 0;
let nbCorrectes = 0;
for (const nom of CORPUS) {
  const corpus = JSON.parse(readFileSync(new URL(`../tests/corpus/${nom}.json`, import.meta.url), "utf8"));
  for (const cas of corpus.fautes) {
    nbFautes++;
    const echappe = cas.fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const avant = /^[\p{L}\p{N}]/u.test(cas.fragment) ? "(?<![\\p{L}\\p{N}-])" : "";
    const apres = /[\p{L}\p{N}]$/u.test(cas.fragment) ? "(?![\\p{L}\\p{N}])" : "";
    const position = cas.phrase.search(new RegExp(`${avant}${echappe}${apres}`, "u"));
    if (position < 0) continue;
    const fin = position + cas.fragment.length;
    const attendue = cas.correction ? cas.phrase.slice(0, position) + cas.correction + cas.phrase.slice(fin) : null;
    const vues = new Set();
    for (const s of signalements(cas.phrase)) {
      if (!(s.debut < fin && s.fin > position) || vues.has(s.regle)) continue;
      vues.add(s.regle);
      const m = mesures[s.regle].corpus;
      m.trouvees++;
      if (attendue && s.suggestions.slice(0, 3).some((x) => cas.phrase.slice(0, s.debut) + x + cas.phrase.slice(s.fin) === attendue)) m.corrigees++;
    }
  }
  for (const phrase of corpus.correctes) {
    nbCorrectes++;
    for (const regle of new Set(signalements(phrase).map((s) => s.regle))) mesures[regle].corpus.fausses++;
  }
}

let wikipedia = null;
const fichierWiki = option("--wikipedia");
if (fichierWiki) {
  let phrases = 0;
  for (const e of CATALOGUE) mesures[e.id].wikipedia = { alertes: 0 };
  fin: for (const article of JSON.parse(readFileSync(fichierWiki, "utf8"))) {
    for (const paragraphe of article.texte.split(/\n+/)) {
      for (const phrase of paragraphe.split(/(?<=[.!?])\s+/)) {
        if (phrases >= max) break fin;
        phrases++;
        for (const s of signalements(phrase)) {
          if (s.regle === "virgule_repetition") continue; // le style n'est pas une faute
          mesures[s.regle].wikipedia.alertes++;
          if (voir) console.log(`${s.regle} | ${phrase.slice(0, s.debut)}[[${phrase.slice(s.debut, s.fin)}]]${phrase.slice(s.fin)}`);
        }
      }
    }
  }
  wikipedia = { phrases };
}

// Sources statistiques : mesure faite à part, reportée.
for (const id of ["ngrammes", "modele_homophones"]) if (MESURES_REGLES.regles[id]) mesures[id] = MESURES_REGLES.regles[id];

const resultat = {
  date: new Date().toISOString().slice(0, 10),
  sources: { corpus: { fautes: nbFautes, correctes: nbCorrectes }, wikipedia },
  regles: mesures,
};
writeFileSync(SORTIE, JSON.stringify(resultat, null, 2) + "\n");
console.log(`Corpus : ${nbFautes} fautes, ${nbCorrectes} phrases correctes${wikipedia ? ` ; Wikipédia : ${wikipedia.phrases} phrases` : ""}.`);
const fausses = Object.entries(mesures).filter(([, m]) => m.corpus?.fausses);
console.log(`Règles avec une fausse alerte dans les corpus : ${fausses.map(([id, m]) => `${id} (${m.corpus.fausses})`).join(", ") || "aucune"}.`);
