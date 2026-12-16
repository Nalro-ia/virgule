// Mémoire statistique (option du module LanguageTool) : signale un mot quand une variante
// proche (a/à, ses/ces, singulier/pluriel, é/er…) est des millions de fois plus fréquente
// dans le même contexte de 3 mots, d'après les n-grammes français de LanguageTool.
//
// Les comptages viennent d'une fonction fournie par l'appelant (commande Rust
// `ngrammes_compter` dans l'application, `outils/ngrammes.mjs` pour la mesure). Réglages
// mesurés à l'aveugle sur WiCoPaCo (docs/DEVELOPPEMENT.md) : on préfère rater une faute
// que d'en inventer une.

import type { Signalement } from "./signalement.ts";

/** Compte des suites de 1 à 3 mots séparés par une espace (0 si inconnue). */
export type Compteur = (suites: string[]) => Promise<Map<string, number>>;

/** Écart minimal entre la variante et le mot écrit, en puissances de 10 cumulées sur les 3 contextes. */
export const SEUIL = 6;
/** Le mot écrit doit être courant : pour un mot rare, les comptages ne disent rien. */
export const FREQUENCE_MIN_MOT = 100_000;
/** Une variante doit exister vraiment (elle remplace la vérification par le dictionnaire). */
export const FREQUENCE_MIN_VARIANTE = 1_000;

const HOMOPHONES = [
  ["a", "à"], ["et", "est"], ["ou", "où"], ["ses", "ces"], ["son", "sont"], ["on", "ont"],
  ["ce", "se"], ["la", "là"], ["peu", "peut", "peux"], ["leur", "leurs"], ["mais", "mes"],
  ["sa", "ça"], ["quand", "quant"], ["du", "dû"], ["sur", "sûr"], ["ni", "n'y"], ["si", "s'y"],
  ["cet", "cette"], ["tout", "tous", "toute", "toutes"], ["quel", "quelle", "quels", "quelles"],
  ["ci", "si"],
];
const HOMO = new Map<string, string[]>();
for (const g of HOMOPHONES) for (const m of g) HOMO.set(m, g.filter((x) => x !== m));

/** Variantes candidates d'un mot (non vérifiées : leur fréquence les filtre). */
export function variantes(t: string): string[] {
  const bas = t.toLowerCase();
  const homo = HOMO.get(bas);
  if (homo) return homo.map((v) => (t[0] !== bas[0] ? v[0].toUpperCase() + v.slice(1) : v));
  if (!/^\p{Ll}{3,}$/u.test(t)) return [];
  const v = new Set([`${t}s`, `${t}e`, `${t}es`]);
  if (t.endsWith("e")) v.add(`${t}nt`);
  if (t.endsWith("s")) v.add(t.slice(0, -1));
  if (t.endsWith("e")) v.add(t.slice(0, -1));
  if (t.endsWith("es")) {
    v.add(t.slice(0, -2));
    v.add(`${t.slice(0, -2)}s`);
  }
  if (t.endsWith("s") && !t.endsWith("es")) v.add(`${t.slice(0, -1)}es`);
  if (t.endsWith("ent")) v.add(t.slice(0, -2));
  if (t.endsWith("é")) v.add(`${t.slice(0, -1)}er`);
  if (t.endsWith("er")) for (const f of ["é", "ée", "és", "ées"]) v.add(`${t.slice(0, -2)}${f}`);
  if (t.endsWith("ez")) v.add(`${t.slice(0, -2)}er`);
  v.delete(t);
  return [...v];
}

interface Jeton {
  t: string;
  debut: number;
}

/**
 * Découpe au format des n-grammes : « l' » et « d' » sont des mots à part, les autres
 * élisions restent collées (« qu'il », « c'est »), la ponctuation compte comme un mot.
 */
export function decouper(texte: string): Jeton[] {
  const re = /(?<![\p{L}\p{N}])[LlDd]['’](?=\p{L})|[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
  return [...texte.matchAll(re)].map((m) => ({ t: m[0].replace(/’/g, "'"), debut: m.index }));
}

function trigrammes(mots: string[], i: number, c: string): string[] {
  const w = [...mots];
  w[i] = c;
  const tri: string[] = [];
  for (let a = i - 2; a <= i; a++) if (a >= 0 && a + 2 < w.length) tri.push(w.slice(a, a + 3).join(" "));
  return tri;
}

interface Candidat {
  i: number;
  orig: string;
  variantes: string[];
}

function candidats(jetons: Jeton[]): Candidat[] {
  const out: Candidat[] = [];
  jetons.forEach((j, i) => {
    // Majuscule hors début de phrase : nom propre probable.
    if (i > 0 && /^\p{Lu}/u.test(j.t) && !/[.!?:«"]/u.test(jetons[i - 1].t)) return;
    const v = variantes(j.t);
    if (v.length) out.push({ i, orig: j.t, variantes: v });
  });
  return out;
}

/** Toutes les suites à compter pour analyser ce texte. */
export function suitesAInterroger(texte: string): string[] {
  const jetons = decouper(texte);
  const mots = jetons.map((j) => j.t);
  const q = new Set<string>();
  for (const c of candidats(jetons)) {
    for (const m of [c.orig, ...c.variantes]) {
      q.add(m);
      for (const t of trigrammes(mots, c.i, m)) q.add(t);
    }
  }
  return [...q];
}

/** Signalements, à partir des comptages des suites données par `suitesAInterroger`. */
export function detecter(texte: string, compte: Map<string, number>): Signalement[] {
  const jetons = decouper(texte);
  const mots = jetons.map((j) => j.t);
  const n = (s: string) => compte.get(s) ?? 0;
  const score = (i: number, m: string) => trigrammes(mots, i, m).reduce((a, t) => a + Math.log10(n(t) + 1), 0);
  const out: Signalement[] = [];
  for (const c of candidats(jetons)) {
    if (n(c.orig) < FREQUENCE_MIN_MOT) continue;
    const base = score(c.i, c.orig);
    let meilleure: { v: string; s: number } | null = null;
    for (const v of c.variantes) {
      if (n(v) < FREQUENCE_MIN_VARIANTE) continue;
      const s = score(c.i, v);
      if (s - base >= SEUIL && (!meilleure || s > meilleure.s)) meilleure = { v, s };
    }
    if (!meilleure) continue;
    const debut = jetons[c.i].debut;
    out.push({
      debut,
      fin: debut + c.orig.length,
      famille: "grammaire",
      regle: "ngrammes",
      message: `Dans ce contexte, « ${meilleure.v} » est beaucoup plus courant que « ${c.orig} » (mémoire statistique).`,
      suggestions: [meilleure.v],
      lien: "",
      sources: ["languagetool"],
      confiance: "moyenne",
    });
  }
  return out;
}

/** Analyse complète, avec un cache des comptages déjà connus. */
export class SourceNgrammes {
  private connus = new Map<string, number>();
  private compter: Compteur;

  constructor(compter: Compteur) {
    this.compter = compter;
  }

  async analyser(texte: string): Promise<Signalement[]> {
    const suites = suitesAInterroger(texte);
    const manquantes = suites.filter((s) => !this.connus.has(s));
    if (manquantes.length) {
      if (this.connus.size > 200_000) this.connus.clear();
      const r = await this.compter(manquantes);
      for (const s of manquantes) this.connus.set(s, r.get(s) ?? 0);
    }
    return detecter(texte, this.connus);
  }
}
