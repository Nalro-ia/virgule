"""Fréquence des mots courants, pour trier les suggestions d'orthographe.

Usage : python -I outils/frequences.py <lexique.tsv> <src/lib/correction/frequences.json>

Source : Lexique 4 (CC BY-SA 4.0), New, Pallier et al., https://www.lexique.org
Le fichier produit reste sous cette licence. On garde les formes vues au moins une fois par
million de mots, rangées par niveau : niveau = arrondi(2 × log10(fréquence)).
"""

import csv
import json
import math
import re
import sys

source, sortie = sys.argv[1:3]
freq: dict[str, float] = {}
with open(source, encoding="utf-8", newline="") as f:
    for ligne in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
        mot = ligne["1_Mot"].strip()
        try:
            valeur = float(ligne["11_FreqOrtho"].replace(",", "."))
        except ValueError:
            continue
        if valeur >= 1 and re.fullmatch(r"[^\W\d_]+(?:[-'][^\W\d_]+)*", mot):
            freq[mot] = max(valeur, freq.get(mot, 0))

niveaux: dict[int, list[str]] = {}
for mot, valeur in freq.items():
    niveaux.setdefault(round(2 * math.log10(valeur)), []).append(mot)
donnees = {
    "source": "Lexique 4, B. New, C. Pallier et al. — https://www.lexique.org",
    "licence": "CC BY-SA 4.0",
    "niveaux": {str(n): " ".join(sorted(niveaux[n])) for n in sorted(niveaux, reverse=True)},
}
with open(sortie, "w", encoding="utf-8", newline="\n") as f:
    json.dump(donnees, f, ensure_ascii=False, indent=1)
    f.write("\n")
print(len(freq), "mots,", {n: len(m) for n, m in sorted(niveaux.items())})
