# Git, versions et publication

## Numéros de version

Virgule suit la [gestion sémantique de version](https://semver.org/lang/fr/) :
`MAJEUR.MINEUR.CORRECTIF`.

- Avant la 1.0, **chaque version mineure correspond à une étape** de la
  [feuille de route](FEUILLE-DE-ROUTE.md) : 0.1 prototype, 0.2 noyau de correction,
  0.3 IA, etc.
- Un correctif sans nouvelle fonction incrémente le dernier chiffre (0.2.1).

Le numéro est écrit à **deux endroits**, à changer ensemble :
- `package.json` (lu aussi par `src-tauri/tauri.conf.json`) ;
- `src-tauri/Cargo.toml` (puis `cargo check` met à jour `Cargo.lock`).

## Branches

| Branche | Rôle |
|---|---|
| `main` | toujours stable : chaque commit y passe les vérifications ; chaque version y est étiquetée |
| `etape-N-sujet` | travail d'une étape (exemple : `etape-1-noyau`), fusionnée dans `main` quand l'étape est terminée |
| `correctif-sujet` | correction d'un défaut, fusionnée dès qu'elle est prête |

Une fois sur GitHub, la fusion dans `main` passe par une demande de fusion (pull
request), qui déclenche l'intégration continue.

## Messages de commit

En français, au présent, une première ligne courte qui dit ce que fait le commit :

```
Ajoute le dictionnaire personnel

Les mots ajoutés depuis une fiche ne sont plus signalés. Ils sont
enregistrés dans dictionnaire.txt, modifiable à la main.
```

Un commit = un changement cohérent, qui laisse le projet en état de marche.

## Étiquettes

Chaque version publiée porte une étiquette annotée `vX.Y.Z` sur `main` :

```powershell
git tag -a v0.2.0 -m "Version 0.2.0 — noyau de correction (étape 1)"
```

`git tag -n` liste les versions ; `git checkout v0.1.0` permet de revenir à l'état
exact d'une version.

## Publier une version

1. Toutes les vérifications passent (`npm run check`, `npm test`, `cargo clippy`,
   `cargo test`) et les essais manuels du [guide](DEVELOPPEMENT.md#essais-manuels).
2. Le numéro de version est changé aux deux endroits.
3. `CHANGELOG.md` : la section « Non publié » devient `[X.Y.Z] — date`.
4. Pour une fin d'étape : un bilan dans `docs/BILAN-ETAPE-N.md`.
5. Commit « Version X.Y.Z », fusion dans `main`, étiquette `vX.Y.Z`.
6. Sur GitHub : `git push --follow-tags`. L'étiquette déclenche le workflow
   **Publication** (`.github/workflows/publication.yml`) : il construit l'installeur, le
   signe pour les mises à jour et prépare une version en **brouillon** avec
   `latest.json`.
7. Vérifier le brouillon sur GitHub (installeur, `.sig`, `latest.json`, texte), puis
   « Publish release ». Les Virgule installés (1.0.1 et suivantes) proposent alors la
   mise à jour, par une carte au centre de la fenêtre.

### Clé de signature des mises à jour

Les mises à jour automatiques sont signées (module `tauri-plugin-updater`). La clé
publique est dans `src-tauri/tauri.conf.json` ; la clé privée et son mot de passe sont
gardés **hors du dépôt** (gestionnaire de mots de passe), et donnés à GitHub une seule
fois, dans Settings → Secrets and variables → Actions :

| Secret | Contenu |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | contenu du fichier de clé privée |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | son mot de passe |

Perdre la clé privée empêche toute mise à jour des copies déjà installées : il faudrait
publier un nouvel installeur avec une nouvelle clé et demander une réinstallation.

## Publication publique

Le dépôt est public depuis le 12 décembre 2026 (version 1.0.0). Points vérifiés avant :

- [x] licence GPL v3 (`LICENSE`) et crédits de Grammalecte
- [x] journal des modifications, guides de développement et de contribution
- [x] intégration continue
- [x] icône propre au projet
- [x] identifiant d'application définitif : `io.github.nalro-ia.virgule`
- [ ] disponibilité du nom « Virgule » vérifiée (GitHub, marque)
- [x] adresse du dépôt dans `CHANGELOG.md` (Nalro-IA/virgule)
- [x] captures d'écran dans le README
- [ ] installeur testé sur une machine propre (testé sur la machine de développement)
