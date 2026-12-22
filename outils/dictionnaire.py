"""Fabrique le dictionnaire hors ligne de Virgule (dictionnaire.zip).

Usage : python -I outils/dictionnaire.py <wiktionnaire.jsonl[.gz]> <lexique.tsv> <sortie.zip>

- Wiktionnaire français (CC BY-SA 4.0), extrait par wiktextract et publié par kaikki.org :
  https://kaikki.org/frwiktionary/Fran%C3%A7ais/kaikki.org-dictionary-Fran%C3%A7ais.jsonl.gz
- Lexique 4 (CC BY-SA 4.0), New, Pallier et al. : fréquence des mots dans des sous-titres,
  https://www.lexique.org/databases/Lexique/Lexique415.zip (fichier Lexique4.15.txt)

Le résultat est une archive ZIP que src-tauri/src/dictionnaire.rs lit bloc par bloc :
- `index.json` : { version, blocs: [première clé de chaque bloc] } ;
- `0000.json`, `0001.json`… : { clé: [articles] }, triés par clé.
La clé est le mot en minuscules et sans accent (voir `cle`, recopiée à l'identique dans
src/lib/dictionnaire/dictionnaire.ts) : « ecole » trouve « école ».

Les noms propres et les formes fléchies sont écartés (sauf les petits mots comme « cette »
ou « nos », qui n'ont pas d'autre article) : l'interface passe par le lemme que
donne Grammalecte (« mangeait » → « manger »).
"""

import collections
import csv
import gzip
import json
import multiprocessing
import re
import sys
import unicodedata
import zipfile

TAILLE_BLOC = 96 * 1024
EXEMPLE_MAX = 170
ETYMOLOGIE_MAX = 320
# Une citation plus récente peut être protégée : on ne garde que les auteurs anciens et
# les exemples sans auteur, écrits par les contributeurs du Wiktionnaire.
ANNEE_CITATION_MAX = 1920

