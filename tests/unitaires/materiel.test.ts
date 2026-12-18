// Tests des paliers matériels et du choix de modèle.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { memoireGraphique, modeleConseille, palier, vitesse, type Catalogue, type Materiel } from "../../src/lib/ia/materiel.ts";

const GO = 1024 ** 3;
const catalogue: Catalogue = JSON.parse(readFileSync(new URL("../../static/catalogue-modeles.json", import.meta.url), "utf8"));

function machine(vram: number, ram: number, fabricant = "NVIDIA"): Materiel {
  return { cartes: vram ? [{ nom: "Carte", fabricant, memoire: vram * GO }] : [], memoire_vive: ram * GO, ollama_installe: true };
}

test("le catalogue est complet et cohérent", () => {
  assert.ok(catalogue.modeles.length >= 5);
  for (const m of catalogue.modeles) {
    assert.ok(m.nom && m.libelle && m.licence && m.description, m.nom);
    assert.ok(m.memoire > m.taille, `${m.nom} : la mémoire nécessaire dépasse la taille du fichier`);
  }
});

test("paliers", () => {
  assert.equal(palier(machine(0, 8)), 0);
  assert.equal(palier(machine(0, 32)), 1, "sans carte mais 32 Go de RAM : petit modèle sur le processeur");
  assert.equal(palier(machine(6, 32)), 1);
  assert.equal(palier(machine(8, 16)), 2);
  assert.equal(palier(machine(12, 32)), 2);
  assert.equal(palier(machine(24, 64)), 3);
  assert.equal(palier(machine(48, 128)), 4);
});

test("une carte intégrée ne compte pas", () => {
  assert.equal(memoireGraphique(machine(0.5, 16, "Intel")), 0);
});

test("modèle conseillé selon la machine", () => {
  assert.equal(modeleConseille(catalogue, machine(6, 32))?.nom, "qwen3.5:4b", "GTX 1060 6 Go");
  assert.equal(modeleConseille(catalogue, machine(4, 16))?.nom, "gemma3:4b");
  assert.equal(modeleConseille(catalogue, machine(12, 32))?.nom, "gemma3:12b");
  assert.equal(modeleConseille(catalogue, machine(24, 64))?.nom, "qwen2.5:32b");
  assert.equal(modeleConseille(catalogue, machine(0, 32))?.nom, "qwen2.5:3b", "sans carte : le plus petit");
  assert.equal(modeleConseille(catalogue, machine(0, 8)), null);
});

test("vitesse estimée", () => {
  const qwen7 = catalogue.modeles.find((m) => m.nom === "qwen2.5:7b")!;
  assert.equal(vitesse(qwen7, machine(6, 32)), "rapide");
  assert.equal(vitesse(qwen7, machine(4, 32)), "moyenne");
  assert.equal(vitesse(qwen7, machine(0, 32)), "lente");
  assert.equal(vitesse(qwen7, machine(0, 8)), null);
});
