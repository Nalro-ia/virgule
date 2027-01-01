<p align="center"><img src="docs/images/logo.svg" width="96" alt="Logo de Virgule"></p>

<h1 align="center">Virgule</h1>

<p align="center">
Correcteur d'orthographe, de grammaire, de conjugaison et de style pour le français.<br>
Local, libre, et épaulé par un modèle d'IA de ton choix.
</p>

<p align="center">
<a href="https://github.com/Nalro-IA/virgule/releases/latest"><img src="https://img.shields.io/github/v/release/Nalro-IA/virgule?label=version&color=7c5cff" alt="Dernière version"></a>
<img src="https://img.shields.io/badge/Windows-10%20%C2%B7%2011-0f121a" alt="Windows 10 et 11">
<img src="https://img.shields.io/badge/licence-GPL%20v3-0f121a" alt="Licence GPL v3">
<img src="https://img.shields.io/badge/t%C3%A9l%C3%A9m%C3%A9trie-aucune-0f121a" alt="Aucune télémétrie">
</p>

<p align="center">
<a href="https://github.com/Nalro-IA/virgule/releases/latest"><b>Télécharger pour Windows</b></a>
· <a href="#installation">Installation</a>
</p>

---

Tu sélectionnes un texte dans n'importe quelle application, tu appuies sur
**Ctrl+Alt+R**, tu corriges, et le texte corrigé remplace la sélection.

> **État : version 1.10.1**, 1er janvier 2027 : la majuscule oubliée après « ! » et « ? » est
> signalée, et « Il on mangé » est bien corrigé (« Ils ont »). La 1.10.0 a apporté un
> **modèle de langue entraîné sur des fautes** (option), qui trouve plus d'accords, de verbes et de mots mal employés, et le « ne » oublié.
> Il remplace l'ancien tout seul après la mise à jour. Les noms propres inconnus ne sont plus
> soulignés. Voir le
> [journal des modifications](CHANGELOG.md) et la [feuille de route](docs/FEUILLE-DE-ROUTE.md)
> pour la suite.
>
> **L'extension navigateur** corrige ce que tu écris sur le web (Gmail, Outlook,
> LinkedIn, formulaires) en passant par Virgule installé sur ton PC : ton texte ne part
> vers aucun serveur, et aucun port réseau n'est ouvert. Elle est facultative, son code
> est ouvert, et elle ne lit jamais les mots de passe, cartes bancaires, codes ni les
> sites de banque. Pour l'instant elle s'installe à la main : voir
> [extension/LISEZMOI.md](extension/LISEZMOI.md).

<p align="center">
<img src="docs/images/capture-correction.jpg" width="720" alt="Fenêtre de Virgule : un courriel avec cinq fautes soulignées et, à droite, la fiche « Se → Ce » ouverte avec son explication">
</p>
<p align="center">
<img src="docs/images/capture-conjugaison.jpg" width="720" alt="Outil de conjugaison ouvert sur le verbe « envoyer » depuis un clic droit dans le texte">
</p>

## Pourquoi Virgule

- **Gratuit, sans limite** : pas d'abonnement, pas de compte, pas de nombre de mots ou
  de caractères imposé. Tu corriges un message de trois lignes ou un rapport entier.
- **Local** : la correction tourne sur ton PC. Avec une IA locale (Ollama), rien ne
  quitte ta machine ; sans IA, Virgule fonctionne aussi.
- **Libre** : le code est public (GPL v3), sans télémétrie ni publicité.
- **Partout** : dans n'importe quelle application Windows avec Ctrl+Alt+R, et sur le
  web avec l'extension pour Chrome et Edge.

Seules limites, liées aux outils et non au prix : l'extension analyse jusqu'à 50 000
caractères par zone de texte, et si tu choisis une IA en ligne payante (OpenAI,
Mistral…), ses propres tarifs et limites s'appliquent.

## Installation