MARQUES = {
    "figuratively": "Figuré", "familiar": "Familier", "very-familiar": "Très familier", "dated": "Vieilli",
    "obsolete": "Désuet", "archaic": "Archaïque", "broadly": "Par extension", "rare": "Rare", "slang": "Argot",
    "especially": "En particulier", "specifically": "En particulier", "Anglicism": "Anglicisme",
    "pejorative": "Péjoratif", "colloquial": "Populaire", "informal": "Familier", "pronominal": "Pronominal",
    "physical": "Physique", "analogy": "Par analogie", "metonymically": "Par métonymie", "neologism": "Néologisme",
    "vulgar": "Vulgaire", "ellipsis": "Par ellipse", "intransitive": "Intransitif", "transitive": "Transitif",
    "uncountable": "Indénombrable", "countable": "Dénombrable", "ironic": "Ironique", "plural": "Au pluriel",
    "singular": "Au singulier", "literally": "Sens propre", "literary": "Littéraire", "formal": "Soutenu",
    "offensive": "Injurieux", "hyperbole": "Par hyperbole", "common": "Courant", "rhetoric": "Rhétorique",
    "euphemism": "Par euphémisme", "poetic": "Poétique", "collective": "Collectif", "collectively": "Collectif",
    "Ancient": "Antiquité", "Ancient-Greek": "Antiquité grecque", "Ancient-Roman": "Antiquité romaine",
    "childish": "Langage enfantin", "Judaism": "Judaïsme", "generically": "Générique", "Middle-Ages": "Moyen Âge",
    "idiomatic": "Locution", "European-Union": "Union européenne", "impersonal": "Impersonnel", "Biblical": "Biblique",
    "abbreviation": "Abréviation", "polite": "Politesse", "generally": "En général", "Hinduism": "Hindouisme",
    "reflexive": "Réfléchi", "reciprocal": "Réciproque", "proverb": "Proverbe", "litotes": "Par litote",
    "indirect": "Transitif indirect", "auxiliary": "Auxiliaire", "diminutive": "Diminutif",
}
DOMAINES = {
    "geography": "Géographie", "botany": "Botanique", "medicine": "Médecine", "chemistry": "Chimie", "zoology": "Zoologie",
    "music": "Musique", "anatomy": "Anatomie", "linguistic": "Linguistique", "ornithology": "Ornithologie",
    "history": "Histoire", "nautical": "Marine", "law": "Droit", "cuisine": "Cuisine", "cooking": "Cuisine",
    "computing": "Informatique", "military": "Militaire", "religion": "Religion", "politics": "Politique",
    "mineralogy": "Minéralogie", "agriculture": "Agriculture", "biology": "Biologie", "metrology": "Métrologie",
    "sports": "Sport", "biochemistry": "Biochimie", "mathematics": "Mathématiques", "technical": "Technique",
    "geology": "Géologie", "architecture": "Architecture", "entomology": "Entomologie", "electricity": "Électricité",
    "heraldry": "Héraldique", "philosophy": "Philosophie", "finance": "Finance", "art": "Art", "arts": "Art",
    "ichthyology": "Ichtyologie", "ecology": "Écologie", "clothing": "Habillement", "psychology": "Psychologie",
    "construction": "Construction", "astronomy": "Astronomie", "education": "Éducation", "sexuality": "Sexualité",
    "grammar": "Grammaire", "fishing": "Pêche", "mycology": "Mycologie", "commerce": "Commerce",
    "cartography": "Cartographie", "sociology": "Sociologie", "mechanical": "Mécanique", "hunting": "Chasse",
    "telecommunications": "Télécommunications", "textiles": "Textile", "geometry": "Géométrie",
    "automobile": "Automobile", "surgery": "Chirurgie", "programming": "Programmation", "transport": "Transport",
    "Christianity": "Christianisme", "meteorology": "Météorologie", "mammalogy": "Mammalogie",
    "pharmacology": "Pharmacologie", "metallurgy": "Métallurgie", "astronautics": "Astronautique",
    "forestry": "Sylviculture", "literature": "Littérature", "typography": "Typographie", "carpentry": "Menuiserie",
    "games": "Jeux", "railways": "Chemin de fer", "film": "Cinéma", "aeronautics": "Aéronautique",
    "cycling": "Cyclisme", "masonry": "Maçonnerie", "technology": "Technologie", "physiology": "Physiologie",
    "numismatics": "Numismatique", "psychiatry": "Psychiatrie", "theater": "Théâtre", "biogeography": "Biogéographie",
    "photography": "Photographie", "dance": "Danse", "oenology": "Œnologie", "Catholicism": "Catholicisme",
    "equestrianism": "Équitation", "beverages": "Boissons", "mythology": "Mythologie", "Internet": "Internet",
    "marketing": "Marketing", "police": "Police", "furniture": "Mobilier", "anthropology": "Anthropologie",
    "malacology": "Malacologie", "accounting": "Comptabilité", "sewing": "Couture", "Islam": "Islam",
    "nobility": "Noblesse", "neurology": "Neurologie", "science": "Sciences", "journalism": "Journalisme",
    "oncology": "Cancérologie", "ophthalmology": "Ophtalmologie", "poetry": "Poésie", "pedology": "Pédologie",
    "logic": "Logique", "archeology": "Archéologie", "paleontology": "Paléontologie", "soccer": "Football",
    "statistics": "Statistiques", "theology": "Théologie", "colorimetry": "Couleur", "petrography": "Pétrographie",
    "hairdressing": "Coiffure", "weaving": "Tissage", "hydrology": "Hydrologie", "feminism": "Féminisme",
    "jewelry": "Bijouterie", "management": "Gestion", "falconry": "Fauconnerie", "histology": "Histologie",
    "martial-arts": "Arts martiaux", "rugby": "Rugby", "circus": "Cirque", "ethnology": "Ethnologie",
    "editing": "Édition", "telephony": "Téléphonie", "herpetology": "Herpétologie", "aviation": "Aviation",
    "chess": "Échecs", "business": "Entreprise", "astrology": "Astrologie", "taxation": "Fiscalité",
    "horticulture": "Horticulture", "teratology": "Tératologie", "topology": "Topologie", "dentistry": "Dentisterie",
    "media": "Médias", "fencing": "Escrime", "climatology": "Climatologie", "psychoanalysis": "Psychanalyse",
    "virology": "Virologie", "insurance": "Assurance", "occultism": "Occultisme", "oceanography": "Océanographie",
    "anarchism": "Anarchisme", "tourism": "Tourisme", "television": "Télévision", "diplomacy": "Diplomatie",
    "plumbing": "Plomberie", "tennis": "Tennis", "alchemy": "Alchimie", "embryology": "Embryologie",
    "thermodynamics": "Thermodynamique", "bullfighting": "Tauromachie", "astrophysics": "Astrophysique",
    "school": "École", "algebra": "Algèbre", "mountaineering": "Alpinisme", "microbiology": "Microbiologie",
    "beekeeping": "Apiculture", "baseball": "Baseball", "bacteriology": "Bactériologie", "robotics": "Robotique",
    "glaciology": "Glaciologie", "dermatology": "Dermatologie", "motorcycling": "Moto", "conchology": "Conchyliologie",
    "obstetrics": "Obstétrique", "boxing": "Boxe", "Buddhism": "Bouddhisme", "pathology": "Pathologie", "golf": "Golf",
    "cryptography": "Cryptographie", "parasitology": "Parasitologie", "comics": "Bande dessinée",
    "swimming": "Natation", "fortification": "Fortification", "engraving": "Gravure",
    "crystallography": "Cristallographie", "arithmetic": "Arithmétique", "feudalism": "Féodalité",
    "billiards": "Billard", "artillery": "Artillerie", "physics": "Physique", "SMS": "SMS",
}
# Marques écrites en français dans le Wiktionnaire et utiles telles quelles.
MARQUES_BRUTES = {
    "Québec", "Canada", "France", "Suisse", "Belgique", "Didactique", "Extrêmement rare", "Très rare", "Régionalisme",
    "Par plaisanterie", "Économie", "Internet", "Viticulture", "Métier", "Industrie", "Génétique", "Armement", "Élevage",
    "Imprimerie", "Pharmacie", "Audiovisuel", "Administration", "Médecine vétérinaire", "Justice", "Absolument",
    "Travail", "Jardinage", "Navigation", "Jeux vidéo", "Peinture", "Nucléaire", "Cartes à jouer",
    "Réseaux informatiques", "Urbanisme", "Optique", "Pâtisserie", "Proverbial", "Louisiane", "Acadie", "La Réunion",
    "Côte d’Ivoire", "Algérie", "Lorraine", "Normandie", "Occitanie", "Provence", "Lyonnais",
}
CGRAM = {"noun": "NOM", "verb": "VER", "adj": "ADJ", "adv": "ADV", "prep": "PRE", "conj": "CON", "pron": "PRO", "det": "ART", "article": "ART", "intj": "ONO"}

