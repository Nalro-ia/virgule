// Modèles conseillés, du meilleur au plus léger, d'après l'évaluation maison
// (outils/evaluer-ia.mjs, résultats dans docs/MODELES-IA.md).

export const MODELES_CONSEILLES = ["qwen2.5:7b", "gemma3:4b", "qwen3.5:4b"];

/** « qwen2.5 », « qwen2.5:latest » et « qwen2.5:7b » désignent le même modèle dans Ollama. */
const nomCourt = (m: string) => m.replace(/:(latest|7b|4b|8b|9b)$/, "");

export function estConseille(modele: string): boolean {
  return MODELES_CONSEILLES.some((c) => nomCourt(c) === nomCourt(modele));
}

/** Le meilleur modèle conseillé parmi ceux installés, ou `undefined`. */
export function meilleurInstalle(installes: string[]): string | undefined {
  for (const c of MODELES_CONSEILLES) {
    // Le nom exact d'abord : « qwen3.5:4b » plutôt que « qwen3.5:9b », bien plus lent.
    const trouve = installes.find((m) => m === c) ?? installes.find((m) => nomCourt(m) === nomCourt(c));
    if (trouve) return trouve;
  }
  return undefined;
}
