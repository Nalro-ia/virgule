// Comparaison mot à mot de deux textes : surlignage des passages modifiés et liste des
// modifications (pour annuler une à une les changements de l'IA).

export interface Plage {
  debut: number;
  fin: number;
}

/** Un changement : le passage `avant` (dans l'ancien texte) devient `apres` (dans le nouveau). */
export interface Modification {
  debutAvant: number;
  finAvant: number;
  debutApres: number;
  finApres: number;
  avant: string;
  apres: string;
}

interface Jeton {
  texte: string;
  debut: number;
}

/** Au-delà, la comparaison détaillée serait trop lente : le passage changé est traité en bloc. */
const MAX_CELLULES = 4_000_000;

function jetons(texte: string): Jeton[] {
  const resultat: Jeton[] = [];
  for (const m of texte.matchAll(/\s+|[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}]/gu)) {
    resultat.push({ texte: m[0], debut: m.index });
  }
  return resultat;
}

const blanc = (j: Jeton) => !j.texte.trim();

/** Alignement des jetons : pour chaque jeton, gardé (`=`), retiré (`-`) ou ajouté (`+`). */
function aligner(a: Jeton[], b: Jeton[]): { op: "=" | "-" | "+"; jeton: Jeton }[] {
  let debut = 0;
  while (debut < a.length && debut < b.length && a[debut].texte === b[debut].texte) debut++;
  let finA = a.length;
  let finB = b.length;
  while (finA > debut && finB > debut && a[finA - 1].texte === b[finB - 1].texte) {
    finA--;
    finB--;
  }
  const ops: { op: "=" | "-" | "+"; jeton: Jeton }[] = [];
  for (let i = 0; i < debut; i++) ops.push({ op: "=", jeton: b[i] });

  const milieuA = a.slice(debut, finA);
  const milieuB = b.slice(debut, finB);
  const n = milieuA.length;
  const m = milieuB.length;
  if (n * m > MAX_CELLULES) {
    milieuA.forEach((jeton) => ops.push({ op: "-", jeton }));
    milieuB.forEach((jeton) => ops.push({ op: "+", jeton }));
  } else {
    // Plus longue sous-suite commune, calculée de la fin vers le début.
    const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i][j] =
          milieuA[i].texte === milieuB[j].texte ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && milieuA[i].texte === milieuB[j].texte) {
        ops.push({ op: "=", jeton: milieuB[j] });
        i++;
        j++;
      } else if (i < n && (j >= m || lcs[i + 1][j] >= lcs[i][j + 1])) {
        ops.push({ op: "-", jeton: milieuA[i++] });
      } else {
        ops.push({ op: "+", jeton: milieuB[j++] });
      }
    }
  }
  for (let k = finB; k < b.length; k++) ops.push({ op: "=", jeton: b[k] });
  return ops;
}

/**
 * Liste des modifications pour passer de `avant` à `apres`. Deux changements séparés
 * seulement par des espaces n'en font qu'un (« dossier sont » → « dossiers sont »
 * reste un seul changement si les deux mots changent).
 */
export function modifications(avant: string, apres: string): Modification[] {
  if (avant === apres) return [];
  const ops = aligner(jetons(avant), jetons(apres));
  const resultat: Modification[] = [];
  // Positions courantes dans chacun des deux textes.
  let posA = 0;
  let posB = 0;
  let courante: Modification | null = null;
  let blancsEnAttente: { a: number; b: number } | null = null;

  const fermer = () => {
    if (!courante) return;
    courante.avant = avant.slice(courante.debutAvant, courante.finAvant);
    courante.apres = apres.slice(courante.debutApres, courante.finApres);
    resultat.push(courante);
    courante = null;
  };

  for (const { op, jeton } of ops) {
    const longueur = jeton.texte.length;
    if (op === "=") {
      if (courante && blanc(jeton) && !blancsEnAttente) {
        blancsEnAttente = { a: posA + longueur, b: posB + longueur };
      } else {
        blancsEnAttente = null;
        fermer();
      }
      posA += longueur;
      posB += longueur;
      continue;
    }
    if (!courante) {
      courante = { debutAvant: posA, finAvant: posA, debutApres: posB, finApres: posB, avant: "", apres: "" };
    }
    if (blancsEnAttente) blancsEnAttente = null; // les espaces entre deux changements sont absorbés
    if (op === "-") {
      posA += longueur;
      courante.finAvant = posA;
      courante.finApres = Math.max(courante.finApres, posB);
    } else {
      posB += longueur;
      courante.finApres = posB;
      courante.finAvant = Math.max(courante.finAvant, posA);
    }
  }
  fermer();
  return resultat;
}

/** Plages du texte actuel qui n'existaient pas dans l'origine (mots ajoutés ou changés). */
export function plagesModifiees(origine: string, actuel: string): Plage[] {
  if (!origine) return [];
  const plages: Plage[] = [];
  for (const m of modifications(origine, actuel)) {
    // On ne surligne que les caractères visibles du passage nouveau.
    const texte = actuel.slice(m.debutApres, m.finApres);
    const gauche = texte.length - texte.trimStart().length;
    const droite = texte.length - texte.trimEnd().length;
    if (texte.trim()) plages.push({ debut: m.debutApres + gauche, fin: m.finApres - droite });
  }
  return plages;
}

/** Applique une partie des modifications à `avant` : celles dont l'index est dans `retenues`. */
export function appliquerModifications(avant: string, liste: Modification[], retenues: ReadonlySet<number>): string {
  let resultat = "";
  let pos = 0;
  liste.forEach((m, i) => {
    resultat += avant.slice(pos, m.debutAvant) + (retenues.has(i) ? m.apres : m.avant);
    pos = m.finAvant;
  });
  return resultat + avant.slice(pos);
}

