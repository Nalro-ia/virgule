// Garde-fou du corpus de référence : échoue si la qualité recule sous les seuils.
// Les seuils sont relevés à chaque progrès (voir docs/DEVELOPPEMENT.md, « Corpus »).

import { test } from "node:test";
import assert from "node:assert/strict";

import { mesurer } from "../outils/corpus.mjs";

const SEUILS = {
  detection: 0.78,
  suggestion: 0.9,
  faussesAlertes: 0.05,
};

test("corpus de référence", () => {
  const r = mesurer();
  assert.ok(r.tauxDetection >= SEUILS.detection, `détection ${r.tauxDetection} < ${SEUILS.detection}`);
  assert.ok(r.tauxSuggestion >= SEUILS.suggestion, `suggestion ${r.tauxSuggestion} < ${SEUILS.suggestion}`);
  assert.ok(
    r.tauxFaussesAlertes <= SEUILS.faussesAlertes,
    `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`,
  );
});

test("corpus difficile (sans LanguageTool)", () => {
  const r = mesurer("toutes", "difficile");
  assert.ok(r.tauxDetection >= 0.9, `détection ${r.tauxDetection} < 0.9`);
  assert.ok(r.tauxSuggestion >= 0.95, `suggestion ${r.tauxSuggestion} < 0.95`);
  assert.ok(r.tauxFaussesAlertes <= 0.05, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("corpus externe écrit par Gemini (sans LanguageTool)", () => {
  const r = mesurer("toutes", "externe");
  assert.ok(r.tauxDetection >= 0.68, `détection ${r.tauxDetection} < 0.68`);
  assert.ok(r.tauxFaussesAlertes <= 0.02, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("corpus externe n° 2, niveau expert (sans LanguageTool)", () => {
  const r = mesurer("toutes", "externe2");
  assert.ok(r.tauxDetection >= 0.95, `détection ${r.tauxDetection} < 0.95`);
  assert.ok(r.tauxFaussesAlertes <= 0.02, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("corpus externe n° 3 (sans LanguageTool)", () => {
  const r = mesurer("toutes", "externe3");
  assert.ok(r.tauxDetection >= 0.95, `détection ${r.tauxDetection} < 0.95`);
  assert.ok(r.tauxFaussesAlertes <= 0.02, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("corpus de surveillance des règles", () => {
  const r = mesurer("toutes", "regles");
  assert.ok(r.tauxDetection >= 0.97, `détection ${r.tauxDetection} < 0.97`);
  assert.equal(r.faussesAlertes.length, 0, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("typographie courante : ni exposants ni espaces insécables exigés", async () => {
  const { createRequire } = await import("node:module");
  const { charger } = createRequire(import.meta.url)("../outils/grammalecte-node.cjs");
  const signale = (moteur, t) => JSON.parse(JSON.stringify(moteur.analyser(t).map((e) => [t.slice(e.debut, e.fin), e.suggestions])));
  const courant = charger().moteur;
  assert.deepEqual(signale(courant, "Au XIXe siècle, le 1er mai, il gagna 50 000 euros."), []);
  assert.deepEqual(signale(courant, "Le 2ème jour."), [["2ème", ["2e", "2ᵉ"]]]);
  assert.deepEqual(signale(courant, "C'est  une erreur.").length, 1);
  // En typographie stricte, les exposants restent demandés.
  assert.ok(signale(charger({ typographieStricte: true }).moteur, "Au XIXe siècle.").length > 0);
});

test("accord du participe avec un sujet éloigné du verbe être", async () => {
  const { createRequire } = await import("node:module");
  const { moteur } = createRequire(import.meta.url)("../outils/grammalecte-node.cjs").charger();
  const accord = (t) => JSON.parse(JSON.stringify(moteur.analyser(t).filter((e) => e.regle === "virgule_accord_sujet").map((e) => [t.slice(e.debut, e.fin), e.suggestions[0]])));
  // Fautes : le sujet est loin du participe.
  assert.deepEqual(accord("La même année, une nouvelle équipe de hockey est implanté à Montréal."), [["implanté", "implantée"]]);
  assert.deepEqual(accord("En 1664, un sixième autel, consacré aux trois rois, est consacrée sur le jubé."), [["consacrée", "consacré"]]);
  assert.deepEqual(accord("Une prudence accrue doit être exercé chez les patients."), [["exercé", "exercée"]]);
  assert.deepEqual(accord("V et Jackie s'échappent, mais l'étui protecteur de la Relic est endommagée, forçant V à agir."), [["endommagée", "endommagé"]]);
  // Phrases justes : sujets coordonnés, collectifs, comparaisons, adjectifs placés avant.
  for (const juste of [
    "Alexis et son épouse sont alors emprisonnés.",
    "Le portrait ainsi que les lettres du nom sont réalisés à la peinture.",
    "La plupart des maisons sont construites en bois.",
    "Une centaine d'étalons était concernée.",
    "Les composants électroniques peuvent être nettoyés.",
    "Son élégance, son calme et ses allures sont appréciés.",
    "La découverte de Io et des autres satellites est publiée par l'astronome.",
  ]) assert.deepEqual(accord(juste), [], juste);
});

test("homophones tranchés par le verbe de la phrase", async () => {
  const { createRequire } = await import("node:module");
  const { moteur } = createRequire(import.meta.url)("../outils/grammalecte-node.cjs").charger();
  const verbe = (t) => JSON.parse(JSON.stringify(moteur.analyser(t).filter((e) => /^virgule_(?:verbe|ces_ses|ses_ces)/.test(e.regle)).map((e) => [t.slice(e.debut, e.fin), e.suggestions[0]])));
  // Fautes : le reste de la phrase tranche.
  assert.deepEqual(verbe("L'axe hydrologique principal de la ville et constitué par la Savoureuse."), [["et", "est"]]);
  assert.deepEqual(verbe("Le paracétamol et stable dans l'eau, mais sa stabilité diminue."), [["et", "est"]]);
  assert.deepEqual(verbe("Les deux sarcophages son photographiés et ouverts sur place."), [["son", "sont"]]);
  assert.deepEqual(verbe("Il ne pouvait endommager davantage sont genou."), [["sont", "son"]]);
  assert.deepEqual(verbe("La ville ne compte aucune exploitation, mais ont dénombre 250 agriculteurs."), [["ont", "on"]]);
  assert.deepEqual(verbe("Détroit termine la saison de manière catastrophique a la dernière place."), [["a", "à"]]);
  assert.deepEqual(verbe("La série de Boston à en effet été interrompue en 1967."), [["à", "a"]]);
  assert.deepEqual(verbe("Plusieurs pays, notamment les États-Unis, les Pays-Bas, l'Allemagne est le Royaume-Uni."), [["est", "et"]]);
  assert.deepEqual(verbe("Les édits doivent être appliqués par le maire où majordome du palais."), [["où", "ou"]]);
  assert.deepEqual(verbe("Théodore II tombe gravement malade est peut de moins en moins participer au gouvernement."), [["est", "et"]]);
  assert.deepEqual(verbe("Le secteur du bâtiment connaît une croissance forte est régulière."), [["est", "et"]]);
  assert.deepEqual(verbe("Le principe du jeu est simple est prenant."), [["est", "et"]]);
  assert.deepEqual(verbe("Celle-ci et cependant retirée en 2016."), [["et", "est"]]);
  assert.deepEqual(verbe("Le gouvernement qui y et instauré est une monarchie."), [["et", "est"]]);
  assert.deepEqual(verbe("Le joueur augmentera ces chances de succès."), [["ces", "ses"]]);
  assert.deepEqual(verbe("En 2024, le jeu est encore à ces débuts, avec une petite équipe."), [["ces", "ses"]]);
  assert.deepEqual(verbe("On se reverra un de ses jours."), [["ses", "ces"]]);
  // Phrases justes : verbe dans une relative, nom « son », relatif « où » suivi de son verbe.
  for (const juste of [
    "Il a la grippe.",
    "Pierre, qui aime le vin, a une cave.",
    "Le livre que j'ai lu a une couverture rouge.",
    "Le son de la cloche.",
    "Meilleur son pour la saison.",
    "Il aime son pays et son temps.",
    "La ville où il habite est belle.",
    "Un lieu où dormir.",
    "On ne sait où exactement.",
    "Il souhaite s'emparer de Nicée où Théodore Lascaris, en se proclamant empereur, s'est installé.",
    "Elle n'est pas pressée d'aller à Bath où son père et sa sœur ont décidé de vivre.",
    "Le chat noir et blanc.",
    "Une première mi-temps dominée par les locaux et concrétisée par un but.",
    "Les couleurs du drapeau américain sont rouge, blanc et bleu.",
    "Mika Häkkinen et Gerhard Berger sont quatrième et cinquième.",
    "Cela explique pourquoi l'araméen est par la suite la langue administrative.",
    "La façade est du château date du XVe siècle.",
    "Il visite la Chine du nord à l'est.",
    "Le livre qu'il a écrit est bon.",
    "Il travaille dur cependant sa femme est malade.",
    "Le comte et général originaire du Wurtemberg.",
    "Une version de huit heures et demie.",
    "Ce met est une spécialité locale.",
    "Il pense à ces débuts difficiles du cinéma muet.",
    "Ces chances sont minces.",
    "On trouvera les formules définissant ces distances.",
    "Ses derniers jours furent calmes.",
  ]) assert.deepEqual(verbe(juste), [], juste);
});

test("négation : suggestions prêtes à l'emploi", async () => {
  const { createRequire } = await import("node:module");
  const { moteur } = createRequire(import.meta.url)("../outils/grammalecte-node.cjs").charger();
  const corrige = (t) => moteur.analyser(t).reduceRight((x, e) => x.slice(0, e.debut) + e.suggestions[0] + x.slice(e.fin), t);
  assert.equal(corrige("J'ai pas compris."), "Je n'ai pas compris.");
  assert.equal(corrige("C'est pas grave."), "Ce n'est pas grave.");
  assert.equal(corrige("Je suis pas là."), "Je ne suis pas là.");
  assert.equal(corrige("Il habite pas ici."), "Il n'habite pas ici.");
  assert.equal(corrige("Il hurle pas."), "Il ne hurle pas.");
  assert.equal(corrige("Il avance pas à pas."), "Il avance pas à pas.");
});
