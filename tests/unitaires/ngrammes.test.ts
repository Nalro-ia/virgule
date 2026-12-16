// Tests de la mémoire statistique (n-grammes), avec des comptages inventés.

import { test } from "node:test";
import assert from "node:assert/strict";
import { decouper, detecter, suitesAInterroger, variantes, SourceNgrammes } from "../../src/lib/correction/ngrammes.ts";

test("découpage au format des n-grammes", () => {
  assert.deepEqual(
    decouper("À l'âge de 4 ans, qu'il a d'abord").map((j) => j.t),
    ["À", "l'", "âge", "de", "4", "ans", ",", "qu'il", "a", "d'", "abord"],
  );
  assert.equal(decouper("Il a été")[1].debut, 3);
});

test("variantes : homophones, nombre, é/er", () => {
  assert.deepEqual(variantes("a"), ["à"]);
  assert.deepEqual(variantes("Ses"), ["Ces"]);
  assert.ok(variantes("jouée").includes("joué"));
  assert.ok(variantes("créer").includes("créé"));
  assert.ok(variantes("point").includes("points"));
  assert.deepEqual(variantes("Paris"), []);
});

// Comptages inventés : « il a été » très courant, « il à été » presque absent.
const COMPTES = new Map<string, number>([
  ["a", 50_000_000],
  ["à", 80_000_000],
  ["Il a été", 900_000],
  ["a été créé", 400_000],
  ["Il à été", 10],
  ["à été créé", 0],
]);

test("signale le mot quand la variante domine nettement", () => {
  const texte = "Il à été créé.";
  for (const s of suitesAInterroger(texte)) if (!COMPTES.has(s)) COMPTES.set(s, 0);
  const s = detecter(texte, COMPTES);
  assert.equal(s.length, 1);
  assert.equal(texte.slice(s[0].debut, s[0].fin), "à");
  assert.deepEqual(s[0].suggestions, ["a"]);
  assert.equal(s[0].regle, "ngrammes");
});

test("ne dit rien sur une phrase juste ni sur un mot rare", () => {
  assert.equal(detecter("Il a été créé.", COMPTES).length, 0);
  // Mot écrit trop rare : les comptages ne disent rien.
  const rares = new Map([...COMPTES, ["à", 50]]);
  assert.equal(detecter("Il à été créé.", rares).length, 0);
});

test("la source ne redemande pas les suites déjà comptées", async () => {
  let demandes = 0;
  const source = new SourceNgrammes(async (suites) => {
    demandes += suites.length;
    return new Map(suites.map((s) => [s, COMPTES.get(s) ?? 0]));
  });
  const a = await source.analyser("Il à été créé.");
  const deja = demandes;
  const b = await source.analyser("Il à été créé.");
  assert.equal(a.length, 1);
  assert.deepEqual(a, b);
  assert.equal(demandes, deja);
});
