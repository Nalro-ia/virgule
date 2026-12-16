// Tests des règles Virgule : chaque règle signale ses phrases fautives, et ne signale
// rien sur ses phrases justes ni sur les phrases correctes du corpus de référence.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { REGLES_VIRGULE, analyserReglesVirgule } from "../../src/lib/correction/regles-virgule.ts";

const corpus = JSON.parse(readFileSync(new URL("../corpus/reference.json", import.meta.url), "utf8"));

for (const r of REGLES_VIRGULE) {
  test(`règle ${r.id}`, () => {
    for (const p of r.exemples.fautes) {
      const s = analyserReglesVirgule(p).filter((x) => x.regle === r.id);
      assert.equal(s.length, 1, `devrait signaler : ${p}`);
    }
    for (const p of r.exemples.justes) {
      const s = analyserReglesVirgule(p).filter((x) => x.regle === r.id);
      assert.deepEqual(s.map((x) => p.slice(x.debut, x.fin)), [], `fausse alerte : ${p}`);
    }
  });
}

test("aucune fausse alerte sur les phrases correctes du corpus", () => {
  for (const p of corpus.correctes) assert.deepEqual(analyserReglesVirgule(p).map((s) => s.regle), [], p);
});

test("la suggestion corrige la phrase", () => {
  const cas: [string, string][] = [
    ["Se serait bien de se revoir.", "Ce serait bien de se revoir."],
    ["Dis-moi ou tu vas.", "Dis-moi où tu vas."],
    ["Bonjour a tous.", "Bonjour à tous."],
    ["Ils se sont parlés hier.", "Ils se sont parlé hier."],
    ["Elle s'est permise de partir.", "Elle s'est permis de partir."],
    ["Je m'en rappelle de cette histoire.", "Je me rappelle cette histoire."],
    ["Il faut pallier à ce problème.", "Il faut pallier ce problème."],
    ["Il faut monter en haut de la tour.", "Il faut monter de la tour."],
    ["Je voudrai un café.", "Je voudrais un café."],
    ["Je vais au coiffeur.", "Je vais chez le coiffeur."],
    ["Il fait très bau.", "Il fait très beau."],
    ["Il a dit : « oui ».Puis il part.", "Il a dit : « oui ». Puis il part."],
  ];
  for (const [faute, attendu] of cas) {
    const [s] = analyserReglesVirgule(faute);
    assert.ok(s, faute);
    assert.equal(faute.slice(0, s.debut) + s.suggestions[0] + faute.slice(s.fin), attendu);
  }
});

test("une règle à plusieurs branches souligne seulement le mot fautif (groupes h et i)", () => {
  for (const [texte, mot] of [
    ["Les produits contre de l'argent où de l'or.", "où"],
    ["Une hausse de 30 a 40 % des prix.", "a"],
  ]) {
    const s = analyserReglesVirgule(texte);
    assert.equal(s.length, 1, texte);
    assert.equal(texte.slice(s[0].debut, s[0].fin), mot, texte);
  }
});
