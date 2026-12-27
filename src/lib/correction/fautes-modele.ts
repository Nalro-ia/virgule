// Fautes trouvées par le modèle de langue entraîné pour cela (commande Rust `modele_fautes`, voir
// src-tauri/src/modele.rs). Il lit la phrase une seule fois, telle quelle, et donne pour chaque mot :
// - la probabilité d'une faute, et le mot qu'il attend à la place ;
// - les gestes possibles : ajouter un petit mot, mettre un trait d'union, coller, séparer, mettre
//   une apostrophe, supprimer un mot répété, ou écrire « c'est » pour « ses ».
//
// Garde-fous : jamais appliqué d'office, muet là où une autre source a déjà parlé (`fusionner`),
// mot proposé très proche du mot écrit et connu du dictionnaire, aucune correction qui ne fait
// que revenir à l'orthographe d'avant 1990 (ou l'inverse). Un « ne » oublié a sa propre règle
// (`modele_ne`), que l'on peut ignorer seule.
//
// Seuils mesurés le 27 décembre 2026 (docs/DEVELOPPEMENT.md).

import { phrases } from "./accords-modele.ts";
import type { Signalement } from "./signalement.ts";

export interface FauteModele {
  debut: number;
  mot: string;
  /** Probabilité d'une faute. */
  p: number;
  /** Mot attendu, et son avance sur le mot écrit (logarithme naturel). */
  forme: string;
  ecart: number;
  /** Genre du geste, mot ajouté ou mis, probabilité ; du plus au moins probable. */
  gestes: [string, string, number][];
}

/** Interroge le modèle : les mots douteux de chaque phrase. */
export type LecteurFautes = (phrases: string[]) => Promise<FauteModele[][]>;
/** Lectures d'un mot dans le dictionnaire (vide s'il est inconnu). */
export type Dictionnaire = (mot: string) => Promise<{ description: string }[]>;

/** Un passage à remplacer dans la phrase. */
export interface Remplacement {
  debut: number;
  fin: number;
  par: string;
}

export const SEUILS = { faute: 0.8, ecart: 1.5, geste: 0.2 };
const LOT = 4;

const nu = (m: string) => m.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function distance(a: string, b: string): number {
  let avant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= b.length; j++) ligne[j] = Math.min(avant[j] + 1, ligne[j - 1] + 1, avant[j - 1] + Number(a[i - 1] !== b[j - 1]));
    avant = ligne;
  }
  return avant[b.length];
}

/** Confusions qui n'ont rien à voir avec 1990, malgré l'accent qui change. */
const VRAIES_CONFUSIONS = /^(?:fut|du|sur|mur|croit|jeune)$/i;
/** Formes de 1990 que le dictionnaire ne marque pas comme telles. */
const REFORME = /^(?:évènement|règlement|cèleri|crèmerie|sècheresse|allègement|abrègement|ognon|nénufar|relai|charriot|bonhommie|imbécilité|combattif)/;

/** « évènement » et « événement » : les deux orthographes sont admises. */
async function deuxOrthographes(ecrit: string, propose: string, dictionnaire: Dictionnaire): Promise<boolean> {
  const [a, b] = [ecrit.toLowerCase(), propose.toLowerCase()];
  const simple = (m: string) => nu(m).replace(/(.)\1/g, "$1");
  if (VRAIES_CONFUSIONS.test(a) || VRAIES_CONFUSIONS.test(b) || !(nu(a) === nu(b) || (distance(a, b) <= 1 && simple(a) === simple(b)))) return false;
  const nouvelle = async (m: string) => REFORME.test(m) || (await dictionnaire(m)).some((x) => /réforme/.test(x.description));
  return (await nouvelle(a)) !== (await nouvelle(b));
}

