// Homophones tranchés par un modèle de langue local (CamemBERT, commande Rust
// `modele_comparer`, voir src-tauri/src/modele.rs).
//
// Pour chaque « et », « est », « a », « à »… du texte, on masque le mot et on demande au
// modèle la probabilité de chaque orthographe à cette place. Si l'autre forme
// est des centaines de fois plus probable que celle écrite, on la propose. Le modèle ne
// réécrit rien : il ne fait que choisir entre des mots qui se prononcent pareil, ce qui ne
// peut pas changer le sens de la phrase voulu par l'auteur.
//
// Seuils mesurés le 23 décembre 2026 (docs/DEVELOPPEMENT.md) sur le langage courant et sur
// Wikipédia. Les textes courts et pleins d'autres fautes donnent des écarts plus faibles :
// un seuil de 5 en laissait passer plus de la moitié.

import type { Signalement } from "./signalement.ts";

const GROUPES: string[][] = [
  ["et", "est"],
  ["ces", "ses"],
  ["a", "à"],
  ["ou", "où"],
  ["son", "sont"],
  ["on", "ont"],
  ["ce", "se"],
  ["la", "là"],
  ["sa", "ça"],
  ["quand", "quant"],
  // Ajoutés le 23 décembre 2026 : 60 → 87 % de ces fautes à l'aveugle (docs/DEVELOPPEMENT.md).
  ["peu", "peut", "peux"],
  ["donc", "dont"],
  ["voir", "voire"],
  ["leur", "leurs"],
  ["tout", "tous"],
  ["près", "prêt", "prêts"],
  ["temps", "tant"],
  ["fin", "faim"],
  ["mer", "mère"],
  ["cour", "cours"],
  ["cou", "coup"],
  ["point", "poing"],
  ["champ", "chant"],
  ["quelque", "quelques"],
  ["part", "par"],
  ["parti", "partie"],
  ["voie", "voix"],
  ["compte", "conte"],
  ["pris", "prix"],
];
const AUTRES = new Map<string, string[]>();
for (const g of GROUPES) for (const mot of g) AUTRES.set(mot, g.filter((x) => x !== mot));

/** Écart minimal, en logarithme naturel (2,5 ≈ 12 fois plus probable). */
export const SEUIL = 2.5;
/** « ces » et « ses » sont souvent justes tous les deux ; « ça » et « là » s'écrivent rarement par erreur ; « voire » est rare, le modèle l'annonce avec moins d'avance. */
const SEUILS_PROPRES: Record<string, number> = { ces: 3.2, ses: 6, ça: 5, là: 7, ou: 2, voir: 1.5 };

/**
 * « la » est partout : on n'interroge le modèle que là où « là » est possible, c'est-à-dire
 * devant une ponctuation, un pronom sujet ou un petit mot qui ne suit jamais un article.
 */
