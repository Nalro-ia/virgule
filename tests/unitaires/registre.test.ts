import assert from "node:assert/strict";
import { test } from "node:test";

import { motCourant } from "../../src/lib/correction/registre.ts";
import { fusionner, type Signalement } from "../../src/lib/correction/signalement.ts";

const s = (texte: string, mot: string, regle: string): Signalement => ({
  debut: texte.indexOf(mot),
  fin: texte.indexOf(mot) + mot.length,
  famille: "grammaire",
  regle,
  message: "",
  suggestions: ["x"],
  lien: "",
  sources: ["grammalecte"],
  confiance: "moyenne",
});
const reste = (texte: string, mot: string, regle: string, registre = {}) => fusionner([[s(texte, mot, regle)]], texte, registre).length === 1;

test("mots courants : acceptés avec leur pluriel, leur conjugaison et leurs majuscules", () => {
  for (const m of ["stp", "SVP", "Dispo", "notifs", "aprèm", "slides", "pinguer", "checké", "scrollait", "challengeons", "Excel", "Teams", "WhatsApp"]) {
    assert.ok(motCourant(m), m);
  }
});

test("mots courants : une faute de frappe reste une faute", () => {
  for (const m of ["meme", "dasn", "excel", "whatsapp", "travial", "challengons", "feat"]) assert.ok(!motCourant(m), m);
});

test("abréviations des messages : seulement en langage familier", () => {
  for (const m of ["tkt", "bcp", "mdr"]) {
    assert.ok(!motCourant(m), m);
    assert.ok(motCourant(m, true), m);
  }
  assert.ok(reste("C'est bcp trop.", "bcp", "ortho"));
  assert.ok(!reste("C'est bcp trop.", "bcp", "ortho", { familier: true }));
});

test("« j'ai pas » : signalé, sauf en langage familier ; une vraie faute reste signalée", () => {
  const t = "J'ai pas mangé les pomme.";
  assert.ok(reste(t, "J'ai", "g2__neg_ne_manquant__b4_a2_1"));
  assert.ok(!reste(t, "J'ai", "g2__neg_ne_manquant__b4_a2_1", { familier: true }));
  assert.ok(reste(t, "les pomme", "g3__gn_les_accord", { familier: true }));
});

test("virgule devant « mais » et heures : seulement en typographie stricte", () => {
  for (const [t, mot, regle] of [
    ["Je viens mais tard.", " mais", "g0__virg_virgules_manquantes__b3_a1_1"],
    ["Rendez-vous à 18h30.", "18h30", "lt_HEURES"],
  ]) {
    assert.ok(!reste(t, mot, regle), regle);
    assert.ok(reste(t, mot, regle, { typographieStricte: true }), regle);
  }
});
