// Mots pris pour un autre, repérés par le modèle de langue local (commande Rust `modele_surprises`,
// voir src-tauri/src/modele.rs) : « considérée comme nue ébauche » → « une ».
//
// Le modèle lit la phrase une seule fois, telle quelle, et dit quels mots l'étonnent. Pour ceux-là
// seulement (un ou deux sur cent), on cache le mot et on compare avec les mots qui n'en diffèrent
// que d'une lettre. Virgule propose le meilleur s'il convient bien mieux que le mot écrit.
//
// Garde-fous : phrase où trop de mots étonnent (langue étrangère, liste), mot entre guillemets ou
// dans un mot composé, majuscule au milieu d'une phrase (nom propre), lettre isolée, et un seuil
// plus haut quand seul le « s » du pluriel change ou pour ces/ses.
//
// Seuils mesurés le 24 décembre 2026 (docs/DEVELOPPEMENT.md).

import { phrases } from "./accords-modele.ts";
import type { Signalement } from "./signalement.ts";

/** Mot qui étonne le modèle, avec les mots proches et leur avance (logarithme naturel). */
export interface Surprise {
  debut: number;
  mot: string;
  formes: [string, number][];
}

/** Interroge le modèle : les mots étonnants de chaque phrase. */
export type Lecteur = (phrases: string[]) => Promise<Surprise[][]>;

const SEUIL = 5;
const SEUIL_PRUDENT = 6;
/** Au-delà d'un mot étonnant sur huit, la phrase n'est sans doute pas du français courant. */
const PART_MAX = 1 / 8;
/** Lettres qui restent quand on oublie une touche : « l est présenté », « le corps e l'explorateur ». */
const LETTRE_SEULE = /^[eln]$/i;
const LOT = 4;

const sansS = (m: string) => m.replace(/[sx]$/, "");

/** Mot à proposer, ou null. */
export function motPropose(phrase: string, s: Surprise): string | null {
  const meilleure = s.formes.reduce<[string, number] | null>((b, f) => (!b || f[1] > b[1] ? f : b), null);
  if (!meilleure) return null;
  const [forme, ecart] = meilleure;
  const mot = s.mot.toLowerCase();
  const avant = phrase.slice(0, s.debut);
  const apres = phrase.slice(s.debut + s.mot.length);
  if (mot.length === 1 && !LETTRE_SEULE.test(mot)) return null;
  if (forme.length === 1 && !/^[aày]$/.test(forme)) return null;
  if (s.mot !== mot && (s.mot.slice(1) !== mot.slice(1) || avant.trim() !== "")) return null;
  if (/[«“"([-]\s*$/.test(avant) || /^(?:\s*[»”"\])]|['’-])/.test(apres)) return null;
  const prudent = sansS(mot) === sansS(forme) || /^[cs]es$/.test(mot);
  if (ecart < (prudent ? SEUIL_PRUDENT : SEUIL)) return null;
  return s.mot === mot ? forme : forme[0].toUpperCase() + forme.slice(1);
}

/** Signalements d'une phrase, à partir de sa position. */
export function signalerMots(phrase: string, surprises: Surprise[], debut = 0): Signalement[] {
  const mots = phrase.split(/\s+/).filter(Boolean).length;
  if (surprises.length > Math.max(2, mots * PART_MAX)) return [];
  return surprises.flatMap((s): Signalement[] => {
    const forme = motPropose(phrase, s);
    if (!forme) return [];
    return [
      {
        debut: debut + s.debut,
        fin: debut + s.debut + s.mot.length,
        famille: "orthographe",
        regle: "modele_mots",
        message: `Mot à vérifier : dans cette phrase, « ${forme} » convient bien mieux que « ${s.mot} ».`,
        suggestions: [forme],
        lien: "",
        sources: ["modele"],
        // Jamais « haute » : la correction n'est pas appliquée d'office.
        confiance: "moyenne",
      },
    ];
  });
}

/** Analyse phrase par phrase ; seules les phrases modifiées sont relues. */
export class SourceMots {
  private connus = new Map<string, Surprise[]>();
  private lire: Lecteur;

  constructor(lire: Lecteur) {
    this.lire = lire;
  }

  async analyser(texte: string, perime?: () => boolean): Promise<Signalement[]> {
    const liste = phrases(texte);
    if (this.connus.size > 5_000) this.connus.clear();
    const nouvelles = [...new Set(liste.map((p) => p.texte))].filter((p) => !this.connus.has(p));
    for (let i = 0; i < nouvelles.length && !perime?.(); i += LOT) {
      const lot = nouvelles.slice(i, i + LOT);
      const lues = await this.lire(lot);
      lot.forEach((p, k) => this.connus.set(p, lues[k] ?? []));
    }
    return liste.flatMap((p) => signalerMots(p.texte, this.connus.get(p.texte) ?? [], p.debut));
  }
}
