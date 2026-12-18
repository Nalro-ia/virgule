// Tests de la logique de l'IA (sans modèle).

import { test } from "node:test";
import assert from "node:assert/strict";

import { TAILLE_BLOC, assembler, decouper, nettoyerReponse } from "../../src/lib/ia/texte.ts";
import { changeLeSens, nomPropreChange, estAnglais, langueDuTexte, modificationsDouteuses, referencesPerdues, ressembleAReformulation, secretApparent } from "../../src/lib/ia/garde-fous.ts";
import { consigne, estTraduction, langueCible, libelleAction, temperature } from "../../src/lib/ia/consignes.ts";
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
  assert.equal(meilleurInstalle(["llama3.2:latest", "qwen3.5:4b"]), "qwen3.5:4b");
  assert.equal(meilleurInstalle(["qwen3.5:9b", "qwen3.5:4b"]), "qwen3.5:4b", "le nom exact passe avant");
  assert.equal(meilleurInstalle(["gemma3:4b"]), "gemma3:4b");
  assert.equal(meilleurInstalle(["mistral:latest"]), undefined);
  assert.ok(estConseille("qwen3.5:4b") && !estConseille("qwen2.5-coder:latest"));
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

test("la langue du texte est reconnue, le français l'emporte en cas de doute", () => {
  assert.equal(langueDuTexte("Merci pour ton message, je te réponds dès que possible avec le planning."), "fr");
  assert.equal(langueDuTexte("Thank you for your message, we will get back to you as soon as possible."), "en");
  assert.equal(langueDuTexte("Gracias por tu mensaje, te respondo muy pronto porque hay una reunión y está cerca."), "es");
  assert.equal(langueDuTexte("Vielen Dank für die Nachricht, ich bin noch nicht da und wir haben auch keine Zeit."), "de");
  assert.equal(langueDuTexte("Grazie per il messaggio, questo è molto importante e non ho ancora risposto alla domanda."), "it");
  assert.equal(langueDuTexte("Les agradecemos por su hospitalidad. Estaremos encantados de volver a visitar ustedes el próximo año."), "es");
  assert.equal(langueDuTexte("Le meeting est ok."), null, "trop court pour décider");
  assert.equal(langueDuTexte("La réunion de demain est annulée, le planning et la salle sont à revoir avec Paola."), "fr");
});

test("les traductions ont leur consigne, leur libellé et leur température", () => {
  assert.ok(estTraduction("vers-en"));
  assert.ok(!estTraduction("relecture") && !estTraduction("court"));
  assert.equal(langueCible("vers-de"), "de");
  assert.match(consigne("vers-en"), /Traduis en anglais/);
  assert.match(consigne("vers-fr"), /Recopie les nombres/);
  assert.equal(libelleAction("vers-es"), "Traduction en espagnol");
  assert.equal(temperature("vers-it"), 0.2);
});

test("traduction : les séparateurs des nombres ne comptent pas", () => {
  assert.deepEqual(referencesPerdues("The budget is 12,500 euros, due 03/01/2027.", "Le budget est de 12 500 euros, à rendre le 03/01/2027.", true), []);
  assert.deepEqual(referencesPerdues("Budget : 12 500 euros.", "Budget: 12,600 euros.", true), ["12 500"]);
});

test("les préambules de traduction sont retirés", () => {
  assert.equal(nettoyerReponse("Voici la traduction en anglais :\n\nHello everyone.", "Bonjour à tous."), "Hello everyone.");
  assert.equal(nettoyerReponse("Here is the English translation:\nHello everyone.", "Bonjour à tous."), "Hello everyone.");
  assert.equal(nettoyerReponse("Hello everyone.", "Bonjour à tous."), "Hello everyone.");
});

