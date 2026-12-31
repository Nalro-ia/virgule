// Tests de la logique de correction (sans fenêtre ni moteur).
// Lancer : npm test

import { test } from "node:test";
import assert from "node:assert/strict";

import { fusionner, familleDuType, type Signalement } from "../../src/lib/correction/signalement.ts";
import { distance, trierSuggestions } from "../../src/lib/correction/suggestions.ts";
import { appliquer, decaler, evidentes, hesitations } from "../../src/lib/correction/corrections.ts";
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

test("la fusion réunit des passages qui se chevauchent et compare les résultats", () => {
  const texte = "Il a vélo.";
  // Grammalecte sur « a » (→ à), règle Virgule sur « a vélo » (→ à vélo) : même résultat.
  const g = sig(3, 4, { regle: "conf_a", famille: "grammaire", suggestions: ["à", "as"] });
  const v = sig(3, 9, { regle: "virgule_a", famille: "grammaire", sources: ["virgule"], suggestions: ["à vélo"], confiance: "haute" });
  const [r, ...reste] = fusionner([[g], [v]], texte);
  assert.equal(reste.length, 0);
  assert.deepEqual([r.debut, r.fin], [3, 9]);
  assert.deepEqual(r.sources, ["grammalecte", "virgule"]);
  assert.equal(r.suggestions[0], "à vélo", "deux sources d'accord");
  assert.equal(r.confiance, "haute");
});

test("la fusion réunit deux signalements d'une même source qui mènent à la même correction", () => {
  const texte = "Il parle de deux manière.";
  const lt = sig(12, 24, { regle: "lt_D_N", famille: "grammaire", sources: ["languagetool"], suggestions: ["deux manières"] });
  const ng = sig(17, 24, { regle: "ngrammes", famille: "grammaire", sources: ["languagetool"], suggestions: ["manières"] });
  const mo = sig(17, 24, { regle: "modele_accords", famille: "grammaire", sources: ["modele"], suggestions: ["manières"] });
  for (const listes of [[[lt, ng], []], [[lt, ng], [mo]]]) {
    const r = fusionner(listes, texte);
    assert.equal(r.length, 1);
    assert.deepEqual([r[0].debut, r[0].fin], [12, 24]);
    assert.deepEqual(r[0].suggestions, ["deux manières"]);
    assert.equal(r[0].confiance, "haute", "règle et mémoire statistique : deux avis indépendants");
  }
});

test("la fusion garde séparées deux corrections différentes d'une même source", () => {
  const texte = "Il parle de deux manière.";
  const a = sig(12, 24, { regle: "lt_A", famille: "grammaire", sources: ["languagetool"], suggestions: ["deux manières"] });
  const b = sig(17, 24, { regle: "lt_B", famille: "grammaire", sources: ["languagetool"], suggestions: ["manier"] });
  assert.equal(fusionner([[a, b]], texte).length, 2);
});

test("deux corrections aussi bien soutenues : une seule fiche, jamais appliquée d'office", () => {
  const texte = "On parle de leurs apparence.";
  const base = { famille: "grammaire" as const, confiance: "haute" as const };
  const r = fusionner(
    [
      [sig(12, 17, { ...base, regle: "g1", suggestions: ["leur"] }), sig(18, 27, { ...base, regle: "g2", suggestions: ["apparences"] })],
      [sig(12, 27, { ...base, regle: "lt", sources: ["languagetool"], suggestions: ["leurs apparences", "leur apparence"] })],
    ],
    texte,
  );
  assert.equal(r.length, 1);
  assert.deepEqual([...r[0].suggestions].sort(), ["leur apparence", "leurs apparences"]);
  assert.equal(evidentes(r).length, 0, "à l'utilisateur de choisir");
});

test("un signalement sans suggestion rejoint la fiche qui corrige déjà le passage", () => {
  const texte = "Il dort, mais se matin il court.";
  const r = fusionner(
    [
      [sig(14, 16, { regle: "g1", famille: "grammaire", suggestions: ["ce"] }), sig(17, 22, { regle: "g2", famille: "grammaire" })],
      [sig(14, 22, { regle: "lt", famille: "grammaire", sources: ["languagetool"], suggestions: ["ce matin"] })],
    ],
    texte,
  );
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].suggestions, ["ce matin"]);
});

