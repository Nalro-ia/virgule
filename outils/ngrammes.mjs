// Prototype « mémoire statistique » : repère un mot dont une variante proche
// (homophone, singulier/pluriel, é/er…) est beaucoup plus fréquente dans le même
// contexte de 3 mots, d'après les n-grammes de LanguageTool (ngrams-fr-20150913,
// 3,2 Go, hors du dépôt). Voir docs/DEVELOPPEMENT.md.
//
//   1. node outils/ngrammes.mjs requetes <cas.json> <textes.json> <requetes.txt>
//   2. java -Dstdout.encoding=UTF-8 -cp "languagetool.jar;libs/*" org.languagetool.dev.NGramStats <ngrams-fr/fr> <requetes.txt> > <comptes.txt>
//   3. node outils/ngrammes.mjs evaluer <cas.json> <textes.json> <comptes.txt> [--exemples SEUIL MAXORIG T2]
//
// <cas.json> : sortie --json de outils/wicopaco.mjs. Variables : SEUILS (ex. 5,6),
// MINUNI (fréquence minimale du mot), MAXORIG, PLANCHER, WIKIOFF (échantillon Wikipédia).
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { charger } = createRequire(import.meta.url)("./grammalecte-node.cjs");
const { moteur } = charger();

const [mode, fDev, fTextes, fSortie] = process.argv.slice(2);
const N_CAS = 1500;
const N_WIKI = 2500;

const HOMO = [
  ["a", "à"], ["et", "est"], ["ou", "où"], ["ses", "ces"], ["son", "sont"], ["on", "ont"],
  ["ce", "se"], ["la", "là"], ["peu", "peut", "peux"], ["leur", "leurs"], ["mais", "mes"],
  ["sa", "ça"], ["quand", "quant"], ["du", "dû"], ["sur", "sûr"], ["ni", "n'y"], ["si", "s'y"],
  ["cet", "cette"], ["tout", "tous", "toute", "toutes"], ["quel", "quelle", "quels", "quelles"],
  ["ci", "si"], ["plutôt", "plus tôt"],
];
const homo = new Map();
for (const g of HOMO) for (const m of g) homo.set(m, g.filter((x) => x !== m && !x.includes(" ")));

const valide = new Map();
const estMot = (m) => {
  if (!valide.has(m)) valide.set(m, moteur.analyserMot(m).length > 0);
  return valide.get(m);
};

function variantes(t) {
  const bas = t.toLowerCase();
  if (homo.has(bas)) return homo.get(bas).map((v) => (t[0] !== bas[0] ? v[0].toUpperCase() + v.slice(1) : v));
  if (!/^\p{Ll}{3,}$/u.test(t)) return [];
  const v = new Set([`${t}s`, `${t}e`, `${t}es`]);
  if (t.endsWith("e")) v.add(`${t}nt`);
  if (t.endsWith("s")) v.add(t.slice(0, -1));
  if (t.endsWith("e")) v.add(t.slice(0, -1));
  if (t.endsWith("es")) { v.add(t.slice(0, -2)); v.add(`${t.slice(0, -2)}s`); }
  if (t.endsWith("s") && !t.endsWith("es")) v.add(`${t.slice(0, -1)}es`);
  if (t.endsWith("ent")) v.add(t.slice(0, -2));
  if (t.endsWith("é")) v.add(`${t.slice(0, -1)}er`);
  if (t.endsWith("er")) for (const f of ["é", "ée", "és", "ées"]) v.add(`${t.slice(0, -2)}${f}`);
  if (t.endsWith("ez")) v.add(`${t.slice(0, -2)}er`);
  return [...v].filter((x) => x !== t && estMot(x));
}

