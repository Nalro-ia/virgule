// Mesure Virgule sur le corpus de référence (tests/corpus/reference.json).
//
// Usage : npm run corpus           → rapport lisible (toutes les sources fusionnées)
//         npm run corpus -- --grammalecte → Grammalecte seul
//         npm run corpus -- --validation  → corpus de validation (phrases nouvelles)
//         npm run corpus -- --difficile   → corpus difficile (pièges courants, plus large)
//         npm run corpus -- --externe     → corpus externe (écrit par Gemini, jamais vu des règles)
//         npm run corpus -- --externe2    → corpus externe n° 2 (Gemini, niveau expert)
//         npm run corpus -- --externe3    → corpus externe n° 3 (Gemini, niveau expert)
//         npm run corpus -- --regles      → surveillance des règles que les autres corpus n'exercent pas
//         npm run corpus -- --json → résultat brut (utilisé par les tests)
//         npm run corpus -- --languagetool → ajoute un serveur LanguageTool local
//                                            (http://127.0.0.1:8081, à lancer avant)
//
// Pour chaque phrase fautive : la faute est-elle signalée (détection) et la correction
// attendue est-elle parmi les trois premières suggestions (suggestion) ? Pour chaque
// phrase correcte : y a-t-il un signalement (fausse alerte) ?

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { versSignalement } from "../src/lib/correction/grammalecte.ts";
import { analyserAvecSecondePasse } from "../src/lib/correction/seconde-passe.ts";
import { analyserReglesVirgule } from "../src/lib/correction/regles-virgule.ts";
import { REGLAGES_STYLE_PAR_DEFAUT, analyserStyle } from "../src/lib/correction/style.ts";
import { fusionner } from "../src/lib/correction/signalement.ts";
import { REGLES_LT_DESACTIVEES, ecarterFaussesAlertesLT, versSignalements } from "../src/lib/correction/languagetool.ts";

const require = createRequire(import.meta.url);
const { charger } = require("./grammalecte-node.cjs");

const CHEMIN_REFERENCE = fileURLToPath(new URL("../tests/corpus/reference.json", import.meta.url));
const CHEMIN_VALIDATION = fileURLToPath(new URL("../tests/corpus/validation.json", import.meta.url));
const CHEMIN_DIFFICILE = fileURLToPath(new URL("../tests/corpus/difficile.json", import.meta.url));
const CHEMIN_EXTERNE = fileURLToPath(new URL("../tests/corpus/externe.json", import.meta.url));
const CHEMIN_EXTERNE_2 = fileURLToPath(new URL("../tests/corpus/externe-2.json", import.meta.url));
const CHEMIN_EXTERNE_3 = fileURLToPath(new URL("../tests/corpus/externe-3.json", import.meta.url));
const CHEMIN_REGLES = fileURLToPath(new URL("../tests/corpus/regles.json", import.meta.url));
const chemin = (fichier) =>
  ({ validation: CHEMIN_VALIDATION, difficile: CHEMIN_DIFFICILE, externe: CHEMIN_EXTERNE, externe2: CHEMIN_EXTERNE_2, externe3: CHEMIN_EXTERNE_3, regles: CHEMIN_REGLES })[fichier] ?? CHEMIN_REFERENCE;

/**
 * `sources` : « grammalecte » seul, ou « toutes » (Grammalecte, règles Virgule et style,
 * fusionnés comme dans l'application).
 */
