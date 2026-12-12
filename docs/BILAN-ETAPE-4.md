# Bilan de l'étape 4 — explications et outils

12 décembre 2026. Version **0.5.0**. Voir l'étape 4 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Message court sur chaque fiche (4.3) | ✅ message de Grammalecte |
| Explication détaillée dépliable : règle, exemple correct, exemple fautif (4.3) | ✅ 24 fiches du guide |
| Lien vers la fiche du guide (4.3) | ✅ la fiche s'affiche directement |
| « Pourquoi ? » par l'IA dans le contexte de la phrase (4.3) | ✅ réponse en flux |
| Source et niveau de confiance (4.3) | ✅ (depuis l'étape 1) |
| Conjugueur, clic droit sur un verbe (4.4) | ✅ toutes les formes, verbe retrouvé depuis une forme conjuguée |
| Synonymes, clic droit sur un mot (4.4) | ✅ thésaurus de Grammalecte ; un clic remplace le mot |
| Analyse d'un mot (4.4) | ✅ lexicographe de Grammalecte |
| Guide de grammaire hors ligne (4.4) | ✅ 24 fiches, affichées depuis les fautes |
| Répétitions proches, phrases longues (4.6) | ✅ règles Virgule, réglables |
| Statistiques, lisibilité (4.6) | ✅ indice de Kandel et Moles |
| Définitions (4.4, P2) | ❌ pas de source libre intégrée pour l'instant |
| Synonymes adaptés à la phrase par l'IA (4.4) | ❌ reporté |
| Pléonasmes, anglicismes (4.6, P2) | ⚠️ pléonasmes par Grammalecte ; anglicismes absents |
| Profils de style (4.6, P3) | ❌ après la 1.0 |

Corrections faites en chemin (prévues en 0.4.1) : « Remplacer » grisé sans application
d'origine ; deux phrases ajoutées au corpus.

## Mesures

| Mesure | Résultat |
|---|---|
| Corpus, Grammalecte | 48/60 fautes détectées, 93 % de bonnes suggestions, 0 fausse alerte sur 30 |
| Corpus, règles de style | 0 fausse alerte sur les 30 phrases justes |
| Tests automatiques | 39 tests TypeScript, 10 tests Rust |

## Choix faits pendant l'étape

- **Outils dans le volet de droite** : le texte reste visible, et un synonyme peut
  remplacer directement le mot visé.
- **Fiches du guide reliées par expressions régulières** sur les identifiants de règles
  de Grammalecte, plus le mot fautif pour les homophones (a/à, on/ont, son/sont…).
- **Verbes courants d'abord** dans le conjugueur : « suis » donne être, pas suivre.
- **« Pourquoi ? » reçoit les trois premières suggestions** : avec une seule, l'IA
  jugeait parfois une mauvaise suggestion de Grammalecte (« croit » pour « cru »).
- **Répétitions** : mots de 4 lettres au moins, hors mots outils, à moins de 15 mots,
  dans le même paragraphe. Confiance basse : jamais appliquées par « Corriger
  l'évident ».

## Points à traiter

1. L'IA de 7 milliards de paramètres se trompe parfois sur le nom d'un temps : la
   consigne le demande désormais explicitement, à surveiller.
2. Définitions : chercher une source libre et légère (Wiktionnaire extrait).
3. Le clic droit remplace le menu habituel sur un mot ; Ctrl+C, Ctrl+X et Ctrl+V restent
   disponibles.
