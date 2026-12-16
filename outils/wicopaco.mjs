// Mesure sur de vraies fautes : les corrections de WiCoPaCo (historique de Wikipédia,
// Max et Wisniewski, LREC 2010), extraites par un script hors du dépôt.
//
// Usage : node outils/wicopaco.mjs <corrections.json> [--part dev|test] [--n 2000]
//                                  [--languagetool] [--json sortie.json]
//   corrections.json : [{ avant, apres, debut, fin, faute, correction }]
//   --part : « dev » (une correction sur deux, que l'on peut lire pour écrire des règles)
//            ou « test » (l'autre moitié, jamais lue : la mesure à l'aveugle).
//
// Chaque correction est rangée :
//   - « mot inconnu » : la faute n'existe pas dans le dictionnaire (chateau → château) ;
//   - « mot existant » : la faute est un vrai mot mal employé (ces → ses, situé → située).
//     Ici, une partie des « corrections » de Wikipédia sont des retouches de style
//     (fut → est) : le taux de détection y est donc sous-estimé.
// Pour chaque système : détection (la faute est signalée), bonne suggestion (la
// correction est dans les trois premières) et alerte sur la phrase corrigée (au même
// endroit : fausse alerte, ou correction de Wikipédia douteuse).

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

import { versSignalement } from "../src/lib/correction/grammalecte.ts";
import { analyserAvecSecondePasse } from "../src/lib/correction/seconde-passe.ts";
import { analyserReglesVirgule } from "../src/lib/correction/regles-virgule.ts";
import { REGLAGES_STYLE_PAR_DEFAUT, analyserStyle } from "../src/lib/correction/style.ts";
import { fusionner } from "../src/lib/correction/signalement.ts";
import { REGLES_LT_DESACTIVEES, ecarterFaussesAlertesLT, versSignalements } from "../src/lib/correction/languagetool.ts";

const require = createRequire(import.meta.url);
const { charger } = require("./grammalecte-node.cjs");

const arg = (nom, defaut) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : defaut;
};
const fichier = process.argv[2];
const part = arg("--part", "dev");
const n = Number(arg("--n", 2000));
const avecLT = process.argv.includes("--languagetool");

const { moteur } = charger();
const connu = (mot) => {
  const m = mot.replace(/^\p{L}{1,5}['’]/u, "");
  return moteur.analyserMot(m).length > 0;
};

// Écartés, car les deux formes sont admises : ligatures (oeuvre, œuvre), orthographe de
// 1990 (chaine, chaîne ; évènement, événement), traits d'union (basketball), majuscules
// accentuées seules (Etat → État).
const variante = (m) => m.toLowerCase().replace(/[îï]/g, "i").replace(/[ûü]/g, "u").replace(/è/g, "é").replace(/[-\s]/g, "");
const ecarte = (c) =>
  /oe/i.test(c.faute) && /œ/i.test(c.correction) ||
  variante(c.faute) === variante(c.correction) ||
  (c.faute.normalize("NFD").replace(/\p{M}/gu, "") === c.correction.normalize("NFD").replace(/\p{M}/gu, "") && /^\P{Ll}/u.test(c.correction.replace(/^\p{L}{1,5}['’]/u, "")) && /\p{Lu}/u.test(c.faute));

const tout = JSON.parse(readFileSync(fichier, "utf8"));
const cas = tout
  .filter((_, i) => (part === "test" ? i % 2 === 1 : i % 2 === 0))
  .filter((c) => !ecarte(c) && connu(c.correction))
  .slice(0, n)
  .map((c) => ({ ...c, categorie: connu(c.faute) ? "existant" : "inconnu" }));

async function languagetool(texte) {
  const corps = new URLSearchParams({ text: texte, language: "fr", disabledRules: REGLES_LT_DESACTIVEES.join(",") });
  const r = await fetch("http://127.0.0.1:8081/v2/check", { method: "POST", body: corps });
  return ecarterFaussesAlertesLT(versSignalements((await r.json()).matches ?? []), texte);
}

const grammalecteSeul = (t) => moteur.analyser(t).map((e) => versSignalement(e, t, 0));
const grammalecte2 = (t) => analyserAvecSecondePasse(t, (p) => moteur.analyser(p)).map((e) => versSignalement(e, t, 0));
const virgule = (t, lt = []) => fusionner([grammalecte2(t), analyserReglesVirgule(t), analyserStyle(t, REGLAGES_STYLE_PAR_DEFAUT), lt], t);

const SYSTEMES = ["Grammalecte seul", "Virgule", ...(avecLT ? ["LanguageTool seul", "Virgule + LanguageTool"] : [])];
const stats = {};
const details = [];
const touche = (liste, c) => liste.filter((s) => s.famille !== "style" && s.debut < c.fin && s.fin > c.debut);

const debutMesure = performance.now();
for (const [k, c] of cas.entries()) {
  const finApres = c.fin - c.faute.length + c.correction.length;
  const surApres = { ...c, fin: finApres };
  const ltAvant = avecLT ? await languagetool(c.avant) : [];
  const ltApres = avecLT ? await languagetool(c.apres) : [];
  const analyses = {
    "Grammalecte seul": [grammalecteSeul(c.avant), grammalecteSeul(c.apres)],
    Virgule: [virgule(c.avant), virgule(c.apres)],
    ...(avecLT ? { "LanguageTool seul": [ltAvant, ltApres], "Virgule + LanguageTool": [virgule(c.avant, ltAvant), virgule(c.apres, ltApres)] } : {}),
  };
  const ligne = { ...c };
  for (const sys of SYSTEMES) {
    const [a, b] = analyses[sys];
    const t = touche(a, c);
    const attendue = c.avant.slice(0, c.debut) + c.correction + c.avant.slice(c.fin);
    const bonne = t.some((s) => s.suggestions.slice(0, 3).some((x) => c.avant.slice(0, s.debut) + x + c.avant.slice(s.fin) === attendue));
    const alerteApres = touche(b, surApres).length > 0;
    const st = ((stats[sys] ??= {})[c.categorie] ??= { total: 0, detectees: 0, bonnes: 0, alertesApres: 0 });
    st.total++;
    if (t.length) st.detectees++;
    if (bonne) st.bonnes++;
    if (alerteApres) st.alertesApres++;
    ligne[sys] = { detectee: t.length > 0, bonne, alerteApres, regles: t.map((s) => s.regle) };
  }
  details.push(ligne);
  if (k % 500 === 499) console.error(`${k + 1}/${cas.length}`);
}

const pc = (a, b) => `${b ? Math.round((100 * a) / b) : 0} %`.padStart(5);
console.log(`WiCoPaCo, partie « ${part} » : ${cas.length} corrections (${Math.round((performance.now() - debutMesure) / 1000)} s)\n`);
for (const categorie of ["inconnu", "existant"]) {
  const total = stats[SYSTEMES[0]][categorie]?.total ?? 0;
  console.log(`Mot ${categorie} (${total} cas)        détection  bonne sugg.  alerte sur la version corrigée`);
  for (const sys of SYSTEMES) {
    const s = stats[sys][categorie] ?? { total: 0, detectees: 0, bonnes: 0, alertesApres: 0 };
    console.log(`  ${sys.padEnd(24)} ${pc(s.detectees, s.total)}      ${pc(s.bonnes, s.total)}       ${pc(s.alertesApres, s.total)}`);
  }
  console.log("");
}
const sortie = arg("--json");
if (sortie) writeFileSync(sortie, JSON.stringify(details, null, 1));
