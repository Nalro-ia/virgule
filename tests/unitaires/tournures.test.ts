import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { analyserAvecSecondePasse } from "../../src/lib/correction/seconde-passe.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const lire = (t: string) => JSON.parse(JSON.stringify(analyserAvecSecondePasse(t, (p) => moteur.analyser(p))));
const premieres = (t: string) => lire(t).map((e: { debut: number; fin: number; suggestions: string[] }) => `${t.slice(e.debut, e.fin)}→${e.suggestions[0]}`);

test("la bonne suggestion passe en tête", () => {
  assert.ok(premieres("Il dit qu'elle serai en retard.").includes("serai→serait"));
  assert.ok(premieres("Voici les factures que je t'ai transférer.").includes("transférer→transférées"));
  assert.ok(premieres("Je vous envoie les documents que vous m'avez demander hier.").includes("demander→demandés"));
});

test("une faute corrigée aide à voir la suivante", () => {
  assert.deepEqual(premieres("Elle c'est trompé de salle."), ["c'→s’", "trompé→trompée"]);
  assert.ok(premieres("Les deux histoire que j'ai lu cette semaine sont belles.").includes("lu→lues"));
});

test("la mémoire des mots ne change pas les résultats, même quand on modifie une réponse", () => {
  const t = "Il travialle dasn le jardin.";
  const un = moteur.analyser(t);
  const attendu = JSON.stringify(un);
  un[0].suggestions.length = 0;
  assert.equal(JSON.stringify(moteur.analyser(t)), attendu);
});
