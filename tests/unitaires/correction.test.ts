// Tests de la logique de correction (sans fenêtre ni moteur).
// Lancer : npm test

import { test } from "node:test";
import assert from "node:assert/strict";

import { fusionner, familleDuType, type Signalement } from "../../src/lib/correction/signalement.ts";
import { distance, trierSuggestions } from "../../src/lib/correction/suggestions.ts";
import { appliquer, evidentes } from "../../src/lib/correction/corrections.ts";
import { filtrer, dansDictionnaire, cleOccurrence } from "../../src/lib/correction/filtres.ts";
import { plagesModifiees } from "../../src/lib/correction/differences.ts";
import { Historique } from "../../src/lib/correction/historique.ts";
import { versSignalement } from "../../src/lib/correction/grammalecte.ts";

function sig(debut: number, fin: number, autres: Partial<Signalement> = {}): Signalement {
  return {
    debut,
    fin,
    famille: "orthographe",
    regle: "ortho",
    message: "",
    suggestions: [],
    lien: "",
    sources: ["grammalecte"],
    confiance: "moyenne",
    ...autres,
  };
}

test("les types Grammalecte sont rangés par famille", () => {
  assert.equal(familleDuType("ortho"), "orthographe");
  assert.equal(familleDuType("ppas"), "conjugaison");
  assert.equal(familleDuType("gn"), "grammaire");
  assert.equal(familleDuType("pleo"), "style");
  assert.equal(familleDuType("tu"), "typographie");
});

test("la fusion réunit deux sources sur le même passage", () => {
  const a = sig(0, 4, { suggestions: ["un", "deux"] });
  const b = sig(0, 4, { sources: ["virgule"], suggestions: ["deux"] });
  const c = sig(10, 12);
  const r = fusionner([[a, c], [b]]);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0].sources, ["grammalecte", "virgule"]);
  assert.deepEqual(r[0].suggestions, ["deux", "un"], "la suggestion commune passe en tête");
  assert.equal(r[0].confiance, "haute");
  assert.equal(r[1].confiance, "moyenne");
});

test("la distance favorise accents et lettres finales muettes", () => {
  assert.equal(distance("chat", "chat"), 0);
  assert.ok(distance("ecole", "école") < 1);
  assert.ok(distance("vien", "viens") < distance("vien", "vie"));
  assert.equal(distance("lse", "les"), 1, "inversion de deux lettres");
});

test("les suggestions d'orthographe sont retriées", () => {
  // « viens » et « vient » passent devant « vie » (à égalité, l'ordre de Grammalecte est gardé).
  assert.deepEqual(trierSuggestions("vien", ["vie", "vies", "vient", "viens"]).slice(0, 2).sort(), ["viens", "vient"]);
  assert.equal(trierSuggestions("erreure", ["erreur", "erreurs", "erre ure"])[0], "erreur");
  assert.equal(trierSuggestions("ecole", ["école", "écoles", "colle"])[0], "école");
});

test("les suggestions des erreurs non orthographiques gardent leur ordre", () => {
  const brute = { debut: 0, fin: 5, type: "ppas", regle: "r", message: "", suggestions: ["allé", "allée"], lien: "" };
  assert.deepEqual(versSignalement(brute, "aller", 10).suggestions, ["allé", "allée"]);
  assert.equal(versSignalement(brute, "aller", 10).debut, 10);
});

test("appliquer garde les positions valables", () => {
  const texte = "les dossier sont livré";
  const r = appliquer(texte, [
    { debut: 4, fin: 11, par: "dossiers" },
    { debut: 17, fin: 22, par: "livrés" },
  ]);
  assert.equal(r, "les dossiers sont livrés");
});

test("une correction n'est évidente que seule, sûre et isolée", () => {
  const isolee = sig(0, 3, { suggestions: ["un"], confiance: "haute" });
  const choix = sig(10, 13, { suggestions: ["a", "b"] });
  const voisinA = sig(20, 23, { suggestions: ["x"], confiance: "haute" });
  const voisinB = sig(24, 28, { suggestions: ["y"], confiance: "haute" });
  assert.deepEqual(evidentes([isolee, choix, voisinA, voisinB]), [isolee]);
});

test("le dictionnaire personnel accepte la majuscule initiale", () => {
  const dico = new Set(["tauri", "SvelteKit"]);
  assert.ok(dansDictionnaire("tauri", dico));
  assert.ok(dansDictionnaire("Tauri", dico));
  assert.ok(dansDictionnaire("SvelteKit", dico));
  assert.ok(!dansDictionnaire("sveltekit", dico));
});

test("les filtres retirent mots connus, règles désactivées et fautes ignorées", () => {
  const texte = "Tauri bidule truc";
  const s1 = sig(0, 5);
  const s2 = sig(6, 12, { regle: "regle_x", famille: "grammaire" });
  const s3 = sig(13, 17);
  const exclusions = {
    dictionnaire: new Set(["Tauri"]),
    reglesIgnorees: new Set(["regle_x"]),
    occurrencesIgnorees: new Set([cleOccurrence(s3, texte)]),
  };
  assert.deepEqual(filtrer([s1, s2, s3], texte, exclusions), []);
});

test("les différences repèrent les mots changés", () => {
  const origine = "Les dossier sont livré demain.";
  const actuel = "Les dossiers sont livrés demain.";
  const plages = plagesModifiees(origine, actuel).map((p) => actuel.slice(p.debut, p.fin));
  assert.deepEqual(plages, ["dossiers", "livrés"]);
  assert.deepEqual(plagesModifiees(origine, origine), []);
  assert.deepEqual(plagesModifiees("", "nouveau"), [], "un texte écrit de zéro n'est pas surligné");
});

test("l'historique annule et rétablit", () => {
  const h = new Historique();
  h.memoriser({ texte: "a", curseur: 1 });
  h.memoriser({ texte: "ab", curseur: 2 });
  assert.equal(h.annuler({ texte: "abc", curseur: 3 })?.texte, "ab");
  assert.equal(h.annuler({ texte: "ab", curseur: 2 })?.texte, "a");
  assert.equal(h.annuler({ texte: "a", curseur: 1 }), null);
  assert.equal(h.retablir({ texte: "a", curseur: 1 })?.texte, "ab");
  h.memoriser({ texte: "ab", curseur: 2 });
  assert.ok(!h.peutRetablir, "une nouvelle modification efface le rétablir");
});