test("deux règles d'une même source ne comptent que pour une voix", () => {
  const texte = "Il parle de deux manière.";
  const a = sig(12, 24, { regle: "lt_A", famille: "grammaire", sources: ["languagetool"], suggestions: ["deux manières"] });
  const b = sig(17, 24, { regle: "lt_B", famille: "grammaire", sources: ["languagetool"], suggestions: ["manières"] });
  const r = fusionner([[a, b]], texte);
  assert.equal(r.length, 1);
  assert.equal(r[0].confiance, "moyenne");
});

test("la fusion préfère une règle précise à « mot inconnu »", () => {
  const texte = "Elles se sont succédées.";
  const g = sig(14, 23, { suggestions: ["succèdes", "succédez"] });
  const v = sig(14, 23, { regle: "virgule_participe_pronominal", famille: "conjugaison", sources: ["virgule"], suggestions: ["succédé"], confiance: "haute" });
  const [r] = fusionner([[g], [v]], texte);
  assert.equal(r.regle, "virgule_participe_pronominal");
  assert.equal(r.suggestions[0], "succédé");
});

test("la fusion garde séparées une faute et une remarque de style", () => {
  const texte = "Le jardinn et le jardinn.";
  const g = sig(17, 24, { suggestions: ["jardin"] });
  const st = sig(17, 24, { regle: "virgule_repetition", famille: "style", sources: ["virgule"], confiance: "basse" });
  assert.equal(fusionner([[g], [st]], texte).length, 2);
});

