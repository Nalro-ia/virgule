import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fusionner, type Signalement } from "../../src/lib/correction/signalement.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const inconnus = (t: string): string[] => Array.from(moteur.analyser(t) as { regle: string; debut: number; fin: number }[]).filter((e) => e.regle === "ortho").map((e) => t.slice(e.debut, e.fin));

test("en pleine phrase, un nom inconnu n'est pas souligné", () => {
  for (const t of [
    "Il est publié par Cambridge University Press en mai.",
    "Le joueur bulgare Ivan Stoyanov marque un but.",
    "Elle habite Badonviller depuis dix ans.",
    "Le film d'Howard Hughes est sorti hier.",
  ])
    assert.deepEqual(inconnus(t), [], t);
});

test("un nom connu mal écrit, un mot courant ou un début de phrase restent signalés", () => {
  const cas: [string, string][] = [
    ["Il part aux Etats-Unis demain.", "Etats-Unis"],
    ["Le président Mitterand est venu.", "Mitterand"],
    ["Il habite à Marseile depuis dix ans.", "Marseile"],
    ["Mon frère Etienne arrive ce soir.", "Etienne"],
    ["Le rapport de la Comission est prêt.", "Comission"],
    ["Bonjoure à tous.", "Bonjoure"],
    ["La mer Méditérannée est belle.", "Méditérannée"],
    ["Il a mangé une bananne.", "bananne"],
  ];
  for (const [t, mot] of cas) assert.deepEqual(inconnus(t), [mot], t);
});

test("LanguageTool seul ne souligne pas un nom en pleine phrase", () => {
  const t = "Il connaît Stoyanov et Mitterand.";
  const s = (mot: string, source: "languagetool" | "grammalecte"): Signalement => ({
    debut: t.indexOf(mot), fin: t.indexOf(mot) + mot.length, famille: "orthographe", regle: source === "languagetool" ? "lt_FR_SPELLING_RULE" : "ortho",
    message: "", suggestions: ["Mitterrand"], lien: "", sources: [source], confiance: "moyenne",
  });
  const r = fusionner([[s("Mitterand", "grammalecte")], [s("Stoyanov", "languagetool"), s("Mitterand", "languagetool")]], t);
  assert.deepEqual(r.map((x) => t.slice(x.debut, x.fin)), ["Mitterand"]);
});
