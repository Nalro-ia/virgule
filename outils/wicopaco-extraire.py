"""Extrait de WiCoPaCo les vraies corrections : un seul mot change, et peu.

Usage : python -I outils/wicopaco-extraire.py train.csv corrections.json
(train.csv : https://huggingface.co/datasets/datasets-CNRS/wicopaco_phrases, gardé hors du dépôt)
Sortie : [{"avant": phrase fautive, "apres": phrase corrigée, "debut", "fin",
           "faute", "correction"}] ; debut/fin : position de la faute dans « avant ».
"""
import csv, json, random, re, sys, unicodedata

csv.field_size_limit(10**8)

def normaliser(s):
    s = unicodedata.normalize("NFC", s).strip()
    # Artefacts du découpage : « l' épithète », « XX e siècle ».
    s = re.sub(r"\b(qu|Qu|jusqu|lorsqu|puisqu|[lLdDjJmMnNsStTcC])' (?=\w)", r"\1'", s)
    s = re.sub(r"\s+", " ", s)
    return s

def distance(a, b):
    p = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        c = [i]
        for j, cb in enumerate(b, 1):
            c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (ca != cb)))
        p = c
    return p[-1]

MOT = re.compile(r"^[\w'’-]+$")

def sans_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")

sortie, vus = [], set()
with open(sys.argv[1], encoding="utf8") as f:
    r = csv.reader(f)
    next(r)
    for ligne in r:
        if len(ligne) != 2:
            continue
        avant, apres = normaliser(ligne[0]), normaliser(ligne[1])
        if avant == apres or not (30 <= len(avant) <= 300):
            continue
        ta, tb = avant.split(" "), apres.split(" ")
        if len(ta) != len(tb):
            continue
        diff = [i for i, (x, y) in enumerate(zip(ta, tb)) if x != y]
        if len(diff) != 1:
            continue
        i = diff[0]
        # Ponctuation collée : on la retire des deux côtés si elle est identique.
        a, b = ta[i], tb[i]
        m = re.match(r"^([«(\"“]*)(.*?)([.,;:!?»)\"”]*)$", a)
        n = re.match(r"^([«(\"“]*)(.*?)([.,;:!?»)\"”]*)$", b)
        if m.group(1) != n.group(1) or m.group(3) != n.group(3):
            continue
        fa, fb = m.group(2), n.group(2)
        if not fa or not fb or not MOT.match(fa) or not MOT.match(fb) or any(ch.isdigit() for ch in fa + fb):
            continue
        if fa.lower() == fb.lower():  # majuscule seule : écarté
            continue
        if fa[0].isupper() and i > 0:  # nom propre probable
            continue
        d = distance(fa.lower(), fb.lower())
        if d > 2 and sans_accents(fa.lower()) != sans_accents(fb.lower()):
            continue
        cle = (avant, fa, fb)
        if cle in vus:
            continue
        vus.add(cle)
        debut = len(" ".join(ta[:i])) + (1 if i else 0) + len(m.group(1))
        assert avant[debut:debut + len(fa)] == fa
        sortie.append({"avant": avant, "apres": apres, "debut": debut, "fin": debut + len(fa), "faute": fa, "correction": fb})

random.seed(2026)
random.shuffle(sortie)
json.dump(sortie, open(sys.argv[2], "w", encoding="utf8"), ensure_ascii=False)
print(len(sortie), "corrections")