1. Ouvre la [dernière version](https://github.com/Nalro-IA/virgule/releases/latest) et
   télécharge `Virgule_X.Y.Z_x64-setup.exe` dans « Assets » (environ 7 Mo).
2. Lance-le. L'installation se fait pour ton compte seulement, sans droits
   d'administrateur.
3. **Windows peut afficher « Windows a protégé votre ordinateur ».** L'installeur n'est
   pas encore signé par un certificat payant : clique sur **Informations
   complémentaires**, puis **Exécuter quand même**. Le code est public et chaque
   installeur est construit par GitHub à partir de ce code.
4. Au premier lancement, un assistant présente le raccourci et t'aide à choisir une IA
   (facultative).

**Mises à jour** : Virgule vérifie au démarrage si une nouvelle version existe et te
propose de l'installer. Chaque mise à jour est **signée** : Virgule refuse tout fichier
dont la signature ne correspond pas à la clé du projet. Rien n'est installé sans ton
accord, et la vérification se désactive dans Réglages → Général.

Windows 10 ou 11 (64 bits). Une IA locale demande [Ollama](https://ollama.com) ; voir
les [modèles conseillés](docs/MODELES-IA.md) selon ton ordinateur.

## Fonctions

- **Partout sous Windows** : un raccourci sur un texte sélectionné, puis « Remplacer ».
  Ctrl+C et Ctrl+V restent les tiens ; le presse-papiers est restauré.
- **Fautes classées par famille** (orthographe, grammaire, conjugaison, typographie,
  style), chacune avec sa couleur et sa forme de soulignement.
- **Fiches claires** : explication, suggestions triées, « Ignorer », « Ne plus
  signaler cette règle », « Ajouter au dictionnaire ».
- **« Corriger l'évident »** : applique d'un coup les corrections sûres, sans toucher
  aux cas ambigus.
- **Modifications surlignées en vert**, annulation et rétablissement (Ctrl+Z, Ctrl+Y),
  retour à l'original.
- **IA de ton choix** : Ollama sur ton PC, ou tout service compatible OpenAI (LM Studio,
  Mistral, OpenAI…). « Tout corriger » relit sans reformuler ; « Reformuler » propose
  six tons ; « Traduire » passe le texte en anglais, espagnol, allemand ou italien, et
  inversement. Chaque modification de l'IA peut être gardée ou annulée, et Virgule
  t'alerte si un chiffre, une date ou un lien a disparu.
  [Modèles conseillés](docs/MODELES-IA.md) : qwen2.5, gemma3:4b.
- **Adapté à ton ordinateur** : au premier lancement, Virgule détecte ta carte
  graphique et ta mémoire, conseille un modèle, t'aide à installer Ollama et
  télécharge le modèle pour toi.
- **Explications** : chaque faute renvoie à une fiche du guide (la règle, un exemple
  juste, un exemple fautif) ; « Pourquoi ? » demande à l'IA d'expliquer la faute dans ta
  phrase.
- **Dictionnaire hors ligne** (option, 32 Mo) : 358 000 mots avec définitions, exemples,
  prononciation, étymologie et fréquence.
- **Outils** : conjugueur, synonymes, analyse d'un mot, statistiques et lisibilité ;
  clic droit sur un mot du texte pour y accéder. Répétitions et phrases longues signalées.
- **Détection renforcée** : des règles écrites pour Virgule complètent Grammalecte
  (ce/se, où, à, participes des verbes pronominaux…), et un serveur LanguageTool local
  peut s'ajouter en option. Les sources sont fusionnées en une seule liste.
- **Modèle de langue** (option, 132 Mo) : un petit modèle (CamemBERT) tranche les
  homophones (et/est, a/à, ou/où, son/sont, on/ont, ce/se, ces/ses, c'est/s'est…), vérifie les
  accords et les verbes, et repère les mots pris pour un autre en lisant toute la phrase. Il tourne sur ta machine, sans Internet une fois téléchargé.
- **Dictionnaire personnel**, règles désactivables, raccourci modifiable, pause,
  démarrage avec Windows.
- **Thème clair ou sombre**, couleur d'accent et taille du texte au choix ; utilisable
  entièrement au clavier, contrastes conformes WCAG AA, compatible avec les lecteurs
  d'écran.
- **Confidentialité** : aucune télémétrie ; avec Ollama, rien ne quitte ta machine.
  Les clés d'API sont rangées dans le coffre de Windows.

| Raccourci | Action |
|---|---|
| Ctrl+Alt+R | corriger la sélection (dans n'importe quelle application) |
| Ctrl+E | corriger l'évident |
| Ctrl+Maj+E | tout corriger avec l'IA |
| Ctrl+Entrée | remplacer la sélection d'origine |
| Ctrl+Z / Ctrl+Y | annuler / rétablir |
| Ctrl+, | réglages |
| Échap | masquer la fenêtre |

## Qualité mesurée

<picture>
<source media="(prefers-color-scheme: dark)" srcset="docs/images/progression-sombre.svg">
<img src="docs/images/progression-clair.svg" width="760" alt="Fautes trouvées, de la version 0.2 à la 1.10 : de 62 à 98 % sur nos 543 pièges du français, de 36 à 61 % sur 1 500 mots mal employés dans Wikipédia">
</picture>

**En bref, pour la version 1.10.0 :**

- **99,6 %** des mots mal tapés sont trouvés, et la bonne correction est parmi les trois
  premières 9 fois sur 10.
- **98 %** de nos 543 pièges du français (accords, conjugaison, homophones, style) sont
  trouvés, contre 62 % pour la première version mesurée.
- **0 fausse alerte** sur les 487 phrases justes des mêmes corpus. Un bon correcteur doit
  aussi savoir se taire.

### Sur de vraies fautes

3 000 corrections faites par des contributeurs de Wikipédia
([WiCoPaCo](docs/DEVELOPPEMENT.md)), jamais lues pour écrire les règles. C'est la mesure la plus sévère, et celle que nous cherchons à faire monter.

| | Mots mal tapés (1 500) | Mots mal employés (1 500) | Ensemble |
|---|---|---|---|
| Virgule 0.2 (moteur Grammalecte seul) | 99,6 % | 36 % | 68 % |
| Virgule 1.6.0 + modèle de langue | 99,6 % | 43 % | 71 % |
| Virgule 1.7.0 et 1.8.0 + modèle de langue | 99,6 % | 47 % | 73 % |
| Virgule 1.9.0 + modèle de langue | 99,6 % | 55 % | 77 % |
| Virgule 1.10.0 | 99,6 % | 39 % | 69 % |
| **Virgule 1.10.0 + modèle de langue** | **99,6 %** | **61 %** | **80 %** |

« Mal employé » : le mot existe, mais pas à sa place (« une ville situé »). Le gain
de la 1.10.0 vient surtout du modèle, entraîné cette fois sur des fautes. Sur des messages et courriels
courants jamais lus (563 fautes), la bonne correction est proposée 87 fois sur 100, contre 81 avec
l'ancien modèle. En échange, il fait plus de remarques à tort : 28 textes justes touchés sur 252, au
lieu de 22. Ce qu'il est seul à voir reste « à vérifier », jamais corrigé d'office.

**Pourquoi 61 % et pas 90 % ?** Juste avant la 1.9.0, nous avons classé 745 corrections que Virgule laissait passer, sur
1 500 autres prises dans la moitié que nous avons le droit de lire, et fait relire par une IA 150
d'entre elles. Environ **4 sur 10 ne sont pas des fautes** qu'un correcteur peut voir :
retouches de style (« fut » → « est »), variantes admises, faits à connaître (« au nord-est » → « au nord-ouest »).
Voici ces 745 corrections par type ; les vraies fautes parmi elles sont notre liste de travail :

| Ce que Virgule ratait avant la 1.9.0 | Part des 745 | Exemple |
|---|---|---|
| Accords (genre, nombre) | 34 % | « traversée par deux affluent » |
| Petits mots confondus ou mal tapés | 23 % | « élus directement pas l'assemblée » |
| Verbes (personne ou forme) | 16 % | « trois lignes du métro traverse » |
| Un mot pris pour un autre | 14 % | « participèrent avec enthousiaste » |
| Temps du verbe (retouches de style) | 7 % | « il fut » → « il est » |
| Accents et majuscules | 5 % | « À coté, un hangar » |

La 1.9.0 et la 1.10.0 en rattrapent une partie, surtout les accords et les petits mots. Le modèle de langue y
vérifie aussi « peu / peut », « donc / dont », « voir / voire », « c'est / s'est »… Sur 385
vraies fautes de ces mots, jamais lues, Virgule en trouve 86 %, contre 62 % dans la 1.8.0.

### Corriger sans abîmer

393 textes courts (481 fautes) et 117 textes justes, passés dans la vraie application avec le
modèle de langue et LanguageTool, puis corrigés d'un clic avec « Corriger l'évident ».

| | 1.7.0 | **1.8.0** |
|---|---|---|
| Textes abîmés par une mauvaise correction | 10 | **0** |
| Textes justes modifiés à tort | 2 sur 117 | **0 sur 117** |
| Textes devenus parfaits en un clic | 152 | **188** |
| Fautes trouvées | 85 % | **90 %** |

Ces textes ont servi à trouver les défauts corrigés dans la 1.8.0 : sur des textes jamais vus,
il reste de rares erreurs et le gain est plus petit.

### Sur les messages de tous les jours

1 106 fautes dans des SMS, courriels, avis et devoirs écrits par six IA à notre demande
([consigne](docs/CORPUS-LANGAGE-COURANT.md)). La moitié n'est jamais lue pour écrire les
règles : c'est elle qui est donnée ici, avec le modèle de langue et le réglage
« Langage familier ».

| Moitié jamais lue | Fautes trouvées | Bien corrigées |
|---|---|---|
| Premier corpus (190 fautes) | 88 % | 82 % |
| Second corpus (373 fautes) | 87 % | 84 % |

Il reste des textes justes signalés à tort dans ce langage : 6 sur 155 dans la moitié
jamais lue du second corpus.

### Sur les pièges du français

Six corpus de phrases vérifiées une à une, avec les réglages par défaut. « Bonne
suggestion » : la correction attendue est parmi les trois premières proposées.

| Corpus | Fautes / phrases justes | Fautes détectées | Grammalecte seul | Bonne suggestion | Fausses alertes |
|---|---|---|---|---|---|
| [Référence](tests/corpus/reference.json) | 64 / 32 | **98 %** | 80 % | 94 % | **0** |
| [Validation](tests/corpus/validation.json) | 20 / 30 | **100 %** | 30 % | 100 % | **0** |
| [Pièges courants](tests/corpus/difficile.json) | 166 / 84 | **98 %** | 83 % | 99 % | **0** |
| [Externe n° 1](tests/corpus/externe.json) | 51 / 122 | **92 %** | 37 % | 100 % | **0** |
| [Externe n° 2](tests/corpus/externe-2.json) (expert) | 120 / 110 | **98 %** | 52 % | 97 % | **0** |
| [Externe n° 3](tests/corpus/externe-3.json) (expert) | 122 / 109 | **99 %** | 50 % | 94 % | **0** |

Les trois premiers corpus sont écrits pour le projet ; les autres viennent d'une autre IA
(Gemini). Leurs fautes manquées ont servi à écrire de nouvelles règles : ces chiffres
montrent les progrès, mais ne sont plus une mesure à l'aveugle. Pour cela, il y a les vraies
fautes ci-dessus. `npm run corpus` refait la mesure (`-- --externe3`, `-- --grammalecte`,
`-- --languagetool` avec un serveur local lancé).

**Aide-nous à progresser** : une faute que Virgule rate, une phrase juste qu'il signale à
tort ? [Ouvre un ticket](https://github.com/Nalro-IA/virgule/issues) avec la phrase.

## Documentation

| Document | Contenu |
|---|---|
| [Cahier des charges](docs/CAHIER-DES-CHARGES.md) | fonctions, architecture, choix techniques |
| [Feuille de route](docs/FEUILLE-DE-ROUTE.md) | versions et idées futures |
| [Guide de développement](docs/DEVELOPPEMENT.md) | installer, lancer, tester |
| [Architecture](docs/ARCHITECTURE.md) | organisation du code |
| [Versions](docs/VERSIONS.md) | Git, numéros de version, publication |
| [Corpus du langage courant](docs/CORPUS-LANGAGE-COURANT.md) | fournir de nouveaux textes pour mesurer Virgule |
| [Contribuer](CONTRIBUTING.md) | signaler un problème, proposer une modification |
| [Journal des modifications](CHANGELOG.md) | ce qui change à chaque version |

## Démarrage rapide (développement)

Prérequis : Windows 10 ou 11, Node 23.6+, Rust stable, outils C++ de Visual Studio.

```powershell
npm install
npm run tauri dev
```

## Licence

Virgule est un logiciel libre sous licence **GPL v3 ou ultérieure** (voir [LICENSE](LICENSE)),
avec des [conditions supplémentaires](CONDITIONS-SUPPLEMENTAIRES.md) prévues par son
article 7 : la mention d'auteur doit être conservée, une version modifiée doit porter
un autre nom et le nom « Virgule » n'est pas cédé. Créé par Orlan (Nalro-IA).

L'analyse repose sur [Grammalecte](https://grammalecte.net) d'Olivier R. (GPL v3),
fourni tel quel dans `vendor/` (voir [vendor/PROVENANCE.md](vendor/PROVENANCE.md)).

Le dictionnaire hors ligne, téléchargé à part, est tiré du
[Wiktionnaire](https://fr.wiktionary.org) (ses contributeurs, extraction par
[wiktextract](https://kaikki.org/frwiktionary/)) et de [Lexique 4](https://www.lexique.org)
(B. New, C. Pallier et al.). Il est diffusé sous licence
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr), comme ses sources.
Le modèle de langue, téléchargé à part, est tiré de
[CamemBERT](https://huggingface.co/almanach/camembert-base) (Inria, licence MIT), puis entraîné sur
des phrases de [Wikipédia](https://fr.wikipedia.org) et de
[French_GEC](https://www.kaggle.com/datasets/isakbiderre/french-gec-dataset) d'Isak Biderre (CC BY-SA 4.0),
et de [Tatoeba](https://tatoeba.org) (CC BY 2.0 FR). Il est diffusé sous licence CC BY-SA 4.0.
La liste de fréquences qui trie les suggestions (`src/lib/correction/frequences.json`), tirée
de Lexique 4, est sous la même licence.
