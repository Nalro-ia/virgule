// L'IA de relecture face aux vraies fautes de WiCoPaCo (mots existants mal employés).
//
// Usage : node outils/wicopaco-ia.mjs <resultats.json> <modele> [--n 120]
//   resultats.json : la sortie --json de outils/wicopaco.mjs (partie « test »).
// Pour chaque cas, l'IA relit la phrase fautive puis la phrase corrigée :
//   - réparée : le passage autour de la faute est devenu celui de la correction ;
//   - abîmée : sur la phrase corrigée, l'IA a modifié le passage corrigé.
// Comparé à Virgule (règles) sur les mêmes cas.

import { readFileSync } from "node:fs";

import { CONSIGNE_RELECTURE, limiteJetons, temperature } from "../src/lib/ia/consignes.ts";
import { nettoyerReponse } from "../src/lib/ia/texte.ts";
import { appliquerModifications, modifications } from "../src/lib/correction/differences.ts";
import { modificationsDouteuses } from "../src/lib/ia/garde-fous.ts";

/** Ce que Virgule garde d'office de la réponse du modèle (garde-fous appliqués). */
function filtrer(phrase, sortie) {
  const liste = modifications(phrase, sortie);
  const douteuses = modificationsDouteuses(phrase, liste);
  return appliquerModifications(phrase, liste, new Set(liste.flatMap((_, i) => (douteuses.has(i) ? [] : [i]))));
}

const OLLAMA = (process.env.OLLAMA ?? "http://127.0.0.1:11434").replace(/\/$/, "");
const [fichier, modele] = process.argv.slice(2);
const i = process.argv.indexOf("--n");
const n = i > 0 ? Number(process.argv[i + 1]) : 120;

const normaliser = (t) => t.replace(/[’‘]/g, "'").replace(/[  ]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

async function relire(phrase) {
  const r = await fetch(`${OLLAMA}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: modele,
      stream: false,
      // Les modèles qui « réfléchissent » (Qwen 3.5, DeepSeek R1…) répondent sans réfléchir à voix haute.
      think: false,
      keep_alive: "10m",
      options: { temperature: temperature("relecture"), num_predict: limiteJetons(phrase) },
      messages: [
        { role: "system", content: CONSIGNE_RELECTURE },
        { role: "user", content: phrase },
      ],
    }),
  });
  return nettoyerReponse((await r.json()).message?.content ?? "", phrase);
}

/** Le passage autour de la faute : deux mots avant, deux mots après. */
function fenetre(phrase, debut, fin) {
  const avant = phrase.slice(0, debut).trim().split(" ").slice(-2).join(" ");
  const apres = phrase.slice(fin).trim().split(" ").slice(0, 2).join(" ");
  return normaliser(`${avant} ${phrase.slice(debut, fin)} ${apres}`).replace(/[.,;:!?»«"()]/g, "").trim();
}
const contient = (texte, passage) => normaliser(texte).replace(/[.,;:!?»«"()]/g, "").includes(passage);

const cas = JSON.parse(readFileSync(fichier, "utf8")).filter((c) => c.categorie === "existant").slice(0, n);
let reparees = 0, abimees = 0, virgule = 0, ensemble = 0, repareesF = 0, abimeesF = 0;
const debut = performance.now();
for (const c of cas) {
  const finApres = c.fin - c.faute.length + c.correction.length;
  const attendu = fenetre(c.apres, c.debut, finApres);
  const r1 = await relire(c.avant);
  const r2 = await relire(c.apres);
  const ok = contient(r1, attendu);
  if (ok) reparees++;
  if (!contient(r2, attendu)) {
    abimees++;
    if (process.argv.includes("--details")) console.log(`  abîmée : ${c.apres}\n       → ${r2}`);
  }
  if (contient(filtrer(c.avant, r1), attendu)) repareesF++;
  const f2 = filtrer(c.apres, r2);
  if (normaliser(f2) !== normaliser(c.apres)) {
    abimeesF++;
    if (process.argv.includes("--details")) console.log(`  filtrée modifiée : ${c.apres}\n       → ${f2}`);
  }
  if (c.Virgule.detectee) virgule++;
  if (ok || c.Virgule.detectee) ensemble++;
}
const pc = (x) => `${Math.round((100 * x) / cas.length)} %`;
console.log(`${modele} — ${cas.length} mots existants mal employés (${Math.round((performance.now() - debut) / 1000)} s)`);
console.log(`  Virgule (règles) détecte     ${pc(virgule)}`);
console.log(`  IA : faute réparée           ${pc(reparees)}`);
console.log(`  IA : phrase juste abîmée     ${pc(abimees)}`);
console.log(`  Règles ou IA                 ${pc(ensemble)}`);
console.log(`  Avec garde-fous : réparée    ${pc(repareesF)}`);
console.log(`  Avec garde-fous : juste modifiée ${pc(abimeesF)}`);
