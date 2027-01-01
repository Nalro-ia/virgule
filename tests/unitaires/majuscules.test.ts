// Majuscule en début de phrase, au milieu d'un paragraphe, et « il on » pris pour « ils ont ».

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { versSignalement, type ErreurBrute } from "../../src/lib/correction/grammalecte.ts";
import { appliquer, evidentes } from "../../src/lib/correction/corrections.ts";
import { fusionner, type Signalement } from "../../src/lib/correction/signalement.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const analyser = (t: string): Signalement[] => (JSON.parse(JSON.stringify(moteur.analyser(t))) as ErreurBrute[]).map((e) => versSignalement(e, t, 0));
const corrige = (t: string) => appliquer(t, analyser(t).map((s) => ({ debut: s.debut, fin: s.fin, par: s.suggestions[0] })));
const majuscules = (t: string) => analyser(t).filter((s) => /majuscule/.test(s.regle) || /majuscule/.test(s.message));

test("après « ! », « ? » ou un point, la phrase suivante prend une majuscule", () => {
  assert.equal(corrige("Comment ça va ? j'espère que tu vas bien."), "Comment ça va ? J'espère que tu vas bien.");
  assert.equal(corrige("Comment ça va ! regarde là-bas."), "Comment ça va ! Regarde là-bas.");
  assert.equal(corrige("Tu viens ? que fais-tu ?"), "Tu viens ? Que fais-tu ?");
  assert.equal(corrige("J'ai vu Paul. il va bien."), "J'ai vu Paul. Il va bien.");
  assert.equal(corrige("Il est né en 2020. il va bien."), "Il est né en 2020. Il va bien.");
});

test("espace et majuscule oubliées : une seule correction", () => {
  assert.equal(corrige("Regarde là-haut!j'ai vu un oiseau."), "Regarde là-haut! J'ai vu un oiseau.");
  assert.equal(corrige("Comment ça va!regarde là-bas."), "Comment ça va! Regarde là-bas.");
  assert.equal(corrige("Il est parti.elle est restée."), "Il est parti. Elle est restée.");
});

test("minuscules justes après « ! » ou « ? »", () => {
  for (const t of [
    "Viens ! dit-elle.",
    "Il part ! s'écria-t-il.",
    "Tu viens ? demanda Paul.",
    "Ah ! quel dommage.",
    "Hélas ! il est parti.",
    "Où ? quand ? comment ?",
    "Yahoo! est une société américaine.",
    "Elle a animé Touche pas à mon poste ! présentée par un autre.",
    "Un film, Ils l'ont réveillé ! qui présente six cinéastes.",
    "Il pleut… mais il sort.",
    "Le prix, etc. il faut tout vérifier.",
  ])
    assert.deepEqual(majuscules(t).map((s) => s.regle), [], t);
  // Une adresse n'ouvre pas de phrase.
  assert.deepEqual(majuscules("Le site est sur vatican.va."), []);
});

test("une majuscule sûre est appliquée d'office, une douteuse reste à vérifier", () => {
  const sure = "Il est là ! elle arrive.";
  assert.equal(appliquer(sure, evidentes(analyser(sure)).map((s) => ({ debut: s.debut, fin: s.fin, par: s.suggestions[0] }))), "Il est là ! Elle arrive.");
  assert.deepEqual(evidentes(analyser("Bonjour ! comment vas-tu ?")), []);
});

test("en typographie stricte, avec LanguageTool : espace, majuscule et apostrophe ensemble", () => {
  moteur.definirOptions({ typographieStricte: true });
  try {
    const office = (t: string, lt: Signalement[] = []) => {
      const s = fusionner([analyser(t), lt], t);
      return appliquer(t, evidentes(s).map((x) => ({ debut: x.debut, fin: x.fin, par: x.suggestions[0] }))).replace(/[\u00a0\u202f]/g, " ");
    };
    assert.equal(office("Ça va bien ? j'espère que tu viens."), "Ça va bien ? J'espère que tu viens.");
    assert.equal(office("Regarde là-haut!j'ai vu un oiseau."), "Regarde là-haut ! J'ai vu un oiseau.");
    const t = "Comment ça va!regarde là-bas.";
    const lt: Signalement = { debut: 13, fin: 21, famille: "typographie", regle: "lt_ESPACE_APRES_POINT", message: "", suggestions: ["! Regarde", " regarde"], lien: "", sources: ["languagetool"], confiance: "moyenne" };
    assert.equal(office(t, [lt]), "Comment ça va ! Regarde là-bas.");
  } finally {
    moteur.definirOptions({ typographieStricte: false });
  }
});

test("« Il on mangé » : « on → ont » seul ne passe plus devant « Ils ont »", () => {
  const t = "Il on mangé.";
  const ont = (regle: string, source: "modele" | "languagetool"): Signalement => ({ debut: 3, fin: 5, famille: "grammaire", regle, message: "", suggestions: ["ont"], lien: "", sources: [source], confiance: "moyenne" });
  const lt: Signalement = { ...ont("lt_PRONSUJ_NONVERBE", "languagetool"), debut: 0, suggestions: ["Ils ont"] };
  const [s, ...reste] = fusionner([analyser(t), [lt, ont("ngrammes", "languagetool"), { ...ont("lt_ON_VERBE", "languagetool"), fin: 11, suggestions: ["ont mangé", "on mange"] }], [ont("modele_homophones", "modele")]], t);
  assert.deepEqual(reste, []);
  assert.deepEqual(s.suggestions, ["Ils ont"]);
  const elle = analyser("Elle on dit oui.");
  assert.deepEqual(elle.map((x) => x.suggestions[0]), ["Elles ont"]);
  assert.deepEqual(evidentes(elle), []);
  assert.deepEqual(analyser("Chez elle on dit oui."), []);
});