test("relecture : une modification qui reformule est repérée", () => {
  assert.equal(ressembleAReformulation({ avant: "alluma ", apres: "allai allumer " }), true);
  assert.equal(ressembleAReformulation({ avant: "je ", apres: "" }), true);
  assert.equal(ressembleAReformulation({ avant: "se moment", apres: "cet instant" }), true);
  assert.equal(ressembleAReformulation({ avant: "réponda", apres: "répondit" }), false);
  assert.equal(ressembleAReformulation({ avant: "prena", apres: "prit" }), false);
  assert.equal(ressembleAReformulation({ avant: "A se", apres: "À ce" }), false);
  assert.equal(ressembleAReformulation({ avant: "somme resté", apres: "sommes restés" }), false);
  assert.equal(ressembleAReformulation({ avant: "entrain", apres: "en train" }), false);
  assert.equal(ressembleAReformulation({ avant: "", apres: "ne " }), false);
  assert.equal(ressembleAReformulation({ avant: ",", apres: "" }), false);
});

test("relecture : une modification qui change le sens n'est pas gardée d'office", () => {
  const sens = (avant: string, apres: string) => changeLeSens({ avant, apres });
  assert.equal(sens("dix-huit", "dix-sept"), "nombre");
  assert.equal(sens("12", "13"), "nombre");
  assert.equal(sens("réponds", "répondrai"), "temps");
  assert.equal(sens("a mangé", "mange"), "temps");
  assert.equal(sens("sont", "seront"), "temps");
  assert.equal(sens("Les dossiers sont prêts", "Le dossier est prêt"), "singulier ou pluriel");
  assert.equal(sens("Ils croient", "Il croit"), "singulier ou pluriel");
  assert.equal(sens("la marque ou des", "la marque et des"), "conjonction");
  assert.equal(sens("et", "est"), null);
  const nom = (texte: string, avant: string, apres: string) => nomPropreChange(texte, { debutAvant: texte.indexOf(avant), avant, apres });
  assert.equal(nom("Une bataille de Borodino eut lieu.", "Borodino", "Borodine"), true);
  assert.equal(nom("Le modèle de la Lègion d'honneur.", "Lègion", "Légion"), false, "accent seul");
  assert.equal(nom("Il pleut. Sa ira mieux.", "Sa", "Ça"), false, "début de phrase");
  assert.equal(nom("Quand à moi, je reste.", "Quand", "Quant"), false, "début du texte");
  // Corrections ordinaires : le sens ne change pas.
  for (const [avant, apres] of [["à été crée", "a été créé"], ["un", "une"], ["sont", "son"], ["et", "est"], ["enfant", "enfants"],
    ["mangeré", "mangerai"], ["dorment", "dort"], ["leur", "leurs"], ["ses livres", "les livres"], ["tout les", "tous les"], ["cents", "cent"]]) {
    assert.equal(sens(avant, apres), null, `${avant} → ${apres}`);
  }
  const avant = "Il viendra vers dix-huit heures. Les enfant dorment.";
  const liste = modifications(avant, "Il viendra vers dix-sept heures. Les enfants dorment.");
  const douteuses = modificationsDouteuses(avant, liste);
  assert.deepEqual(liste.filter((_, i) => !douteuses.has(i)).map((m) => m.apres.trim()), ["enfants"]);
});

test("relecture : un bloc par paragraphe", () => {
  const texte = "Premier paragraphe.\n\nDeuxième paragraphe.\nTroisième.\n";
  const blocs = decouper(texte, TAILLE_BLOC, true);
  assert.deepEqual(blocs.map((b) => b.texte), ["Premier paragraphe.", "Deuxième paragraphe.", "Troisième."]);
  assert.equal(assembler(blocs, blocs.map((b) => b.texte)), texte);
  assert.equal(decouper(texte).length, 1);
});

test("relecture : les morceaux voisins d'une reformulation sont à vérifier aussi", () => {
  const avant = "Elle ne réponda pas. Il a fini sont repas.";
  const apres = "Elle ne m'a pas répondu. Il a fini son repas.";
  const liste = modifications(avant, apres);
  const douteuses = modificationsDouteuses(avant, liste);
  const gardees = liste.filter((_, i) => !douteuses.has(i)).map((m) => `${m.avant.trim()}→${m.apres.trim()}`);
  assert.deepEqual(gardees, ["sont→son"]);
});
