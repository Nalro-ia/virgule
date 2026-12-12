<p align="center"><img src="docs/images/logo.svg" width="96" alt="Logo de Virgule"></p>

<h1 align="center">Virgule</h1>

<p align="center">
Correcteur d'orthographe, de grammaire, de conjugaison et de style pour le français.<br>
Local, libre, et épaulé par un modèle d'IA de ton choix.
</p>

---

Tu sélectionnes un texte dans n'importe quelle application, tu appuies sur
**Ctrl+Alt+R**, tu corriges, et le texte corrigé remplace la sélection.

> **État : version 0.4, paliers matériels.** Correction locale au quotidien,
> relecture et reformulation par une IA locale (Ollama) ou en ligne, et un assistant
> qui choisit le modèle adapté à ton ordinateur. Voir la
> [feuille de route](docs/FEUILLE-DE-ROUTE.md).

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
  six tons. Chaque modification de l'IA peut être gardée ou annulée, et Virgule
  t'alerte si un chiffre, une date ou un lien a disparu.
  [Modèles conseillés](docs/MODELES-IA.md) : qwen2.5, gemma3:4b.
- **Adapté à ton ordinateur** : au premier lancement, Virgule détecte ta carte
  graphique et ta mémoire, conseille un modèle, t'aide à installer Ollama et
  télécharge le modèle pour toi.
- **Explications** : chaque faute renvoie à une fiche du guide (la règle, un exemple
  juste, un exemple fautif) ; « Pourquoi ? » demande à l'IA d'expliquer la faute dans ta
  phrase.
- **Outils** : conjugueur, synonymes, analyse d'un mot, statistiques et lisibilité ;
  clic droit sur un mot du texte pour y accéder. Répétitions et phrases longues signalées.
- **Détection renforcée** : des règles écrites pour Virgule complètent Grammalecte
  (ce/se, où, à, participes des verbes pronominaux…), et un serveur LanguageTool local
  peut s'ajouter en option. Les sources sont fusionnées en une seule liste.
- **Dictionnaire personnel**, règles désactivables, raccourci modifiable, pause.
- **Thème clair ou sombre**, utilisable entièrement au clavier.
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

Sur le [corpus de référence](tests/corpus/reference.json) (59 fautes courantes et
29 phrases correctes, écrites pour le projet) : **80 %** des fautes détectées,
**93 %** de bonnes suggestions, **aucune** fausse alerte. `npm run corpus` refait la
mesure.

## Documentation

| Document | Contenu |
|---|---|
| [Cahier des charges](docs/CAHIER-DES-CHARGES.md) | fonctions, architecture, choix techniques |
| [Feuille de route](docs/FEUILLE-DE-ROUTE.md) | versions et idées futures |
| [Guide de développement](docs/DEVELOPPEMENT.md) | installer, lancer, tester |
| [Architecture](docs/ARCHITECTURE.md) | organisation du code |
| [Versions](docs/VERSIONS.md) | Git, numéros de version, publication |
| [Contribuer](CONTRIBUTING.md) | signaler un problème, proposer une modification |
| [Journal des modifications](CHANGELOG.md) | ce qui change à chaque version |

## Démarrage rapide (développement)

Prérequis : Windows 10 ou 11, Node 23.6+, Rust stable, outils C++ de Visual Studio.

```powershell
npm install
npm run tauri dev
```

## Licence

Virgule est un logiciel libre sous licence **GPL v3 ou ultérieure** (voir [LICENSE](LICENSE)).

L'analyse repose sur [Grammalecte](https://grammalecte.net) d'Olivier R. (GPL v3),
fourni tel quel dans `vendor/` (voir [vendor/PROVENANCE.md](vendor/PROVENANCE.md)).
