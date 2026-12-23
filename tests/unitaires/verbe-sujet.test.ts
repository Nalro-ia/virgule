import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { versSignalement, type ErreurBrute } from "../../src/lib/correction/grammalecte.ts";
import { analyserAvecSecondePasse } from "../../src/lib/correction/seconde-passe.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const analyser = (p: string) => JSON.parse(JSON.stringify(moteur.analyser(p))) as ErreurBrute[];
const corrections = (t: string) =>
  analyserAvecSecondePasse(t, analyser)
    .filter((e) => !/neg/.test(e.regle))
    .map((e) => `${t.slice(e.debut, e.fin)}>${versSignalement(e, t, 0).suggestions[0]}`);

test("le verbe suit son sujet, même éloigné", () => {
  assert.deepEqual(corrections("Le chat des voisins mangent le poisson."), ["mangent>mange"]);
  assert.deepEqual(corrections("Ce sont eux qui range la salle."), ["range>rangent"]);
  assert.deepEqual(corrections("Les enfants lui parle souvent."), ["parle>parlent"]);
  assert.deepEqual(corrections("Vous m'avait dit oui."), ["avait>avez"]);
  assert.deepEqual(corrections("Elle serai en retard."), ["serai>serait"]);
});

test("phrases justes : rien à dire", () => {
  for (const t of ["C'est moi qui finis le travail.", "Le chien et le chat des voisins mangent.", "Vous aider est un plaisir.", "Voir les enfants jouer me plaît."]) assert.deepEqual(corrections(t), [], t);
});

test("une faute claire ne cache plus la suivante", () => {
  assert.deepEqual(corrections("Il pleut. Jai pas dormis hier."), ["Jai>J'ai", "dormis>dormi"]);
  assert.deepEqual(corrections("Ils on mangé."), ["on>ont"]);
  assert.deepEqual(corrections("Il ma demander de venir."), ["ma>m'a", "demander>demandé"]);
});

test("« quelle beau film » : le nom dit lequel des deux mots est faux", () => {
  assert.deepEqual(corrections("Quelle beau film !"), ["Quelle>Quel"]);
});
