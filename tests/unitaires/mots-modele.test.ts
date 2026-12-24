import assert from "node:assert/strict";
import { test } from "node:test";
import { SourceMots, motPropose, signalerMots, type Surprise } from "../../src/lib/correction/mots-modele.ts";

const s = (phrase: string, mot: string, ...formes: [string, number][]): Surprise => ({ debut: phrase.indexOf(mot), mot, formes });

test("mot étonnant : la meilleure forme, si l'avance est nette", () => {
  const p = "Elle est considérée comme nue ébauche.";
  assert.equal(motPropose(p, s(p, "nue", ["une", 19], ["rue", 3])), "une");
  assert.equal(motPropose(p, s(p, "nue", ["une", 4.9])), null);
  assert.equal(motPropose(p, s(p, "nue")), null);
  const [x] = signalerMots(p, [s(p, "nue", ["une", 19])], 100);
  assert.deepEqual([x.debut, x.fin, x.suggestions, x.confiance], [126, 129, ["une"], "moyenne"]);
});

test("mot étonnant : garde-fous", () => {
  const cas: [string, string, string, number, string | null][] = [
    ["Se son union naît un fils.", "Se", "de", 9, "De"], // majuscule gardée
    ["Il lit Pierre chaque soir.", "Pierre", "pierres", 12, null], // nom propre
    ["La LOI passe demain.", "LOI", "roi", 12, null],
    ["La disposition (« taxis ») est grecque.", "taxis", "taxi", 9, null],
    ["Un mur en w est construit.", "w", "g", 9, null],
    ["Le corps e l'explorateur est là.", "e", "de", 14, "de"],
    ["Des lieux de pouvoirs partagés.", "pouvoirs", "pouvoir", 5.5, null], // seul le « s » change
    ["Il aime ses exemples.", "ses", "ces", 5.5, null],
    ["Il prend rendez-vous.", "rendez", "rendes", 9, null],
  ];
  for (const [p, mot, forme, ecart, attendu] of cas) assert.equal(motPropose(p, s(p, mot, [forme, ecart])), attendu, p);
  const e = "The house om im tag";
  assert.deepEqual(signalerMots(e, ["house", "om", "im"].map((m) => s(e, m, ["une", 20]))), []);
});

test("mots étonnants : une phrase connue n'est pas relue", async () => {
  const lues: string[] = [];
  const src = new SourceMots(async (ps) => {
    lues.push(...ps);
    return ps.map((p) => (p.includes("nue") ? [s(p, "nue", ["une", 19])] : []));
  });
  const [x] = await src.analyser("Bonjour à tous. C'est nue ébauche.");
  assert.equal(x.debut, 22);
  await src.analyser("Bonjour à tous. C'est une ébauche.");
  assert.deepEqual(lues, ["Bonjour à tous.", "C'est nue ébauche.", "C'est une ébauche."]);
  await src.analyser("Une autre phrase.", () => true);
  assert.equal(lues.length, 3);
});
