# Contribuer à Virgule

Merci de l'intérêt que tu portes à Virgule ! Toute aide est bienvenue : signaler une
faute mal détectée, proposer une phrase pour le corpus, corriger un défaut, améliorer
l'interface ou la documentation.

## Signaler un problème

Ouvre un ticket (« Issue ») sur GitHub en choisissant le modèle adapté :
- **Faute non détectée ou fausse alerte** : donne la phrase exacte, ce que Virgule a
  signalé (ou non) et la bonne correction. Ne colle jamais un texte personnel ou
  confidentiel : écris une phrase d'exemple qui reproduit le problème.
- **Défaut** : ce que tu as fait, ce qui s'est passé, ce que tu attendais, ta version
  de Windows et de Virgule (affichée en bas à droite de la fenêtre).

## Proposer une modification

1. Lis le [guide de développement](docs/DEVELOPPEMENT.md) pour installer le projet.
2. Crée une branche depuis `main` (voir [VERSIONS.md](docs/VERSIONS.md)).
3. Fais ta modification, avec ses tests.
4. Vérifie : `npm run check`, `npm test`, et pour le Rust `cargo fmt`, `cargo clippy`,
   `cargo test` dans `src-tauri`.
5. Ajoute une ligne dans la section « Non publié » de `CHANGELOG.md`.
6. Ouvre une demande de fusion (« Pull Request ») qui explique le pourquoi.

## Règles du projet

- **Français partout** : code, commentaires, commits, documentation.
- **Rien de recopié** : ni règles, ni phrases de test, ni code venant d'un autre
  correcteur dont la licence ne le permet pas. Grammalecte (GPL v3) est utilisé tel
  quel, dans `vendor/`, sans modification.
- **Confidentialité** : le texte de l'utilisateur ne doit jamais être journalisé ni
  envoyé ailleurs sans une action explicite de sa part.
- **Licence** : en contribuant, tu acceptes que ta contribution soit publiée sous
  licence [GPL v3 ou ultérieure](LICENSE).

## Comportement

Sois courtois et bienveillant. Les critiques portent sur le code, jamais sur les
personnes. Les propos blessants ou discriminatoires ne sont pas acceptés.
