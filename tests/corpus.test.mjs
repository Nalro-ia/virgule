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
  assert.ok(r.tauxDetection >= 0.85, `détection ${r.tauxDetection} < 0.85`);
  assert.ok(r.tauxFaussesAlertes <= 0.02, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
});

test("corpus externe n° 3 (sans LanguageTool)", () => {
  const r = mesurer("toutes", "externe3");
  assert.ok(r.tauxDetection >= 0.85, `détection ${r.tauxDetection} < 0.85`);
  assert.ok(r.tauxFaussesAlertes <= 0.02, `fausses alertes : ${r.faussesAlertes.map((f) => f.phrase).join(" | ")}`);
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
