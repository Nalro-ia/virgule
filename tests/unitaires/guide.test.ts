// Tests du guide de grammaire : chaque règle courante de Grammalecte a sa fiche.

import { test } from "node:test";
import assert from "node:assert/strict";

import { GUIDE, explication } from "../../src/lib/explications/guide.ts";

const cas: [string, string, string][] = [
  ["g2__conf_il_non_verbe__b1_a3_1", "à", "a-a"],
  ["ortho", "a", "a-a"],
  ["g2__conf_ces_ses_c_est__b1_a1_1", "Ces", "ces-ses-cest"],
  ["g2__conf_c_s_verbe__b2_a1_1", "c'est", "ces-ses-cest"],
  ["gv2__conf_ont__b1_a1_1", "on", "on-ont"],
  ["g2__conf_ils_non_verbe__b1_a3_1", "son", "son-sont"],
  ["g2__conf_déterminant_fem_sing_verbe__b4_a3_1", "Sa", "sa-ca"],
  ["g2__conf_quant_quand_qu_en__b1_a1_1", "Quand", "quand-quant"],
  ["g2__conf_quel_que_soit__b1_a1_1", "Quelque", "quel-que"],
  ["g2__gn_tout_det__b3_a1_1", "Tout", "tout"],
  ["g3__gn_les_1m__b3_a1_1", "dossier", "gn"],
  ["g3__gn_leurs_1m__b1_a1_1", "apparence", "leur"],
  ["g2__conj_tu__b1_a1_1", "peut", "conj-sujet"],
  ["g2__conj_je__b3_a1_1", "est", "etre-avoir"],
  ["gv1__ppas_3pl_fem_verbe_état__b1_a1_1", "parti", "ppas-etre"],
  ["gv1__ppas_det_nom_avoir__b1_a1_1", "mangés", "ppas-avoir"],
  ["gv1__ppas_det_plur_COD_que_avoir__b1_a3_1", "cueilli", "ppas-avoir"],
  ["gv1__ppas_avoir__b1_a1_1", "manger", "ppas-infinitif"],
  ["gv1__ppas_être_confusion__b3_a2_1", "aller", "ppas-infinitif"],
  ["g3__infi_verbes__b3_a1_1", "acheté", "ppas-infinitif"],
  ["g2__conf_non_verbe_après_préverbes__b2_a1_1", "cru", "verbe-conjugue"],
  ["gv2__vmode_après_dès_que_indicatif__b1_a1_1", "soit", "mode-apres-que"],
  ["g2__pleo_verbes__b1_a1_1", "ensemble", "pleonasme"],
  ["doublon", "demain", "doublon"],
  ["typo_virgule_entre_deux_espaces", " ,", "espaces"],
  ["esp_milieu_ligne", "  ", "espaces"],
  ["ortho", "erreure", "orthographe"],
];

test("chaque règle courante trouve la bonne fiche", () => {
  for (const [regle, extrait, attendu] of cas) {
    assert.equal(explication({ regle }, extrait)?.id, attendu, `${regle} « ${extrait} »`);
  }
});

test("chaque règle Virgule a sa fiche", async () => {
  const { REGLES_VIRGULE } = await import("../../src/lib/correction/regles-virgule.ts");
  for (const r of REGLES_VIRGULE) assert.ok(explication({ regle: r.id }, "x"), r.id);
  assert.equal(explication({ regle: "virgule_repetition" }, "jardin")?.id, "repetition");
});

test("une règle inconnue n'a pas de fiche", () => {
  assert.equal(explication({ regle: "regle_inconnue" }, "mot"), null);
});

test("chaque fiche est complète", () => {
  const ids = new Set<string>();
  for (const f of GUIDE) {
    assert.ok(!ids.has(f.id), `fiche en double : ${f.id}`);
    ids.add(f.id);
    assert.ok(f.titre && f.regle && f.correct.length && f.fautif.length, f.id);
  }
});
