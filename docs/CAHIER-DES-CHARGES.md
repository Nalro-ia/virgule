# Virgule — cahier des charges

Version 0.1 du document, 11 décembre 2026. Licence du projet : GPL v3.

La feuille de route (versions et idées futures) est dans [FEUILLE-DE-ROUTE.md](FEUILLE-DE-ROUTE.md).

## Sommaire

1. [Présentation](#1-présentation)
2. [Principes](#2-principes)
3. [Périmètre de la version 1](#3-périmètre-de-la-version-1)
4. [Fonctions](#4-fonctions)
5. [Paliers matériels et modèles d'IA](#5-paliers-matériels-et-modèles-dia)
6. [Interface](#6-interface)
7. [Architecture technique](#7-architecture-technique)
8. [Confidentialité](#8-confidentialité)
9. [Qualité et performances](#9-qualité-et-performances)
10. [Licences et crédits](#10-licences-et-crédits)
11. [Étapes de construction](#11-étapes-de-construction)
12. [Questions ouvertes](#12-questions-ouvertes)

---

## 1. Présentation

**Virgule** est un correcteur d'orthographe, de grammaire, de conjugaison et de style
pour le français. Il fonctionne sur le poste de l'utilisateur et peut s'appuyer sur un
modèle d'IA, local ou en ligne.

Le principe d'usage : on sélectionne un texte dans n'importe quelle application, on
appuie sur un raccourci, Virgule ouvre sa fenêtre, on corrige, et le texte corrigé
remplace la sélection.

Virgule veut réunir dans un seul outil libre et gratuit le meilleur de ce qui existe :

| Inspiration | Ce que Virgule en retient |
|---|---|
| Antidote | correction fine, explication de chaque faute, dictionnaires, guides, modes de reformulation |
| Le Robert Correcteur | fonctionnement hors ligne |
| MerciApp | disponible partout, depuis n'importe quelle application |
| LanguageTool | règles complémentaires, plusieurs langues à terme |
| Scribens | explication des règles, statistiques de style |
| BonPatron | approche pédagogique |
| Grammarly | analyse du ton, objectifs d'écriture |
| Grammalecte | moteur français libre, peu de fausses alertes |
| Correcteur (outil interne, précédent projet) | raccourci global, comparaison avant/après, « corriger l'évident », relecture par IA, garde-fous |

**Public visé** : toute personne qui écrit en français (messages, courriels, documents,
devoirs, écriture créative), du débutant à l'utilisateur exigeant.

## 2. Principes

1. **Local d'abord.** La correction par règles ne quitte jamais la machine. L'IA locale
   non plus. L'IA en ligne n'est utilisée que si l'utilisateur l'a configurée, et
   l'interface indique toujours où part le texte.
2. **L'utilisateur garde la main.** Rien n'est remplacé sans validation. Toute
   correction est annulable. Le texte d'origine reste accessible à tout moment.
3. **Expliquer, pas seulement corriger.** Chaque faute signalée a une explication
   claire, avec un exemple et la règle.
4. **Ne brider personne.** Virgule tourne sur une petite machine (règles seules) et
   exploite pleinement une machine puissante (gros modèles locaux).
5. **Léger au repos.** Virgule reste en arrière-plan en permanence : il doit consommer
   très peu de mémoire et de processeur tant qu'on ne l'utilise pas.
6. **Libre et sans pistage.** Code sous GPL v3, aucune télémétrie, aucun compte requis.

## 3. Périmètre de la version 1

| Inclus en version 1 | Reporté (voir la feuille de route) |
|---|---|
| Français | autres langues |
| Windows 10 et 11 | macOS, Linux (le code reste portable dès le départ) |
| Application de bureau avec raccourci global | extension navigateur, modules Word et LibreOffice |
| IA locale par Ollama, IA en ligne par clé personnelle | service en ligne hébergé par le projet |
| Correction à la demande | soulignement en temps réel dans toutes les applications |

## 4. Fonctions

Les priorités : **P1** = indispensable en version 1, **P2** = souhaité en version 1,
**P3** = plus tard.

### 4.1 Capture et remplacement du texte

| Fonction | Priorité |
|---|---|
| Raccourci global configurable (par défaut à choisir à l'étape 0, en évitant les raccourcis déjà pris, comme Ctrl+Alt+V, le collage spécial d'Office) | P1 |
| Copie de la sélection active, avec restauration du presse-papiers d'origine | P1 |
| « Remplacer » : colle le texte corrigé dans la fenêtre d'origine | P1 |
| « Copier » : met seulement le résultat dans le presse-papiers | P1 |
| Détection « rien n'est sélectionné » : la fenêtre s'ouvre vide, prête pour un collage | P1 |
| Pas de Ctrl+C simulé dans un terminal (il interromprait la commande en cours) | P1 |
| Icône dans la zone de notification : ouvrir, mettre en pause, réglages, quitter | P1 |
| Instance unique : relancer Virgule ramène la fenêtre existante | P1 |
| Démarrage automatique avec Windows (option) | P2 |
| Conservation de la mise en forme (gras, liens) via le format HTML du presse-papiers | P3 |

### 4.2 Moteur de correction en couches

Virgule combine plusieurs sources d'analyse. Chacune produit des **signalements**
dans un format commun ; un module de fusion les rassemble.

```
              texte
                │
  ┌─────────────┼──────────────┬───────────────────┐
  ▼             ▼              ▼                   ▼
Grammalecte  Règles Virgule  LanguageTool       IA (à la demande)
(toujours)   (toujours)      (module facultatif)
  └─────────────┴──────────────┴───────────────────┘
                │
             fusion : doublons retirés, conflits arbitrés, confiance calculée
                │
         liste de signalements → interface
```

| Couche | Rôle | Priorité |
|---|---|---|
| **Grammalecte** | base de la correction : orthographe, grammaire, conjugaison, typographie | P1 |
| **Règles Virgule** | règles écrites par le projet pour les fautes que Grammalecte laisse passer (exemple : « se serait » pour « ce serait ») ; c'est la partie originale du moteur, appelée à grandir | P1 |
| **LanguageTool** | module facultatif téléchargé à la demande (« Analyse renforcée ») ; tourne en serveur local | P2 |
| **IA** | relecture contextuelle des fautes de sens (« je suis rentrer », « sa ira », « il son prévus ») ; propose des corrections, chacune validable | P1 |

**Format commun d'un signalement** : position (début, fin), famille (orthographe,
grammaire, conjugaison, typographie, style, sens), règle, message court, explication
détaillée, suggestions ordonnées, source (Grammalecte, Virgule, LanguageTool, IA),
niveau de confiance.

**Règles de fusion** :
- deux signalements sur le même passage sont réunis en un seul, avec leurs sources
  citées ;
- si les sources proposent des corrections différentes, toutes sont montrées, sans
  application automatique ;
- la confiance monte quand plusieurs sources sont d'accord.

**« Corriger l'évident »** (P1) applique d'un coup les corrections sûres : une seule
suggestion, aucune source en désaccord, pas de fautes voisines qui pourraient se
contredire. Plusieurs passes au maximum, car une correction peut en révéler une autre.

**« Tout corriger »** (P1) enchaîne « Corriger l'évident », puis la relecture par l'IA.
Les corrections de l'IA apparaissent surlignées et peuvent être annulées en bloc ou une
par une.

**Analyse incrémentale** (P1) : le texte est découpé en paragraphes ; seul le
paragraphe modifié est réanalysé après une frappe.

### 4.3 Explication des fautes

| Fonction | Priorité |
|---|---|
| Message court sur chaque fiche (« Accord du participe passé avec avoir ») | P1 |
| Explication détaillée dépliable : la règle, un exemple correct, un exemple fautif | P1 |
| Lien vers la fiche du guide intégré correspondant | P2 |
| « Pourquoi ? » : l'IA explique la faute dans le contexte exact de la phrase | P2 |
| Indication de la source et du niveau de confiance | P1 |

### 4.4 Outils linguistiques intégrés

| Outil | Description | Priorité |
|---|---|---|
| **Conjugueur** | tous les temps et modes d'un verbe ; accessible par clic droit sur un verbe | P1 |
| **Synonymes** | clic droit sur un mot ; source locale libre, et l'IA peut proposer des synonymes adaptés à la phrase | P1 |
| **Définitions** | définition courte d'un mot, depuis une source libre | P2 |
| **Guide de grammaire** | fiches rédigées par le projet (accords, homophones, ponctuation…), consultables hors ligne | P2 |
| **Analyse d'un mot** | nature, genre, nombre, lemme (le lexicographe de Grammalecte) | P2 |

### 4.5 Fonctions d'IA

| Fonction | Description | Priorité |
|---|---|---|
| Relecture contextuelle | corrige sans reformuler : mots et ton conservés | P1 |
| Reformuler | tons : professionnel, plus court, plus simple, plus diplomate, plus chaleureux, plus formel | P1 |
| Retoucher | améliore légèrement la fluidité sans changer la structure | P2 |
| Raccourcir / développer | réduit ou étoffe le texte | P2 |
| Écriture inclusive | réécrit en écriture épicène | P2 |
| Traduire | français ↔ anglais d'abord, autres langues ensuite | P2 |
| Proposer une réponse | rédige un brouillon de réponse à un message reçu | P2 |
| Avis sur le ton | décrit en deux phrases comment le message sera perçu | P2 |
| Discussion | onglet de conversation suivie avec le modèle | P2 |
| Commandes libres | « Rends ce texte plus percutant » : consigne saisie par l'utilisateur | P3 |

**Garde-fous de l'IA** (P1) :
- comparaison avant/après mot à mot : tout passage modifié est surligné ;
- contrôle des références : chiffres, dates, heures, liens, adresses e-mail et codes
  doivent être conservés ; sinon une alerte apparaît ;
- annulation en un clic ;
- texte anglais détecté : pas de correction française appliquée ;
- longs textes découpés en blocs traités en parallèle quand le modèle le permet.

### 4.6 Style et statistiques

| Fonction | Priorité |
|---|---|
| Répétitions proches (hors mots outils) | P1 |
| Phrases longues (seuil réglable, désactivé par défaut) | P1 |
| Pléonasmes (« monter en haut »), anglicismes, tournures lourdes | P2 |
| Statistiques : mots, phrases, temps de lecture, longueur moyenne des phrases | P2 |
| Indice de lisibilité adapté au français | P2 |
| Profils de style : courriel pro, message informel, document, écriture créative | P3 |

### 4.7 Mode apprentissage

| Fonction | Priorité |
|---|---|
| Historique local et anonyme des fautes corrigées (familles, règles), jamais du texte | P2 |
| « Tes fautes fréquentes » : les cinq règles qui reviennent le plus, avec leur fiche | P2 |
| Mini-exercices sur ses propres points faibles | P3 |
| Courbe de progression | P3 |

### 4.8 Personnalisation

| Fonction | Priorité |
|---|---|
| Dictionnaire personnel (ajout en un clic, modifiable à la main) | P1 |
| Dictionnaires thématiques partageables (métier, jeu vidéo, médical…) | P3 |
| Règles ignorées (en un clic depuis une fiche, réversible dans les réglages) | P1 |
| Thème clair, sombre, ou celui du système | P1 |
| Raccourcis clavier configurables | P1 |
| Choix du modèle d'IA et du fournisseur | P1 |
| Taille du texte et police réglables | P2 |

## 5. Paliers matériels et modèles d'IA

### 5.1 Détection

Au premier lancement, puis sur demande, Virgule détecte :
- la carte graphique, son fabricant (NVIDIA, AMD, Intel, Apple) et sa mémoire ;
- la mémoire vive totale ;
- la présence d'Ollama et les modèles déjà installés.

### 5.2 Paliers

| Palier | Machine type | IA locale proposée |
|---|---|---|
| 0 | pas de carte graphique dédiée, moins de 16 Go de RAM | aucune : règles seules, IA en ligne en option |
| 1 | 4 à 7 Go de mémoire graphique | petits modèles (environ 3 à 4 milliards de paramètres) |
| 2 | 8 à 12 Go | modèles moyens (environ 7 à 14 milliards) |
| 3 | 16 à 24 Go | gros modèles (environ 20 à 32 milliards) |
| 4 | 32 Go et plus, ou Mac à mémoire partagée | très gros modèles, qualité maximale |

Les paliers se chevauchent en pratique (un modèle peut déborder sur la RAM, plus
lentement). Virgule affiche une estimation de la vitesse et laisse l'utilisateur
choisir un palier différent.

### 5.3 Catalogue de modèles

- Le catalogue est un **fichier de données** (JSON) livré avec Virgule et mis à jour
  indépendamment du programme : les modèles changent tous les quelques mois.
- Pour chaque modèle : nom Ollama, taille, mémoire requise, palier, qualité en français
  (notée par le projet sur un jeu de tests), vitesse estimée, licence.
- Les modèles sont classés par une **évaluation maison** : un jeu de phrases fautives en
  français, avec les corrections attendues, passé automatiquement sur chaque modèle.

### 5.4 Fournisseurs

| Fournisseur | Usage | Priorité |
|---|---|---|
| Ollama (local) | par défaut dès le palier 1 ; installation guidée et téléchargement du modèle depuis Virgule | P1 |
| Service compatible OpenAI (LM Studio, llama.cpp serveur, services en ligne) | adresse et clé configurables | P1 |
| Anthropic (Claude), Mistral | clé personnelle de l'utilisateur | P2 |

Les clés sont stockées dans le **coffre sécurisé du système** (Gestionnaire
d'identification Windows), jamais dans un fichier de configuration en clair.

## 6. Interface

### 6.1 Disposition

On garde la disposition qui a fait ses preuves dans Correcteur, en la modernisant :

```
┌ barre : logo · onglets (Correction, Outils, IA) · état · réglages ──┐
│ bandeau contextuel (IA en cours, alertes) — masqué par défaut       │
│ ┌ TEXTE ─────────────────────────┐ ┌ À CORRIGER ──────────────────┐ │
│ │ texte corrigé sur place,       │ │ pastilles par famille        │ │
│ │ surlignage par famille,        │ │ fiches dépliables :          │ │
│ │ vert = modifié                 │ │  faute · explication ·       │ │
│ │                                │ │  suggestions · ignorer       │ │
│ └────────────────────────────────┘ └──────────────────────────────┘ │
│ actions : Corriger l'évident · Tout corriger · Reformuler ▾ · …     │
│                                          Copier · Remplacer (bleu)  │
└ ligne d'état : moteurs actifs · modèle · dictionnaire · raccourci ──┘
```

### 6.2 Style visuel

- **Moderne et soigné** : coins arrondis, ombres légères, espacements généreux,
  typographie lisible (Inter ou équivalent libre).
- **Thèmes clair et sombre**, avec une couleur d'accent personnalisable.
- **Couleur par famille de faute**, cohérente partout (soulignement, pastilles, fiches),
  avec un second repère que la couleur (forme du trait, icône) pour les daltoniens.
- **Animations douces** et courtes : dépliage des fiches, apparition des corrections.
  Désactivées si le système demande de réduire les animations.
- **Accessibilité** : tout est utilisable au clavier, contrastes conformes WCAG AA,
  compatible avec les lecteurs d'écran.

### 6.3 Écrans

| Écran | Contenu | Priorité |
|---|---|---|
| Fenêtre principale | voir la disposition ci-dessus | P1 |
| Assistant de premier lancement | présentation, raccourci, détection matérielle, choix de l'IA | P1 |
| Réglages | général, correction, IA, dictionnaire, raccourcis, apparence | P1 |
| Outils | conjugueur, synonymes, définitions, guide | P1 à P2 |
| Discussion IA | conversation suivie | P2 |
| Statistiques et apprentissage | fautes fréquentes, progression | P2 |

## 7. Architecture technique

### 7.1 Choix

| Élément | Choix | Raison |
|---|---|---|
| Cadre d'application | **Tauri 2** | application légère, peu de mémoire au repos, modules officiels pour le raccourci global, le presse-papiers, l'icône de notification, le démarrage automatique et les mises à jour ; portable vers macOS et Linux |
| Interface | **TypeScript** avec **Svelte 5** (choisi à l'étape 0) | interface moderne, rapide, bien outillée |
| Système | **Rust** (côté Tauri) | accès à Windows : simulation de touches, fenêtre active, détection matérielle, coffre de clés |
| Correction | **Grammalecte**, version JavaScript (option A, retenue à l'étape 0) | voir 7.3 |
| IA locale | **Ollama**, interrogé par son API HTTP locale | répandu, simple à installer, gère les modèles |
| Analyse renforcée | **LanguageTool** en serveur local, téléchargé à la demande | facultatif, car il demande Java et beaucoup d'espace |

### 7.2 Modules

```
                    interface (TypeScript)
     ┌───────────┬───────────┼────────────┬──────────────┐
     ▼           ▼           ▼            ▼              ▼
  correction  comparaison   ia        outils         réglages
  (fusion)    (avant/après) (fournisseurs) (conjugueur…)
     │                       │
 ┌───┼──────────┐            ├─ Ollama
 ▼   ▼          ▼            ├─ compatible OpenAI
Gramm. Règles  LanguageTool  └─ Anthropic, Mistral
      Virgule  (facultatif)
                    ─────────────────────────────
                    système (Rust) : raccourci, presse-papiers,
                    fenêtres, matériel, coffre de clés, notifications
```

- Chaque moteur de correction implémente la même interface (`analyser(texte) →
  signalements`). Ajouter un moteur ne touche pas aux autres.
- Chaque fournisseur d'IA implémente la même interface (`envoyer(consigne, texte) →
  flux de réponse`). Ajouter un fournisseur ne touche pas aux autres.
- La logique (correction, fusion, comparaison, consignes) ne dépend pas de l'interface :
  elle se teste sans fenêtre.

### 7.3 Intégration de Grammalecte

| Option | Avantages | Inconvénients |
|---|---|---|
| **A. Version JavaScript** (celle de l'extension Firefox) | aucun Python à embarquer, installeur léger, appels directs | à vérifier : complétude, performances, facilité d'intégration hors navigateur |
| **B. Python embarqué** | version d'origine, la plus sûre | +30 à 50 Mo, un second programme à faire dialoguer |

La première étape de construction tranche entre A et B sur un prototype.

### 7.4 Règles Virgule

- Format déclaratif lisible (fichier de règles), plutôt que du code, pour que des
  contributeurs non développeurs puissent proposer des règles.
- Chaque règle est accompagnée de ses exemples positifs et négatifs, qui servent de
  tests automatiques.
- Les règles sont écrites par le projet : aucune règle n'est recopiée d'un autre
  correcteur.

### 7.5 Stockage

| Donnée | Emplacement |
|---|---|
| Réglages | fichier JSON dans le dossier d'application de l'utilisateur |
| Dictionnaire personnel | fichier texte, un mot par ligne |
| Historique d'apprentissage | base SQLite locale (familles et règles seulement, jamais le texte) |
| Clés d'API | coffre sécurisé du système |
| Modèles d'IA | gérés par Ollama |
| Module LanguageTool | dossier d'application, supprimable depuis les réglages |

## 8. Confidentialité

- La correction par règles et l'IA locale ne font **aucun accès réseau**.
- L'IA en ligne n'envoie du texte que sur une action explicite ; le bandeau affiche
  le nom du fournisseur à chaque envoi.
- **Garde-fou avant envoi en ligne** : si le texte ressemble à un mot de passe, une clé
  ou un jeton, Virgule demande confirmation.
- **Aucune télémétrie.** La vérification des mises à jour est désactivable.
- Le journal technique ne contient **jamais** le texte de l'utilisateur.
- L'historique d'apprentissage ne stocke que des familles et des identifiants de règles.

## 9. Qualité et performances

### 9.1 Objectifs

| Mesure | Objectif |
|---|---|
| Mémoire au repos (hors modèle d'IA) | moins de 100 Mo |
| Ouverture de la fenêtre après le raccourci | moins de 300 ms |
| Analyse par règles d'un paragraphe | moins de 100 ms |
| Taille de l'installeur (sans LanguageTool ni modèle) | moins de 30 Mo (option A) |

### 9.2 Tests

- Tests unitaires de la logique : fusion, comparaison, garde-fous, règles Virgule.
- **Corpus de référence** : un ensemble de phrases fautives et de leurs corrections
  attendues, couvrant orthographe, accords, conjugaison, homophones, typographie.
  Il mesure le taux de détection et le taux de fausses alertes à chaque version.
- Le même corpus sert à noter les modèles d'IA du catalogue.
- Tests de l'interface sur les parcours principaux.
- Intégration continue sur GitHub Actions : tests et construction de l'installeur.

## 10. Licences et crédits

| Composant | Licence | Remarque |
|---|---|---|
| Virgule | GPL v3 | fichier `LICENSE` à la racine dès le premier commit |
| Grammalecte | GPL v3 | compatible ; crédité dans l'application et le README |
| LanguageTool | LGPL 2.1 | compatible ; module facultatif téléchargé à part |
| Tauri | MIT / Apache 2.0 | compatible |
| Modèles d'IA | variables | licence affichée dans le catalogue ; téléchargés par l'utilisateur, non redistribués par Virgule |
| Wiktionnaire, Lexique 4 | CC BY-SA 4.0 | définitions et fréquences ; fichier de données à part, sous la même licence, crédité dans l'application et le README |

Le nom et le logo « Virgule » pourront être protégés par un dépôt de marque, sans
restreindre la liberté du code.

## 11. Étapes de construction

| Étape | Contenu | Résultat attendu |
|---|---|---|
| **0. Prototype technique** | squelette Tauri 2, raccourci global, capture et remplacement ; essai de Grammalecte en JavaScript (option A) puis, si besoin, en Python (option B) | décision A ou B, mesures de performance |
| **1. Noyau de correction** | Grammalecte intégré, format commun des signalements, fenêtre principale, fiches, « Corriger l'évident », dictionnaire perso, thèmes clair et sombre | un correcteur local utilisable au quotidien |
| **2. IA** | fournisseurs Ollama et compatible OpenAI, relecture, reformulation, garde-fous, comparaison avant/après | « Tout corriger » et « Reformuler » fonctionnels |
| **3. Paliers matériels** | détection, catalogue, assistant de premier lancement, installation guidée d'Ollama | installation simple sur n'importe quelle machine |
| **4. Explications et outils** | explications détaillées, conjugueur, synonymes, style et statistiques | parité avec les meilleurs outils sur l'aide à la compréhension |
| **5. Règles Virgule et LanguageTool** | premier jeu de règles maison, module LanguageTool facultatif, fusion multi-sources | détection renforcée |
| **6. Finition 1.0** | finition visuelle, accessibilité, réglages complets, installeur signé, mises à jour automatiques, documentation | publication de la version 1.0 sur GitHub |

## 12. Questions ouvertes

Tranchées à l'étape 0 (voir [BILAN-ETAPE-0.md](BILAN-ETAPE-0.md)) : Grammalecte en
JavaScript (option A), interface en Svelte 5, raccourci par défaut Ctrl+Alt+R.

| Question | Quand trancher |
|---|---|
| Objectif mémoire réaliste (moteur et dictionnaires : ~110 Mo à eux seuls ; libération fenêtre fermée en place depuis la 0.2) | mesure sur la version compilée |
| Disponibilité du nom « Virgule » (GitHub, marque, nom de domaine) | avant la publication |
| Sources libres pour les synonymes et les définitions | étape 4 |
| Corpus de référence : constitution et licence | étape 1, enrichi ensuite |
| macOS et Linux dès la 1.0 ou après | étape 6 |
