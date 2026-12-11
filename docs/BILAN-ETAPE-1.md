# Bilan de l'étape 1 — noyau de correction

11 décembre 2026. Version **0.2.0**. Voir l'étape 1 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Format commun des signalements, avec sources et confiance (4.2) | ✅ `signalement.ts` |
| Fusion multi-sources, prête pour les règles Virgule et l'IA (4.2) | ✅ (une seule source branchée) |
| « Corriger l'évident » limité aux corrections de confiance haute (4.2) | ✅ |
| Analyse incrémentale par paragraphe (4.2) | ✅ |
| Dictionnaire personnel, ajout en un clic, modifiable à la main (4.8) | ✅ `dictionnaire.txt` |
| Règles ignorées, réversibles dans les réglages (4.8) | ✅ |
| Thème clair, sombre ou celui du système (4.8) | ✅ |
| Raccourci global configurable (4.1, 4.8) | ✅ |
| Icône de notification : ouvrir, pause, réglages, quitter (4.1) | ✅ |
| Écran des réglages (6.3) | ✅ général, correction, dictionnaire, apparence |
| Passages modifiés surlignés en vert (6.1) | ✅ |
| Source et confiance indiquées sur chaque fiche (4.3) | ✅ |
| Corpus de référence (9.2) | ✅ 59 fautes, 29 phrases correctes |
| Intégration continue (9.2) | ✅ GitHub Actions |

En plus du cahier des charges :
- **Annuler / rétablir** (Ctrl+Z, Ctrl+Y) qui couvre aussi les corrections appliquées ;
- **suggestions retriées** par une distance d'édition adaptée au français (accents,
  lettres finales muettes) ;
- **apostrophes harmonisées** : une suggestion utilise la même apostrophe que le texte ;
- **espaces en trop** désormais signalés (option de Grammalecte désactivée par défaut) ;
- **libération de la mémoire** du moteur, fenêtre fermée, après un délai réglable ;
- icône propre au projet ; documentation de développement complète.

## Mesures

| Mesure | Résultat |
|---|---|
| Fautes détectées (corpus) | **80 %** (47/59) |
| Bonne suggestion dans les 3 premières | **93 %** |
| Fausses alertes | **0 %** (0/29) |
| Analyse du corpus complet (88 phrases) | ~0,3 s |
| Tests automatiques | 12 tests TypeScript, 4 tests Rust |
| Mémoire, fenêtre ouverte (mode développement) | ~295 Mo |

## Fautes que Grammalecte laisse passer

Ce sont les cibles des **règles Virgule** (étape 5) et de l'**IA** (étape 2) :

| Phrase | Nature |
|---|---|
| Je ne sais pas **ou** il est. | homophone où / ou |
| Bonjour **a** tous. | homophone à / a |
| **Se** serait bien. | homophone ce / se |
| Elle s'est **permise** de partir. | accord du participe des verbes pronominaux |
| Je **voudrai** un café. | conditionnel / futur |
| Il a oublié **ces** clés. | ces / ses (sens) |
| Je m'**en** rappelle de… | construction de « se rappeler » |
| Il est arrivé**.**Nous… | espace manquante après un point |
| monter **en haut** | pléonasme |
| **encor**, **bau** | mots rares mais existants : seul le contexte permet de trancher |

## Points à traiter

1. **Mémoire** : à mesurer sur la version compilée, fenêtre fermée et moteur libéré.
2. **Essais manuels** dans l'application (réglages conservés après relance, changement
   de raccourci, pause, libération de la mémoire) : à faire par Orlan, voir le
   [guide](DEVELOPPEMENT.md#essais-manuels).
3. Avant publication : voir la liste dans [VERSIONS.md](VERSIONS.md#avant-la-première-publication-publique).
