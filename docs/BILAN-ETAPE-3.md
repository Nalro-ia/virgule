# Bilan de l'étape 3 — paliers matériels

12 décembre 2026. Version **0.4.0**. Voir l'étape 3 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Détection : carte graphique, fabricant, mémoire (5.1) | ✅ registre de Windows |
| Détection : mémoire vive, Ollama et modèles installés (5.1) | ✅ |
| Paliers 0 à 4, palier modifiable de fait (5.2) | ✅ tous les modèles restent accessibles |
| Vitesse estimée (5.2) | ✅ rapide, un peu lent, lent |
| Catalogue en fichier de données, mis à jour indépendamment (5.3) | ✅ `static/catalogue-modeles.json` |
| Pour chaque modèle : taille, mémoire, palier, qualité, vitesse, licence (5.3) | ✅ |
| Installation guidée d'Ollama et téléchargement du modèle (5.4) | ✅ page officielle + téléchargement avec progression |
| Assistant de premier lancement (6.3) | ✅ 5 étapes, relançable |

En plus : l'annonce « Chargement du modèle en mémoire », qui répond au défaut noté à
l'étape 2.

## Mesures

| Mesure | Résultat |
|---|---|
| PC de référence détecté | GTX 1060 6 Go, 32 Go de RAM → palier 1, Qwen 2.5 7B conseillé |
| Tests automatiques | 28 tests TypeScript, 10 tests Rust |

## Choix faits pendant l'étape

- **Registre plutôt que DXGI ou nvidia-smi** : une lecture simple, valable pour toutes
  les marques, sans dépendance supplémentaire.
- **Conseil par la mémoire réelle, pas seulement par le palier** : Qwen 2.5 7B tient
  sur une carte de 6 Go (palier 1) et il est meilleur que les petits modèles. Le
  modèle conseillé est donc le premier du catalogue qui tient sur la carte.
- **Ollama s'installe depuis son site officiel**, ouvert dans le navigateur : Virgule
  ne télécharge ni n'exécute d'installeur lui-même.
- **Modèles de 12 à 72 milliards de paramètres listés sans évaluation** : faute de
  carte assez grosse, ils sont marqués « pas encore évalué ».

## Points à traiter

1. **Essais dans l'application** : l'assistant au premier lancement (il s'ouvrira une
   fois, `assistant_vu` étant absent de tes réglages), la détection du matériel, un
   téléchargement de modèle.
2. Évaluer les gros modèles du catalogue dès qu'une machine le permet.
3. Mettre à jour le catalogue sans nouvelle version de Virgule (téléchargement du
   fichier depuis le dépôt) : à prévoir avec les mises à jour automatiques (étape 6).
