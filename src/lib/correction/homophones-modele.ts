// Homophones tranchés par un modèle de langue local (CamemBERT, commande Rust
// `modele_comparer`, voir src-tauri/src/modele.rs).
//
// Pour chaque « et », « est », « a », « à »… du texte, on masque le mot et on demande au
// modèle la probabilité de chacune des deux orthographes à cette place. Si l'autre forme
// est des centaines de fois plus probable que celle écrite, on la propose. Le modèle ne
// réécrit rien : il ne fait que choisir entre deux mots qui se prononcent pareil, ce qui ne
// peut pas changer le sens de la phrase voulu par l'auteur.
//
// Seuils mesurés le 23 décembre 2026 (docs/DEVELOPPEMENT.md) sur le langage courant et sur
// Wikipédia. Les textes courts et pleins d'autres fautes donnent des écarts plus faibles :
// un seuil de 5 en laissait passer plus de la moitié.

import type { Signalement } from "./signalement.ts";

const PAIRES: [string, string][] = [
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
];
const AUTRE = new Map<string, string>();
for (const [x, y] of PAIRES) {
  AUTRE.set(x, y);
  AUTRE.set(y, x);
}

/** Écart minimal, en logarithme naturel (2,5 ≈ 12 fois plus probable). */
export const SEUIL = 2.5;
/** « ces » et « ses » sont souvent justes tous les deux ; « ça » et « là » s'écrivent rarement par erreur. */
const SEUILS_PROPRES: Record<string, number> = { ces: 3.2, ses: 6, ça: 5, là: 7, ou: 2 };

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
  autre: string;
  question: Question;
}

const MOT = new RegExp(`(?<![\\p{L}\\p{N}'’-])(${[...AUTRE.keys()].sort((a, b) => b.length - a.length).join("|")})(?![\\p{L}\\p{N}'’-])`, "giu");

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
    const avantMot = texte.slice(Math.max(0, debut - CONTEXTE), debut);
    // Majuscule au milieu d'une phrase : nom propre, lettre (« le groupe A »).
    if (/^\p{Lu}/u.test(ecrit) && /[\p{L}\p{N},;]\s*$/u.test(avantMot)) continue;
    // Lettre d'énumération : « a) », « (a) ».
    if (/^\s*[)\]]/.test(texte.slice(fin, fin + 2))) continue;
    const suite = texte.slice(fin, fin + 20);
    // « tu et en retard » : c'est « es », que propose la règle, et non « est ».
    if (/^et$/i.test(ecrit) && /(?<!\p{L})tu $/iu.test(avantMot)) continue;
    if (/^la$/i.test(ecrit) && !LA_POSSIBLE.test(suite)) continue;
    if (/^a$/i.test(ecrit) && LATIN.test(suite)) continue;
    const debutParagraphe = avantMot.lastIndexOf("\n") + 1;
    const apresMot = texte.slice(fin, fin + CONTEXTE);
    const finParagraphe = apresMot.indexOf("\n");
    const autre = avecCasse(ecrit, AUTRE.get(ecrit.toLowerCase())!);
    out.push({
      debut,
      fin,
      ecrit,
      autre,
      question: {
        avant: avantMot.slice(debutParagraphe),
        apres: finParagraphe < 0 ? apresMot : apresMot.slice(0, finParagraphe),
        mots: [ecrit, autre],
      },
    });
  }
  return out;
}

/** Signalement si l'autre forme est nettement plus probable que celle écrite. */
export function signaler(o: Occurrence, ecart: number | null): Signalement | null {
  if (ecart === null) return null;
  const seuil = SEUILS_PROPRES[o.ecrit.toLowerCase()] ?? SEUIL;
  if (ecart < seuil) return null;
  return {
    debut: o.debut,
    fin: o.fin,
    famille: "grammaire",
    regle: "modele_homophones",
    message: `Dans cette phrase, « ${o.autre} » convient bien mieux que « ${o.ecrit} » (homophones : ils se prononcent pareil).`,
    suggestions: [o.autre],
    lien: "",
    sources: ["modele"],
    confiance: "moyenne",
  };
}

/** Analyse complète, avec un cache des réponses déjà connues. */
export class SourceModele {
  private connus = new Map<string, number | null>();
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
        const [ecrit, autre] = reponses[i] ?? [];
        this.connus.set(SourceModele.cle(o.question), ecrit == null || autre == null ? null : autre - ecrit);
      });
    }
    return occ.map((o) => signaler(o, this.connus.get(SourceModele.cle(o.question)) ?? null)).filter((s): s is Signalement => s !== null);
  }

  vider() {
    this.connus.clear();
  }
}
