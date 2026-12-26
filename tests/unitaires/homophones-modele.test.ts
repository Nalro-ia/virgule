// Tests du modèle des homophones, avec des réponses de modèle inventées.

import { test } from "node:test";
import assert from "node:assert/strict";
import { occurrences, signaler, SourceModele, type Question } from "../../src/lib/correction/homophones-modele.ts";

test("homophones repérés, avec leur contexte", () => {
  const o = occurrences("Le paracétamol et stable.\nIl a soif.");
  assert.deepEqual(
    o.map((x) => [x.ecrit, x.autres[0]]),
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
  assert.deepEqual(occurrences("L'est. Qu'ont-ils ?").map((x) => x.ecrit), []);
  assert.deepEqual(occurrences("ET OU ; le groupe A ; a) premier choix").map((x) => x.ecrit), []);
  assert.deepEqual(occurrences("En tous cas, elles « peu[ven]t » rire.").map((x) => x.ecrit), []);
  // En tête de phrase, la majuscule est gardée dans la suggestion.
  assert.deepEqual(occurrences("A partir de demain.").map((x) => [x.ecrit, x.autres[0]]), [["A", "À"]]);
});

test("signalé seulement si l'autre forme est nettement plus probable", () => {
  const [et] = occurrences("Le paracétamol et stable.");
  assert.equal(signaler(et, { ecart: 2, autre: et.autres[0] }), null);
  assert.equal(signaler(et, null), null);
  const s = signaler(et, { ecart: 7.2, autre: et.autres[0] })!;
  assert.deepEqual([s.debut, s.fin, s.suggestions, s.sources, s.regle], [15, 17, ["est"], ["modele"], "modele_homophones"]);
  // ces/ses : seuil plus haut, les deux sont souvent justes.
  const [ces] = occurrences("Il augmente ces chances.");
  assert.equal(signaler(ces, { ecart: 3, autre: ces.autres[0] }), null);
  assert.ok(signaler(ces, { ecart: 3.5, autre: ces.autres[0] }));
  const [ses] = occurrences("Il aime ses chances.");
  assert.equal(signaler(ses, { ecart: 5.5, autre: ses.autres[0] }), null);
});

test("« la » n'est vérifié que là où « là » est possible, « a priori » jamais", () => {
  assert.deepEqual(occurrences("La maison de la voisine, la belle.").map((x) => x.ecrit), []);
  assert.deepEqual(occurrences("Viens la. Tu vois la je dors.").map((x) => x.autres[0]), ["là", "là"]);
  assert.deepEqual(occurrences("Rien a priori.").map((x) => x.ecrit), []);
});

test("le modèle n'est interrogé qu'une fois par passage", async () => {
  const appels: Question[][] = [];
  const source = new SourceModele(async (qs) => {
    appels.push(qs);
    return qs.map((q) => (q.mots[0] === "et" ? [-8, -0.3] : [-0.1, -9]));
  });
  const texte = "Le paracétamol et stable. Il a soif.";
  const s = await source.analyser(texte);
  assert.deepEqual(s.map((x) => texte.slice(x.debut, x.fin)), ["et"]);
  await source.analyser(texte);
  assert.equal(appels.length, 1);
  assert.equal(appels[0].length, 2);
});

test("« c'est » ou « s'est » : seule la première lettre est demandée au modèle", async () => {
  const [o] = occurrences("Il c’est trompé.");
  assert.deepEqual([o.ecrit, o.autres, o.question.mots, o.question.apres], ["c’est", ["s’est"], ["c", "s"], "’est trompé."]);
  const source = new SourceModele(async (qs) => qs.map(() => [-9, -0.1]));
  assert.deepEqual((await source.analyser("Il c’est trompé."))[0].suggestions, ["s’est"]);
});

test("groupe de trois : la meilleure des autres formes est proposée", async () => {
  assert.deepEqual(occurrences("Je peut venir.")[0].question.mots, ["peut", "peu", "peux"]);
  const source = new SourceModele(async (qs) => qs.map(() => [-9, -5, -0.1]));
  assert.deepEqual((await source.analyser("Je peut venir."))[0].suggestions, ["peux"]);
  // Un mot que le modèle ne sait pas noter est ignoré.
  const partiel = new SourceModele(async (qs) => qs.map(() => [-9, null, -0.1]));
  assert.deepEqual((await partiel.analyser("Je peut venir."))[0].suggestions, ["peux"]);
});

test("le « s long » des vieux livres ne bloque pas la vérification", () => {
  assert.deepEqual(occurrences("ſa clé, ſont, ceſ ſes : il a la clé et ſ'eſt tu.").map((o) => o.ecrit), ["a", "et"]);
});