MODELE_VIDE = re.compile(r"\{\{|définition (?:manquante|à compléter)|Ajouter un exemple|Vous pouvez .*Wiktionnaire", re.I)
DECHETS = re.compile(
    r"\(?\s*(?:référence nécessaire|information à préciser ou à vérifier|date à préciser|siècle à préciser)\s*(?:\(résoudre le problème\))?\s*\)?\s*:?\s*", re.I)


def cle(mot):
    """Minuscules, sans accent ni ligature, apostrophe droite."""
    m = unicodedata.normalize("NFD", mot.lower().replace("’", "'").replace("œ", "oe").replace("æ", "ae"))
    return re.sub(r"\s+", " ", "".join(c for c in m if not unicodedata.combining(c))).strip()


def propre(texte):
    return re.sub(r"\s+", " ", DECHETS.sub("", texte)).strip()


def couper(texte, taille):
    if len(texte) <= taille:
        return texte
    return texte[:taille].rsplit(" ", 1)[0].rstrip(" ,;:(") + "…"


def exemple(sens):
    for x in sens.get("examples", []):
        t = propre(x.get("text", ""))
        ref = x.get("ref", "")
        if not 12 <= len(t) <= EXEMPLE_MAX or MODELE_VIDE.search(t):
            continue
        if ref:
            annees = [int(a) for a in re.findall(r"\b(1[5-9]\d\d|20\d\d)\b", ref)]
            if not annees or max(annees) > ANNEE_CITATION_MAX:
                continue
            return [t, couper(re.split(r"\s*[;,(]\s*", ref)[0], 60)]
        return [t]
    return None


def mots_lies(entree, champ, limite):
    vus = []
    for x in entree.get(champ, []):
        w = x.get("word", "").strip()
        if w and len(w) < 50 and w != entree["word"] and w not in vus:
            vus.append(w)
    return vus[:limite]


def genre(tags):
    m, f = "masculine" in tags, "feminine" in tags
    return "masculin ou féminin" if m and f else "masculin" if m else "féminin" if f else ""


def convertir(ligne):
    e = json.loads(ligne)
    if e["pos"] in ("name", "typographic variant", "character"):
        return None
    forme = e["pos_title"].startswith("Forme")
    sens = []
    inconnus = []
    for s in e.get("senses", []):
        glose = propre(" ".join(s.get("glosses", [])))
        if len(glose) < 2 or MODELE_VIDE.search(glose) or "no-gloss" in s.get("tags", []):
            continue
        marques = []
        for t in s.get("tags", []):
            if t in MARQUES:
                marques.append(MARQUES[t])
        for t in s.get("topics", []):
            if t in DOMAINES:
                marques.append(DOMAINES[t])
            else:
                inconnus.append(t)
        marques += [t for t in s.get("raw_tags", []) if t in MARQUES_BRUTES]
        d = {"d": glose}
        if marques:
            d["t"] = list(dict.fromkeys(marques))[:4]
        x = exemple(s)
        if x:
            d["x"] = x
        sens.append(d)
    if not sens:
        return None
    a = {"m": e["word"], "n": re.sub(r"\s+\d+$", "", e["pos_title"]), "s": sens}
    g = genre(e.get("tags", [])) if e["pos"] == "noun" else ""
    if g:
        a["g"] = g
    if "invariable" in e.get("tags", []) and e["pos"] in ("noun", "adj"):
        a["i"] = 1
    ipas = [s["ipa"].strip("\\") for s in e.get("sounds", []) if s.get("ipa", "").startswith("\\") and len(s["ipa"]) > 2]
    etym = propre(" ".join(e.get("etymology_texts", [])[:1]))
    if len(etym) > 8 and not re.search(r"manquante ou incomplète|\{\{", etym, re.I):
        a["e"] = couper(etym, ETYMOLOGIE_MAX)
    for champ, court, n in (("synonyms", "y", 20), ("antonyms", "a", 12)):
        l = mots_lies(e, champ, n)
        if l:
            a[court] = l
    return cle(e["word"]), a, CGRAM.get(e["pos"]), inconnus, ipas, forme