const LA_POSSIBLE = /^\s*(?:$|[.,;:!?…)»\n]|(?:je|tu|il|elle|on|nous|vous|ils|elles|ce|cette|ces|pour|depuis|dans|où|à|avec|et|mais|maintenant|demain|ce soir|aujourd'hui|c['’]|j['’]|t['’]|qu['’]|que)(?![\p{L}]))/iu;
/** Locutions latines : « a priori », « a contrario ». */
const LATIN = /^\s+(?:priori|posteriori|fortiori|contrario|minima|maxima|cappella|capella)(?!\p{L})/iu;

/** Contexte gardé de chaque côté du mot (le modèle n'en lit pas plus). */
const CONTEXTE = 600;

export interface Question {
  avant: string;
  apres: string;
  mots: string[];
}

/** Réponse du modèle : log-probabilité de chaque mot (null s'il ne sait pas le noter). */
export type Comparateur = (questions: Question[]) => Promise<(number | null)[][]>;

interface Occurrence {
  debut: number;
  fin: number;
  ecrit: string;
  /** Les autres orthographes, dans l'ordre de `question.mots` (après le mot écrit). */
  autres: string[];
  question: Question;
}

/** Un mot des groupes, ou « c'est » / « s'est » (était, étaient), où seule la première lettre change. */
const MOT = new RegExp(
  `(?<![\\p{L}\\p{N}'’-])(?:(${[...AUTRES.keys()].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{N}'’-])|([cs])(['’](?:est|étai(?:en)?t))(?![\\p{L}\\p{N}'’-]))`,
  "giu",
);

function avecCasse(modele: string, mot: string): string {
  return /^\p{Lu}/u.test(modele) ? mot[0].toUpperCase() + mot.slice(1) : mot;
}

/** Homophones du texte, avec le contexte à envoyer au modèle. */
export function occurrences(texte: string): Occurrence[] {
  const out: Occurrence[] = [];
  for (const m of texte.matchAll(MOT)) {
    const ecrit = m[0];
    const debut = m.index;
    const fin = debut + ecrit.length;
    // Tout en majuscules (« ET », un sigle) : rien à dire.
    if (ecrit.length > 1 && ecrit === ecrit.toUpperCase()) continue;
    // Le « s long » des vieux livres (« ſa clé ») : reconnu comme un s, mais absent des groupes.
    if (ecrit.includes("ſ")) continue;
    const avantMot = texte.slice(Math.max(0, debut - CONTEXTE), debut);
    // Majuscule au milieu d'une phrase : nom propre, lettre (« le groupe A »).
    if (/^\p{Lu}/u.test(ecrit) && /[\p{L}\p{N},;]\s*$/u.test(avantMot)) continue;
    // Lettre d'énumération : « a) », « (a) ».
    if (/^\s*[)\]]/.test(texte.slice(fin, fin + 2))) continue;
    // Mot complété entre crochets dans une citation : « peu[ven]t ».
    if (texte[fin] === "[") continue;
    const suite = texte.slice(fin, fin + 20);
    // « tu et en retard » : c'est « es », que propose la règle, et non « est ».
    if (/^et$/i.test(ecrit) && /(?<!\p{L})tu $/iu.test(avantMot)) continue;
    if (/^la$/i.test(ecrit) && !LA_POSSIBLE.test(suite)) continue;
    // « en tout cas » et « en tous cas » sont admis.
    if (/^tou[ts]$/i.test(ecrit) && /^\s+cas(?!\p{L})/iu.test(suite)) continue;
    if (/^a$/i.test(ecrit) && LATIN.test(suite)) continue;
    const debutParagraphe = avantMot.lastIndexOf("\n") + 1;
    const apresMot = texte.slice(fin, fin + CONTEXTE);
    // « c'est » : le modèle ne choisit que la lettre, la suite reste dans le contexte.
    const lettre = m[2];
    const masque = lettre ?? ecrit;
    const formes = (lettre ? [lettre.toLowerCase() === "c" ? "s" : "c"] : AUTRES.get(ecrit.toLowerCase())!).map((x) => avecCasse(ecrit, x));
    const suiteMot = (m[3] ?? "") + apresMot;
    const finParagraphe = suiteMot.indexOf("\n");
    out.push({
      debut,
      fin,
      ecrit,
      autres: formes.map((x) => x + (m[3] ?? "")),
      question: {
        avant: avantMot.slice(debutParagraphe),
        apres: finParagraphe < 0 ? suiteMot : suiteMot.slice(0, finParagraphe),
        mots: [masque, ...formes],
      },
    });
  }
  return out;
}

/** Avis du modèle : la meilleure autre forme et son avance sur celle écrite. */
export interface Avis {
  ecart: number;
  autre: string;
}

function avis(o: Occurrence, notes: (number | null)[]): Avis | null {
  const ecrit = notes[0];
  if (ecrit == null) return null;
  let meilleur: Avis | null = null;
  o.autres.forEach((autre, i) => {
    const note = notes[i + 1];
    if (note != null && (!meilleur || note - ecrit > meilleur.ecart)) meilleur = { ecart: note - ecrit, autre };
  });
  return meilleur;
}

/** Signalement si une autre forme est nettement plus probable que celle écrite. */
export function signaler(o: Occurrence, a: Avis | null): Signalement | null {
  if (a === null) return null;
  const seuil = SEUILS_PROPRES[o.ecrit.toLowerCase()] ?? SEUIL;
  if (a.ecart < seuil) return null;
  return {
    debut: o.debut,
    fin: o.fin,
    famille: "grammaire",
    regle: "modele_homophones",
    message: `Dans cette phrase, « ${a.autre} » convient bien mieux que « ${o.ecrit} » (homophones : ils se prononcent pareil).`,
    suggestions: [a.autre],
    lien: "",
    sources: ["modele"],
    confiance: "moyenne",
  };
}

/** Analyse complète, avec un cache des réponses déjà connues. */
export class SourceModele {
  private connus = new Map<string, Avis | null>();
  private comparer: Comparateur;

  constructor(comparer: Comparateur) {
    this.comparer = comparer;
  }

  private static cle(q: Question): string {
    return `${q.avant}\u0000${q.mots[0]}\u0000${q.apres}`;
  }

  async analyser(texte: string): Promise<Signalement[]> {
    const occ = occurrences(texte);
    const manquantes = occ.filter((o) => !this.connus.has(SourceModele.cle(o.question)));
    if (manquantes.length) {
      if (this.connus.size > 20_000) this.connus.clear();
      const reponses = await this.comparer(manquantes.map((o) => o.question));
      manquantes.forEach((o, i) => {
        this.connus.set(SourceModele.cle(o.question), avis(o, reponses[i] ?? []));
      });
    }
    return occ.map((o) => signaler(o, this.connus.get(SourceModele.cle(o.question)) ?? null)).filter((s): s is Signalement => s !== null);
  }

  vider() {
    this.connus.clear();
  }
}
