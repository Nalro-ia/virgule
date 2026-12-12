// Consignes données aux modèles d'IA.
//
// Les consignes sont écrites pour des modèles locaux modestes (4 à 9 milliards de
// paramètres) : courtes, en français, avec des interdits explicites, car ces modèles
// ont tendance à reformuler ou à commenter au lieu de seulement corriger.

export type Action = "relecture" | Ton;
export type Ton = "professionnel" | "court" | "simple" | "diplomate" | "chaleureux" | "formel";

export const TONS: { cle: Ton; libelle: string; description: string }[] = [
  { cle: "professionnel", libelle: "Professionnel", description: "professionnelle, claire et soignée" },
  { cle: "court", libelle: "Plus court", description: "nettement plus courte, en allant à l'essentiel" },
  { cle: "simple", libelle: "Plus simple", description: "plus simple, avec des phrases courtes et des mots courants" },
  { cle: "diplomate", libelle: "Plus diplomate", description: "plus diplomate et plus nuancée, sans reproche direct" },
  { cle: "chaleureux", libelle: "Plus chaleureux", description: "plus chaleureuse et plus amicale" },
  { cle: "formel", libelle: "Plus formel", description: "plus formelle, avec le vouvoiement" },
];

export const CONSIGNE_RELECTURE = `Tu es un correcteur professionnel de la langue française.
Corrige uniquement les fautes du texte fourni : orthographe, grammaire, conjugaison, accords, homophones (a/à, ou/où, ce/se, ces/ses…), ponctuation et espaces.

Règles strictes :
- Ne reformule pas. Ne change ni le style, ni le ton, ni l'ordre des mots, ni un mot correct.
- Conserve exactement les retours à la ligne, les noms propres, les nombres, les dates, les heures, les liens et les adresses e-mail.
- Si le texte est déjà correct, renvoie-le à l'identique.
- Réponds uniquement avec le texte corrigé : pas de guillemets, pas de titre, pas d'explication, pas de commentaire.`;

export function consigneReformulation(ton: Ton): string {
  const description = TONS.find((t) => t.cle === ton)?.description ?? ton;
  return `Tu es un rédacteur professionnel de langue française.
Réécris le texte fourni de façon ${description}.

Règles strictes :
- Garde le sens et toutes les informations : noms, nombres, dates, heures, liens et adresses e-mail, à l'identique.
- Écris dans un français sans faute.
- Garde la même langue et la même personne (tutoiement ou vouvoiement), sauf si la consigne demande le vouvoiement.
- Réponds uniquement avec le texte réécrit : pas de guillemets, pas de titre, pas d'explication, pas de commentaire.`;
}

export function consigne(action: Action): string {
  return action === "relecture" ? CONSIGNE_RELECTURE : consigneReformulation(action);
}

/** Relecture : réponse la plus prévisible possible. Reformulation : un peu de variété. */
export function temperature(action: Action): number {
  return action === "relecture" ? 0 : 0.5;
}

export function libelleAction(action: Action): string {
  if (action === "relecture") return "Relecture";
  return `Reformulation (${TONS.find((t) => t.cle === action)?.libelle.toLowerCase()})`;
}

/**
 * Longueur maximale de la réponse, en jetons (un jeton ≈ 3 caractères en français) :
 * de quoi rendre le texte entier, avec de la marge, mais pas de quoi partir en boucle.
 */
export function limiteJetons(texte: string): number {
  return Math.ceil(texte.length / 2) + 100;
}

/** Consigne de « Pourquoi ? » : l'IA explique une faute dans le contexte de la phrase. */
export const CONSIGNE_EXPLICATION = `Tu es un professeur de français bienveillant.
On te donne une phrase, le passage signalé comme fautif et les corrections proposées.
Explique en trois phrases au plus, simplement et sans jargon, pourquoi il faut corriger,
en t'appuyant sur cette phrase précise, et dis quelle correction convient. Nomme les temps
avec exactitude (passé simple, imparfait, passé composé…). Si aucune proposition ne
convient, donne la bonne forme. Réponds en français, sans titre ni liste.`;

/** Message envoyé avec CONSIGNE_EXPLICATION. */
export function demandeExplication(phrase: string, extrait: string, corrections: string[], message: string): string {
  const liste = corrections.slice(0, 3).map((c) => `« ${c} »`);
  return [
    `Phrase : ${phrase}`,
    `Passage signalé : « ${extrait} »`,
    liste.length ? `Corrections proposées : ${liste.join(", ")}` : "Aucune correction proposée.",
    `Message du correcteur : ${message}`,
  ].join("\n");
}

/** Phrase qui contient la plage [debut, fin[ dans le texte (bornée aux ponctuations fortes et sauts de ligne). */
export function phraseAutour(texte: string, debut: number, fin: number): string {
  let a = debut;
  while (a > 0 && !/[.!?…\n]/.test(texte[a - 1])) a--;
  let b = fin;
  while (b < texte.length && !/[.!?…\n]/.test(texte[b])) b++;
  if (b < texte.length && texte[b] !== "\n") b++;
  return texte.slice(a, b).trim();
}
