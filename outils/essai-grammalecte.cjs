// Banc d'essai de Grammalecte (version JavaScript) sous Node.
// Usage : node outils/essai-grammalecte.cjs
//
// Le moteur vient de l'extension Firefox : il est écrit pour un « worker » web, où
// les fichiers sont chargés à la suite dans une même portée (importScripts) et les
// données lues par XMLHttpRequest. On reproduit cet environnement dans un contexte
// isolé de Node, sans modifier le moteur : c'est aussi ce qu'il trouvera dans Tauri.

"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const racine = path.join(__dirname, "..", "vendor");

const FICHIERS = [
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

// XMLHttpRequest minimal et synchrone qui lit les fichiers sur le disque.
class FauxXHR {
  open(_methode, chemin) { this.chemin = chemin; }
  overrideMimeType() {}
  send() { this.responseText = fs.readFileSync(path.join(racine, this.chemin), "utf8"); }
}

const t0 = performance.now();
const contexte = vm.createContext({
  console: { log() {}, error: console.error, warn: console.warn },
  XMLHttpRequest: FauxXHR,
});
contexte.self = contexte;
for (const f of FICHIERS) {
  vm.runInContext(fs.readFileSync(path.join(racine, f), "utf8"), contexte, { filename: f });
}
// Même initialisation que gce_worker.js de l'extension.
vm.runInContext(`
  conj.init(helpers.loadFile("grammalecte/fr/conj_data.json"));
  phonet.init(helpers.loadFile("grammalecte/fr/phonet_data.json"));
  mfsp.init(helpers.loadFile("grammalecte/fr/mfsp_data.json"));
  thesaurus.init(helpers.loadFile("grammalecte/fr/thesaurus1_data.json"),
                 helpers.loadFile("grammalecte/fr/thesaurus2_data.json"));
  gc_engine.load("JavaScript", "aHSL", "grammalecte/graphspell/_dictionaries");
  var oSpellChecker = gc_engine.getSpellChecker();
`, contexte);
const tChargement = performance.now() - t0;

const { gc_engine, oSpellChecker, thesaurus, conj } = contexte;

// Chaque cas : phrase fautive, et un fragment qui doit être signalé.
const CORPUS = [
  ["Les dossier sont livré demain.", "dossier"],
  ["Ils allait au marché.", "allait"],
  ["Je suis aller au cinéma hier.", "aller"],
  ["Il faut que tu vien demain.", "vien"],
  ["Les enfants ont mangés des pommes.", "mangés"],
  ["Elle s'est permise de partir.", "permise"],
  ["Je vous est envoyé le rapport.", "est"],
  ["Ils son prévus pour lundi.", "son"],
  ["Sa ira mieux demain.", "Sa"],
  ["On a parlé de leurs apparence.", "leurs"],
  ["Je suis rentrer tard.", "rentrer"],
  ["Il est arriver a la gare.", "arriver"],
  ["Quand à moi, je reste.", "Quand"],
  ["Merci de m'envoyer le planing.", "planing"],
  ["Les résultat de l'étude sont bon.", "résultat"],
  ["C'est une erreure.", "erreure"],
  ["Se serait bien de venir.", "Se"],
  ["Malgré qu'il pleuve, nous sortons.", "Malgré qu"],
  ["Je me rappelle de cette histoire.", "rappelle de"],
  ["Nous avons pallier au problème.", "pallier"],
  ["Il a beaucoup de soucies.", "soucies"],
  ["Bonjour , comment vas-tu ?", " ,"],
  ["Ces la vie.", "Ces"],
  ["Tu peut venir.", "peut"],
  ["J'ai acheter du pain.", "acheter"],
];

function analyser(phrase) {
  const gram = gc_engine.parse(phrase, "FR", false, null, false);
  const ortho = oSpellChecker.parseParagraph(phrase);
  return { gram, ortho };
}

console.log(`Grammalecte ${gc_engine.version} — chargement : ${tChargement.toFixed(0)} ms\n`);

let trouves = 0;
for (const [phrase, cible] of CORPUS) {
  const { gram, ortho } = analyser(phrase);
  const debut = phrase.indexOf(cible);
  const fin = debut + cible.length;
  const tous = [
    ...gram.map(e => ({ d: e.nStart, f: e.nEnd, msg: e.sMessage, sugg: e.aSuggestions, regle: e.sRuleId })),
    ...ortho.map(e => ({ d: e.nStart, f: e.nEnd, msg: "mot inconnu", sugg: oSpellChecker.suggest(e.sValue).next().value || [], regle: "ortho" })),
  ];
  const touche = tous.some(e => e.d < fin && e.f > debut);
  if (touche) trouves++;
  console.log(`${touche ? "✔" : "✘"} ${phrase}`);
  for (const e of tous) {
    console.log(`    [${phrase.slice(e.d, e.f)}] ${e.msg} → ${(e.sugg || []).slice(0, 3).join(" | ")}  (${e.regle})`);
  }
}
console.log(`\nDétection : ${trouves}/${CORPUS.length}`);

// Vitesse : un texte de 20 paragraphes, analysé plusieurs fois.
const paragraphe = CORPUS.map(c => c[0]).join(" ");
const N = 5;
const t1 = performance.now();
for (let i = 0; i < N * 20; i++) analyser(paragraphe);
const parPara = (performance.now() - t1) / (N * 20);
console.log(`Vitesse : ${parPara.toFixed(1)} ms par paragraphe de ${paragraphe.length} caractères`);

// Outils annexes.
console.log(`Synonymes de « rapide » : ${JSON.stringify(thesaurus.getSyns("rapide")).slice(0, 300)}`);
console.log(`Conjugueur : « aller » est un verbe = ${conj.isVerb("aller")}`);

const mem = process.memoryUsage();
console.log(`Mémoire : ${(mem.rss / 1048576).toFixed(0)} Mo (tas JS : ${(mem.heapUsed / 1048576).toFixed(0)} Mo)`);
