// Dialogue avec le fil d'analyse Grammalecte (static/worker-grammalecte.js).

export type Famille = "orthographe" | "grammaire" | "conjugaison" | "typographie" | "style";

/** Une faute, au format commun de Virgule (positions dans le texte complet). */
export interface Erreur {
  debut: number;
  fin: number;
  famille: Famille;
  regle: string;
  message: string;
  suggestions: string[];
  lien: string;
  source: string;
}

interface ErreurBrute extends Omit<Erreur, "famille"> {
  type: string;
}

/** Classe le type de règle Grammalecte dans une famille de faute. */
const FAMILLE_PAR_TYPE: Record<string, Famille> = {
  ortho: "orthographe",
  conj: "conjugaison",
  infi: "conjugaison",
  ppas: "conjugaison",
  imp: "conjugaison",
  inte: "conjugaison",
  vmode: "conjugaison",
  gn: "grammaire",
  conf: "grammaire",
  loc: "grammaire",
  bs: "style",
  pleo: "style",
  redon1: "style",
  redon2: "style",
  neg: "style",
  eleu: "style",
};

function famille(type: string): Famille {
  return FAMILLE_PAR_TYPE[type] ?? "typographie";
}

type Attente = { resoudre: (v: any) => void; rejeter: (e: Error) => void };

export class Moteur {
  private fil: Worker;
  private attentes = new Map<number, Attente>();
  private prochainId = 1;
  /** Résultat brut par paragraphe : seul un paragraphe modifié est réanalysé. */
  private cache = new Map<string, ErreurBrute[]>();
  version = "";
  dureeChargement = 0;

  constructor() {
    this.fil = new Worker("/worker-grammalecte.js");
    this.fil.onmessage = (e) => {
      const { id, resultat, erreur } = e.data;
      const attente = this.attentes.get(id);
      if (!attente) return;
      this.attentes.delete(id);
      erreur ? attente.rejeter(new Error(erreur)) : attente.resoudre(resultat);
    };
  }

  private demander<T>(commande: string, donnees?: unknown): Promise<T> {
    const id = this.prochainId++;
    return new Promise<T>((resoudre, rejeter) => {
      this.attentes.set(id, { resoudre, rejeter });
      this.fil.postMessage({ id, commande, donnees });
    });
  }

  async initialiser(): Promise<void> {
    const debut = performance.now();
    const { version } = await this.demander<{ version: string }>("init");
    this.version = version;
    this.dureeChargement = performance.now() - debut;
  }

  /** Analyse le texte complet ; rend les erreurs et le temps d'analyse effectif. */
  async analyser(texte: string): Promise<{ erreurs: Erreur[]; duree: number; nouveaux: number }> {
    const paragraphes = texte.split("\n");
    const manquants = [...new Set(paragraphes.filter((p) => p.trim() && !this.cache.has(p)))];
    let duree = 0;
    if (manquants.length) {
      const r = await this.demander<{ paragraphes: ErreurBrute[][]; duree: number }>("analyser", {
        paragraphes: manquants,
      });
      manquants.forEach((p, i) => this.cache.set(p, r.paragraphes[i]));
      duree = r.duree;
      if (this.cache.size > 2000) this.cache.clear();
    }
    const erreurs: Erreur[] = [];
    let decalage = 0;
    for (const p of paragraphes) {
      for (const e of this.cache.get(p) ?? []) {
        const { type, ...reste } = e;
        erreurs.push({ ...reste, famille: famille(type), debut: e.debut + decalage, fin: e.fin + decalage });
      }
      decalage += p.length + 1;
    }
    return { erreurs, duree, nouveaux: manquants.length };
  }

  synonymes(mot: string): Promise<[string, string[]][]> {
    return this.demander("synonymes", { mot });
  }
}

/**
 * Erreurs applicables d'office : une seule suggestion, sans chevauchement ni voisine
 * immédiate (Grammalecte signale souvent les deux mots d'un désaccord, et appliquer
 * les deux suggestions déplacerait la faute : « ils allait » → « il allaient »).
 */
export function evidentes(erreurs: Erreur[]): Erreur[] {
  const candidates = erreurs.filter((e) => e.suggestions.length === 1);
  const retenues: Erreur[] = [];
  for (const e of candidates) {
    const voisine = erreurs.some(
      (autre) => autre !== e && autre.debut <= e.fin + 1 && autre.fin + 1 >= e.debut,
    );
    if (!voisine) retenues.push(e);
  }
  return retenues;
}

/** Applique des corrections, de la fin vers le début pour garder les positions valables. */
export function appliquer(texte: string, corrections: { debut: number; fin: number; par: string }[]): string {
  let resultat = texte;
  for (const c of [...corrections].sort((a, b) => b.debut - a.debut)) {
    resultat = resultat.slice(0, c.debut) + c.par + resultat.slice(c.fin);
  }
  return resultat;
}
