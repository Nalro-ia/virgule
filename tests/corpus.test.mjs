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
