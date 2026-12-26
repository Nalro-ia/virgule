// Tests des accords vérifiés par le modèle de langue, avec des réponses de modèle inventées.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { aVerifier, formeProposee, phrases, SourceAccords, type Candidat, type QuestionAccord, type ReponseAccord } from "../../src/lib/correction/accords-modele.ts";

const { moteur } = createRequire(import.meta.url)("../../outils/grammalecte-node.cjs").charger();
const candidats = (textes: string[]): Candidat[][] => JSON.parse(JSON.stringify(moteur.candidatsAccord(textes)));
const candidat = (phrase: string, mot: string) => {
  const c = candidats([phrase])[0].find((x) => x.mots[0] === mot);
  assert.ok(c, `${mot} absent de « ${phrase} »`);
  return c;
};
/** Réponse très nette en faveur de `forme`. */
const net = (c: Candidat, forme: string, ecart = 6): ReponseAccord => ({
  entier: true,
  formes: c.mots.slice(1).map((m) => (m === forme ? [ecart, ecart, 0.9] : [-5, -5, 0.9])),
});
const propose = (phrase: string, mot: string, forme: string, ecart = 6) => {
  const c = candidat(phrase, mot);
  assert.ok(c.mots.includes(forme), `${forme} parmi ${c.mots}`);
  return aVerifier(phrase, c) ? formeProposee(phrase, c, net(c, forme, ecart)) : null;
};

test("mots à vérifier et leurs autres formes", () => {
  const c = candidat("Bailleul est une ville situé au nord.", "situé");
  assert.deepEqual([...c.mots].sort(), ["situé", "située", "situées", "situés"]);
  assert.equal(c.debut, 23);
  // Ni mots grammaticaux, ni adverbes, ni noms propres, ni mots inconnus : seul le verbe reste.
  assert.deepEqual(candidats(["Demain, Paris sera avec nous dans xyzabc."])[0].map((x) => x.mots), [["sera", "seront"]]);
});

test("les deux réponses doivent concorder nettement", () => {
  const phrase = "Bailleul est une ville situé au nord.";
  const c = candidat(phrase, "situé");
  assert.equal(formeProposee(phrase, c, net(c, "située")), "située");
  assert.equal(formeProposee(phrase, c, net(c, "située", 1)), null);
  assert.equal(formeProposee(phrase, c, null), null);
  const partage: ReponseAccord = { entier: true, formes: c.mots.slice(1).map((m) => (m === "située" ? [6, 1, 0.9] : [1, 6, 0.9])) };
  assert.equal(formeProposee(phrase, c, partage), null);
});

test("garde-fous : participe après avoir, genre des personnes, nombre libre", () => {
  assert.equal(propose("Ma sœur, son mari l'a quittée.", "quittée", "quitté"), null);
  assert.equal(propose("Je suis contente de venir.", "contente", "content"), null);
  assert.equal(propose("Camille est contente de venir.", "contente", "content"), null);
  assert.equal(propose("Elle a le poste de déléguée du groupe.", "déléguée", "délégué"), null);
  assert.equal(propose("Les arcs de cercles du dessin.", "cercles", "cercle", 3), null);
  assert.equal(propose("La maison est contente de venir.", "contente", "contentes"), "contentes");
});

test("un mot employé comme adjectif peut changer de genre, pas une personne", () => {
  assert.equal(propose("Dans les derniers pages du livre.", "derniers", "dernières", 3.5), "dernières");
  assert.equal(propose("Il touche la lèvre supérieur du patient.", "supérieur", "supérieure", 3.5), "supérieure");
  assert.equal(propose("Il touche la lèvre supérieur du patient.", "supérieur", "supérieure", 2.9), null);
  assert.equal(propose("Le poste de déléguée du groupe.", "déléguée", "délégué", 9), null);
  assert.equal(propose("Ici, la déléguée du groupe parle.", "déléguée", "délégué", 9), null);
});

test("« une série de » demande le pluriel", () => {
  assert.equal(propose("Il publie une série de poème.", "poème", "poèmes", 3), "poèmes");
  assert.equal(propose("Il publie une série de poèmes.", "poèmes", "poème", 3), null);
});

test("phrases et positions", () => {
  const texte = "Un chat dort. Il ronfle !\n\n  Le « chien » aussi";
  assert.deepEqual(phrases(texte).map((p) => p.texte), ["Un chat dort.", "Il ronfle !", "Le « chien » aussi"]);
  for (const p of phrases(texte)) assert.equal(texte.slice(p.debut, p.debut + p.texte.length), p.texte);
});

