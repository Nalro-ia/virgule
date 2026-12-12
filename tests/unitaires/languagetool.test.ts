// Tests de la conversion des réponses de LanguageTool.

import { test } from "node:test";
import assert from "node:assert/strict";

import { ecarterFaussesAlertesLT, familleLT, versSignalements, type CorrespondanceLT } from "../../src/lib/correction/languagetool.ts";

const c = (autres: Partial<CorrespondanceLT>): CorrespondanceLT => ({
  message: "Message.",
  offset: 3,
  length: 2,
  replacements: [{ value: "a" }, { value: "b" }, { value: "c" }, { value: "d" }, { value: "e" }, { value: "f" }],
  rule: { id: "REGLE", category: { id: "GRAMMAR" } },
  ...autres,
});

test("conversion d'une correspondance", () => {
  const [s] = versSignalements([c({})], 10);
  assert.deepEqual([s.debut, s.fin], [13, 15]);
  assert.equal(s.regle, "lt_REGLE");
  assert.deepEqual(s.sources, ["languagetool"]);
  assert.equal(s.suggestions.length, 5);
  assert.equal(s.famille, "grammaire");
});

test("familles", () => {
  assert.equal(familleLT(c({ rule: { id: "x", issueType: "misspelling" } })), "orthographe");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "TYPOGRAPHY" } } })), "typographie");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "REDUNDANCY" } } })), "style");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "INCONNUE" } } })), "grammaire");
});

test("une correspondance vide est ignorée", () => {
  assert.equal(versSignalements([c({ length: 0 })]).length, 0);
});

test("« se sont souri » : l'alerte d'auxiliaire de LanguageTool est écartée", () => {
  const texte = "Les deux sœurs se sont souri. Il est mangé la pomme.";
  const alerte = (debut: number) => versSignalements([c({ offset: debut, length: 4, rule: { id: "WRONG_ETRE_VPPA" } })])[0];
  const garde = ecarterFaussesAlertesLT([alerte(texte.indexOf("sont")), alerte(texte.indexOf("est"))], texte);
  assert.deepEqual(garde.map((s) => texte.slice(s.debut, s.debut + 3)), ["est"]);
});