test("la distance favorise accents et lettres finales muettes", () => {
  assert.equal(distance("chat", "chat"), 0);
  assert.ok(distance("ecole", "école") < 1);
  assert.ok(distance("vien", "viens") < distance("vien", "vie"));
  assert.equal(distance("lse", "les"), 0.7, "inversion de deux lettres");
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

test("plusieurs suggestions, mais deux sources d'accord sur la première : applicable d'office", () => {
  const t = "Il a mit la table.";
  const g = sig(5, 8, { suggestions: ["mis", "mise"], famille: "conjugaison" });
  const l = sig(5, 8, { famille: "conjugaison", suggestions: ["mis"], sources: ["languagetool"], regle: "lt_X" });
  assert.equal(evidentes(fusionner([[g], [l]], t)).length, 1);
  assert.equal(evidentes(fusionner([[g]], t)).length, 0, "une seule source hésite");
  const rivale = { ...l, suggestions: ["mis", "mise"] };
  assert.equal(evidentes(fusionner([[g], [rivale]], t)).length, 0, "deux corrections à égalité");
  const inconnu = { famille: "orthographe" as const };
  assert.equal(evidentes(fusionner([[{ ...g, ...inconnu }], [{ ...l, ...inconnu }]], t)).length, 0, "mot inconnu : correction devinée");
  assert.equal(evidentes(fusionner([[{ ...g, prudent: true }], [l]], t)).length, 0, "correction devinée");
});

test("un passage où les sources ont hésité garde sa place d'une passe à l'autre", () => {
  const texte = "ils sons las et chaussé";
  const sure = sig(4, 8, { suggestions: ["sont"], confiance: "haute" });
  const choix = sig(16, 23, { suggestions: ["chaussée", "chausser"], confiance: "haute" });
  const incertaine = sig(9, 12, { suggestions: ["là"], confiance: "moyenne" });
  assert.deepEqual(hesitations([sure, choix, incertaine]), [{ debut: 16, fin: 23 }, { debut: 9, fin: 12 }]);
  const corrections = [{ debut: 0, fin: 3, par: "elles" }];
  const [p] = decaler([{ debut: 16, fin: 23 }], corrections);
  assert.equal(appliquer(texte, corrections).slice(p.debut, p.fin), "chaussé");
});

test("un nom propre inconnu ou une correction devinée ne sont jamais corrigés d'office", () => {
  const e = (t: string, mot: string, type: string, par: string, plus = {}) => {
    const debut = t.indexOf(mot);
    return versSignalement({ debut, fin: debut + mot.length, type, regle: type, message: "", suggestions: [par], lien: "", ...plus }, t, 0);
  };
  assert.equal(e("J'ai visité Reykjavik en mai.", "Reykjavik", "ortho", "Reykjavík").confiance, "moyenne");
  assert.equal(e("Hopital fermé.", "Hopital", "ortho", "Hôpital").confiance, "haute");
  assert.equal(e("Mon fisse dort.", "fisse", "conf", "fait", { prudent: true }).confiance, "moyenne");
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

test("la fusion garde en tête une suggestion prioritaire", () => {
  const texte = "Elle ne réponda pas.";
  const base = { debut: 8, fin: 15, famille: "orthographe" as const, message: "", lien: "", confiance: "moyenne" as const };
  const [s] = fusionner(
    [
      [{ ...base, regle: "ortho", suggestions: ["répondit", "répond"], sources: ["grammalecte"], prioritaire: "répondit" }],
      [{ ...base, regle: "lt_IL_VERBE", suggestions: ["répond", "répondra"], sources: ["languagetool"] }],
    ],
    texte,
  );
  assert.equal(s.suggestions[0], "répondit");
});

test("« ces » devenu « c'est » : le pluriel réclamé ensuite par LanguageTool disparaît", () => {
  const texte = "Ces pas normal du tout. Ces enfant normal.";
  const cest = sig(0, 3, { famille: "grammaire", regle: "virgule_ses_cest_2", suggestions: ["C'est"] });
  const accord = (debut: number) =>
    sig(debut, debut + 6, { famille: "grammaire", regle: "lt_AGREEMENT_POSTPONED_ADJ", suggestions: ["normaux"], sources: ["languagetool"] });
  const r = fusionner([[cest], [accord(8), accord(35)]], texte);
  assert.deepEqual(r.map((s) => s.debut), [0, 35]);
});

test("« ces gens la sont gentils » : LanguageTool n'accorde plus l'adjectif avec « la »", () => {
  const texte = "Ces gens la sont gentils. Je la trouve gentils.";
  const la = sig(4, 11, { regle: "virgule_gens_la", suggestions: ["gens-là"] });
  const adjectif = (debut: number) => sig(debut, debut + 7, { regle: "lt_LA_VERBE_ADJ", suggestions: ["gentille"], sources: ["languagetool"] });
  assert.deepEqual(fusionner([[la], [adjectif(17), adjectif(39)]], texte).map((s) => s.debut), [4, 39]);
});

test("apostrophe droite ou courbe : une seule et même correction", () => {
  const a = sig(5, 7, { suggestions: ["s’"], confiance: "haute" });
  const b = sig(5, 7, { suggestions: ["s'"], sources: ["languagetool"], regle: "lt_CE_SE" });
  assert.deepEqual(fusionner([[a], [b]], "Elle c’est lavée.")[0].suggestions, ["s’"]);
  assert.deepEqual(fusionner([[b]], "Elle c'est lavée.")[0].suggestions, ["s'"]);
});

test("un homophone accusé par le seul modèle ne bloque pas la correction voisine", () => {
  const t = "Tu es faim ?";
  const base = { famille: "grammaire", message: "", confiance: "haute" } as const;
  const es = { ...base, debut: 3, fin: 5, regle: "x", suggestions: ["as"], sources: ["grammalecte", "languagetool"] } as unknown as Signalement;
  const faim = { ...base, debut: 6, fin: 10, regle: "modele_homophones", suggestions: ["fin"], sources: ["modele"], confiance: "moyenne" } as unknown as Signalement;
  assert.deepEqual(evidentes([es, faim]), [es], t);
  // Une seule source pour la voisine, ou un avis partagé : on laisse choisir.
  assert.deepEqual(evidentes([{ ...es, sources: ["grammalecte"] }, faim]), []);
  assert.deepEqual(evidentes([es, { ...faim, sources: ["languagetool", "modele"] }]), []);
});