test("source : positions, cache par phrase, arrêt quand le texte a changé", async () => {
  const demandes: QuestionAccord[] = [];
  const source = new SourceAccords(
    async (p) => candidats(p),
    async (qs) => {
      demandes.push(...qs);
      return qs.map((q) => (q.mots[0] === "rencontres" ? net({ debut: 0, mots: q.mots, traits: q.traits }, "rencontre") : null));
    },
  );
  const texte = "Le stade est plein.\nLa troisième rencontres de la série.";
  assert.deepEqual(await source.analyser(texte, { perime: () => true }), []);
  assert.equal(demandes.length, 0);
  const vus: number[] = [];
  const [s, ...reste] = await source.analyser(texte, { avance: (l) => vus.push(l.length) });
  assert.equal(reste.length, 0);
  assert.equal(texte.slice(s.debut, s.fin), "rencontres");
  assert.deepEqual([s.suggestions, s.regle, s.confiance], [["rencontre"], "modele_accords", "moyenne"]);
  assert.deepEqual(vus, [1]);
  // Seule la phrase ajoutée est revue.
  const avant = demandes.length;
  await source.analyser(texte + " Un jardin fleuri.");
  assert.ok(demandes.slice(avant).every((q) => (q.avant + q.mots[0] + q.apres).trim() === "Un jardin fleuri."));
});

test("source : deux analyses simultanées ne posent pas deux fois la même question", async () => {
  let demandes = 0;
  const source = new SourceAccords(
    async (p) => candidats(p),
    async (qs) => {
      demandes += qs.length;
      await new Promise((r) => setTimeout(r, 5));
      return qs.map((q) => (q.mots[0] === "rencontres" ? net({ debut: 0, mots: q.mots, traits: q.traits }, "rencontre") : null));
    },
  );
  const texte = "La troisième rencontres de la série a attiré du monde. Le grand jardin fleuri de la maison voisine est ouvert.";
  const [a, b] = await Promise.all([source.analyser(texte), source.analyser(texte)]);
  assert.equal(a.length, 1);
  assert.deepEqual(a, b);
  const attendues = phrases(texte).flatMap((p) => candidats([p.texte])[0].filter((c) => aVerifier(p.texte, c)));
  assert.equal(demandes, attendues.length);
});

test("source : une panne du modèle est rapportée, puis on peut recommencer", async () => {
  let panne = true;
  const source = new SourceAccords(
    async (p) => candidats(p),
    async (qs) => {
      if (panne) throw new Error("modèle absent");
      return qs.map(() => null);
    },
  );
  await assert.rejects(source.analyser("Un jardin fleuri."), /modèle absent/);
  panne = false;
  assert.deepEqual(await source.analyser("Un jardin fleuri."), []);
});

const verbe = (phrase: string, mot: string) => candidats([phrase])[0].find((x) => x.mots[0] === mot && x.traits[0] >> 8);
const proposeVerbe = (phrase: string, mot: string, forme: string, ecart = 6) => {
  const c = verbe(phrase, mot);
  assert.ok(c && c.mots.includes(forme), `${forme} parmi ${c?.mots}`);
  return aVerifier(phrase, c) ? formeProposee(phrase, c, net(c, forme, ecart)) : null;
};

test("verbes : autre nombre et formes que l'on confond", () => {
  assert.deepEqual(verbe("Les voisins propose un repas.", "propose")?.mots, ["propose", "proposent", "proposé"]);
  assert.deepEqual(verbe("Ce sont eux qui a gagné.", "a")?.mots, ["a", "ont"]);
  for (const f of ["sorti", "sortie", "sortirent"]) assert.ok(verbe("Il est sortit hier.", "sortit")?.mots.includes(f));
  for (const f of ["enregistré", "enregistrée"]) assert.ok(verbe("Un disque, enregistrer à Londres.", "enregistrer")?.mots.includes(f));
  assert.ok(verbe("Il a crée une école.", "crée")?.mots.includes("créé"));
  // Un nom après un déterminant n'est pas un verbe ; un participe garde son accord.
  assert.equal(verbe("La nuit est calme.", "nuit"), undefined);
  assert.ok(!verbe("Une ville situé au nord.", "situé")?.mots.includes("située"));
});

test("verbes : seuils, garde-fou des noms collectifs", () => {
  const phrase = "Les ouvriers, venus de loin, travaille la nuit.";
  assert.equal(proposeVerbe(phrase, "travaille", "travaillent"), "travaillent");
  assert.equal(proposeVerbe(phrase, "travaille", "travaillent", 1.4), null);
  assert.equal(proposeVerbe("Une foule de détails restait à régler.", "restait", "restaient"), null);
  assert.equal(proposeVerbe("Une foule de détails rester à régler.", "rester", "resté"), "resté");
});

test("source : un verbe donne la règle modele_verbes", async () => {
  const source = new SourceAccords(
    async (p) => candidats(p),
    async (qs) => qs.map((q) => (q.mots[0] === "travaille" ? net({ debut: 0, mots: q.mots, traits: q.traits }, "travaillent") : null)),
  );
  const [s, ...reste] = await source.analyser("Les ouvriers, venus de loin, travaille la nuit.");
  assert.equal(reste.length, 0);
  assert.deepEqual([s.regle, s.famille, s.suggestions, s.confiance], ["modele_verbes", "conjugaison", ["travaillent"], "moyenne"]);
});
