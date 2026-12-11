# Journal des modifications

Toutes les modifications notables de Virgule sont consignées ici.

Le format suit [Tenir un journal des modifications](https://keepachangelog.com/fr/1.1.0/)
et le projet respecte la [gestion sémantique de version](https://semver.org/lang/fr/).
Avant la version 1.0, chaque version mineure (0.x) correspond à une étape de la
[feuille de route](docs/FEUILLE-DE-ROUTE.md).

## [Non publié]

## [0.1.0] — 2026-12-11

Prototype technique (étape 0). Bilan : [docs/BILAN-ETAPE-0.md](docs/BILAN-ETAPE-0.md).

### Ajouté

- Application Tauri 2 avec interface Svelte 5 et TypeScript.
- Moteur Grammalecte 2.3.0 en JavaScript, exécuté dans un fil d'analyse séparé.
- Raccourci global Ctrl+Alt+R : copie de la sélection dans n'importe quelle
  application, puis « Remplacer » pour coller le texte corrigé.
- Fenêtre principale : texte surligné par famille de faute, fiches avec suggestions,
  filtres par famille, « Ignorer », « Corriger l'évident ».
- Icône dans la zone de notification, instance unique, thème clair et sombre.
- Banc d'essai du moteur (`outils/essai-grammalecte.cjs`).
- Cahier des charges, feuille de route et bilan de l'étape 0.

[Non publié]: https://github.com/OWNER/virgule/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/OWNER/virgule/releases/tag/v0.1.0
