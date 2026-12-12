// Tests de l'accord des synonymes.

import { test } from "node:test";
import assert from "node:assert/strict";

import { accorderSynonyme, pluriel } from "../../src/lib/correction/accord.ts";

test("pluriels réguliers", () => {
  assert.equal(pluriel("mobilier"), "mobiliers");
  assert.equal(pluriel("bateau"), "bateaux");
  assert.equal(pluriel("journal"), "journaux");
  assert.equal(pluriel("festival"), "festivals");
  assert.equal(pluriel("prix"), "prix");
  assert.equal(pluriel("pomme de terre"), null);
});

test("un synonyme est accordé si le mot remplacé est au pluriel", async () => {
  const connu = (f: string) => ["mobiliers", "ameublements"].includes(f);
  assert.deepEqual(await accorderSynonyme("mobilier", ["nom, masculin pluriel", "verbe (1ᵉʳ gr.), présent"], connu), { forme: "mobiliers" });
  assert.deepEqual(await accorderSynonyme("mobilier", ["nom, masculin singulier"], connu), { forme: "mobilier" });
  const r = await accorderSynonyme("objets d'art", ["nom, masculin pluriel"], connu);
  assert.equal(r.forme, "objets d'art");
  assert.ok(r.avertissement);
});
