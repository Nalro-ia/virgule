// Tests des règles de style de Virgule.

import { test } from "node:test";
import assert from "node:assert/strict";

import { phrases, phrasesLongues, repetitions, statistiques, syllabes } from "../../src/lib/correction/style.ts";

test("répétition proche d'un mot plein, pas des mots outils", () => {
  const t = "Le jardin est beau. Dans le jardin, il y a des fleurs.";
  const r = repetitions(t);
  assert.equal(r.length, 1);
  assert.equal(t.slice(r[0].debut, r[0].fin), "jardin");
  assert.equal(r[0].famille, "style");
  assert.deepEqual(repetitions("Il est là et il est content et il est parti."), []);
});

test("pas de répétition à distance ni d'un paragraphe à l'autre", () => {
  assert.deepEqual(repetitions("Le jardin.\n\nLe jardin."), []);
  const loin = "jardin " + "un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize ".repeat(1) + "jardin";
  assert.deepEqual(repetitions(loin), []);
});

test("« l'arbre » et « arbre » sont le même mot", () => {
  assert.equal(repetitions("L'arbre perd ses feuilles, cet arbre est vieux.").length, 1);
});

test("phrases et phrases longues", () => {
  const t = "Court. Celle-ci est un peu plus longue que la précédente, vraiment.\nFin";
  assert.equal(phrases(t).length, 3);
  const l = phrasesLongues(t, 5);
  assert.equal(l.length, 1);
  assert.match(t.slice(l[0].debut, l[0].fin), /^Celle-ci.*vraiment\.$/);
});

test("syllabes approximatives", () => {
  assert.equal(syllabes("chat"), 1);
  assert.equal(syllabes("maison"), 2);
  assert.equal(syllabes("table"), 1);
  assert.equal(syllabes("ordinateur"), 4);
});

test("statistiques", () => {
  const s = statistiques("Le chat dort. Il fait beau.\n\nFin.");
  assert.equal(s.mots, 7);
  assert.equal(s.phrases, 3);
  assert.equal(s.paragraphes, 2);
  assert.ok(s.lisibilite > 70, String(s.lisibilite));
  assert.equal(statistiques("").niveau, "—");
});

test("les formes d'être et d'avoir ne sont pas des répétitions", () => {
  assert.deepEqual(repetitions("Il était tard et il était fatigué ; elle avait faim et avait froid."), []);
});

test("les noms propres et les mots de liaison ne sont pas des répétitions", () => {
  assert.deepEqual(repetitions("Il a étudié à Oxford, puis il a enseigné à Oxford et à Cambridge."), []);
  assert.deepEqual(repetitions("Paris est grande. Il aime Paris."), []);
  assert.deepEqual(repetitions("Selon lui, la date est fausse ; selon elle, elle est juste."), []);
  assert.deepEqual(repetitions("Au XVIIe siècle et au XVIIIe siècle, la ville grandit."), []);
  // Un nom commun en début de phrase reste comparé.
  assert.equal(repetitions("Le jardin est beau. Jardin et maison sont à vendre.").length, 1);
});
