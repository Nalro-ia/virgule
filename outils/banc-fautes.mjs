// Banc de fautes fabriquées : on prend des phrases justes (Wikipédia) sur lesquelles
// Virgule ne dit rien, on y glisse une faute d'un type connu, et on regarde si elle est
// trouvée et bien corrigée. On connaît toujours la bonne réponse : la phrase d'origine.
//
// Usage : node outils/banc-fautes.mjs <textes.json> [--n 200] [--graine 7]
//                                     [--ngrammes <dossier LanguageTool> <dossier ngrams-fr/fr>]
//                                     [--exemples <type>] [--json sortie.json]
//   textes.json : [{ titre, texte }] (articles de Wikipédia, hors du dépôt)
//   --n : nombre de fautes par type.
//
// Limite : une faute fabriquée est plus « propre » qu'une vraie (une seule par phrase,
// dans une phrase par ailleurs juste). Les taux sont donc plutôt optimistes ; ils servent
// à comparer les versions de Virgule et à voir les types de fautes les plus mal couverts.

import { readFileSync, writeFileSync, mkdtempSync, readdirSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

import { versSignalement } from "../src/lib/correction/grammalecte.ts";
import { analyserAvecSecondePasse } from "../src/lib/correction/seconde-passe.ts";
import { analyserReglesVirgule } from "../src/lib/correction/regles-virgule.ts";
import { fusionner } from "../src/lib/correction/signalement.ts";
import { suitesAInterroger, detecter } from "../src/lib/correction/ngrammes.ts";

const { charger } = createRequire(import.meta.url)("./grammalecte-node.cjs");
const { moteur } = charger();

const argv = process.argv;
const opt = (nom, def) => (argv.includes(nom) ? argv[argv.indexOf(nom) + 1] : def);
const fichier = argv[2];
const N = Number(opt("--n", 200));
const GRAINE = Number(opt("--graine", 7));
const NG = argv.includes("--ngrammes") ? [argv[argv.indexOf("--ngrammes") + 1], argv[argv.indexOf("--ngrammes") + 2]] : null;
const EXEMPLES = opt("--exemples", null);
const SORTIE = opt("--json", null);

// Tirage reproductible.
let etat = GRAINE >>> 0;
const hasard = () => {
  etat = (etat + 0x6d2b79f5) >>> 0;
  let t = etat;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const melanger = (l) => {
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(hasard() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
};

// ── Dictionnaire ──────────────────────────────────────────────────────────────
const cacheMorpho = new Map();
const morpho = (m) => {
  if (!cacheMorpho.has(m)) cacheMorpho.set(m, moteur.analyserMot(m).map((x) => x.description));
  return cacheMorpho.get(m);
};
const connu = (m) => morpho(m).length > 0;
const est = (m, re) => morpho(m).some((d) => re.test(d));
const seulement = (m, re) => morpho(m).length > 0 && morpho(m).every((d) => re.test(d));

// ── Générateurs de fautes ─────────────────────────────────────────────────────
// Chacun reçoit la liste des mots { t, debut } et rend { i, faute } ou null.
const DET_PLURIEL = /^(?:les|des|ces|mes|tes|ses|nos|vos|leurs|plusieurs|quelques|nombreux|nombreuses)$/i;
const DET_SINGULIER = /^(?:le|la|un|une|ce|cet|cette|mon|ton|son|ma|ta|sa|notre|votre|leur|chaque)$/i;
const AVOIR = /^(?:a|ai|as|avons|avez|ont|avait|avaient|aura|auront|aurait|auraient|avoir|ayant)$/i;
const ETRE = /^(?:est|sont|était|étaient|fut|furent|sera|seront|serait|seraient|été|être|soit|soient)$/i;
const AVANT_INFINITIF = /^(?:pour|sans|de|d'|à|peut|peuvent|doit|doivent|veut|veulent|faut|va|vont|pouvait|devait|fait|faire|afin)$/i;

function homophone(paires) {
  const carte = new Map();
  for (const [a, b] of paires) {
    carte.set(a, b);
    carte.set(b, a);
  }
  return (mots) => {
    const ok = mots.map((m, i) => i).filter((i) => carte.has(mots[i].t));
    if (!ok.length) return null;
    const i = ok[Math.floor(hasard() * ok.length)];
    return { i, faute: carte.get(mots[i].t) };
  };
}

function parMot(choisir) {
  return (mots) => {
    const ok = [];
    mots.forEach((m, i) => {
      const f = choisir(m.t, mots[i - 1]?.t ?? "", mots[i + 1]?.t ?? "", mots, i);
      if (f && f !== m.t) ok.push({ i, faute: f });
    });
    return ok.length ? ok[Math.floor(hasard() * ok.length)] : null;
  };
}

const TYPES = {
  "a / à": homophone([["a", "à"]]),
  "et / est": homophone([["et", "est"]]),
  "ou / où": homophone([["ou", "où"]]),
  "ces / ses (souvent ambigu)": homophone([["ces", "ses"]]),
  "son / sont, on / ont": homophone([["son", "sont"], ["on", "ont"]]),
  "ce / se": homophone([["ce", "se"]]),
  "nom au pluriel sans s": parMot((t, av) =>
    DET_PLURIEL.test(av) && /s$/.test(t) && seulement(t, /^nom.*pluriel/) && connu(t.slice(0, -1)) ? t.slice(0, -1) : null),
  "nom au singulier avec s": parMot((t, av) =>
    DET_SINGULIER.test(av) && /[^sxz]$/.test(t) && seulement(t, /^nom.*singulier/) && connu(`${t}s`) ? `${t}s` : null),
  "adjectif pluriel sans s": parMot((t, av) =>
    /s$/.test(av) && /s$/.test(t) && est(t, /adjectif.*pluriel/) && !est(t, /participe|verbe/) && est(av, /^nom.*pluriel/) && connu(t.slice(0, -1))
      ? t.slice(0, -1)
      : null),
  "adjectif féminin sans e": parMot((t, av) =>
    /[^e]e$/.test(t) && est(t, /adjectif.*féminin singulier/) && !est(t, /participe|verbe|épicène/) && est(av, /^nom.*féminin singulier/) && connu(t.slice(0, -1))
      ? t.slice(0, -1)
      : null),
  "participe en -é écrit -er": parMot((t, av) => (AVOIR.test(av) && /é$/.test(t) && est(t, /participe passé/) && connu(`${t.slice(0, -1)}er`) ? `${t.slice(0, -1)}er` : null)),
  "infinitif en -er écrit -é": parMot((t, av) => (AVANT_INFINITIF.test(av) && /er$/.test(t) && est(t, /infinitif/) && connu(`${t.slice(0, -2)}é`) ? `${t.slice(0, -2)}é` : null)),
  "participe féminin après être": parMot((t, av) => (ETRE.test(av) && /ée?s?$/.test(t) && /e/.test(t.slice(-2)) && est(t, /participe passé.*féminin/) && /ées?$/.test(t) ? t.replace(/e(s?)$/, "$1") : null)),
  "verbe pluriel sans -nt": parMot((t, av) => (/^(?:ils|elles)$/i.test(av) && /ent$/.test(t) && est(t, /verbe.*3ᵉ p\. pl\./) && connu(t.slice(0, -2)) ? t.slice(0, -2) : null)),
  "lettres inversées": parMot((t) => {
    if (t.length < 5 || !/^\p{Ll}+$/u.test(t)) return null;
    const k = 1 + Math.floor(hasard() * (t.length - 2));
    const f = t.slice(0, k) + t[k + 1] + t[k] + t.slice(k + 2);
    return f !== t && !connu(f) ? f : null;
  }),
  "accent oublié": parMot((t) => {
    if (!/[éèêàâîôûç]/.test(t) || t.length < 4) return null;
    const f = t.replace(/[éèê]/, "e").replace(/[àâ]/, "a").replace(/î/, "i").replace(/ô/, "o").replace(/û/, "u").replace(/ç/, "c");
    return f !== t && !connu(f) ? f : null;
  }),
};

// ── Analyse ───────────────────────────────────────────────────────────────────
const grammalecteSeul = (t) => moteur.analyser(t).map((e) => versSignalement(e, t, 0));
const grammalecte2 = (t) => analyserAvecSecondePasse(t, (p) => moteur.analyser(p)).map((e) => versSignalement(e, t, 0));
const virgule = (t) => fusionner([grammalecte2(t), analyserReglesVirgule(t)], t);

const mots = (s) => [...s.matchAll(/[\p{L}]+(?:['’-]\p{L}+)*/gu)].map((m) => ({ t: m[0], debut: m.index }));

// Phrases justes sur lesquelles Virgule ne signale rien.
const phrases = [];
for (const art of JSON.parse(readFileSync(fichier, "utf8"))) {
  for (const p of art.texte.split(/\n+/)) {
    if (p.length < 80 || p.startsWith("=")) continue;
    for (const ph of p.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) if (ph.length > 50 && ph.length < 250 && /[.!?]$/.test(ph)) phrases.push(ph);
  }
}
melanger(phrases);

const cas = [];
const besoin = Object.fromEntries(Object.keys(TYPES).map((k) => [k, N]));
let examinees = 0;
for (const p of phrases) {
  if (Object.values(besoin).every((v) => v === 0)) break;
  examinees++;
  if (virgule(p).length) continue;
  const m = mots(p);
  for (const type of melanger(Object.keys(TYPES))) {
    if (!besoin[type]) continue;
    const r = TYPES[type](m);
    if (!r) continue;
    const { t, debut } = m[r.i];
    const faute = /^\p{Lu}/u.test(t) ? r.faute[0].toUpperCase() + r.faute.slice(1) : r.faute;
    cas.push({ type, juste: p, fautive: p.slice(0, debut) + faute + p.slice(debut + t.length), debut, fin: debut + faute.length, faute, attendu: t });
    besoin[type]--;
    break;
  }
}

// ── Mémoire statistique (facultative) ─────────────────────────────────────────
let comptes = null;
if (NG) {
  const [dossierLT, dossierNg] = NG;
  const racine = existsSync(join(dossierLT, "languagetool.jar"))
    ? dossierLT
    : readdirSync(dossierLT).map((x) => join(dossierLT, x)).filter((x) => existsSync(join(x, "languagetool.jar"))).sort().at(-1);
  const suites = [...new Set(cas.flatMap((c) => suitesAInterroger(c.fautive)))];
  const f = join(mkdtempSync(join(tmpdir(), "banc-")), "suites.txt");
  writeFileSync(f, suites.join("\n"), "utf8");
  const sortie = execFileSync("java", ["-Dstdout.encoding=UTF-8", "-cp", `${join(racine, "languagetool.jar")};${join(racine, "libs", "*")}`, "org.languagetool.dev.NGramStats", dossierNg, f], { encoding: "utf8", maxBuffer: 1 << 30 });
  comptes = new Map();
  for (const l of sortie.split(/\r?\n/)) {
    const r = /^(\d+) (.*)$/.exec(l);
    if (r) comptes.set(r[2], Number(r[1]));
  }
}

const SYSTEMES = ["Grammalecte seul", "Virgule", ...(comptes ? ["Virgule + mémoire statistique"] : [])];
const stats = {};
for (const c of cas) {
  const g = grammalecteSeul(c.fautive);
  const v = virgule(c.fautive);
  const analyses = { "Grammalecte seul": g, Virgule: v };
  if (comptes) analyses["Virgule + mémoire statistique"] = fusionner([v, detecter(c.fautive, comptes)], c.fautive);
  c.resultats = {};
  for (const sys of SYSTEMES) {
    const t = analyses[sys].filter((s) => s.famille !== "style" && s.debut < c.fin && s.fin > c.debut);
    const bonne = t.some((s) => s.suggestions.slice(0, 3).some((x) => c.fautive.slice(0, s.debut) + x + c.fautive.slice(s.fin) === c.juste));
    const st = ((stats[c.type] ??= {})[sys] ??= { n: 0, det: 0, bon: 0 });
    st.n++;
    if (t.length) st.det++;
    if (bonne) st.bon++;
    c.resultats[sys] = { detectee: t.length > 0, bonne, regles: t.map((s) => s.regle) };
  }
}

// ── Rapport ───────────────────────────────────────────────────────────────────
const pc = (a, b) => `${b ? Math.round((100 * a) / b) : 0}`.padStart(3) + " %";
console.log(`Banc de fautes fabriquées : ${cas.length} fautes dans ${examinees} phrases examinées (graine ${GRAINE})`);
console.log(`Colonnes : détectée / bonne correction dans les 3 premières, pour ${SYSTEMES.join(" | ")}\n`);
const totaux = {};
for (const type of Object.keys(TYPES)) {
  const s = stats[type];
  if (!s) {
    console.log(`${type.padEnd(30)} (aucune phrase)`);
    continue;
  }
  const cols = SYSTEMES.map((sys) => {
    const x = s[sys];
    const tt = (totaux[sys] ??= { n: 0, det: 0, bon: 0 });
    tt.n += x.n;
    tt.det += x.det;
    tt.bon += x.bon;
    return `${pc(x.det, x.n)} / ${pc(x.bon, x.n)}`;
  });
  console.log(`${type.padEnd(30)} ${String(s[SYSTEMES[0]].n).padStart(4)}   ${cols.join("   |   ")}`);
}
console.log(`${"TOTAL".padEnd(30)} ${String(cas.length).padStart(4)}   ${SYSTEMES.map((sys) => `${pc(totaux[sys].det, totaux[sys].n)} / ${pc(totaux[sys].bon, totaux[sys].n)}`).join("   |   ")}`);

if (EXEMPLES) {
  const sys = SYSTEMES.at(-1);
  console.log(`\nRatés (${sys}) du type « ${EXEMPLES} » :`);
  for (const c of cas.filter((x) => x.type === EXEMPLES && !x.resultats[sys].detectee).slice(0, 30))
    console.log(`  ${c.faute} (pour ${c.attendu}) | ${c.fautive.slice(Math.max(0, c.debut - 60), c.fin + 40)}`);
}
if (SORTIE) writeFileSync(SORTIE, JSON.stringify(cas, null, 1), "utf8");
