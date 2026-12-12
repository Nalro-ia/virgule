// Tests de la logique de l'IA (sans modèle).

import { test } from "node:test";
import assert from "node:assert/strict";

import { assembler, decouper, nettoyerReponse } from "../../src/lib/ia/texte.ts";
import { estAnglais, referencesPerdues, secretApparent } from "../../src/lib/ia/garde-fous.ts";
import { consigne, temperature } from "../../src/lib/ia/consignes.ts";
import { appliquerModifications, modifications } from "../../src/lib/correction/differences.ts";

test("le découpage reconstitue le texte à l'identique", () => {
  const texte = "\n  Premier paragraphe.\n\nDeuxième paragraphe, un peu plus long.\nTroisième.\n\n";
  for (const taille of [10, 30, 1500]) {
    const blocs = decouper(texte, taille);
    assert.equal(assembler(blocs, blocs.map((b) => b.texte)), texte, `taille ${taille}`);
    assert.ok(blocs.every((b) => b.texte.length <= Math.max(taille, 40)));
  }
});

test("un paragraphe trop long est coupé entre deux phrases", () => {
  const texte = "Une phrase. Une autre phrase. Encore une phrase.";
  const blocs = decouper(texte, 20);
  assert.ok(blocs.length >= 2);
  assert.ok(blocs.every((b) => /[.]$/.test(b.texte)));
  assert.equal(assembler(blocs, blocs.map((b) => b.texte)), texte);
});

test("les espaces autour d'un bloc sont préservés même si le modèle les perd", () => {
  const blocs = decouper("  Bonjour a tous.\n");
  assert.equal(assembler(blocs, ["Bonjour à tous."]), "  Bonjour à tous.\n");
});

test("les réponses des modèles sont nettoyées", () => {
  assert.equal(nettoyerReponse("Voici le texte corrigé :\n\nBonjour à tous.", "Bonjour a tous."), "Bonjour à tous.");
  assert.equal(nettoyerReponse('"Bonjour à tous."', "Bonjour a tous."), "Bonjour à tous.");
  assert.equal(nettoyerReponse("« Bonjour »", "« Bonjour »"), "« Bonjour »", "guillemets d'origine gardés");
  assert.equal(nettoyerReponse("```\nBonjour.\n```", "Bonjour"), "Bonjour.");
  assert.equal(nettoyerReponse("   ", "Texte"), "Texte", "réponse vide : on garde l'original");
});

test("les références perdues sont repérées", () => {
  const avant = "RDV le 12/03/2026 à 14h30, salle B-204, 1 250 € HT. Écris à paul@exemple.fr ou https://exemple.fr/a.";
  assert.deepEqual(referencesPerdues(avant, avant), []);
  const apres = "RDV le 13/03/2026 à 14 h 30, salle B-204, 1 250 € HT. Écris à paul@exemple.fr.";
  const perdues = referencesPerdues(avant, apres);
  assert.ok(perdues.includes("12/03/2026"));
  assert.ok(perdues.includes("https://exemple.fr/a"));
  assert.ok(!perdues.includes("14h30"), "14h30 et 14 h 30 sont la même heure");
  assert.ok(!perdues.includes("1 250"));
});

test("un texte anglais est reconnu", () => {
  assert.ok(estAnglais("Thank you for your message, we will get back to you as soon as possible."));
  assert.ok(!estAnglais("Merci pour ton message, je te réponds dès que possible avec le planning."));
  assert.ok(!estAnglais("Le meeting est ok."), "trop court pour décider");
});

test("les secrets apparents sont repérés", () => {
  assert.equal(secretApparent("Voici ma clé sk-proj-AbCdEf1234567890abcdef"), "une clé d'API");
  assert.equal(secretApparent("mot de passe : Hunter2!"), "un mot de passe");
  assert.equal(secretApparent("Rendez-vous demain à 10 h pour le point d'équipe."), null);
});

test("chaque action a sa consigne", () => {
  assert.match(consigne("relecture"), /Ne reformule pas/);
  assert.match(consigne("court"), /plus courte/);
  assert.equal(temperature("relecture"), 0);
});

test("les modifications s'annulent une par une", () => {
  const avant = "Les dossier sont livré demain, merci a tous.";
  const apres = "Les dossiers sont livrés demain, merci à tous.";
  const liste = modifications(avant, apres);
  assert.deepEqual(liste.map((m) => [m.avant, m.apres]), [["dossier", "dossiers"], ["livré", "livrés"], ["a", "à"]]);
  assert.equal(appliquerModifications(avant, liste, new Set([0, 1, 2])), apres);
  assert.equal(appliquerModifications(avant, liste, new Set()), avant);
  assert.equal(appliquerModifications(avant, liste, new Set([0, 2])), "Les dossiers sont livré demain, merci à tous.");
});

test("deux mots voisins changés forment une seule modification", () => {
  const liste = modifications("Ils allait au marché.", "Ils allaient vite au marché.");
  assert.equal(liste.length, 1);
  assert.equal(liste[0].avant, "allait");
  assert.equal(liste[0].apres, "allaient vite");
});

import { estConseille, meilleurInstalle } from "../../src/lib/ia/modeles.ts";

test("le meilleur modèle conseillé installé est choisi", () => {
  assert.equal(meilleurInstalle(["llama3.2:latest", "gemma3:4b", "qwen2.5:latest"]), "qwen2.5:latest");
  assert.equal(meilleurInstalle(["gemma3:4b"]), "gemma3:4b");
  assert.equal(meilleurInstalle(["mistral:latest"]), undefined);
  assert.ok(estConseille("qwen2.5") && !estConseille("qwen2.5-coder:latest"));
});

import { phraseAutour, demandeExplication } from "../../src/lib/ia/consignes.ts";

test("phraseAutour isole la phrase de la faute", () => {
  const t = "Il pleut. Le lendemain, personne ne le cru ! Fin.";
  const i = t.indexOf("cru");
  assert.equal(phraseAutour(t, i, i + 3), "Le lendemain, personne ne le cru !");
  assert.equal(phraseAutour("Ligne un\nDeux mots", 10, 14), "Deux mots");
});

test("demandeExplication mentionne la correction", () => {
  const d = demandeExplication("Il à faim.", "à", ["a", "as"], "Confusion.");
  assert.match(d, /Corrections proposées : « a », « as »/);
});