// Tokens avec leur position de début dans la chaîne.
function tokens(s) {
  const out = [];
  // Format des n-grammes : « l' » et « d' » sont des mots à part, les autres élisions
  // restent collées (« qu'il », « c'est », « n'est »).
  const re = /(?<![\p{L}\p{N}])[LlDd]['’](?=\p{L})|[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
  for (const m of s.matchAll(re)) out.push({ t: m[0].replace(/’/g, "'"), d: m.index });
  return out;
}

function trigrammes(toks, i, c) {
  const w = toks.map((x) => x.t);
  w[i] = c;
  const tri = [];
  for (let a = i - 2; a <= i; a++) if (a >= 0 && a + 2 < w.length) tri.push(w.slice(a, a + 3).join(" "));
  return tri;
}

function bigrammes(toks, i, c) {
  const w = toks.map((x) => x.t);
  w[i] = c;
  const bi = [];
  for (let a = i - 1; a <= i; a++) if (a >= 0 && a + 1 < w.length) bi.push(w.slice(a, a + 2).join(" "));
  return bi;
}

// Phrases à analyser : extraits des cas dev (avant et après) et phrases Wikipédia.
const cas = JSON.parse(readFileSync(fDev, "utf8")).filter((c) => c.categorie === "existant").slice(0, N_CAS);
const extrait = (s, d) => {
  const a = Math.max(0, d - 150);
  return { s: s.slice(a, d + 150), d: d - a };
};
const wiki = [];
for (const art of JSON.parse(readFileSync(fTextes, "utf8"))) {
  for (const p of art.texte.split(/\n+/)) {
    if (p.length < 80 || p.startsWith("=")) continue;
    for (const ph of p.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) if (ph.length > 40 && ph.length < 300) wiki.push(ph);
  }
  if (wiki.length > N_WIKI * 4) break;
}
const wikiEch = wiki.filter((_, i) => i % 4 === Number(process.env.WIKIOFF ?? 0)).slice(0, N_WIKI);

function candidats(s) {
  const toks = tokens(s);
  const out = [];
  toks.forEach((x, i) => {
    if (i > 0 && /^\p{Lu}/u.test(x.t) && !/[.!?:«"]/u.test(toks[i - 1].t)) return; // nom propre probable
    const v = variantes(x.t);
    if (v.length) out.push({ i, orig: x.t, v, toks });
  });
  return out;
}

if (mode === "requetes") {
  const q = new Set();
  const ajouter = (s) => {
    for (const c of candidats(s)) for (const m of [c.orig, ...c.v]) for (const t of [...trigrammes(c.toks, c.i, m), ...bigrammes(c.toks, c.i, m), m]) q.add(t);
  };
  for (const c of cas) {
    ajouter(extrait(c.avant, c.debut).s);
    ajouter(extrait(c.apres, c.debut).s);
  }
  for (const s of wikiEch) ajouter(s);
  writeFileSync(fSortie, [...q].join("\n"), "utf8");
  console.log(q.size, "requêtes,", cas.length, "cas,", wikiEch.length, "phrases Wikipédia");
} else if (mode === "evaluer") {
  const compte = new Map();
  for (const l of readFileSync(fSortie, "utf8").split(/\r?\n/)) {
    const m = /^(\d+)\s+(.*)$/.exec(l.trim());
    if (m && (Number(m[1]) >= Number(process.env.PLANCHER ?? 0) || !m[2].includes(" "))) compte.set(m[2], Number(m[1]));
  }
  const score = (toks, i, m, f = trigrammes) => {
    const tri = f(toks, i, m);
    // Une suite absente de la table vaut le plancher : on ne sait pas qu'elle est rare.
    const P = Number(process.env.PLANCHER ?? 0);
    return { s: tri.reduce((a, t) => a + Math.log10(Math.max(compte.get(t) ?? 0, P) + 1), 0), max: Math.max(0, ...tri.map((t) => compte.get(t) ?? 0)) };
  };
  let T2 = Infinity;
  const MIN_UNI = Number(process.env.MINUNI ?? 0);
  const alertes = (s, T, maxOrig) => {
    const out = [];
    for (const c of candidats(s)) {
      const o = score(c.toks, c.i, c.orig);
      if (o.max > maxOrig) continue;
      if ((compte.get(c.orig) ?? 0) < MIN_UNI) continue; // mot rare : comptages peu fiables
      let best = null;
      let triVu = false;
      for (const v of c.v) {
        const x = score(c.toks, c.i, v);
        if (x.max > 0) triVu = true;
        if (x.s - o.s >= T && (!best || x.s > best.s)) best = { v, s: x.s };
      }
      // Repli sur les paires de mots quand aucune suite de 3 mots n'est connue.
      if (!best && !triVu && T2 < Infinity) {
        const ob = score(c.toks, c.i, c.orig, bigrammes);
        if (ob.max <= maxOrig) {
          for (const v of c.v) {
            const x = score(c.toks, c.i, v, bigrammes);
            if (x.s - ob.s >= T2 && (!best || x.s - ob.s > best.s - o.s)) best = { v, s: x.s - ob.s + o.s };
          }
        }
      }
      if (best) out.push({ d: c.toks[c.i].d, orig: c.orig, v: best.v, gain: best.s - o.s });
    }
    return out;
  };
  console.log("seuil  maxOrig | détectées (dont nouvelles) bonne | fausses : version corrigée  Wikipédia (phrases)");
  for (const T of (process.env.SEUILS ?? "3,4,5").split(",").map(Number)) {
    for (const t2 of [Infinity]) {
      const maxOrig = Number(process.env.MAXORIG ?? 0);
      T2 = t2;
      let det = 0, nouv = 0, bon = 0, faux = 0, fauxW = 0;
      for (const c of cas) {
        const e = extrait(c.avant, c.debut);
        const a = alertes(e.s, T, maxOrig).find((x) => x.d <= e.d && x.d + x.orig.length > e.d);
        if (a) {
          det++;
          if (!c.Virgule.detectee) nouv++;
          if (a.v.toLowerCase() === c.correction.toLowerCase()) bon++;
        }
        if (alertes(extrait(c.apres, c.debut).s, T, maxOrig).length) faux++;
      }
      for (const s of wikiEch) if (alertes(s, T, maxOrig).length) fauxW++;
      console.log(`${T}  T2=${t2} | ${det}/${cas.length} (${nouv}) ${bon} | ${faux}/${cas.length}  ${fauxW}/${wikiEch.length}`);
    }
  }
  if (process.argv[6] === "--exemples") {
    const [T, maxOrig, t2] = process.argv.slice(7).map(Number);
    T2 = t2;
    console.log("\nFausses alertes sur Wikipédia :");
    let n = 0;
    for (const s of wikiEch) for (const a of alertes(s, T, maxOrig)) if (n++ < 40) console.log(`  ${a.orig} → ${a.v} (${a.gain.toFixed(1)}) | ${s.slice(Math.max(0, a.d - 50), a.d + 40)}`);
    console.log("\nAlertes sur les versions corrigées :");
    n = 0;
    for (const c of cas) {
      const e = extrait(c.apres, c.debut);
      for (const a of alertes(e.s, T, maxOrig)) if (n++ < 30) console.log(`  ${a.orig} → ${a.v} (${a.gain.toFixed(1)}) | ${e.s.slice(Math.max(0, a.d - 50), a.d + 40)}`);
    }
    console.log("\nDétections nouvelles :");
    n = 0;
    for (const c of cas) {
      if (c.Virgule.detectee) continue;
      const e = extrait(c.avant, c.debut);
      const a = alertes(e.s, T, maxOrig).find((x) => x.d <= e.d && x.d + x.orig.length > e.d);
      if (a && n++ < 40) console.log(`  ${a.orig} → ${a.v} (attendu ${c.correction}) | ${e.s.slice(Math.max(0, e.d - 50), e.d + 40)}`);
    }
  }
}

if (mode === "couverture") {
  let couv = 0, rates = 0;
  const ex = [];
  for (const c of cas) {
    const v = variantes(c.faute);
    if (v.some((x) => x.toLowerCase() === c.correction.toLowerCase())) { couv++; if (!c.Virgule.detectee) rates++; }
    else if (ex.length < 25 && !c.Virgule.detectee) ex.push(`${c.faute}→${c.correction}`);
  }
  console.log("couverts par les variantes :", couv, "/", cas.length, " dont ratés par Virgule :", rates);
  console.log("exemples non couverts :", ex.join("  "));
}