/** Le mot attendu, s'il est assez sûr et assez proche du mot écrit. */
export async function motAttendu(phrase: string, f: FauteModele, dictionnaire: Dictionnaire): Promise<Remplacement | null> {
  const { mot, forme } = f;
  if (f.p < SEUILS.faute || f.ecart < SEUILS.ecart || mot.length < 2 || !/^\p{L}+$/u.test(forme)) return null;
  const [a, b] = [mot.toLowerCase(), forme.toLowerCase()];
  if (a === b || mot === mot.toUpperCase() || distance(a, b) > (mot.length > 4 ? 2 : 1)) return null;
  if (!(await dictionnaire(forme)).length || (await deuxOrthographes(mot, forme, dictionnaire))) return null;
  const par = /^\p{Lu}/u.test(mot) ? forme[0].toUpperCase() + forme.slice(1) : forme;
  return { debut: f.debut, fin: f.debut + mot.length, par };
}

const ENTIER: Record<string, string> = { j: "je", qu: "que", c: "ce", puisqu: "puisque", lorsqu: "lorsque" };
const VOYELLE = /^[aeiouhyàâéèêëîïôöùûœæ]/i;
const ELIDE = /^(?:[ldjmtsnc]|qu|jusqu|lorsqu|puisqu|quoiqu)$/i;
const SUJET_INVERSE = /^(?:ce|je|tu|il|elle|on|nous|vous|ils|elles|moi|toi)$/i;
const majuscule = (m: string) => m[0].toUpperCase() + m.slice(1);
const enTete = (m: string) => /^\p{Lu}/u.test(m);

