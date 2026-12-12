// Paliers matériels et choix d'un modèle adapté (cahier des charges, 5.2 et 5.3).
//
// La détection elle-même est faite par le Rust (src-tauri/src/materiel.rs) ; ici, la
// logique pure, testée sans machine particulière.

export interface CarteGraphique {
  nom: string;
  fabricant: string;
  /** Mémoire graphique dédiée, en octets. */
  memoire: number;
}

export interface Materiel {
  cartes: CarteGraphique[];
  /** Mémoire vive totale, en octets. */
  memoire_vive: number;
  ollama_installe: boolean;
}

export interface ModeleCatalogue {
  nom: string;
  libelle: string;
  parametres: number;
  /** Taille du téléchargement, en Go. */
  taille: number;
  /** Mémoire nécessaire pour tourner entièrement sur la carte graphique, en Go. */
  memoire: number;
  qualite: { corrigees: number; abimees: number } | null;
  licence: string;
  description: string;
}

export interface Catalogue {
  version: string;
  modeles: ModeleCatalogue[];
}

export type Palier = 0 | 1 | 2 | 3 | 4;

export const PALIERS: Record<Palier, { titre: string; description: string }> = {
  0: { titre: "Palier 0", description: "Pas d'IA locale : la correction locale seule, et l'IA en ligne si tu le souhaites." },
  1: { titre: "Palier 1", description: "Petits modèles (3 à 7 milliards de paramètres)." },
  2: { titre: "Palier 2", description: "Modèles moyens (7 à 14 milliards de paramètres)." },
  3: { titre: "Palier 3", description: "Gros modèles (20 à 32 milliards de paramètres)." },
  4: { titre: "Palier 4", description: "Très gros modèles, qualité maximale." },
};

const GO = 1024 ** 3;

/** Une carte graphique intégrée annonce souvent un peu de mémoire « dédiée » : sans intérêt pour l'IA. */
const MEMOIRE_GRAPHIQUE_MINIMALE = 2;

/** Mémoire graphique utile, en Go (la meilleure carte ; 0 si aucune carte dédiée). */
export function memoireGraphique(m: Materiel): number {
  const meilleure = Math.max(0, ...m.cartes.map((c) => c.memoire / GO));
  return meilleure >= MEMOIRE_GRAPHIQUE_MINIMALE ? Math.round(meilleure * 10) / 10 : 0;
}

export function memoireVive(m: Materiel): number {
  return Math.round((m.memoire_vive / GO) * 10) / 10;
}

/**
 * Palier de la machine. Sans carte dédiée mais avec au moins 16 Go de RAM, un petit
 * modèle peut tourner sur le processeur (lentement) : palier 1.
 */
export function palier(m: Materiel): Palier {
  const vram = memoireGraphique(m);
  if (vram >= 30) return 4;
  if (vram >= 15) return 3;
  if (vram >= 7.5) return 2;
  if (vram >= 3.5) return 1;
  return memoireVive(m) >= 15 ? 1 : 0;
}

export type Vitesse = "rapide" | "moyenne" | "lente";

/**
 * Vitesse estimée d'un modèle sur cette machine : rapide s'il tient sur la carte,
 * moyenne s'il déborde un peu sur la RAM, lente s'il tourne surtout sur le processeur.
 * `null` : il ne tient pas du tout.
 */
export function vitesse(modele: ModeleCatalogue, m: Materiel): Vitesse | null {
  const vram = memoireGraphique(m);
  const ram = memoireVive(m);
  if (vram >= modele.memoire) return "rapide";
  // Le reste doit tenir dans la RAM en laissant de la place au système (environ 4 Go).
  if (modele.memoire - vram > ram - 4) return null;
  return vram >= modele.memoire * 0.6 ? "moyenne" : "lente";
}

export const LIBELLES_VITESSE: Record<Vitesse, string> = {
  rapide: "rapide",
  moyenne: "un peu lent",
  lente: "lent",
};

/**
 * Modèle conseillé pour la machine : le premier du catalogue (rangé du plus conseillé
 * au moins conseillé) qui tient sur la carte ; à défaut, le plus petit qui tourne.
 */
export function modeleConseille(catalogue: Catalogue, m: Materiel): ModeleCatalogue | null {
  if (palier(m) === 0) return null;
  const rapide = catalogue.modeles.find((x) => vitesse(x, m) === "rapide");
  if (rapide) return rapide;
  const possibles = catalogue.modeles.filter((x) => vitesse(x, m) !== null);
  return possibles.sort((a, b) => a.memoire - b.memoire)[0] ?? null;
}

/** « qwen2.5 », « qwen2.5:latest » et « qwen2.5:7b » désignent le même modèle dans Ollama. */
export function memeModele(a: string, b: string): boolean {
  const court = (m: string) => m.replace(/:(latest|7b)$/, "");
  return court(a) === court(b);
}

export function formaterOctets(octets: number): string {
  if (octets >= GO) return `${(octets / GO).toFixed(1).replace(".", ",")} Go`;
  return `${Math.round(octets / 1024 ** 2)} Mo`;
}