export function mesurer(sources = "toutes", fichier = "reference", lt = null) {
  const corpus = JSON.parse(readFileSync(chemin(fichier), "utf8"));
  const { moteur, version, duree } = charger();
  const grammalecte = (phrase) => moteur.analyser(phrase).map((e) => versSignalement(e, phrase, 0));
  // Comme dans l'application : Grammalecte avec sa seconde passe (seconde-passe.ts).
  const grammalecte2 = (phrase) =>
    analyserAvecSecondePasse(phrase, (p) => moteur.analyser(p)).map((e) => versSignalement(e, phrase, 0));
  const analyser =
    sources === "grammalecte"
      ? grammalecte
      : (phrase) =>
          fusionner(
            [grammalecte2(phrase), analyserReglesVirgule(phrase), analyserStyle(phrase, REGLAGES_STYLE_PAR_DEFAUT), lt?.get(phrase) ?? []],
            phrase,
          );

  const parFamille = {};
  const manquees = [];
  const malSuggerees = [];
  let detectees = 0;
  let avecCorrection = 0;
  let correctionsTrouvees = 0;
  const debut = performance.now();

  for (const cas of corpus.fautes) {
    // Le fragment comme mot entier (« a » ne doit pas être trouvé dans « parti »).
    const echappe = cas.fragment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const avant = /^[\p{L}\p{N}]/u.test(cas.fragment) ? "(?<![\\p{L}\\p{N}-])" : "";
    const apres = /[\p{L}\p{N}]$/u.test(cas.fragment) ? "(?![\\p{L}\\p{N}])" : "";
    const position = cas.phrase.search(new RegExp(`${avant}${echappe}${apres}`, "u"));
    if (position < 0) throw new Error(`Fragment absent de la phrase : « ${cas.fragment} » dans « ${cas.phrase} »`);
    const fin = position + cas.fragment.length;
    const touches = analyser(cas.phrase).filter((s) => s.debut < fin && s.fin > position);
    const famille = (parFamille[cas.famille] ??= { total: 0, detectees: 0 });
    famille.total++;
    if (!touches.length) {
      manquees.push(cas);
      continue;
    }
    detectees++;
    famille.detectees++;
    if (cas.correction) {
      // La correction est trouvée si l'une des trois premières suggestions donne la
      // phrase attendue (le passage signalé peut être plus court ou plus long que le fragment).
      avecCorrection++;
      const attendue = cas.phrase.slice(0, position) + cas.correction + cas.phrase.slice(fin);
      const donneAttendue = (s) =>
        s.suggestions.slice(0, 3).some((x) => cas.phrase.slice(0, s.debut) + x + cas.phrase.slice(s.fin) === attendue);
      if (touches.some(donneAttendue)) correctionsTrouvees++;
      else malSuggerees.push({ ...cas, suggestions: touches.flatMap((s) => s.suggestions.slice(0, 3)) });
    }
  }

  const faussesAlertes = [];
  for (const phrase of corpus.correctes) {
    const signalements = analyser(phrase);
    if (signalements.length) {
      faussesAlertes.push({ phrase, signale: signalements.map((s) => phrase.slice(s.debut, s.fin)) });
    }
  }

  return {
    version,
    chargementMs: Math.round(duree),
    analyseMs: Math.round(performance.now() - debut),
    fautes: corpus.fautes.length,
    detectees,
    tauxDetection: detectees / corpus.fautes.length,
    tauxSuggestion: avecCorrection ? correctionsTrouvees / avecCorrection : 1,
    correctes: corpus.correctes.length,
    faussesAlertes,
    tauxFaussesAlertes: faussesAlertes.length / corpus.correctes.length,
    parFamille,
    manquees,
    malSuggerees,
  };
}

const pourcent = (x) => `${Math.round(x * 100)} %`;

function afficher(r) {
  console.log(`Corpus de référence — Grammalecte ${r.version} (chargé en ${r.chargementMs} ms, analyse en ${r.analyseMs} ms)\n`);
  console.log(`Détection        ${r.detectees}/${r.fautes}  ${pourcent(r.tauxDetection)}`);
  console.log(`Bonne suggestion ${pourcent(r.tauxSuggestion)}  (correction attendue dans les 3 premières)`);
  console.log(`Fausses alertes  ${r.faussesAlertes.length}/${r.correctes}  ${pourcent(r.tauxFaussesAlertes)}\n`);
  for (const [famille, f] of Object.entries(r.parFamille)) {
    console.log(`  ${famille.padEnd(12)} ${f.detectees}/${f.total}`);
  }
  if (r.manquees.length) {
    console.log("\nFautes non détectées :");
    for (const c of r.manquees) console.log(`  - « ${c.fragment} » dans : ${c.phrase}`);
  }
  if (r.malSuggerees.length) {
    console.log("\nCorrection attendue absente des 3 premières suggestions :");
    for (const c of r.malSuggerees) console.log(`  - ${c.fragment} → ${c.correction} (proposé : ${c.suggestions.join(", ") || "rien"})`);
  }
  if (r.faussesAlertes.length) {
    console.log("\nFausses alertes :");
    for (const f of r.faussesAlertes) console.log(`  - ${f.phrase} → ${f.signale.join(", ")}`);
  }
}

/** Interroge un serveur LanguageTool local pour chaque phrase du corpus (réglages de l'application). */
async function analysesLanguageTool(fichier, adresse = "http://127.0.0.1:8081") {
  const corpus = JSON.parse(readFileSync(chemin(fichier), "utf8"));
  const resultats = new Map();
  for (const phrase of [...corpus.fautes.map((c) => c.phrase), ...corpus.correctes]) {
    const corps = new URLSearchParams({ text: phrase, language: "fr", disabledRules: REGLES_LT_DESACTIVEES.join(",") });
    const r = await fetch(`${adresse}/v2/check`, { method: "POST", body: corps });
    resultats.set(phrase, ecarterFaussesAlertesLT(versSignalements((await r.json()).matches ?? []), phrase));
  }
  return resultats;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const fichier = process.argv.includes("--validation") ? "validation" : process.argv.includes("--difficile") ? "difficile" : process.argv.includes("--externe") ? "externe" : process.argv.includes("--externe2") ? "externe2" : process.argv.includes("--externe3") ? "externe3" : process.argv.includes("--regles") ? "regles" : "reference";
  const lt = process.argv.includes("--languagetool") ? await analysesLanguageTool(fichier) : null;
  const r = mesurer(process.argv.includes("--grammalecte") ? "grammalecte" : "toutes", fichier, lt);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else afficher(r);
}
