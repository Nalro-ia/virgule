import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { evidentes } from "../../src/lib/correction/corrections.ts";
import { SourceFautes, appliquerGeste, motAttendu, signalerFautes, type FauteModele } from "../../src/lib/correction/fautes-modele.ts";
import { fusionner, type Signalement } from "../../src/lib/correction/signalement.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const dico = async (m: string) => moteur.analyserMot(m) as { description: string }[];
const f = (phrase: string, mot: string, reste: Partial<FauteModele> = {}): FauteModele => ({ debut: phrase.lastIndexOf(mot), mot, p: 0.95, forme: "", ecart: 5, gestes: [], ...reste });

test("mot attendu : proche, connu, assez sûr", async () => {
  const p = "Le marcher sanctionne le possesseur.";
  assert.deepEqual(await motAttendu(p, f(p, "marcher", { forme: "marché" }), dico), { debut: 3, fin: 10, par: "marché" });
  const cas: [string, string, Partial<FauteModele>][] = [
    [p, "marcher", { forme: "marché", p: 0.7 }],
    [p, "marcher", { forme: "marché", ecart: 1 }],
    [p, "marcher", { forme: "gouvernement" }], // autre mot : cela changerait le sens
    [p, "marcher", { forme: "marchér" }], // morceau de mot
    ["Un évènement rare.", "évènement", { forme: "événement" }], // les deux orthographes sont admises
    ["La LOI passe.", "LOI", { forme: "loi" }],
  ];
  for (const [t, mot, r] of cas) assert.equal(await motAttendu(t, f(t, mot, r), dico), null, JSON.stringify(r));
  const q = "Il a du partir.";
  assert.equal((await motAttendu(q, f(q, "du", { forme: "dû" }), dico))?.par, "dû");
  const m = "Ses arrivé hier.";
  assert.equal((await motAttendu(m, f(m, "Ses", { forme: "ces" }), dico))?.par, "Ces");
});

test("gestes : appliqués seulement là où ils ont un sens", async () => {
  const cas: [string, string, string, string, string | null][] = [
    ["Je sais pas.", "sais", "ajouter", "ne", "Je ne sais pas."],
    ["J'ai pas mal.", "ai", "ajouter", "n'", "Je n'ai pas mal."],
    ["Il dit qu'ai pas.", "ai", "ajouter", "ne", null],
    ["Marche pas là.", "Marche", "ajouter", "ne", "Ne marche pas là."],
    ["Sa belle sœur dort.", "sœur", "trait", "", "Sa belle-sœur dort."],
    ["Alors là, bravo.", "là", "trait", "", null],
    ["Ce jour là, il dort.", "là", "trait", "", "Ce jour-là, il dort."],
    ["Venez avant midi.", "midi", "trait", "", null],
    ["Que fait il ?", "il", "trait", "", "Que fait-il ?"],
    ["Il est par tout.", "tout", "coller", "", "Il est partout."],
    ["Un grand tout.", "tout", "coller", "", null],
    ["Il voit l école.", "école", "apostrophe", "", "Il voit l'école."],
    ["Il est est là.", "est", "supprimer", "", "Il est là."],
    ["Nous nous levons.", "nous", "supprimer", "", null],
    ["Il dit que ses vrai.", "ses", "mettre", "c'est", "Il dit que c'est vrai."],
    ["Il dit qu'es vrai.", "es", "mettre", "c'est", null],
  ];
  for (const [p, mot, genre, ajout, attendu] of cas) {
    const r = await appliquerGeste(p, p.lastIndexOf(mot), mot, genre, ajout, dico);
    assert.equal(r && p.slice(0, r.debut) + r.par + p.slice(r.fin), attendu, `${p} ${genre}`);
  }
});

test("« ne » a sa propre règle ; l'apostrophe du texte est gardée", async () => {
  const p = "L’ami dit que j’ai pas compris.";
  const [s, ...reste] = await signalerFautes(p, [f(p, "ai", { gestes: [["ajouter", "n'", 0.3]] })], dico, 10);
  assert.equal(reste.length, 0);
  assert.deepEqual([s.regle, s.debut, s.fin, s.suggestions, s.confiance], ["modele_ne", 24, 28, ["je n’ai"], "moyenne"]);
  assert.deepEqual(await signalerFautes(p, [f(p, "ai", { gestes: [["ajouter", "n'", 0.1]] })], dico), []);
});

test("la source se tait là où une autre a parlé, et n'est jamais appliquée d'office", async () => {
  const t = "Le marcher sanctionne.";
  const [s] = await signalerFautes(t, [f(t, "marcher", { forme: "marché" })], dico);
  assert.deepEqual(evidentes(fusionner([[s]], t)), []);
  const regle: Signalement = { ...s, regle: "conf", famille: "grammaire", sources: ["grammalecte"], suggestions: ["marchés"], confiance: "haute" };
  const [x, ...autres] = fusionner([[regle], [s]], t);
  assert.equal(autres.length, 0);
  assert.deepEqual([x.regle, x.suggestions, x.sources], ["conf", ["marchés"], ["grammalecte"]]);
  // Une négation du langage familier est acceptée avec ce réglage.
  const n = { ...s, regle: "modele_ne" };
  assert.equal(fusionner([[n]], t).length, 1);
  assert.equal(fusionner([[n]], t, { familier: true }).length, 0);
});

test("une phrase connue n'est pas relue", async () => {
  const lues: string[] = [];
  const src = new SourceFautes(async (ps) => {
    lues.push(...ps);
    return ps.map((p) => (p.includes("marcher") ? [f(p, "marcher", { forme: "marché" })] : []));
  }, dico);
  assert.equal((await src.analyser("Bonjour. Le marcher ferme."))[0].debut, 12);
  assert.equal((await src.analyser("Salut. Le marcher ferme."))[0].debut, 10);
  assert.deepEqual(lues, ["Bonjour.", "Le marcher ferme.", "Salut."]);
});
