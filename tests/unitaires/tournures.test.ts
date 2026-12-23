import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";

import { analyserAvecSecondePasse } from "../../src/lib/correction/seconde-passe.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const lire = (t: string) => JSON.parse(JSON.stringify(analyserAvecSecondePasse(t, (p) => moteur.analyser(p))));
const premieres = (t: string) => lire(t).map((e: { debut: number; fin: number; suggestions: string[] }) => `${t.slice(e.debut, e.fin)}→${e.suggestions[0]}`);

test("la bonne suggestion passe en tête", () => {
  assert.ok(premieres("Il dit qu'elle serai en retard.").includes("serai→serait"));
  assert.ok(premieres("Voici les factures que je t'ai transférer.").includes("transférer→transférées"));
  assert.ok(premieres("Je vous envoie les documents que vous m'avez demander hier.").includes("demander→demandés"));
});

test("une faute corrigée aide à voir la suivante", () => {
  assert.deepEqual(premieres("Elle c'est trompé de salle."), ["c'→s’", "trompé→trompée"]);
  assert.ok(premieres("Les deux histoire que j'ai lu cette semaine sont belles.").includes("lu→lues"));
});

test("la mémoire des mots ne change pas les résultats, même quand on modifie une réponse", () => {
  const t = "Il travialle dasn le jardin.";
  const un = moteur.analyser(t);
  const attendu = JSON.stringify(un);
  un[0].suggestions.length = 0;
  assert.equal(JSON.stringify(moteur.analyser(t)), attendu);
});

test("une correction n'abîme jamais la phrase", () => {
  const attendus: [string, string[]][] = [
    ["L'ami d'Élise n'a pas compris qu'elle c'est trompée.", ["c'→s'"]],
    ["Elles c'est perdues en route.", ["c'est→se sont"]],
    ["Tu es faim ?", ["es→as"]],
    ["Il ni a plus de pain.", ["ni→n'y"]],
    ["Il sans moque complètement.", ["sans→s'en"]],
    ["Ni lui ni elle ne sera élu président.", []],
    ["Elle sera élu demain.", ["élu→élue"]],
    ["Il habite au rez de chaussé.", ["rez de chaussé→rez-de-chaussée"]],
    ["La porte et le volet sont ouverte.", ["ouverte→ouverts"]],
    ["La porte et la fenêtre sont ouverte.", ["ouverte→ouvertes"]],
    ["Merci de le conservé.", ["conservé→conserver"]],
    ["Il parle de le chat.", ["de le→du"]],
    ["Est-ce que Lucas a bien récupérer ses affaires ?", ["récupérer→récupéré"]],
    ["Il commence a bien manger.", ["a→à"]],
  ];
  for (const [phrase, attendu] of attendus) assert.deepEqual(premieres(phrase), attendu, phrase);
});

test("« je serez » : deux formes possibles, donc jamais corrigé d'office", () => {
  assert.deepEqual([...lire("Je vous serez reconnaissant de me répondre.")[0].suggestions], ["serais", "serai"]);
  assert.deepEqual([...lire("Je serez là demain.")[0].suggestions], ["serai", "serais"]);
});

test("un mot interminable ne bloque pas l'analyse", () => {
  const debut = performance.now();
  const e = moteur.analyser(`Voici ${"abcde".repeat(40)} et les enfant.`);
  assert.ok(performance.now() - debut < 1000);
  assert.ok(e.some((x: { suggestions: string[] }) => x.suggestions.includes("enfants")));
});

test("« une chose a bien vérifier » : dans le doute, aucune des deux corrections n'est sûre", () => {
  const e = lire("Il reste une chose a bien vérifier.");
  assert.deepEqual(e.map((x: { prudent?: boolean }) => x.prudent), [true, true]);
});

test("« une bonne fois », « ma fois préférée » : « foi » reste une simple proposition", () => {
  const prudent = (t: string) => lire(t).find((x: { suggestions: string[] }) => x.suggestions[0] === "foi")?.prudent ?? false;
  assert.equal(prudent("Il faut avoir une bonne fois le courage de partir."), true);
  assert.equal(prudent("Ma fois préférée, c'était l'été dernier."), true);
  assert.equal(prudent("Il est de mauvaise fois."), false);
});

test("« hors nous étions absents » : le verbe reste juste", () => {
  assert.ok(!premieres("Il est venu, hors nous étions absents.").some((x: string) => x.startsWith("étions")));
});
