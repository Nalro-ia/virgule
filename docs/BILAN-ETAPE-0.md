# Bilan de l'étape 0 — prototype technique

11 décembre 2026. Voir l'étape 0 dans le [cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Décisions prises

| Question | Décision | Raison |
|---|---|---|
| Grammalecte en JavaScript (A) ou en Python (B) | **A : JavaScript** | le moteur JavaScript de l'extension Firefox officielle fonctionne tel quel dans un « worker » web, sans modification ; aucun Python à embarquer |
| Cadre de l'interface | **Svelte 5 + TypeScript** (SvelteKit en mode application) | gabarit officiel de Tauri, léger et simple |
| Raccourci par défaut | **Ctrl+Alt+R** (« Relire ») | libre sur un clavier AZERTY standard, n'entre pas en conflit avec Correcteur (Ctrl+Alt+C) ni avec le collage spécial d'Office (Ctrl+Alt+V) ; deviendra configurable |
| Copier et coller | **Ctrl+C et Ctrl+V restent ceux de Windows** | Virgule les simule seulement pour copier la sélection et coller le résultat |

## Ce qui fonctionne

- Raccourci global, copie de la sélection dans une autre application, restauration du
  presse-papiers d'origine.
- Fenêtre principale : texte surligné par famille de faute (couleur **et** forme du
  trait), fiches dépliables, suggestions, « Ignorer », filtres par famille.
- « Corriger l'évident » en plusieurs passes, sans toucher aux désaccords ambigus.
- « Remplacer » colle le résultat dans l'application d'origine ; « Copier ».
- Icône dans la zone de notification, fermeture = mise en arrière-plan, instance unique.
- Thème clair et sombre selon Windows.
- Pas de Ctrl+C simulé dans un terminal.

Parcours complet vérifié sur le Bloc-notes : sélection, Ctrl+Alt+R, « Corriger
l'évident », « Remplacer » → le texte corrigé a remplacé la sélection.

## Mesures

| Mesure | Résultat | Objectif | Verdict |
|---|---|---|---|
| Chargement du moteur (une fois au démarrage) | 0,35 s sous Node, 1 à 1,5 s dans la fenêtre (mode développement) | — | correct |
| Analyse d'un paragraphe de 670 caractères | 19 ms (Node), 7 à 46 ms dans la fenêtre | < 100 ms | ✅ |
| Détection sur un corpus de 25 fautes courantes | 22/25 | — | très bon |
| Mémoire de l'application | ~290 Mo de mémoire privée (mode développement) | < 100 Mo | ❌ à travailler |

Fautes non détectées par Grammalecte sur le corpus : « s'est **permise** de »,
« **Se** serait bien », « se rappeler **de** », et « bonjour **a** tous ». Ce sont des
candidates pour les règles Virgule (étape 5) et pour la relecture par l'IA (étape 2).

## Points à traiter

1. **Mémoire.** La mesure est faite en mode développement (code non optimisé, serveur
   Vite). La version compilée consommera moins, mais le moteur et ses dictionnaires
   occupent à eux seuls ~110 Mo. Pistes : mesurer la version compilée ; arrêter le fil
   d'analyse après quelques minutes d'inactivité fenêtre fermée et le recharger à la
   demande (~1 s) ; revoir l'objectif à « < 100 Mo au repos, fenêtre fermée ».
2. **Fichier `LICENSE`** (texte officiel de la GPL v3) à ajouter avant tout dépôt public.
3. **Identifiant d'application** `fr.virgule.app` provisoire : à remplacer par un
   identifiant lié au futur dépôt GitHub.
4. **Icône** : celle du gabarit Tauri, à remplacer.
5. **Suggestions d'orthographe** : l'ordre de Grammalecte n'est pas toujours le meilleur
   (« erreure » → « erreur » en premier, mais « vien » → « vie » avant « viens ») ;
   à retrier par distance d'édition, comme dans Correcteur.
6. **Presse-papiers** : seul le texte est sauvegardé et restauré (une image copiée
   avant le raccourci est perdue), même limite que Correcteur.
