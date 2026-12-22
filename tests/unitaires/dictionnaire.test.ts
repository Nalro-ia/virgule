// Dictionnaire hors ligne : clé de recherche (commune à Python et à l'interface) et choix des articles.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { choisirArticles, cle, frequence, motsAChercher, nature, type Article } from "../../src/lib/dictionnaire/dictionnaire.ts";

const MOTS = ["École", "œil", "Æthuse", "aujourd’hui", "parce  que", " Noël ", "ça", "ÎLE", "cañon", "mètre²", "Ångström"];

test("clé : minuscules, sans accent ni ligature", () => {
  assert.deepEqual(MOTS.map(cle), ["ecole", "oeil", "aethuse", "aujourd'hui", "parce que", "noel", "ca", "ile", "canon", "metre²", "angstrom"]);
});

test("clé : la même que dans outils/dictionnaire.py", (t) => {
  const dossier = fileURLToPath(new URL("../../outils", import.meta.url));
  let sortie: string;
  try {
    sortie = execFileSync(
      "python",
      ["-I", "-B", "-X", "utf8", "-c", "import sys, json; sys.path.insert(0, sys.argv[1]); from dictionnaire import cle; print(json.dumps([cle(m) for m in json.loads(sys.argv[2])]))", dossier, JSON.stringify(MOTS)],
      { encoding: "utf8" },
    );
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return t.skip("Python absent");
    throw e;
  }
  assert.deepEqual(JSON.parse(sortie), MOTS.map(cle));
});

const art = (m: string, n = "Nom commun"): Article => ({ m, n, s: [{ d: `sens de ${m}` }] });

test("articles : l'orthographe exacte d'abord, sinon toute la clé", () => {
  const cote = [art("cote"), art("côte"), art("côté")];
  assert.deepEqual(choisirArticles(["côte"], [cote]).map((a) => a.m), ["côte"]);
  assert.deepEqual(choisirArticles(["ecole"], [[art("école")]]).map((a) => a.m), ["école"]);
  // Le verbe conjugué donne l'article du lemme ; un même article n'est montré qu'une fois.
  assert.deepEqual(motsAChercher("mangeait", ["manger", "manger"]), ["mangeait", "manger"]);
  assert.deepEqual(choisirArticles(["mangeait", "manger"], [[], [art("manger", "Verbe")]]).map((a) => a.m), ["manger"]);
  // Majuscule de début de phrase.
  assert.deepEqual(choisirArticles(["Tour"], [[art("tour"), art("Tour")]]).map((a) => a.m), ["tour", "Tour"]);
  assert.deepEqual(choisirArticles(["aujourd'hui"], [[art("aujourd’hui", "Adverbe")]]).length, 1);
  assert.deepEqual(choisirArticles(["xyz"], [[]]), []);
});

test("libellés", () => {
  assert.equal(frequence(451), "très courant");
  assert.equal(frequence(0.01), "rare");
  assert.equal(frequence(undefined), "");
  assert.equal(nature({ ...art("souris"), g: "féminin", i: 1 }), "Nom commun, féminin, invariable");
});
