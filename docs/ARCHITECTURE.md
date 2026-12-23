# Architecture

Comment Virgule est construit, et pourquoi. Les choix de fond sont justifiés dans le
[cahier des charges](CAHIER-DES-CHARGES.md#7-architecture-technique).

## Vue d'ensemble

```
┌──────────────────── Fenêtre (WebView2) ─────────────────────┐
│  +page.svelte ── composants (Editeur, Fiche, Reglages,      │
│       │                      RevueIA)                       │
│       ├── lib/correction : signalement · fusion · filtres · │
│       │                    suggestions · corrections ·      │
│       │                    différences · historique         │
│       │                                                     │
│       ├── SourceGrammalecte ──▶ fil d'analyse (Web Worker)  │
│       │                          Grammalecte 2.3.0          │
│       └── lib/ia : consignes · découpage · garde-fous ·     │
│                    client (envoi par le Rust)               │
└───────────────┬─────────────────────────────────────────────┘
                │ invoke (commandes) · événements
┌───────────────▼──────────── Rust (Tauri 2) ─────────────────┐
│  lib.rs : raccourci global, icône de notification,          │
│           instance unique, commandes                        │
│  systeme.rs : fenêtre active, Ctrl+C / Ctrl+V simulés,      │
│               presse-papiers (Win32)                        │
│  reglages.rs : reglages.json, dictionnaire.txt              │
│  materiel.rs : cartes graphiques (registre), mémoire vive,  │
│                présence d'Ollama                            │
│  ia.rs : requêtes vers Ollama ou un service compatible      │
│          OpenAI (flux, annulation), clés dans le coffre     │
│          de Windows                                         │
│  languagetool.rs : serveur LanguageTool local (facultatif)  │
│  demarrage.rs : lancement avec Windows (clé Run)            │
│  mises_a_jour.rs : mises à jour signées (tauri-plugin-      │
│                    updater)                                 │
└─────────────────────────────────────────────────────────────┘
```

**Toute la correction se fait dans la fenêtre**, en TypeScript et en JavaScript. Le
Rust ne fait que ce que le web ne peut pas faire : agir sur les autres applications,
le raccourci global, les fichiers, et les requêtes vers l'IA (pas de blocage CORS,
et la clé d'API ne passe jamais par la fenêtre).

## Parcours d'une correction

1. **Raccourci.** Le Rust reçoit Ctrl+Alt+R (`tauri-plugin-global-shortcut`), note la
   fenêtre active, sauvegarde le presse-papiers, simule Ctrl+C, lit la sélection,
   restaure le presse-papiers, puis montre la fenêtre et émet l'événement `capture`.
2. **Analyse.** L'interface découpe le texte en paragraphes. Seuls les paragraphes
   jamais vus sont envoyés au fil d'analyse ; les autres viennent du cache.
3. **Signalements.** Les erreurs brutes de Grammalecte deviennent des signalements au
   format commun (`Signalement`, dans `signalement.ts`) : famille, suggestions triées,
   sources, confiance. La fusion réunit les signalements de plusieurs sources, après avoir
   écarté les mots courants et ce qui sort du registre choisi (`registre.ts`).
4. **Filtres.** Dictionnaire personnel, règles désactivées et fautes ignorées retirent
   ce que l'utilisateur ne veut pas voir.
5. **Affichage.** L'éditeur souligne les fautes et surligne en vert ce qui a changé
   depuis l'original ; chaque faute a sa fiche.
6. **Remplacement.** Le Rust masque la fenêtre, remet la fenêtre d'origine au premier
   plan, colle le texte (Ctrl+V simulé) et restaure le presse-papiers.

## Parcours d'une demande à l'IA

1. **Garde-fous avant l'envoi** (`lib/ia/garde-fous.ts`) : la langue du texte est
   devinée (`langueDuTexte`) ; un texte étranger n'est ni relu ni analysé en français,
   ni traduit vers sa propre langue ; avant une traduction, les fautes restantes sont
   rappelées ; vers un service en ligne, un texte qui ressemble à un mot de
   passe ou à une clé demande confirmation.
2. **Découpage** (`lib/ia/texte.ts`) : le texte est coupé en blocs d'environ
   1 500 caractères, entre deux paragraphes ou deux phrases. Les espaces et retours à
   la ligne autour de chaque bloc sont mis de côté : le modèle les perdrait. La
   relecture envoie un paragraphe à la fois : avec plusieurs, un petit modèle en saute
   parfois un.
3. **Envoi** (`lib/ia/client.ts` → commande `ia_envoyer` → `ia.rs`) : consigne
   (`lib/ia/consignes.ts`) et bloc partent au modèle ; la réponse revient morceau par
   morceau par un canal Tauri et s'affiche au fil de l'eau. « Arrêter » annule.
4. **Nettoyage** : préambules (« Voici le texte corrigé : »), guillemets et blocs de
   code ajoutés par le modèle sont retirés.
5. **Traduction** : pas de revue mot à mot ; le texte est remplacé, l'ancien reste à
   portée (« Texte d'origine ») et les chiffres sont comparés sans leurs séparateurs
   (« 12,500 » = « 12 500 »).
6. **Revue** : les différences mot à mot (`differences.ts`) deviennent une liste de
   modifications, chacune annulable ; les références perdues (chiffres, dates, heures,
   liens, adresses e-mail, codes) déclenchent une alerte. Ctrl+Z annule tout. En
   relecture, une modification qui ressemble à une reformulation (mot supprimé, passage
   trop différent) et ses voisines directes sont annulées d'office et marquées « à
   vérifier » (`modificationsDouteuses`).

## Paliers et catalogue

`materiel.rs` lit les cartes graphiques dans le registre de Windows (la valeur
`HardwareInformation.qwMemorySize` donne la mémoire dédiée exacte, sans outil du
fabricant). `lib/ia/materiel.ts` en tire le **palier** (0 à 4) et la **vitesse
estimée** de chaque modèle : rapide s'il tient sur la carte, plus lent s'il déborde
sur la mémoire vive. Le catalogue `static/catalogue-modeles.json` est un simple
fichier de données, rangé du plus conseillé au moins conseillé : le modèle conseillé
est le premier qui tient sur la carte.

## Format commun : le signalement

Défini dans `src/lib/correction/signalement.ts`. Chaque source d'analyse (Grammalecte
aujourd'hui ; règles Virgule, LanguageTool et IA demain) produit des `Signalement` :

| Champ | Rôle |
|---|---|
| `debut`, `fin` | passage concerné, en positions dans le texte complet |
| `famille` | orthographe, grammaire, conjugaison, typographie ou style |
| `regle` | identifiant de la règle (« ortho » pour un mot inconnu) |
| `message` | explication courte |
| `suggestions` | de la plus probable à la moins probable |
| `sources` | qui a signalé ce passage |
| `confiance` | « haute » si plusieurs sources sont d'accord ou s'il n'y a qu'une suggestion |

**Ajouter une source** : écrire une classe qui rend des `Signalement[]` pour un texte,
puis l'ajouter à l'appel `fusionner([...])` dans `+page.svelte`. Rien d'autre ne change.

## Le moteur Grammalecte

Grammalecte est écrit pour l'extension Firefox : ses fichiers se chargent à la suite
dans une même portée et lisent leurs données par `XMLHttpRequest` synchrone. C'est
exactement ce qu'offre un Web Worker : `static/worker-grammalecte.js` charge le moteur
par `importScripts`, sans le modifier.

`static/analyse-grammalecte.js` contient la seule logique propre à Virgule côté moteur
(options, conversion des erreurs). Il est **partagé** : le worker le charge dans
l'application, et `outils/grammalecte-node.cjs` le charge sous Node pour les tests, en
reproduisant l'environnement d'un worker. Les tests vérifient donc le code réel.

**Mémoire.** Le moteur et ses dictionnaires occupent environ 100 Mo. Fenêtre fermée,
après le délai choisi dans les réglages, le worker est arrêté
(`SourceGrammalecte.liberer`) ; il redémarre de lui-même à la prochaine analyse, en
une seconde environ. Le cache des résultats est conservé.

## Sources d'analyse et fusion

Trois sources tournent à chaque analyse, une quatrième si l'utilisateur l'active :

| Source | Fichier | Rôle |
|---|---|---|
| Grammalecte | `correction/grammalecte.ts` + fil d'analyse | base de la correction |
| Seconde passe | `correction/seconde-passe.ts` | réanalyse un paragraphe dont un nom n'est pas accordé (« Les enfant dorme ») pour trouver le verbe |
| Règles Virgule | `correction/regles-virgule.ts` | fautes courantes que Grammalecte laisse passer |
| Style Virgule | `correction/style.ts` | répétitions, phrases longues |
| LanguageTool (facultatif) | `correction/languagetool.ts` + `languagetool.rs` | serveur local, lancé par Virgule si on le demande (sans fenêtre, arrêté en quittant) ; résultats ajoutés à leur arrivée |

Une **règle Virgule** est une expression régulière au contexte étroit, avec un groupe
nommé `f` qui délimite la faute, des suggestions et des exemples fautifs et justes que
les tests vérifient tous. Le corpus de référence et le corpus de validation (phrases
nouvelles, écrites après les règles) mesurent la détection et les fausses alertes :
`npm run corpus`, `-- --validation`, `-- --grammalecte`.

La **fusion** (`fusionner` dans `signalement.ts`) réunit en une fiche les passages
identiques, ou qui se chevauchent entre sources différentes (ou dans une même source,
s'ils mènent à la même correction) ; elle compare les
corrections par le texte qu'elles produisent (deux sources d'accord : confiance haute),
préfère une règle précise à « mot inconnu », et laisse le style à part.

## Explications, style et outils

- **Guide de grammaire** (`src/lib/explications/guide.ts`) : fiches rédigées pour le
  projet. `explication(signalement, extrait)` choisit la fiche d'après l'identifiant de
  la règle de Grammalecte (expressions régulières) et, pour les homophones, d'après le
  mot fautif. La fiche se déplie sous le message.
- **« Pourquoi ? »** : la phrase de la faute (`phraseAutour`), le passage, les trois
  premières suggestions et le message partent vers l'IA avec `CONSIGNE_EXPLICATION`.
  Une seule explication à la fois ; même garde-fou que la relecture pour un service en
  ligne.
- **Règles de style Virgule** (`src/lib/correction/style.ts`) : répétitions proches et
  phrases longues, en signalements de la famille « style », source « virgule », fusionnés
  avec ceux de Grammalecte. Statistiques et indice de lisibilité de Kandel et Moles.
- **Outils** (`Outils.svelte`) : le fil d'analyse expose `conjuguer` (classe `Verb` de
  Grammalecte, à partir d'un infinitif ou d'une forme conjuguée), `synonymes`
  (thésaurus de Grammalecte) et `analyserMot` (lexicographe). Le clic droit sur un mot
  ouvre l'outil choisi ; un synonyme cliqué remplace le mot dans le texte.
- **Définitions** : `src-tauri/src/dictionnaire.rs` lit `dictionnaire.zip`, une archive de
  blocs triés dont il ne décompresse que celui du mot cherché. Le mot passe d'abord par
  `analyserMot`, qui donne l'infinitif ou le singulier ; `src/lib/dictionnaire/` calcule la
  clé (sans accent ni majuscule) et choisit les articles.

## Réglages

`src-tauri/src/reglages.rs` lit et écrit les fichiers (écriture dans un fichier
temporaire puis renommage, pour ne jamais laisser un fichier à moitié écrit).
`src/lib/reglages.svelte.ts` en garde une copie réactive pour l'interface. Changer de
raccourci passe par le Rust, qui l'enregistre auprès de Windows **avant** de
l'enregistrer dans le fichier : en cas d'échec, rien ne change. De même pour le
démarrage avec Windows (`demarrage.rs`) : la valeur « Virgule » de la clé `Run` de
l'utilisateur lance l'application avec `--arriere-plan` (fenêtre cachée).

## Accessibilité

- `src/lib/accessibilite.ts` : actions Svelte `piegeFocus` (dialogues : focus placé
  dedans, Tab gardé à l'intérieur, rendu à la fermeture) et `menuClavier` (menus aux
  flèches).
- Couleurs dans `src/app.css` : contrastes AA vérifiés pour le texte, les boutons et les
  cinq couleurs d'accent ; chaque famille de faute a aussi sa forme de trait.
- Animations coupées si Windows demande de réduire les animations.

## Mises à jour

`mises_a_jour.rs` s'appuie sur le module officiel `tauri-plugin-updater`. L'adresse et
la clé publique sont dans `plugins.updater` de `tauri.conf.json`. La fenêtre vérifie
3 secondes après le démarrage (si le réglage le permet) et annonce la nouvelle version
par une carte au centre (`src/lib/composants/MiseAJour.svelte`) : « Plus tard » ou
« Installer et relancer », puis progression ou erreur. La publication et la signature sont décrites dans
[VERSIONS.md](VERSIONS.md#clé-de-signature-des-mises-à-jour).

## Commandes et événements

| Commande (interface → Rust) | Rôle |
|---|---|
| `infos` | version, erreur de raccourci éventuelle, état de pause |
| `lire_reglages`, `enregistrer_reglages` | réglages |
| `lire_dictionnaire`, `enregistrer_dictionnaire` | dictionnaire personnel |
| `dictionnaire_etat`, `dictionnaire_telecharger`, `dictionnaire_supprimer`, `dictionnaire_chercher` | dictionnaire de définitions hors ligne |
| `remplacer`, `copier` | rendre le texte corrigé |
| `masquer`, `mettre_en_pause`, `quitter` | fenêtre et application |
| `ia_envoyer`, `ia_annuler` | demande à l'IA (réponse en flux par un canal), annulation |
| `ia_modeles` | liste des modèles (sert aussi à tester la connexion) |
| `detecter_materiel` | cartes graphiques, mémoire vive, Ollama installé |
| `ia_telecharger` | télécharge un modèle dans Ollama (avancement par un canal, annulable) |
| `ia_modele_charge` | le modèle est-il déjà en mémoire ? (pour annoncer un chargement) |
| `ouvrir_page_ollama` | ouvre la page de téléchargement d'Ollama (seules ses pages officielles sont permises) |
| `ia_enregistrer_cle`, `ia_cle_presente` | clé d'API dans le coffre de Windows (jamais relue par la fenêtre) |
| `lt_verifier`, `lt_tester` | analyse par un serveur LanguageTool local (adresse non locale refusée), test de connexion ; attend le serveur s'il est en train de démarrer |
| `lt_detecter` | Java et `languagetool-server.jar` trouvés pour le démarrage automatique |
| `ouvrir_page_languagetool` | ouvre la page officielle du serveur LanguageTool |
| `maj_verifier` | cherche une version plus récente (lit `latest.json` sur GitHub) |
| `maj_installer` | télécharge, vérifie la signature, installe et relance |

| Événement (Rust → interface) | Quand |
|---|---|
| `capture` | texte copié après le raccourci (`texte` vide si rien n'était sélectionné) |
| `fenetre-montree`, `fenetre-masquee` | pour charger ou libérer le moteur |
| `ouvrir-reglages` | menu de l'icône de notification |
| `pause` | changement d'état de la pause |
