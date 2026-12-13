# Extension Virgule pour Chrome et Edge

L'extension corrige ce que tu écris dans les zones de texte des sites web, en passant par
Virgule installé sur ton ordinateur. Ton texte ne quitte jamais ton PC. La conception
complète est dans [docs/EXTENSION.md](../docs/EXTENSION.md).

État : **version d'essai** (0.2). Elle corrige les grandes zones de texte (`textarea`)
et les éditeurs riches (Gmail, Outlook, LinkedIn…). Les exclusions renforcées (cartes,
codes, sites de banque) arrivent ensuite.

## L'installer à la main (pour l'essayer)

1. Dans Virgule : **Réglages › Général › Extension navigateur**, coche « Corriger aussi
   dans Chrome et Edge ».
2. Dans Chrome, ouvre `chrome://extensions` (dans Edge : `edge://extensions`).
3. Active le **mode développeur** (interrupteur en haut à droite dans Chrome, à gauche
   dans Edge).
4. Clique sur **Charger l'extension non empaquetée** et choisis ce dossier `extension`.
5. Épingle l'icône Virgule (pièce de puzzle › épingle).

## L'utiliser

Sur un site, clique sur l'icône Virgule :

- **Corriger sur cette page** : seulement pour cet onglet, jusqu'à ce que tu le recharges ;
- **Toujours corriger sur ce site** : le navigateur te demande l'accord pour ce site
  seulement ; tu peux le retirer à tout moment avec « Ne plus corriger sur ce site ».

Les fautes sont soulignées dans la couleur de leur famille (orthographe en rouge,
grammaire en bleu, conjugaison en violet). **Clique sur un mot souligné** : une bulle
explique la faute et propose les corrections ; un clic sur l'une d'elles remplace le mot
(Ctrl+Z l'annule), « Ignorer » la masque jusqu'au rechargement de la page. Échap ferme
la bulle. Une pastille en bas à droite de la zone donne
le nombre de fautes, ou explique ce qui manque (« Ouvre Virgule pour corriger »).

## Fichiers

| Fichier | Rôle |
|---|---|
| `manifest.json` | description de l'extension ; la clé publique fixe son identifiant |
| `fond.js` | service de fond, seul à parler à Virgule (messagerie native) |
| `popup.html`, `popup.js`, `popup.css` | fenêtre de l'icône : état de Virgule, choix des sites |
| `contenu.js` | injecté dans les pages activées : souligne les fautes de la zone où l'on écrit, bulle de correction |
| `commun.js` | constantes et messages partagés |
