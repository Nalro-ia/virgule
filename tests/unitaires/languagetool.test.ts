// Tests de la conversion des réponses de LanguageTool.

import { test } from "node:test";
import assert from "node:assert/strict";

import { ecarterFaussesAlertesLT, familleLT, passeSimpleDabord, versSignalements, type CorrespondanceLT } from "../../src/lib/correction/languagetool.ts";

const c = (autres: Partial<CorrespondanceLT>): CorrespondanceLT => ({
  message: "Message.",
  offset: 3,
  length: 2,
  replacements: [{ value: "a" }, { value: "b" }, { value: "c" }, { value: "d" }, { value: "e" }, { value: "f" }],
  rule: { id: "REGLE", category: { id: "GRAMMAR" } },
  ...autres,
});

test("conversion d'une correspondance", () => {
  const [s] = versSignalements([c({})], 10);
  assert.deepEqual([s.debut, s.fin], [13, 15]);
  assert.equal(s.regle, "lt_REGLE");
  assert.deepEqual(s.sources, ["languagetool"]);
  assert.equal(s.suggestions.length, 5);
  assert.equal(s.famille, "grammaire");
});

test("familles", () => {
  assert.equal(familleLT(c({ rule: { id: "x", issueType: "misspelling" } })), "orthographe");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "TYPOGRAPHY" } } })), "typographie");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "REDUNDANCY" } } })), "style");
  assert.equal(familleLT(c({ rule: { id: "x", category: { id: "INCONNUE" } } })), "grammaire");
});

test("une correspondance vide est ignorée", () => {
  assert.equal(versSignalements([c({ length: 0 })]).length, 0);
});

test("« se sont souri » : l'alerte d'auxiliaire de LanguageTool est écartée", () => {
  const texte = "Les deux sœurs se sont souri. Il est mangé la pomme.";
  const alerte = (debut: number) => versSignalements([c({ offset: debut, length: 4, rule: { id: "WRONG_ETRE_VPPA" } })])[0];
  const garde = ecarterFaussesAlertesLT([alerte(texte.indexOf("sont")), alerte(texte.indexOf("est"))], texte);
  assert.deepEqual(garde.map((s) => texte.slice(s.debut, s.debut + 3)), ["est"]);
});

test("« et même mon profil avait » : pas d'accord au pluriel imposé", () => {
  const texte = "Mes mails avaient disparu et même mon profil avait été supprimé. Mes mails et mon profil avait disparu.";
  const alerte = (debut: number) =>
    versSignalements([c({ offset: debut, length: 5, replacements: [{ value: "avaient" }], rule: { id: "ACCORD_SUJET_VERBE" } })])[0];
  const garde = ecarterFaussesAlertesLT([alerte(texte.indexOf("avait été")), alerte(texte.lastIndexOf("avait"))], texte);
  assert.deepEqual(garde.map((s) => s.debut), [texte.lastIndexOf("avait")]);
});

test("passé simple : « alluma » propose d'abord « allumai »", () => {
  assert.deepEqual(passeSimpleDabord("alluma", ["allume", "allumais", "allumai"]), ["allumai", "allume", "allumais"]);
  assert.deepEqual(passeSimpleDabord("aperçu", ["aperçois", "apercevais", "aperçus"]), ["aperçus", "aperçois", "apercevais"]);
  assert.deepEqual(passeSimpleDabord("mange", ["manges", "mangeait"]), ["manges", "mangeait"]);
});

test("« les heures que j'ai dormi », « elles sont tout étonnées » : alertes écartées", () => {
  const t1 = "Les heures que j'ai dormi. Les pommes que j'ai mangé.";
  const a1 = (mot: string) => versSignalements([c({ offset: t1.indexOf(mot), length: mot.length, rule: { id: "QUE_AVOIR" } })])[0];
  assert.deepEqual(ecarterFaussesAlertesLT([a1("dormi"), a1("mangé")], t1).map((s) => t1.slice(s.debut, s.fin)), ["mangé"]);
  const t2 = "Elles sont tout étonnées. Elles sont tout contentes.";
  const a2 = (debut: number, mot: string) => versSignalements([c({ offset: debut, length: mot.length, rule: { id: "TOUT_CHAUD" } })])[0];
  const garde = ecarterFaussesAlertesLT([a2(t2.indexOf("étonnées"), "étonnées"), a2(t2.indexOf("contentes"), "contentes")], t2);
  assert.deepEqual(garde.map((s) => t2.slice(s.debut, s.fin)), ["contentes"]);
});

test("participe + infinitif, « lui a rappelé de », « se sont parlé », concordance : alertes écartées", () => {
  const garde = (t: string, mot: string, regle: string) =>
    ecarterFaussesAlertesLT(versSignalements([c({ offset: t.indexOf(mot), length: mot.length, rule: { id: regle } })]), t).length === 1;
  assert.equal(garde("La pièce que nous avons vu jouer.", "vu", "QUE_AVOIR"), false);
  assert.equal(garde("Les maisons qu'ils ont fait construire.", "fait", "D_N_QUE_R_AVOIR_PPA"), false);
  assert.equal(garde("Les fleurs que j'ai vu éclore.", "vu", "D_N_QUE_R_AVOIR_PPA"), true);
  assert.equal(garde("Les pommes que j'ai mangé hier.", "mangé", "QUE_AVOIR"), true);
  assert.equal(garde("Elle lui a rappelé de beaux souvenirs.", "rappelé de", "RAPPELER_DE"), false);
  assert.equal(garde("Je me rappelle de lui.", "rappelle de", "RAPPELER_DE"), true);
  assert.equal(garde("Elles se sont parlé hier.", "parlé", "ETRE_VPPA_OU_ADJ"), false);
  assert.equal(garde("Elle m'avait promis qu'elle viendrait dès qu'elle le pourrait.", "pourrait", "CONFUSION_FUTUR_CON"), false);
  assert.equal(garde("Je viendrai dès que je pourrais.", "pourrais", "CONFUSION_FUTUR_CON"), true);
});

test("« a statué », « leurs efforts mêmes », « ce sont de… », « place Bellecour » : alertes écartées", () => {
  const garde = (t: string, mot: string, regle: string) =>
    ecarterFaussesAlertesLT(versSignalements([c({ offset: t.indexOf(mot), length: mot.length, rule: { id: regle } })]), t).length === 1;
  assert.equal(garde("Le tribunal a statué.", "a statué", "WRONG_ETRE_VPPA"), false);
  assert.equal(garde("Il a tombé hier.", "a tombé", "WRONG_ETRE_VPPA"), true);
  assert.equal(garde("Leurs efforts mêmes en témoignent.", "mêmes", "CONFUSION_MEMES_MEME"), false);
  assert.equal(garde("Ce sont de véritables chefs-d'œuvre.", "Ce sont", "CEST_CE_SONT"), false);
  assert.equal(garde("Nous avons déjeuné place Bellecour.", "Bellecour", "FR_SPELLING_RULE"), false);
  assert.equal(garde("Il habite à Pariss.", "Pariss", "FR_SPELLING_RULE"), true);
});
