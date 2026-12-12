# Bilan de l'étape 6 — finition 1.0

12 décembre 2026. Versions **1.0.0** et **1.0.1**, publiées le même jour. Voir l'étape 6 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Accessibilité : clavier, lecteur d'écran, contrastes AA (6.2) | ✅ focus gardé dans les dialogues, menus au clavier, contrastes vérifiés par calcul |
| Réglages complets (4.8, 6.3) | ✅ démarrage avec Windows, couleur d'accent, taille du texte, mises à jour |
| Démarrage automatique avec Windows (4.1, P2) | ✅ clé `Run` de l'utilisateur, fenêtre cachée |
| Mises à jour automatiques, désactivables (7.1, 8) | ✅ signées, installées seulement sur accord |
| Installeur (9.1 : moins de 30 Mo) | ✅ NSIS en français, 7,3 Mo, sans droits d'administrateur |
| Installeur signé (11) | ⏸️ reporté : pas de certificat payant pour la 1.0 (voir plus bas) |
| Intégration continue : construction de l'installeur (9.2) | ✅ workflow « Publication » sur étiquette, version en brouillon |
| Documentation (11) | ✅ README (installation, captures), publication, architecture, essais 17 à 21 |
| Publication de la 1.0 sur GitHub (11) | ✅ dépôt public, 1.0.0 puis 1.0.1 publiées le 12 décembre 2026 |

## Essais sur le Virgule installé

Faits avec l'installeur, sur la machine d'Orlan :

- installation sans droits d'administrateur, entrée dans les programmes de Windows et
  dans le menu Démarrer ;
- reprise des réglages de l'ancien identifiant ;
- clavier : Ctrl+, ouvre les réglages, focus visible, Maj+Tab reste dans la fenêtre,
  Entrée et Échap ;
- apparence : thème, accent et taille du texte appliqués tout de suite ;
- démarrage avec Windows : la valeur est bien écrite dans le registre.

Mise à jour de bout en bout, vérifiée après la publication de la 1.0.0 : une copie
de Virgule réglée en 0.6.3 a annoncé la 1.0.0, l'a téléchargée, a vérifié sa
signature et l'a installée, puis Virgule a redémarré en 1.0.0 avec ses réglages.

Non vérifiés : le lancement réel à l'ouverture de session, la touche Menu et le
Narrateur.

## Mesures

| Mesure | Résultat |
|---|---|
| Corpus de référence : fautes détectées (62) | **98 %** (79 % avec Grammalecte seul) |
| Corpus de référence : bonnes suggestions | 94 % |
| Fausses alertes (32 + 30 phrases justes) | **0** |
| Corpus de validation : fautes détectées (20) | 100 % |
| Taille de l'installeur | 7,3 Mo (objectif : moins de 30 Mo) |

Tests automatiques : 70 tests TypeScript, 13 tests Rust.

## Choix faits pendant l'étape

- **Mises à jour signées plutôt qu'installeur signé.** Un certificat de signature de
  code coûte environ 100 à 400 € par an. La 1.0 sort donc sans, avec une explication dans le
  README pour l'alerte de Windows. En revanche, chaque mise à jour est signée avec une
  clé propre au projet (module officiel de Tauri) : Virgule refuse tout fichier dont la
  signature ne correspond pas. C'est la vraie garantie d'intégrité, et elle est
  gratuite. La clé privée est gardée hors du dépôt.
- **Publication en brouillon.** Le workflow prépare la version GitHub mais ne la rend
  pas visible : la publication reste un geste manuel.
- **Identifiant définitif `io.github.nalro-ia.virgule`**, bâti sur le compte GitHub du
  projet. Les réglages de l'ancien dossier `fr.virgule.app` sont repris une fois.
- **Installation par utilisateur** : pas de droits d'administrateur, et le module de
  mise à jour peut remplacer les fichiers sans demander d'élévation.
- **Démarrage avec Windows sans dépendance** : écriture directe dans la clé `Run` de
  l'utilisateur, avec un argument qui garde la fenêtre cachée.

## Correctifs depuis la 0.6.0

Issus des essais manuels faits avec Orlan sur un vrai texte :

- règle « où » : nuit, semaine, mois, heure, fois… (0.6.1) ;
- répétitions : formes d'être et d'avoir ignorées (0.6.1) ;
- synonymes accordés au pluriel (0.6.1) ;
- conseils de style en gris discret, après les fautes (0.6.2) ;
- seconde passe Grammalecte pour l'accord du verbe (« Les enfant dorme ») (0.6.3) ;
- règle « à » devant une date ou une heure (« déplacé a jeudi ») (1.0.0) ;
- mises à jour annoncées par une carte au centre de la fenêtre, au lieu d'un bandeau
  qui restait caché ; bouton « Installer et relancer » réparé (1.0.1) ;
- conditions supplémentaires de la licence et section « À propos » (1.0.1).

La 1.0.0 garde les deux défauts de l'annonce des mises à jour : elle ne propose pas
la 1.0.1 d'elle-même, il faut l'installer une fois à la main. Les versions suivantes
s'annoncent normalement à partir de la 1.0.1.

## Publication

Deux problèmes ont été corrigés à la première publication : le réglage de
signature passé en JSON sur la ligne de commande était mal lu (il est maintenant
dans `src-tauri/tauri.publication.conf.json`), et le secret de la clé privée était
incomplet (il est envoyé depuis le fichier de clé, sans copier-coller).

## Ce qu'il reste après la 1.0

- Demander une signature gratuite pour projets libres (SignPath), une fois le dépôt
  public.
- Tester LanguageTool avec un vrai serveur (Java absent de la machine de test).
- Élargir les corpus avec de vrais textes.
- Les idées de la [feuille de route](FEUILLE-DE-ROUTE.md#idées-futures-après-la-10).
