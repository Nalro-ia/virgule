// Note les modèles d'IA sur le corpus de référence, avec la consigne de relecture de
// Virgule (cahier des charges, 5.3 : « évaluation maison »).
//
// Usage : node outils/evaluer-ia.mjs gemma3:4b qwen2.5 …
//         node outils/evaluer-ia.mjs --json gemma3:4b   → résultat brut
// Variable OLLAMA (facultative) : adresse d'Ollama, http://127.0.0.1:11434 par défaut.
//
// Mesures, phrase par phrase :
// - corrigée : la phrase rendue est exactement la phrase attendue ;
// - réécrite : le modèle a changé bien plus que la faute (il a reformulé) ;
// - phrases correctes laissées intactes.
// Chaque mesure est donnée deux fois : sortie brute du modèle, puis sortie « filtrée »
// telle que Virgule la garde d'office (garde-fous : reformulations et changements de sens
// écartés, src/lib/ia/garde-fous.ts).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { CONSIGNE_RELECTURE, limiteJetons, temperature } from "../src/lib/ia/consignes.ts";
import { nettoyerReponse } from "../src/lib/ia/texte.ts";
import { appliquerModifications, modifications } from "../src/lib/correction/differences.ts";
import { modificationsDouteuses } from "../src/lib/ia/garde-fous.ts";

/** Ce que Virgule garde d'office de la réponse du modèle. */
function filtrer(phrase, sortie) {
  const liste = modifications(phrase, sortie);
  const douteuses = modificationsDouteuses(phrase, liste);
  return appliquerModifications(phrase, liste, new Set(liste.flatMap((_, i) => (douteuses.has(i) ? [] : [i]))));
}

const OLLAMA = (process.env.OLLAMA ?? "http://127.0.0.1:11434").replace(/\/$/, "");
const corpus = JSON.parse(readFileSync(fileURLToPath(new URL("../tests/corpus/reference.json", import.meta.url)), "utf8"));

/** Comparaison tolérante : apostrophes, espaces insécables et espaces multiples neutralisés. */
const normaliser = (t) => t.replace(/[’‘]/g, "'").replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();

async function relire(modele, phrase) {
  const reponse = await fetch(`${OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modele,
      stream: false,
      think: false, // comme Virgule : réponse directe des modèles qui « réfléchissent »
      keep_alive: "10m",
      options: { temperature: temperature("relecture"), num_predict: limiteJetons(phrase) },
      messages: [
        { role: "system", content: CONSIGNE_RELECTURE },
        { role: "user", content: phrase },
      ],
    }),
  });
  if (!reponse.ok) throw new Error(`${modele} : ${reponse.status} ${await reponse.text()}`);
  const json = await reponse.json();
  return nettoyerReponse(json.message?.content ?? "", phrase);
}

export async function evaluer(modele) {
  await relire(modele, "Bonjour."); // chargement du modèle, hors chronométrage
  const debut = performance.now();
  const echecs = [];
  let avecCorrection = 0;
  let corrigees = 0;
  let corrigeesFiltre = 0;
  let reecrites = 0;
  for (const cas of corpus.fautes) {
    const sortie = await relire(modele, cas.phrase);
    const changements = modifications(normaliser(cas.phrase), normaliser(sortie)).length;
    if (changements > 3) reecrites++;
    if (!cas.correction) continue;
    avecCorrection++;
    const position = cas.phrase.indexOf(cas.fragment);
    const attendue = cas.phrase.slice(0, position) + cas.correction + cas.phrase.slice(position + cas.fragment.length);
    if (normaliser(sortie) === normaliser(attendue)) corrigees++;
    else echecs.push({ phrase: cas.phrase, attendue, sortie });
    if (normaliser(filtrer(cas.phrase, sortie)) === normaliser(attendue)) corrigeesFiltre++;
  }
  const modifiees = [];
  let modifieesFiltre = 0;
  for (const phrase of corpus.correctes) {
    const sortie = await relire(modele, phrase);
    if (normaliser(sortie) !== normaliser(phrase)) modifiees.push({ phrase, sortie });
    if (normaliser(filtrer(phrase, sortie)) !== normaliser(phrase)) modifieesFiltre++;
  }
  const total = corpus.fautes.length + corpus.correctes.length;
  return {
    modele,
    tauxCorrection: corrigees / avecCorrection,
    tauxReecriture: reecrites / corpus.fautes.length,
    tauxFaussesModifs: modifiees.length / corpus.correctes.length,
    tauxCorrectionFiltre: corrigeesFiltre / avecCorrection,
    tauxFaussesModifsFiltre: modifieesFiltre / corpus.correctes.length,
    secondesParPhrase: (performance.now() - debut) / 1000 / total,
    echecs,
    modifiees,
  };
}

const pourcent = (x) => `${Math.round(x * 100)} %`.padStart(5);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const json = process.argv.includes("--json");
  const modeles = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!modeles.length) {
    console.error("Indique au moins un modèle : node outils/evaluer-ia.mjs gemma3:4b");
    process.exit(1);
  }
  const resultats = [];
  for (const modele of modeles) {
    try {
      const r = await evaluer(modele);
      resultats.push(r);
      if (!json) {
        console.log(
          `${modele.padEnd(22)} corrigées ${pourcent(r.tauxCorrection)} · réécritures ${pourcent(r.tauxReecriture)} · ` +
            `phrases correctes abîmées ${pourcent(r.tauxFaussesModifs)} · ${r.secondesParPhrase.toFixed(1)} s/phrase\n` +
            `${"".padEnd(22)} avec garde-fous : corrigées ${pourcent(r.tauxCorrectionFiltre)} · abîmées ${pourcent(r.tauxFaussesModifsFiltre)}`,
        );
      }
    } catch (e) {
      console.error(`${modele} : ${e.message}`);
    }
  }
  if (json) console.log(JSON.stringify(resultats, null, 2));
}
