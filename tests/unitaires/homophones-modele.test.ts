// Tests du modèle des homophones, avec des réponses de modèle inventées.

import { test } from "node:test";
import assert from "node:assert/strict";
import { occurrences, signaler, SourceModele, type Question } from "../../src/lib/correction/homophones-modele.ts";

test("homophones repérés, avec leur contexte", () => {
  const o = occurrences("Le paracétamol et stable.\nIl a faim.");
  assert.deepEqual(
    o.map((x) => [x.ecrit, x.autre]),
    [
      ["et", "est"],
      ["a", "à"],
    ],
  );
  // Le contexte s'arrête au paragraphe.
  assert.equal(o[0].question.avant, "Le paracétamol ");
  assert.equal(o[0].question.apres, " stable.");
  assert.equal(o[1].question.avant, "Il ");
  assert.deepEqual(o[1].question.mots, ["a", "à"]);
});

test("ni élisions, ni sigles, ni lettres, ni majuscules au milieu d'une phrase", () => {
  assert.deepEqual(occurrences("C'est l'est. Qu'ont-ils ?").map((x) => x.ecrit), []);
  assert.deepEqual(occurrences("ET OU ; le groupe A ; a) premier point").map((x) => x.ecrit), []);
  // En tête de phrase, la majuscule est gardée dans la suggestion.
  assert.deepEqual(occurrences("A partir de demain.").map((x) => [x.ecrit, x.autre]), [["A", "À"]]);
});

test("signalé seulement si l'autre forme est nettement plus probable", () => {
  const [et] = occurrences("Le paracétamol et stable.");
  assert.equal(signaler(et, 2), null);
  assert.equal(signaler(et, null), null);
  const s = signaler(et, 7.2)!;
  assert.deepEqual([s.debut, s.fin, s.suggestions, s.sources, s.regle], [15, 17, ["est"], ["modele"], "modele_homophones"]);
  // ces/ses : seuil plus haut, les deux sont souvent justes.
  const [ces] = occurrences("Il augmente ces chances.");
  assert.equal(signaler(ces, 3), null);
  assert.ok(signaler(ces, 3.5));
  const [ses] = occurrences("Il aime ses chances.");
  assert.equal(signaler(ses, 5.5), null);
});

test("« la » n'est vérifié que là où « là » est possible, « a priori » jamais", () => {
  assert.deepEqual(occurrences("La maison de la voisine, la belle.").map((x) => x.ecrit), []);
  assert.deepEqual(occurrences("Viens la. Tu vois la je dors.").map((x) => x.autre), ["là", "là"]);
  assert.deepEqual(occurrences("Rien a priori.").map((x) => x.ecrit), []);
});

test("le modèle n'est interrogé qu'une fois par passage", async () => {
  const appels: Question[][] = [];
  const source = new SourceModele(async (qs) => {
    appels.push(qs);
    return qs.map((q) => (q.mots[0] === "et" ? [-8, -0.3] : [-0.1, -9]));
  });
  const texte = "Le paracétamol et stable. Il a faim.";
  const s = await source.analyser(texte);
  assert.deepEqual(s.map((x) => texte.slice(x.debut, x.fin)), ["et"]);
  await source.analyser(texte);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].length, 2);
});