/** Le geste appliqué au mot placé en `debut` et à l'espace qui le précède ; null s'il n'a pas de sens là. */
export async function appliquerGeste(phrase: string, debut: number, mot: string, genre: string, ajout: string, dictionnaire: Dictionnaire): Promise<Remplacement | null> {
  const fin = debut + mot.length;
  const precedent = /(\p{L}+)([^\p{L}]*)$/u.exec(phrase.slice(0, debut));
  const [, avant = "", trou = ""] = precedent?.[2] ? precedent : [];
  const debutAvant = debut - trou.length - avant.length;
  const connu = async (m: string) => (await dictionnaire(m)).length > 0;

  if (genre === "mettre") {
    if (/['’-]$/.test(phrase.slice(0, debut)) || /^['’]/.test(phrase.slice(fin))) return null;
    return { debut, fin, par: enTete(mot) ? majuscule(ajout) : ajout };
  }
  if (genre === "ajouter") {
    const elide = ajout.endsWith("'");
    const voyelle = VOYELLE.test(mot);
    if ((elide && !voyelle) || (/^(?:de|la|le|ne|se|que)$/.test(ajout) && voyelle && !/^[hyou]/i.test(mot))) return null;
    const suite = ajout + (elide ? "" : " ") + mot;
    const plein = ENTIER[avant.toLowerCase()];
    // « j'ai pas » → « je n'ai pas »
    if (/^['’]$/.test(trou) && plein) return { debut: debutAvant, fin, par: `${enTete(avant) ? majuscule(plein) : plein} ${suite}` };
    if (debut && trou !== " ") return null;
    if (enTete(mot) && !phrase.slice(0, debut).trim()) return { debut, fin, par: majuscule(ajout) + suite.slice(ajout.length, -mot.length) + mot[0].toLowerCase() + mot.slice(1) };
    return { debut, fin, par: suite };
  }
  if (!avant) return null;
  const lie = (lien: string): Remplacement => ({ debut: debutAvant, fin, par: avant + lien + mot });
  switch (genre) {
    case "supprimer":
      // « nous nous levons », « vous vous trompez » : répétition voulue.
      return trou === " " && avant.toLowerCase() === mot.toLowerCase() && !/^[nv]ous$/i.test(mot) ? { debut: debutAvant, fin, par: avant } : null;
    case "trait": {
      if (trou !== " ") return null;
      if (/^t$/i.test(mot)) return /^-(?:il|elle|on)(?!\p{L})/iu.test(phrase.slice(fin)) ? lie("-") : null;
      if (/^là$/i.test(mot)) return /(?:^|[^\p{L}])(?:ce|cet|cette|ces)\s+(?:\p{L}+\s+){0,2}$/iu.test(phrase.slice(0, debut)) ? lie("-") : null;
      // « avant-midi » n'est un nom qu'au Québec.
      if (/^avant$/i.test(avant) && /^midi$/i.test(mot)) return null;
      if (await connu(`${avant}-${mot}`)) return lie("-");
      return SUJET_INVERSE.test(mot) && (await dictionnaire(avant)).some((x) => /verbe/.test(x.description)) ? lie("-") : null;
    }
    case "coller":
      return /^[ '’-]$/.test(trou) && (await connu(avant + mot)) ? lie("") : null;
    case "espace":
      return trou === "-" && !(await connu(`${avant}-${mot}`)) && (await connu(avant)) && (await connu(mot)) ? lie(" ") : null;
    case "apostrophe":
      return trou === " " && ELIDE.test(avant) && VOYELLE.test(mot) && (await connu(mot)) ? lie("'") : null;
  }
  return null;
}

type Regle = Pick<Signalement, "regle" | "famille"> & { message: (ecrit: string, par: string) => string };
const MOT: Regle = { regle: "modele_fautes", famille: "orthographe", message: (e, p) => `Mot à vérifier : dans cette phrase, « ${p} » convient mieux que « ${e} ».` };
const GESTE: Regle = { regle: "modele_gestes", famille: "grammaire", message: (e, p) => `À vérifier : « ${p} » plutôt que « ${e} ».` };
const NE: Regle = { regle: "modele_ne", famille: "grammaire", message: (_, p) => `Négation : à l'écrit, « ne » est obligatoire avec « pas », « jamais », « rien » (« ${p} »).` };

/** Signalements d'une phrase, à partir de sa position. */
export async function signalerFautes(phrase: string, fautes: FauteModele[], dictionnaire: Dictionnaire, debut = 0): Promise<Signalement[]> {
  const out: Signalement[] = [];
  for (const f of fautes) {
    let r: Remplacement | null = null;
    let regle = GESTE;
    for (const [genre, ajout, p] of f.gestes) {
      if (p < SEUILS.geste) break;
      r = await appliquerGeste(phrase, f.debut, f.mot, genre, ajout, dictionnaire);
      if (r && genre === "ajouter" && /^n[e']$/.test(ajout)) regle = NE;
      if (r) break;
    }
    if (!r) {
      regle = MOT;
      r = await motAttendu(phrase, f, dictionnaire);
    }
    if (!r) continue;
    const { debut: d, fin, par } = r;
    if (out.some((s) => s.debut < debut + fin && debut + d < s.fin)) continue;
    const ecrit = phrase.slice(d, fin);
    const propose = phrase.includes("’") ? par.replaceAll("'", "’") : par;
    out.push({
      debut: debut + d,
      fin: debut + fin,
      famille: regle.famille,
      regle: regle.regle,
      message: regle.message(ecrit, propose),
      suggestions: [propose],
      lien: "",
      sources: ["modele"],
      // Jamais « haute » : la correction n'est pas appliquée d'office.
      confiance: "moyenne",
    });
  }
  return out;
}

/** Analyse phrase par phrase ; seules les phrases modifiées sont relues. */
export class SourceFautes {
  private connus = new Map<string, Signalement[]>();
  private lire: LecteurFautes;
  private dictionnaire: Dictionnaire;

  constructor(lire: LecteurFautes, dictionnaire: Dictionnaire) {
    this.lire = lire;
    this.dictionnaire = dictionnaire;
  }

  async analyser(texte: string, perime?: () => boolean): Promise<Signalement[]> {
    const liste = phrases(texte);
    if (this.connus.size > 5_000) this.connus.clear();
    const nouvelles = [...new Set(liste.map((p) => p.texte))].filter((p) => !this.connus.has(p));
    for (let i = 0; i < nouvelles.length && !perime?.(); i += LOT) {
      const lot = nouvelles.slice(i, i + LOT);
      const lues = await this.lire(lot);
      for (const [k, p] of lot.entries()) this.connus.set(p, await signalerFautes(p, lues[k] ?? [], this.dictionnaire));
    }
    return liste.flatMap((p) => (this.connus.get(p.texte) ?? []).map((s) => ({ ...s, debut: s.debut + p.debut, fin: s.fin + p.debut })));
  }
}