def lignes_utiles(chemin, lemmes):
    ouvrir = gzip.open if chemin.endswith(".gz") else open
    with ouvrir(chemin, "rt", encoding="utf8") as f:
        for l in f:
            # Filtre rapide sur le texte brut : quatre lignes sur cinq sont des formes. On ne
            # garde que celles que Lexique compte comme des mots à part (« cette », « nouvel »).
            if '"pos": "name"' in l[:300]:
                continue
            if '"pos_title": "Forme' in l and ('"pos": "verb"' in l[:300] or l[10 : l.index('"', 10)] not in lemmes):
                continue
            yield l


def lire_frequences(chemin):
    """Fréquence du lemme (occurrences par million de mots), par nature et au total ; prononciation."""
    freq, phono = {}, {}
    with open(chemin, encoding="utf8", newline="") as f:
        for r in csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE):
            phono.setdefault(r["1_Mot"], r["3_Phono_IPA"])
            try:
                v = float(r["12_FreqLemme"])
            except ValueError:
                continue
            for k in ((r["4_Lemme"], r["5_Cgram"][:3]), r["4_Lemme"]):
                freq[k] = max(freq.get(k, 0), v)
    return freq, phono


def main():
    source, lexique, sortie = sys.argv[1:4]
    freq, phono = lire_frequences(lexique)
    articles = collections.defaultdict(list)
    formes = collections.defaultdict(list)
    inconnus = collections.Counter()
    with multiprocessing.Pool(4) as pool:
        for r in pool.imap(convertir, lignes_utiles(source, freq), chunksize=500):
            if not r:
                continue
            k, a, nature, inc, ipas, forme = r
            inconnus.update(inc)
            if ipas:
                # Le Wiktionnaire donne parfois une variante régionale en premier : on
                # préfère la prononciation que confirme Lexique.
                a["p"] = next((p for p in ipas if re.sub(r"[ .‿ː()]", "", p) == phono.get(a["m"])), ipas[0])
            f = freq.get((a["m"], nature)) if nature else None
            if f is None:
                f = freq.get(a["m"]) if nature not in ("NOM", "VER", "ADJ") else None
            if f is not None:
                a["f"] = round(f, 2)
            (formes if forme else articles)[k].append(a)
    for k, l in formes.items():
        if k not in articles:
            articles[k] = l

    cles = sorted(articles)  # ordre des points de code, comme la comparaison de Rust
    blocs, courant, taille = [], {}, 0
    for k in cles:
        courant[k] = articles[k]
        taille += len(json.dumps(articles[k], ensure_ascii=False, separators=(",", ":")))
        if taille >= TAILLE_BLOC:
            blocs.append(courant)
            courant, taille = {}, 0
    if courant:
        blocs.append(courant)

    def ecrire(z, nom, donnees):
        info = zipfile.ZipInfo(nom, (2026, 1, 1, 0, 0, 0))  # date fixe : même entrée, même empreinte
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, json.dumps(donnees, ensure_ascii=False, separators=(",", ":")), compresslevel=9)

    with zipfile.ZipFile(sortie, "w") as z:
        ecrire(z, "index.json", {"version": 1, "mots": len(cles), "blocs": [next(iter(b)) for b in blocs]})
        for i, b in enumerate(blocs):
            ecrire(z, f"{i:04}.json", b)
        ecrire(z, "LICENCE.json", {
            "licence": "CC BY-SA 4.0 — https://creativecommons.org/licenses/by-sa/4.0/deed.fr",
            "sources": ["Wiktionnaire, ses contributeurs — https://fr.wiktionary.org (extraction wiktextract, kaikki.org)",
                        "Lexique 4, B. New, C. Pallier et al. — https://www.lexique.org"],
            "modifications": "Articles français sans les noms propres ni les formes fléchies ; exemples et étymologies raccourcis ou retirés.",
        })
    n = sum(map(len, articles.values()))
    print(f"{len(cles)} mots, {n} articles, {len(blocs)} blocs ; avec fréquence : {sum('f' in a for l in articles.values() for a in l)}")
    print("Domaines sans traduction :", inconnus.most_common(25))


if __name__ == "__main__":
    main()
