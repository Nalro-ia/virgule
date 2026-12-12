// Mesure Virgule sur le corpus de référence (tests/corpus/reference.json).
//
// Usage : npm run corpus           → rapport lisible (toutes les sources fusionnées)
//         npm run corpus -- --grammalecte → Grammalecte seul
//         npm run corpus -- --validation  → corpus de validation (phrases nouvelles)
//         npm run corpus -- --json → résultat brut (utilisé par les tests)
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

const require = createRequire(import.meta.url);
const { charger } = require("./grammalecte-node.cjs");

const CHEMIN_REFERENCE = fileURLToPath(new URL("../tests/corpus/reference.json", import.meta.url));
const CHEMIN_VALIDATION = fileURLToPath(new URL("../tests/corpus/validation.json", import.meta.url));

/**
 * `sources` : « grammalecte » seul, ou « toutes » (Grammalecte, règles Virgule et style,
 * fusionnés comme dans l'application).
 */
export function mesurer(sources = "toutes", fichier = "reference") {
  const corpus = JSON.parse(readFileSync(fichier === "validation" ? CHEMIN_VALIDATION : CHEMIN_REFERENCE, "utf8"));
  const { moteur, version, duree } = charger();
  const grammalecte = (phrase) => moteur.analyser(phrase).map((e) => versSignalement(e, phrase, 0));
  // Comme dans l'application : Grammalecte avec sa seconde passe (seconde-passe.ts).
  const grammalecte2 = (phrase) =>
    analyserAvecSecondePasse(phrase, (p) => moteur.analyser(p)).map((e) => versSignalement(e, phrase, 0));
  const analyser =
    sources === "grammalecte"
      ? grammalecte
      : (phrase) => fusionner([grammalecte2(phrase), analyserReglesVirgule(phrase), analyserStyle(phrase, REGLAGES_STYLE_PAR_DEFAUT)], phrase);

  const parFamille = {};
  const manquees = [];
  const malSuggerees = [];
  let detectees = 0;
  let avecCorrection = 0;
  let correctionsTrouvees = 0;
  const debut = performance.now();

  for (const cas of corpus.fautes) {
    const position = cas.phrase.indexOf(cas.fragment);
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = mesurer(
    process.argv.includes("--grammalecte") ? "grammalecte" : "toutes",
    process.argv.includes("--validation") ? "validation" : "reference",
  );
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else afficher(r);
}
