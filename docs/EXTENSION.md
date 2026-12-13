# Extension navigateur — conception

État : **conception validée le 13 décembre 2026** (messagerie native, Chrome et Edge
d'abord, boutiques plus tard). Étapes 1 à 4 faites : la liaison avec Virgule, et
une extension à installer à la main (soulignement, bulle, éditeurs riches, exclusions).

L'extension corrige ce que tu écris sur le web (courriels, formulaires, réseaux sociaux)
en s'appuyant sur Virgule installé sur ton PC. Elle doit inspirer confiance, y compris à
quelqu'un qui ne connaît rien à l'informatique : chaque choix ci-dessous part de là.

## Promesses (affichées telles quelles aux utilisateurs)

1. **Ton texte ne quitte jamais ton ordinateur.** L'extension le passe à Virgule, sur ton
   PC, et à rien d'autre. Aucun serveur, aucun compte, aucune statistique.
2. **Elle ne lit que le champ où tu écris**, et seulement sur les sites où tu l'as activée.
   Elle ne voit ni le reste de la page, ni ton historique, ni tes autres onglets.
3. **Elle ne lit jamais** un champ de mot de passe, de carte bancaire, de code de
   vérification ou d'IBAN, même sur un site activé.
4. **Elle est facultative.** Virgule marche sans elle ; on la désactive ou la supprime en
   un clic, et rien ne reste derrière.
5. **Son code est ouvert**, dans le même dépôt que Virgule, sous la même licence.

## Comment elle parle à Virgule : la messagerie native

Deux façons existent pour qu'une extension parle à un programme installé :

| | Petit serveur local (port réseau) | **Messagerie native** (choisie) |
|---|---|---|
| Principe | Virgule écoute sur `127.0.0.1:port` | le navigateur lance un petit programme de Virgule et lui parle directement |
| Port réseau ouvert | oui (local, mais visible) | **aucun** |
| Qui peut parler à Virgule | toute page ou programme du PC qui trouve le port (il faut un jeton) | **seulement l'extension Virgule**, vérifiée par le navigateur |
| Utilisé par | Grammarly (vers ses serveurs) | KeePassXC, 1Password, Bitwarden |

La messagerie native est le choix des gestionnaires de mots de passe, justement parce
qu'elle n'ouvre aucune porte. Fonctionnement :

```
Page web ──(texte du champ)──▶ Extension ──messagerie native──▶ virgule.exe (pont)
                                                                    │ canal nommé Windows
                                                                    ▼ (local, sans réseau)
                                                               Virgule (en cours)
                                                    Grammalecte · règles · LanguageTool
```

- Le pont, c'est `virgule.exe` lui-même : lancé par le navigateur (premier argument
  `chrome-extension://…/`), il ne démarre ni fenêtre ni moteur et sert seulement de relais.
  Il transmet au Virgule déjà ouvert par un **canal nommé** Windows réservé à
  l'utilisateur (`\\.\pipe\virgule-extension-<nom>`, accès limité au propriétaire, clients
  distants refusés), puis renvoie les fautes. Un seul exécutable à installer et à signer.
- Nom d'enregistrement : `io.github.nalro_ia.virgule`. Identifiant de l'extension :
  `ppdgmincolhjajpnpmhiniokidkapbho`, fixé par la clé publique de son `manifest.json`.
- Le navigateur n'autorise le relais qu'à l'identifiant de **notre** extension (liste
  `allowed_origins` du fichier d'enregistrement). Une autre extension ou une page web ne
  peut pas s'en servir.
- L'enregistrement (une clé dans `HKEY_CURRENT_USER`, sans droits administrateur) se fait
  quand l'utilisateur coche « Extension navigateur » dans les réglages de Virgule, et
  s'efface quand il la décoche ou désinstalle Virgule (crochet `src-tauri/installeur.nsh`).
- Virgule fermé : l'extension affiche « Ouvre Virgule pour corriger » et ne fait rien
  d'autre.

## Permissions demandées, expliquées simplement

| Permission | Ce que le navigateur affiche | Pourquoi |
|---|---|---|
| `nativeMessaging` | « Communiquer avec des applications natives coopérantes » | parler à Virgule sur ton PC |
| `storage` | (rien) | retenir la liste des sites activés |
| `activeTab` + `scripting` | (rien) | agir sur l'onglet **quand tu cliques** sur l'icône |
| accès à un site (facultatif) | demandé site par site, quand tu l'actives | corriger sur ce site sans recliquer à chaque fois |

**Pas** d'accès « à toutes les données de tous les sites » à l'installation : c'est le
message qui fait peur, et nous n'en avons pas besoin. L'extension demande l'accès à un
site seulement quand tu l'actives sur ce site, et tu peux le retirer à tout moment.

## Ce que voit l'utilisateur

- Sur un site pas encore activé : rien. Un clic sur l'icône Virgule propose « Corriger sur
  ce site » (une fois, ou toujours).
- Sur un site activé : les fautes du champ en cours sont soulignées comme dans Virgule ;
  un clic sur un mot souligné ouvre une petite bulle avec la correction et « Pourquoi ? ».
- Un petit bouton près du champ ouvre le texte dans Virgule (IA, traduction, outils).

## Champs jamais lus

Un champ est ignoré, même sur un site activé, s'il est :

- de type `password`, ou dans un formulaire de connexion ;
- marqué `autocomplete` de paiement (`cc-number`, `cc-csc`, `cc-exp`…) ou de code à usage
  unique (`one-time-code`) ;
- nommé ou décrit comme carte, CVV, IBAN, code, PIN, mot de passe (`name`, `id`, `placeholder`,
  `aria-label`) ;
- très court et à une seule ligne (moins de 3 mots) : rien à corriger.

Les sites de banque et de paiement connus sont exclus d'office, même si l'utilisateur les
active par erreur.

## Navigateurs et publication

1. **Chrome et Edge** d'abord (même code, Manifest V3), puis **Firefox**.
2. Publication sur les boutiques officielles : la revue des boutiques rassure. Le Chrome
   Web Store demande des frais d'inscription uniques de 5 $ (à la charge d'Orlan) ; les
   boutiques d'Edge et de Firefox sont gratuites.
3. Code dans `extension/` du dépôt Virgule.

## Messages échangés

Longueur sur 4 octets (petit-boutiste), puis JSON, sur les deux liaisons.

| Demande | Réponse |
|---|---|
| `{"type":"ping"}` | `{"ok":true,"version":"1.2.0"}` |
| `{"type":"analyse","texte":"…"}` | `{"signalements":[…]}` (positions en UTF-16, sans les conseils de style) |

Erreurs : `{"erreur":"…"}` avec `virgule-ferme`, `desactivee`, `trop-long` (plus de
50 000 caractères), `delai-depasse` (20 s), `origine-refusee`, `message-illisible`,
`message-inconnu`, `analyse-impossible`.

## Étapes

1. ✅ Pont dans `virgule.exe`, canal nommé dans Virgule, réglage « Extension navigateur ».
2. ✅ Extension minimale (`extension/`, version 0.1) : activer un site, souligner les fautes
   d'un `textarea`. Mode d'emploi : [extension/LISEZMOI.md](../extension/LISEZMOI.md).
3. ✅ Bulle de correction, champs `contenteditable` (Gmail, Outlook web, LinkedIn), surlignés
   par l'API CSS Custom Highlight sans modifier la page.
4. ✅ Exclusions (mots de passe, cartes, codes, banques), dans `extension/exclusions.js`,
   testées en automatique et sur une page piège dans Chrome.
5. Page « Confidentialité » claire, publication sur les boutiques.
