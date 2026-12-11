# Virgule

Correcteur d'orthographe, de grammaire, de conjugaison et de style pour le français.
Il fonctionne sur ton poste, et pourra s'appuyer sur un modèle d'IA local ou en ligne.

Tu sélectionnes un texte dans n'importe quelle application, tu appuies sur
**Ctrl+Alt+R**, tu corriges, et le texte corrigé remplace la sélection.

> **État : prototype (version 0.1).** La correction locale par Grammalecte fonctionne ;
> l'IA arrive à la version 0.3. Voir la [feuille de route](docs/FEUILLE-DE-ROUTE.md).

## Documentation

- [Cahier des charges](docs/CAHIER-DES-CHARGES.md) : fonctions, architecture, choix techniques
- [Feuille de route](docs/FEUILLE-DE-ROUTE.md) : versions et idées futures

## Développement

Prérequis : Windows 10 ou 11, Node 20+, Rust stable, WebView2.

```powershell
npm install
npm run tauri dev
```

| Commande | Rôle |
|---|---|
| `npm run tauri dev` | lance l'application en mode développement |
| `npm run tauri build` | construit l'installeur |
| `npm run check` | vérifie les types TypeScript et Svelte |
| `node outils/essai-grammalecte.cjs` | banc d'essai du moteur : détection, vitesse, mémoire |

### Organisation

```
src/                 interface (Svelte 5 + TypeScript)
  lib/moteur.ts      dialogue avec le fil d'analyse, fusion, « corriger l'évident »
  routes/+page.svelte fenêtre principale
static/
  worker-grammalecte.js  fil d'analyse : fait tourner Grammalecte hors de l'interface
src-tauri/           partie système (Rust)
  src/lib.rs         raccourci global, icône de notification, commandes
  src/systeme.rs     Windows : fenêtre active, touches simulées, presse-papiers
vendor/grammalecte/  moteur Grammalecte 2.3.0 (voir vendor/PROVENANCE.md)
outils/              scripts de développement
docs/                cahier des charges, feuille de route
```

## Licence

Virgule est un logiciel libre sous licence **GPL v3 ou ultérieure**.

L'analyse repose sur [Grammalecte](https://grammalecte.net) d'Olivier R. (GPL v3),
fourni tel quel dans `vendor/`.
