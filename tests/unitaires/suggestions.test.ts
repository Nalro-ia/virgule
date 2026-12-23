import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { versSignalement, type ErreurBrute } from "../../src/lib/correction/grammalecte.ts";
import { fusionner } from "../../src/lib/correction/signalement.ts";
import { niveau, trierSuggestions } from "../../src/lib/correction/suggestions.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const signalements = (t: string) => (JSON.parse(JSON.stringify(moteur.analyser(t))) as ErreurBrute[]).map((e) => versSignalement(e, t, 0));
const premieres = (t: string) => signalements(t).filter((s) => s.regle === "ortho").map((s) => s.suggestions[0]);

test("les mots courants passent devant les mots rares", () => {
  assert.ok(niveau("deux") > niveau("due"));
  assert.equal(niveau("l'école"), niveau("école"));
  assert.equal(trierSuggestions("duex", ["due", "dues", "deux", "duel"])[0], "deux");
});

test("le mot d'avant aide à choisir", () => {
  assert.deepEqual(premieres("Salut, je vien de partir."), ["viens"]);
  assert.deepEqual(premieres("Il fait un temp horrible."), ["temps"]);
  assert.deepEqual(premieres("Vous aver raison."), ["avez"]);
});

test("accents, ligature et apostrophe oubliés", () => {
  assert.deepEqual(premieres("La greve continue."), ["grève"]);
  assert.deepEqual(premieres("Ma soeur arrive."), ["sœur"]);
  assert.deepEqual(premieres("Il va à lecole."), ["l'école"]);
});

test("les abréviations des messages sont comprises", () => {
  assert.deepEqual(premieres("Jspr que tu vas bien."), ["J'espère"]);
  assert.deepEqual(premieres("Jsuis là, jarrive."), ["Je suis", "j'arrive"]);
  assert.deepEqual(premieres("Slt, pk tu dis non ?"), ["Salut", "pourquoi"]);
});

test("langage familier : « c trop bien » accepté, « on c pas vu » reste une faute", () => {
  const avec = (t: string, familier: boolean) => fusionner([signalements(t)], t, { familier }).filter((s) => s.regle === "virgule_lettre_seule").length;
  assert.equal(avec("C trop bien.", false), 1);
  assert.equal(avec("C trop bien.", true), 0);
  assert.equal(avec("On c pas vu hier.", true), 1);
});
