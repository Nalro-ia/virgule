// Mesure de la mémoire statistique (src/lib/correction/ngrammes.ts) sur de vraies fautes
// (sortie --json de outils/wicopaco.mjs) et sur des phrases correctes de Wikipédia.
//
//   node outils/ngrammes.mjs <cas.json> <textes.json> <dossier LanguageTool> <dossier n-grammes>
//        [--wiki-decalage 0..3] [--exemples]
//
// Les comptages sont demandés à l'outil NGramStats de LanguageTool, comme dans l'appli.
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { suitesAInterroger, detecter } from "../src/lib/correction/ngrammes.ts";

const [fCas, fTextes, dossierLT, dossierNg] = process.argv.slice(2);
const opt = (nom, def) => {
  const i = process.argv.indexOf(nom);
  return i > 0 ? process.argv[i + 1] : def;
};
const DECALAGE = Number(opt("--wiki-decalage", 2));
const EXEMPLES = process.argv.includes("--exemples");

function jarLT(d) {
  if (existsSync(join(d, "languagetool.jar"))) return d;
  const sous = readdirSync(d).map((x) => join(d, x)).filter((x) => existsSync(join(x, "languagetool.jar")));
  return sous.sort().at(-1);
}

const racine = jarLT(dossierLT);
function compter(suites) {
  const dir = mkdtempSync(join(tmpdir(), "ngrammes-"));
  const f = join(dir, "suites.txt");
  writeFileSync(f, suites.join("\n"), "utf8");
  const sortie = execFileSync(
    "java",
    ["-Dstdout.encoding=UTF-8", "-cp", `${join(racine, "languagetool.jar")};${join(racine, "libs", "*")}`, "org.languagetool.dev.NGramStats", dossierNg, f],
    { encoding: "utf8", maxBuffer: 1 << 30 },
  );
  const m = new Map();
  for (const l of sortie.split(/\r?\n/)) {
    const r = /^(\d+) (.*)$/.exec(l);
    if (r) m.set(r[2], Number(r[1]));
  }
  return m;
}

const extrait = (s, d) => {
  const a = Math.max(0, d - 150);
  return { s: s.slice(a, d + 150), d: d - a };
};
const cas = JSON.parse(readFileSync(fCas, "utf8")).filter((c) => c.categorie === "existant");
const wiki = [];
for (const art of JSON.parse(readFileSync(fTextes, "utf8"))) {
  for (const p of art.texte.split(/\n+/)) {
    if (p.length < 80 || p.startsWith("=")) continue;
    for (const ph of p.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) if (ph.length > 40 && ph.length < 300) wiki.push(ph);
  }
  if (wiki.length > 10000) break;
}
const phrasesWiki = wiki.filter((_, i) => i % 4 === DECALAGE).slice(0, 2500);

const textes = [...cas.flatMap((c) => [extrait(c.avant, c.debut).s, extrait(c.apres, c.debut).s]), ...phrasesWiki];
const suites = [...new Set(textes.flatMap(suitesAInterroger))];
const t0 = performance.now();
const compte = compter(suites);
console.log(`${suites.length} suites comptées en ${((performance.now() - t0) / 1000).toFixed(1)} s`);

let det = 0, nouv = 0, bon = 0, faux = 0, fauxW = 0;
const ex = { nouv: [], faux: [], wiki: [] };
for (const c of cas) {
  const e = extrait(c.avant, c.debut);
  const s = detecter(e.s, compte).find((x) => x.debut <= e.d && x.fin > e.d);
  if (s) {
    det++;
    if (!c.Virgule.detectee) {
      nouv++;
      ex.nouv.push(`${e.s.slice(s.debut, s.fin)} → ${s.suggestions[0]} (attendu ${c.correction}) | ${e.s.slice(Math.max(0, s.debut - 50), s.fin + 40)}`);
    }
    if (s.suggestions[0].toLowerCase() === c.correction.toLowerCase()) bon++;
  }
  const a = extrait(c.apres, c.debut);
  const fa = detecter(a.s, compte);
  if (fa.length) {
    faux++;
    for (const x of fa) ex.faux.push(`${a.s.slice(x.debut, x.fin)} → ${x.suggestions[0]} | ${a.s.slice(Math.max(0, x.debut - 50), x.fin + 40)}`);
  }
}
for (const p of phrasesWiki) {
  const fa = detecter(p, compte);
  if (fa.length) {
    fauxW++;
    for (const x of fa) ex.wiki.push(`${p.slice(x.debut, x.fin)} → ${x.suggestions[0]} | ${p.slice(Math.max(0, x.debut - 50), x.fin + 40)}`);
  }
}
console.log(`Vraies fautes (mots existants) : ${det}/${cas.length} signalées, dont ${nouv} ratées par Virgule ; bonne suggestion ${bon}`);
console.log(`Alertes sur la version corrigée : ${faux}/${cas.length} phrases (souvent d'autres fautes restées dans la phrase)`);
console.log(`Alertes sur Wikipédia : ${fauxW}/${phrasesWiki.length} phrases`);
if (EXEMPLES) {
  for (const [titre, l] of [["Nouvelles détections", ex.nouv], ["Sur les versions corrigées", ex.faux], ["Sur Wikipédia", ex.wiki]]) {
    console.log(`\n${titre} :`);
    for (const x of l.slice(0, 40)) console.log(`  ${x}`);
  }
}
