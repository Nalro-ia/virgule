# Virgule — feuille de route

Version 0.2 du document, 13 décembre 2026. Le détail de chaque fonction est dans le
[cahier des charges](CAHIER-DES-CHARGES.md).

Cette feuille de route est indicative : l'ordre peut changer selon les retours des
utilisateurs et les contributions.

## Vue d'ensemble

```
 0.1 prototype ─▶ 0.2 noyau ─▶ 0.3 IA ─▶ 0.4 paliers ─▶ 0.5 outils ─▶ 0.6 règles ─▶ 1.0
                                                                                    │
            après la 1.0 : partout · plus de langues · voix · apprentissage · services
```

## Jusqu'à la version 1.0

Toutes ces étapes sont faites. Version actuelle : **1.3.1** (13 décembre 2026).

| Version | Thème | Contenu principal |
|---|---|---|
| **0.1** | Prototype technique | Tauri 2, raccourci global, capture et remplacement, choix d'intégration de Grammalecte |
| **0.2** | Noyau de correction | Grammalecte, fenêtre principale, fiches, « Corriger l'évident », dictionnaire perso, thèmes clair et sombre |
| **0.3** | IA | Ollama et services compatibles OpenAI, relecture contextuelle, reformulations, garde-fous, comparaison avant/après |
| **0.4** | Paliers matériels | détection du matériel, catalogue de modèles, assistant de premier lancement, installation guidée d'Ollama |
| **0.5** | Explications et outils | explications détaillées, « Pourquoi ? » par l'IA, conjugueur, synonymes, style et statistiques |
| **0.6** | Détection renforcée | premières règles Virgule, module LanguageTool facultatif, fusion multi-sources, corpus de référence |
| **1.0** | Publication | accessibilité, réglages complets, mises à jour automatiques signées, documentation, page GitHub soignée (signature de l'installeur reportée) |

## Idées futures (après la 1.0)

Chaque idée est notée selon son intérêt pour les utilisateurs (★ à ★★★) et sa
difficulté (● facile, ●● moyenne, ●●● difficile).

### Être disponible partout

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Extension navigateur** (Chrome, Firefox, Edge) qui souligne les fautes pendant la frappe, branchée sur Virgule installé localement — *en cours : version d'essai pour Chrome et Edge dans la 1.3.0 ; restent les boutiques et Firefox* | ★★★ | ●● |
| **Module LibreOffice** et **complément Word** | ★★ | ●● |
| **Soulignement en temps réel dans toutes les applications** Windows (via l'accessibilité du système) | ★★★ | ●●● |
| **Bulle flottante** près de la sélection, à la manière d'un menu contextuel, sans ouvrir la fenêtre | ★★ | ●● |
| **macOS et Linux** | ★★ | ●● |
| **Application mobile** (clavier Android et iOS) | ★★ | ●●● |

### Plus de langues

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Anglais**, en s'appuyant sur des moteurs libres existants (Harper, LanguageTool) | ★★★ | ●● |
| Espagnol, allemand, italien, portugais | ★★ | ●● |
| Variantes du français : Belgique, Suisse, Québec (vocabulaire, typographie) | ★★ | ● |
| Détection automatique de la langue par paragraphe | ★★ | ● |
| ~~Traduction des textes par l'IA locale~~ (fait : anglais, espagnol, allemand, italien) | ★★★ | ● |

### Voix et accessibilité

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Dictée vocale locale** (Whisper) avec correction automatique du texte dicté | ★★★ | ●● |
| **Lecture à voix haute** du texte pour se relire à l'oreille | ★★ | ● |
| Mode « dyslexie » : police adaptée, espacement, repérage des confusions fréquentes | ★★ | ●● |

### Apprendre et progresser

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Exercices personnalisés** générés à partir de ses propres fautes fréquentes | ★★★ | ●● |
| Tableau de progression sur plusieurs mois | ★★ | ● |
| Mode « dictée » : l'IA lit un texte, l'utilisateur l'écrit, Virgule corrige | ★★ | ●● |
| Mode examen : correction sans suggestions, seulement le signalement des fautes | ★ | ● |

### Écrire mieux

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Profils de style** : courriel pro, réseau social, académique, roman | ★★ | ●● |
| **Objectifs d'écriture** : public visé, niveau de formalité, intention (à la manière de Grammarly) | ★★ | ●● |
| Détection des tics d'écriture personnels sur la durée | ★★ | ●● |
| Glossaires et dictionnaires thématiques partageables entre utilisateurs | ★★ | ● |
| Vérification de la cohérence d'un long document (noms, termes, temps du récit) | ★★ | ●●● |
| Correction de documents entiers : ouverture de fichiers .docx, .odt, .md, .txt | ★★ | ●● |
| Capture d'écran avec reconnaissance du texte (OCR), pour corriger un texte non sélectionnable | ★ | ●● |

### Moteur et IA

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Modèle de correction spécialisé en français**, entraîné par le projet sur un corpus libre, petit et rapide | ★★★ | ●●● |
| Bibliothèque de règles Virgule ouverte aux contributions, avec un éditeur de règles graphique — *plus de 100 règles déjà, testées sur cinq corpus* | ★★ | ●● |
| Évaluation publique des modèles d'IA sur le corpus français de Virgule (classement mis à jour) | ★★ | ● |
| Moteur d'IA intégré (llama.cpp embarqué) pour se passer d'Ollama | ★★ | ●● |
| Correction sur processeur graphique AMD et Intel optimisée | ★ | ●● |

### Communauté et projet

| Idée | Intérêt | Difficulté |
|---|---|---|
| Site web du projet avec démonstration en ligne | ★★ | ● |
| Traduction de l'interface par la communauté | ★★ | ● |
| Système d'extensions pour ajouter moteurs, fournisseurs d'IA et outils | ★★ | ●●● |
| Publication sur le Microsoft Store et les gestionnaires de paquets (winget, Scoop) | ★★ | ● |

### Services (revenus éventuels, code toujours libre)

| Idée | Intérêt | Difficulté |
|---|---|---|
| **Virgule Cloud** : IA hébergée sur abonnement pour les petites machines | ★★★ | ●●● |
| Synchronisation des réglages et du dictionnaire entre plusieurs postes | ★★ | ●● |
| Offre entreprise : déploiement sur un parc, règles et dictionnaires partagés, assistance | ★★ | ●● |
| Installeur prêt à l'emploi dans les boutiques (Microsoft Store, Steam) | ★★ | ● |
| Dons : GitHub Sponsors, Ko-fi | ★ | ● |

## Comment proposer une idée

Ouvrir une « issue » GitHub avec l'étiquette `idée`, en
décrivant le besoin plutôt que la solution (« je voudrais corriger mes textes dans
Gmail sans copier-coller » plutôt que « faire une extension »).
