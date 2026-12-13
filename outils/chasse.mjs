// Chasse aux fausses alertes : analyse de gros textes justes (déjà relus) et liste de
// tout ce que Virgule y signale. Sur un texte relu, chaque signalement est très
// probablement une fausse alerte.
//
// Usage : node outils/chasse.mjs <textes.json> [--toutes]
//   textes.json : [{ "titre": "…", "texte": "…" }]
//   Par défaut, seuls les signalements des règles Virgule et du style sont listés
//   (ceux de Grammalecte sont comptés à part). --toutes liste tout.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

import { versSignalement } from "../src/lib/correction/grammalecte.ts";
import { analyserAvecSecondePasse } from "../src/lib/correction/seconde-passe.ts";
import { analyserReglesVirgule } from "../src/lib/correction/regles-virgule.ts";
import { REGLAGES_STYLE_PAR_DEFAUT, analyserStyle } from "../src/lib/correction/style.ts";
import { fusionner } from "../src/lib/correction/signalement.ts";

const require = createRequire(import.meta.url);
const { charger } = require("./grammalecte-node.cjs");

const fichier = process.argv[2];
if (!fichier) throw new Error("Usage : node outils/chasse.mjs <textes.json>");
const textes = JSON.parse(readFileSync(fichier, "utf8"));
const { moteur } = charger();

// Paragraphes : on retire les titres « == … == » et les lignes trop courtes (listes, légendes).
const paragraphes = textes.flatMap(({ titre, texte }) =>
  texte
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 80 && !/^=+.*=+$/.test(p))
    .map((p) => ({ titre, p })),
);

const parRegle = {};
const inconnus = {}; // mot signalé « inconnu » → nombre
let caracteres = 0;
const debut = performance.now();
for (const { titre, p } of paragraphes) {
  caracteres += p.length;
  const g = analyserAvecSecondePasse(p, (x) => moteur.analyser(x)).map((e) => versSignalement(e, p, 0));
  const tous = fusionner([g, analyserReglesVirgule(p), analyserStyle(p, REGLAGES_STYLE_PAR_DEFAUT)], p);
  for (const s of tous) {
    if (s.regle === "ortho") {
      const mot = p.slice(s.debut, s.fin);
      inconnus[mot] = (inconnus[mot] ?? 0) + 1;
    }
    const cle = `${s.sources.join("+")} ${s.regle}`;
    const r = (parRegle[cle] ??= { nb: 0, exemples: [] });
    r.nb += 1;
    if (r.exemples.length < 30) {
      const a = Math.max(0, s.debut - 50);
      r.exemples.push({
        titre,
        signale: p.slice(s.debut, s.fin),
        suggestions: s.suggestions.slice(0, 3),
        contexte: `${p.slice(a, s.debut)}[[${p.slice(s.debut, s.fin)}]]${p.slice(s.fin, s.fin + 50)}`,
      });
    }
  }
}

const classement = Object.entries(parRegle).sort((a, b) => b[1].nb - a[1].nb);
const total = classement.reduce((n, [, r]) => n + r.nb, 0);
console.log(`${paragraphes.length} paragraphes, ${caracteres} caractères, ${Math.round(performance.now() - debut)} ms`);
console.log(`${total} signalements, soit 1 pour ${Math.round(caracteres / Math.max(total, 1))} caractères\n`);
for (const [cle, r] of classement) console.log(`${String(r.nb).padStart(5)}  ${cle}`);
writeFileSync(fichier.replace(/\.json$/, "-alertes.json"), JSON.stringify(classement, null, 1));
const minuscules = Object.entries(inconnus).filter(([m]) => /^\p{Ll}/u.test(m)).sort((a, b) => b[1] - a[1]);
console.log(`\nMots inconnus en minuscule : ${minuscules.reduce((n, [, c]) => n + c, 0)} (sur ${Object.values(inconnus).reduce((n, c) => n + c, 0)})`);
console.log(minuscules.slice(0, 200).map(([m, c]) => `${m} ${c}`).join(", "));
