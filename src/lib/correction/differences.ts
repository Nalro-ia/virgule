// Repère, mot par mot, ce qui a changé entre le texte d'origine et le texte actuel,
// pour surligner en vert les passages modifiés.

export interface Plage {
  debut: number;
  fin: number;
}

interface Jeton {
  texte: string;
  debut: number;
}

/** Au-delà, la comparaison détaillée serait trop lente : le passage changé est surligné en bloc. */
const MAX_CELLULES = 4_000_000;

function jetons(texte: string): Jeton[] {
  const resultat: Jeton[] = [];
  for (const m of texte.matchAll(/\s+|[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}]/gu)) {
    resultat.push({ texte: m[0], debut: m.index });
  }
  return resultat;
}

/** Réunit les plages qui se touchent ou ne sont séparées que par des espaces. */
function regrouper(plages: Plage[], texte: string): Plage[] {
  const resultat: Plage[] = [];
  for (const p of plages) {
    const derniere = resultat.at(-1);
    if (derniere && !texte.slice(derniere.fin, p.debut).trim()) derniere.fin = p.fin;
    else resultat.push({ ...p });
  }
  return resultat;
}

/** Plages du texte actuel qui n'existaient pas dans l'origine (mots ajoutés ou changés). */
export function plagesModifiees(origine: string, actuel: string): Plage[] {
  if (origine === actuel || !origine) return [];
  const a = jetons(origine);
  const b = jetons(actuel);

  // Le début et la fin communs sont écartés avant la comparaison détaillée.
  let debut = 0;
  while (debut < a.length && debut < b.length && a[debut].texte === b[debut].texte) debut++;
  let finA = a.length;
  let finB = b.length;
  while (finA > debut && finB > debut && a[finA - 1].texte === b[finB - 1].texte) {
    finA--;
    finB--;
  }
  const milieuA = a.slice(debut, finA);
  const milieuB = b.slice(debut, finB);
  if (!milieuB.length) return [];

  const changes: Plage[] = [];
  const ajouter = (j: Jeton) => {
    if (j.texte.trim()) changes.push({ debut: j.debut, fin: j.debut + j.texte.length });
  };

  if (milieuA.length * milieuB.length > MAX_CELLULES) {
    milieuB.forEach(ajouter);
    return regrouper(changes, actuel);
  }

  // Plus longue sous-suite commune, calculée de la fin vers le début.
  const n = milieuA.length;
  const m = milieuB.length;
  const lcs: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = milieuA[i].texte === milieuB[j].texte ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && milieuA[i].texte === milieuB[j].texte) {
      i++;
      j++;
    } else if (i < n && lcs[i + 1][j] >= lcs[i][j + 1]) {
      i++;
    } else {
      ajouter(milieuB[j]);
      j++;
    }
  }
  return regrouper(changes, actuel);
}
