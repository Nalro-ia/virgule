// Tests du catalogue des règles : chaque règle du code y figure, avec une fiche du guide,
// des exemples qui passent et une mesure ; docs/REGLES.md est à jour.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";

import { CATALOGUE, MESURES_REGLES, SELON_LE_MOT } from "../../src/lib/correction/catalogue.ts";
import { analyserStyle } from "../../src/lib/correction/style.ts";
import { GUIDE, explication } from "../../src/lib/explications/guide.ts";
import { CHEMIN_DOC, rendreCatalogue } from "../../outils/catalogue.mjs";

const racine = new URL("../../", import.meta.url);
const lire = (chemin: string) => readFileSync(new URL(chemin, racine), "utf8");

/** Identifiants de règles écrits dans le code qui produit les signalements. */
function idsDuCode(): Set<string> {
  const fichiers = readdirSync(new URL("src/lib/correction/", racine))
    .filter((f) => f.endsWith(".ts") && f !== "catalogue.ts")
    .map((f) => `src/lib/correction/${f}`);
  const ids = new Set<string>();
  for (const f of [...fichiers, "static/analyse-grammalecte.js"]) {
    for (const m of lire(f).matchAll(/["'](virgule_[a-z0-9_]+)["']/g)) ids.add(m[1]);
    // Autres sources de Virgule ; « ortho » est l'orthographe de Grammalecte, pas une règle du projet.
    for (const m of lire(f).matchAll(/regle: "([a-z_]+)"/g)) if (m[1] !== "ortho") ids.add(m[1]);
  }
  return ids;
}

test("chaque règle du code est au catalogue, et réciproquement", () => {
  const catalogue = new Set(CATALOGUE.map((e) => e.id));
  assert.equal(catalogue.size, CATALOGUE.length, "identifiant en double");
  const code = idsDuCode();
  assert.deepEqual([...code].filter((id) => !catalogue.has(id)), [], "règles absentes du catalogue");
  assert.deepEqual([...catalogue].filter((id) => !code.has(id)), [], "règles du catalogue absentes du code");
});

test("chaque règle a une fiche du guide, et le guide la retrouve", () => {
  const fiches = new Set(GUIDE.map((f) => f.id));
  for (const e of CATALOGUE) {
    assert.ok(e.titre.trim(), `${e.id} : titre`);
    if (e.fiche === SELON_LE_MOT) continue;
    assert.ok(fiches.has(e.fiche), `${e.id} : fiche inconnue « ${e.fiche} »`);
    assert.equal(explication({ regle: e.id }, "x")?.id, e.fiche, e.id);
  }
});

test("chaque règle a des exemples et une mesure", () => {
  for (const e of CATALOGUE) {
    assert.ok(e.exemples.fautes.length && e.exemples.justes.length, `${e.id} : exemples`);
    assert.ok(MESURES_REGLES.regles[e.id], `${e.id} : pas de mesure (node outils/mesurer-regles.mjs)`);
  }
});

test("les exemples de l'analyse de la phrase passent", () => {
  const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
  const touche = (p: string, id: string): string[] =>
    JSON.parse(JSON.stringify(moteur.analyser(p)))
      .filter((s: { regle: string }) => s.regle === id)
      .map((s: { debut: number; fin: number }) => p.slice(s.debut, s.fin));
  for (const e of CATALOGUE.filter((x) => x.moteur === "phrase")) {
    for (const p of e.exemples.fautes) assert.equal(touche(p, e.id).length, 1, `${e.id} devrait signaler : ${p}`);
    for (const p of e.exemples.justes) assert.deepEqual(touche(p, e.id), [], `${e.id} fausse alerte : ${p}`);
  }
});

test("les exemples du style passent", () => {
  const reglages = { repetitions: true, phrase_longue: 25 };
  for (const e of CATALOGUE.filter((x) => x.moteur === "style")) {
    const touche = (p: string) => analyserStyle(p, reglages).filter((s) => s.regle === e.id);
    for (const p of e.exemples.fautes) assert.ok(touche(p).length, `${e.id} devrait signaler : ${p}`);
    for (const p of e.exemples.justes) assert.deepEqual(touche(p), [], `${e.id} fausse alerte : ${p}`);
  }
});

test("docs/REGLES.md est à jour (npm run catalogue)", () => {
  assert.equal(readFileSync(CHEMIN_DOC, "utf8"), rendreCatalogue());
});
