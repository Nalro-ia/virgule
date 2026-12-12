// Tests de la seconde passe Grammalecte (sur des erreurs brutes simulées).

import { test } from "node:test";
import assert from "node:assert/strict";

import { erreursSecondePasse, preparerSecondePasse } from "../../src/lib/correction/seconde-passe.ts";
import type { ErreurBrute } from "../../src/lib/correction/grammalecte.ts";

const err = (debut: number, fin: number, type: string, suggestions: string[]): ErreurBrute => ({
  debut, fin, type, regle: `r_${type}`, message: "", suggestions, lien: "",
});

test("le nom est mis au pluriel et le verbe trouvé ensuite est replacé", () => {
  const p = "Les enfant dorme deja.";
  const premieres = [err(4, 10, "gn", ["enfants"]), err(17, 21, "ortho", ["déjà"])];
  const prep = preparerSecondePasse(p, premieres);
  assert.equal(prep?.texte, "Les enfants dorme deja.");
  // Dans le texte corrigé, « dorme » est en 12-17.
  const nouvelles = erreursSecondePasse(prep!, premieres, [err(4, 11, "gn", []), err(12, 17, "conj", ["dorment"])]);
  assert.equal(nouvelles.length, 1);
  assert.equal(p.slice(nouvelles[0].debut, nouvelles[0].fin), "dorme");
  assert.deepEqual(nouvelles[0].suggestions, ["dorment"]);
});

test("rien à revoir sans faute de nombre simple", () => {
  assert.equal(preparerSecondePasse("Les chevals courent.", [err(4, 11, "gn", ["chevaux"])]), null);
  assert.equal(preparerSecondePasse("Il dort.", []), null);
});

test("une faute déjà signalée en première passe n'est pas doublée", () => {
  const p = "Les ami mange.";
  const premieres = [err(4, 7, "gn", ["amis"]), err(8, 13, "conj", ["mangent"])];
  const prep = preparerSecondePasse(p, premieres)!;
  assert.deepEqual(erreursSecondePasse(prep, premieres, [err(9, 14, "conj", ["mangent"])]), []);
});
