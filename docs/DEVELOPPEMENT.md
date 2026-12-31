# Guide de développement

Tout ce qu'il faut pour installer, lancer, tester et modifier Virgule.
Voir aussi : [ARCHITECTURE.md](ARCHITECTURE.md) (comment le code est organisé) et
[VERSIONS.md](VERSIONS.md) (Git, versions et publication).

## Prérequis

| Outil | Version | Rôle |
|---|---|---|
| Windows | 10 ou 11 | seule plateforme prise en charge pour l'instant |
| [Node.js](https://nodejs.org) | 23.6 ou plus (24 conseillé) | interface, tests (Node lit le TypeScript directement) |
| [Rust](https://rustup.rs) | stable récent | partie système (Tauri) |
| Outils de compilation C++ de Visual Studio | — | exigés par Rust sous Windows ([prérequis Tauri](https://v2.tauri.app/start/prerequisites/)) |
| WebView2 | — | déjà présent sur Windows 10 et 11 à jour |

## Premiers pas

```powershell
git clone <adresse du dépôt> virgule
cd virgule
npm install
npm run tauri dev
```

Le premier lancement compile la partie Rust (quelques minutes) ; les suivants sont
rapides. La fenêtre s'ouvre, Virgule s'installe dans la zone de notification et le
raccourci Ctrl+Alt+R devient actif.

## Commandes

| Commande | Effet |
|---|---|
| `npm run tauri dev` | lance l'application, rechargée à chaque modification |
| `npm run dev` | lance seulement l'interface dans un navigateur (http://localhost:1420) ; pratique pour travailler l'interface, sans raccourci ni remplacement |
| `npm test` | tests de la logique et corpus de référence |
| `npm run corpus` | rapport détaillé sur le corpus (fautes manquées, fausses alertes) |
| `node outils/chasse.mjs textes.json` | chasse aux fausses alertes sur de gros textes justes (voir « Corpus ») |
| `npm run check` | vérification des types TypeScript et du code Svelte |
| `npm run mesurer-regles` | mesure chaque règle Virgule seule sur les corpus (`-- --wikipedia <textes.json>` pour Wikipédia) |
| `npm run catalogue` | réécrit [REGLES.md](REGLES.md), le catalogue des règles, à partir du code et des mesures |
| `npm run evaluer-ia -- qwen2.5` | note un ou plusieurs modèles Ollama sur le corpus (voir [MODELES-IA.md](MODELES-IA.md)) |
| `npm run tauri build` | construit l'installeur (dans `src-tauri/target/release/bundle`) |
| `cargo test` (dans `src-tauri`) | tests de la partie Rust |
| `cargo clippy --all-targets -- -D warnings` | analyse du code Rust |
| `cargo fmt` | mise en forme du code Rust |

Avant chaque commit : `npm run check`, `npm test`, et pour le Rust `cargo fmt`,
`cargo clippy` et `cargo test`. L'intégration continue refait ces vérifications sur
GitHub (voir `.github/workflows/ci.yml`).

## Organisation des dossiers

```
virgule/
├── src/                     interface (Svelte 5 + TypeScript)
│   ├── routes/+page.svelte  fenêtre principale : relie l'interface, le moteur et le Rust
│   ├── lib/correction/      logique de correction, sans interface (testée sous Node)
│   ├── lib/composants/      éditeur, fiche de faute, réglages
│   ├── lib/reglages.svelte.ts  réglages et dictionnaire partagés
│   └── app.css              couleurs, thèmes clair et sombre
├── static/
│   ├── analyse-grammalecte.js  analyse d'un paragraphe (partagée application / tests)
│   └── worker-grammalecte.js   fil d'analyse qui charge Grammalecte
├── src-tauri/               partie système (Rust)
│   ├── src/lib.rs           raccourci, commandes, icône de notification
│   ├── src/systeme.rs       accès à Windows : fenêtre active, touches, presse-papiers
│   └── src/reglages.rs      fichiers de réglages et de dictionnaire
├── vendor/grammalecte/      moteur Grammalecte, copié tel quel (voir vendor/PROVENANCE.md)
├── tests/
│   ├── unitaires/           tests de la logique
│   └── corpus/reference.json  phrases fautives et correctes de référence
├── outils/                  scripts : corpus, chargement du moteur sous Node, copie du moteur
├── ressources/              téléchargements, propres à chaque poste, ignorés par Git
│   ├── LanguageTool/        serveur (`LanguageTool-6.6`) et n-grammes (`ngrams-fr`)
│   └── Dictionnaires-sources/  Wiktionnaire, Lexique et `dictionnaire.zip`
└── docs/                    cahier des charges, feuille de route, bilans, guides
```

Tout ce qui est téléchargé pour Virgule va dans `ressources/`, jamais ailleurs sur le
disque ni dans le dépôt. Virgule trouve seule les n-grammes placés à côté du serveur : dans
les réglages, il suffit d'indiquer le dossier `ressources/LanguageTool`.

## Conventions

**Langue.** Tout est en français : noms de variables et de fonctions, commentaires,
messages de commit, documentation. Seuls les mots imposés par les outils restent en
anglais (`onMount`, `invoke`…).

**Textes de l'interface.** Le tutoiement, des phrases courtes, pas de jargon. Un
message d'erreur dit ce qui se passe et quoi faire.

**Code.**
- La logique (correction, fusion, filtres, historique) ne dépend pas de l'interface :
  elle vit dans `src/lib/correction` et se teste sans fenêtre.
- Les modules de logique s'importent avec leur extension `.ts` et n'utilisent que du
  TypeScript « effaçable » (pas d'`enum`, pas de paramètres-propriétés), pour que Node
  les exécute directement.
- Un commentaire explique le **pourquoi**, pas le quoi.
- Le texte de l'utilisateur ne doit **jamais** apparaître dans un journal ni quitter la
  machine sans action explicite (voir le cahier des charges, section 8).

**Grammalecte.** Le dossier `vendor/grammalecte` n'est jamais modifié : on règle le
moteur par ses options (`static/analyse-grammalecte.js`) et on complète ses résultats
dans `src/lib/correction`. Pour changer de version, voir plus bas.

**Accessibilité.** Tout doit rester utilisable au clavier ; chaque famille de faute a
une couleur **et** une forme de trait ; les boutons sans texte ont un `aria-label`.

## Tests

### Tests de la logique

Dans `tests/unitaires/`, avec le lanceur intégré de Node (`node:test`). Chaque module
de `src/lib/correction` a ses tests. Ajouter un test à chaque correction de défaut.

### Catalogue des règles

Toutes les règles écrites pour Virgule sont rangées dans `src/lib/correction/catalogue.ts` :
celles de `regles-virgule.ts`, celles de l'analyse de la phrase (`static/analyse-grammalecte.js`),
le style et les deux sources statistiques. Chaque règle y a un titre, une fiche du guide,
des exemples fautifs et justes, et une mesure (`src/lib/correction/mesures-regles.json`).
`tests/unitaires/catalogue.test.ts` refuse une règle du code absente du catalogue, une
fiche inconnue, des exemples qui ne passent plus, une règle sans mesure, et un
[REGLES.md](REGLES.md) pas à jour.

Pour ajouter une règle : l'écrire avec son `titre`, sa `fiche` et ses `exemples`
(dans `regles-virgule.ts`, ou dans le catalogue pour l'analyse de la phrase), ajouter
un cas dans un corpus, puis `npm run mesurer-regles -- --wikipedia <textes.json> --voir`
(relire chaque alerte) et `npm run catalogue`.

### Corpus de référence

`tests/corpus/reference.json` contient des phrases **écrites pour le projet** (aucune
n'est reprise d'un autre correcteur) :
- `fautes` : une phrase, le fragment fautif qui doit être signalé, et, si elle est sans
  ambiguïté, la correction attendue ;
- `correctes` : des phrases sans faute, qui ne doivent rien déclencher.

`npm run corpus` mesure trois taux : détection, bonne suggestion (la correction attendue
dans les trois premières) et fausses alertes. `tests/corpus.test.mjs` échoue si un taux
recule sous son seuil : **on relève les seuils à chaque progrès**, jamais l'inverse.

Deux autres corpus, au même format : `validation.json` (phrases écrites après les règles,
pour mesurer leur généralisation, `-- --validation`) et `difficile.json` (166 pièges
courants : homophones, participes, conjugaison, accords, `-- --difficile`). Les
corpus `externe.json` (`-- --externe`), `externe-2.json` (`-- --externe2`) et
`externe-3.json` (`-- --externe3`), ces deux derniers de niveau expert, viennent d'une
autre IA (Gemini) : ils mesurent ce que
Virgule rate sur des phrases que personne n'a vues en écrivant les règles. Chaque cas y
a été vérifié, car l'IA s'y trompait souvent. Ajouter
`--languagetool` mesure avec un serveur LanguageTool local.

`regles.json` (`-- --regles`) surveille les règles que les autres corpus n'exerçaient
pas : deux fautes par règle, et des phrases justes qui leur ressemblent. Comme il est
écrit pour ces règles, il ne dit rien de la qualité générale. Une règle nouvelle qu'aucun
corpus n'exerce y reçoit ses cas.

**Chasse aux fausses alertes.** `outils/chasse.mjs` analyse de gros textes déjà relus
(par exemple des articles de qualité de Wikipédia, au format `[{ "titre", "texte" }]`,
gardés hors du dépôt) et classe tout ce qui y est signalé, règle par règle, avec des
exemples. Sur un texte relu, presque chaque signalement est une fausse alerte : c'est la
mesure la plus directe du « bruit ». Première passe (120 articles, 6,4 millions de
caractères) : elle a fait taire les exposants typographiques (« XIXe », « 1er »), les
espaces insécables invisibles (« 50 000 ») et les noms propres répétés.

**Vraies fautes : WiCoPaCo.** Ce corpus public (Max et Wisniewski, LREC 2010) réunit les
corrections faites par les contributeurs de Wikipédia : la phrase avant et après. On le
télécharge hors du dépôt (`datasets-CNRS/wicopaco_phrases` sur Hugging Face, 242 Mo),
puis `python -I outils/wicopaco-extraire.py train.csv corrections.json` garde les
corrections d'un seul mot (73 000 environ) et `node outils/wicopaco.mjs corrections.json
--part dev|test [--n 2000] [--languagetool]` mesure. On n'écrit des règles qu'en lisant
la partie `dev` ; la partie `test` reste la mesure à l'aveugle. Deux catégories :
« mot inconnu » (chateau) et « mot existant » mal employé (ces/ses, situé/située) ;
dans la seconde, environ un tiers des « corrections » sont des retouches de style ou
des erreurs de Wikipédia, donc le taux y est sous-estimé.

Avant de garder une nouvelle règle Virgule, la passer aussi sur les milliers de phrases
d'exemple **correctes** du fichier `org/languagetool/rules/fr/grammar.xml` de LanguageTool :
elle ne doit s'y déclencher que sur de vraies fautes.

**Accord avec le sujet.** `accordsSujet` (dans `static/analyse-grammalecte.js`, pour
avoir le dictionnaire de Grammalecte sous la main) part de « être » (est, a été, doit
être…), remonte le groupe sujet jusqu'au début de la proposition, prend le nom
principal et vérifie le genre et le nombre du participe. Mesure : +12 fautes sur 100 au
banc (participe après être, à l'aveugle), 10 alertes sur 6,4 millions de caractères de
Wikipédia dont 8 à 9 vraies fautes, aucune sur les 9 292 phrases correctes de
LanguageTool.

**Homophones tranchés par le verbe.** `homophonesVerbe` (même fichier) regarde si la
phrase a déjà un verbe conjugué : sans verbe, « et » devant un participe ou un adjectif
est « est » ; avec un verbe sûr avant lui, « a » devant un complément est « à » ; « son »
devant un mot pluriel est « sont » ; « où » sans verbe après lui est « ou ». Un mot à la
fois nom et verbe compte comme nom après un article ; au moindre doute (relative,
subordonnée, incise, citation), la règle se tait. Mesure à l'aveugle (banc complet avec
mémoire statistique, graine 11) : total 74 % → 76 % ; ou/où 30 % → 47 %, son/sont 80 % →
84 % (a/à et et/est : +1 point, la mémoire statistique trouvait déjà ces cas) ; 2 alertes sur
51 255 phrases de Wikipédia (une vraie faute, un passage en catalan) ; sur les 9 292
phrases correctes de LanguageTool, 6 alertes, toutes de vraies fautes « a » → « à ».

Ajouts suivants : « est » → « et » quand la proposition a déjà un verbe sûr avant lui (sans
subordonnant, virgule, tiret ni mot interrogatif entre les deux ; pas après un nom qui
s'oriente, « la façade est du château »), ou quand un verbe conjugué le suit (« est
peut ») ; « et » → « est » après un pronom sujet (« celle-ci et cependant retirée ») ;
ces/ses dans quelques tournures figées. Graine 11 : et/est 30 % → 40 %, total 76 % → 77 % ;
ces/ses reste à 2 % (le banc les fabrique presque toujours ambiguës). Fausses alertes : 0
sur les phrases justes des deux bancs, 1 sur 51 255 phrases de Wikipédia (corrigée) ; sur
LanguageTool, les 4 alertes « est » → « et » tombent sur des phrases elles-mêmes fautives.

**Banc de fautes fabriquées.** `node outils/banc-fautes.mjs textes.json --n 100
[--ngrammes <dossier LanguageTool> <dossier ngrams-fr/fr>] [--exemples "<type>"]` prend
des phrases justes de Wikipédia sur lesquelles Virgule ne dit rien, y glisse une faute
d'un type connu (a/à, et/est, nom ou adjectif sans s, -é/-er, -nt oublié, lettres
inversées…) et donne, par type, le taux de fautes trouvées et bien corrigées. La bonne
réponse est toujours connue : la phrase d'origine. Les taux sont optimistes (une seule
faute dans une phrase juste) mais montrent les types de fautes les plus mal couverts.
Le type « ces / ses » donne souvent une phrase encore juste : il est ambigu par nature.

**Mémoire statistique.** `src/lib/correction/ngrammes.ts` signale un mot quand une
variante proche (a/à, ses/ces, singulier/pluriel, é/er…) est beaucoup plus fréquente
dans le même contexte de 3 mots, d'après les n-grammes français de LanguageTool
(`ngrams-fr-20150913.zip`, 1,8 Go, 3,2 Go décompressé, dans `ressources/LanguageTool/ngrams-fr`, hors du dépôt). Mesure de
décembre 2026 sur la partie `test` (réglages figés sur `dev`, seuil 6, mot d'origine
vu au moins 100 000 fois) : 20 fautes de plus sur 1 045 « mots existants », 4 alertes
sur 2 500 phrases de Wikipédia dont 3 vraies fautes. Couper les suites rares de la
table fait chuter la détection : il faut les comptages complets. Dans l'application,
c'est une option de l'analyse renforcée : la commande Rust `ngrammes_compter` lance une
fois Java avec l'outil `NGramStats` de LanguageTool pour toutes les suites d'un texte
(moins d'une seconde). Mesure : `node outils/ngrammes.mjs <cas.json> <textes.json>
<dossier LanguageTool> <dossier ngrams-fr/fr> [--exemples]`. Test sur les vraies
données : `LT_ESSAI=<dossier LanguageTool> cargo test -- --ignored ngrammes_vraies_donnees`.

**Langage courant.** 481 textes de Gemini et ChatGPT (messages, forums, travail, école),
347 fautes, 217 textes justes, hors du dépôt. Les textes de rang impair sont la moitié
aveugle : jamais lus, seulement comptés. Mesures du 23 décembre 2026 (modèle de langue activé) :

| | Trouvées / bien corrigées | Justes signalés à tort | dont moitié aveugle (97) |
|---|---|---|---|
| Première note, avant toute règle | 80 % / 70 % | 40 / 217 | 16 |
| Avec `registre.ts` | 80 % / 70 % | 20 / 217 | 9 |
| … et « langage familier » | 78 % / 69 % | 6 / 217 | 3 |
| … et les tournures courantes (`tournures`) | 85 % / 80 % | 20 / 217 | 9 |
| Avec LanguageTool, première note | 92 % / 87 % | 61 / 217 | 24 |
| Avec LanguageTool et `registre.ts` | 92 % / 87 % | 29 / 217 | 14 |
| … et « langage familier » | 89 % / 84 % | 9 / 217 | 6 |
| Avec LanguageTool et les tournures courantes | 93 % / 90 % | 29 / 217 | 14 |

Moitié aveugle seule, sans LanguageTool : 80 % / 67 % au départ, 81 % / 73 % avec les
tournures ; la moitié lue passe de 80 % / 74 % à 90 % / 89 %. Le vrai progrès est le premier.
Aucune alerte des nouvelles règles sur 51 255 phrases de Wikipédia.

**Deuxième corpus** (Copilot, Mistral, Perplexity, Qwen : 849 textes, 759 fautes, 300 textes sans
faute ; même partage dev/aveugle). Mesuré avant d'écrire la moindre règle d'après ces textes, puis
après. Virgule + modèle, trouvées / bien corrigées :

| | Deuxième corpus | dont moitié aveugle | Justes signalés |
|---|---|---|---|
| Avant le travail sur le langage courant | 83 % / 75 % | 82 % / 74 % | 63 / 300 |
| Règles tirées du premier corpus | 83 % / 77 % | 82 % / 76 % | 40 / 300 |
| Seuils du modèle et règles générales | 88 % / 83 % | 86 % / 81 % | 40 / 300 |
| … avec « langage familier » | 87 % / 82 % | 85 % / 80 % | 20 / 300 |
| Tri des suggestions et écriture des messages | 88 % / 85 % | 86 % / 82 % | 41 / 300 |
| … avec « langage familier » | 87 % / 83 % | 85 % / 81 % | 20 / 300 |
| Verbe et sujet, relecture après une faute claire | 89 % / 86 % | 86 % / 83 % | 41 / 300 |
| … avec « langage familier » | 88 % / 85 % | 85 % / 82 % | 20 / 300 |

Moitié aveugle du premier corpus : 81 % / 73 % → 87 % / 79 %. Leçon : une règle écrite d'après une
phrase se transfère peu ; un réglage du modèle ou un défaut de logique corrigé, beaucoup. Exemple :
`formeProposee` se taisait quand deux formes avaient le même écart d'accord (« signé », « signée ») ;
corrigé, WiCoPaCo gagne 16 vraies corrections et Wikipédia aucune alerte.
Piste abandonnée : accorder l'adjectif après « de » + nom pluriel (« de trucs important ») : 46 fausses
alertes sur Wikipédia (« une boucle de cheveux enlevée »), invisibles dans les petits corpus.

**Tri des suggestions** (`suggestions.ts`). Note d'une suggestion = distance entre les lettres, moins
0,08 × niveau de fréquence, moins 0,5 si le mot d'avant la réclame (`favorables`, calculé par
`static/analyse-grammalecte.js`). Réglé sur 832 vraies fautes de WiCoPaCo, vérifié sur 834 autres
jamais lues : bonne correction en première place 79 → 87 %, dans les trois premières 92 → 94 %.
Les fréquences (`frequences.json`, 20 780 mots, CC BY-SA 4.0) se régénèrent ainsi :

```bash
python -I outils/frequences.py lexique.tsv src/lib/correction/frequences.json
```

Piste écartée : faire départager les suggestions par CamemBERT : 87,4 → 88,6 % seulement à l'aveugle,
avec 30 bons choix cassés pour 40 gagnés, et environ 40 ms par mot.

**Verbe et sujet** (`accordsVerbe`, `static/analyse-grammalecte.js`). Trous trouvés sans lire la moitié
aveugle, avec un banc systématique : 25 sujets × 8 verbes × 5 tournures, chaque terminaison confondue
à l'oreille (1 620 phrases). Bonne correction : 75 → 92 %, sans fausse alerte. La seconde passe
(`seconde-passe.ts`) relit les phrases où une faute claire cachait la suite, et seulement elles.

**Vitesse.** Chaque ajout se mesure aussi en temps, sur le même PC, avant et après (moteur et
règles, sans modèle ni LanguageTool). 23 décembre 2026 : texte court jamais vu 4,4 → 3,8 ms ;
pendant la frappe (un paragraphe réanalysé tous les trois mots) 13 → 8 ms, au pire 43 → 28 ms.
Le gain vient de `memoriser` (`static/analyse-grammalecte.js`) : natures des mots et suggestions
des mots inconnus, 20 000 entrées au plus. Les tableaux rendus sont partagés : ne pas les modifier.

Pour ajouter un mot : `src/lib/correction/registre.ts` (noms, verbes en -er, marques, ou
abréviations réservées au langage familier). Écarter un mot trop proche d'une faute
courante (« meme » pour « même », « feat » pour « fait »).

**Progression entre versions.** Le graphique du README vient de `docs/progression.json`,
dessiné par `node outils/graphique-progression.mjs`. Chaque version étiquetée a été mesurée
sur les mêmes textes : les 543 fautes et 487 phrases justes des six corpus (style compris),
et 3 000 corrections de la moitié « test » de WiCoPaCo (1 500 mots inexistants, noms propres
écartés, et 1 500 mots existants ; dans l'ensemble, les deux sortes sont à parts presque
égales). « Modèle de langue » : homophones, plus accords dès la 1.6. Constat du 23 décembre
2026 : les règles écrites à la main signalent 211 des 543 pièges, mais 12 des 1 500 mots mal
employés. Les prochains progrès viendront donc surtout de textes réels, jamais vus
([corpus du langage courant](CORPUS-LANGAGE-COURANT.md)). À chaque version : ajouter une ligne
et redessiner.

**Modèle des homophones.** `src-tauri/src/modele.rs` charge CamemBERT
(`Xenova/camembert-base`, ONNX quantifié, 112 Mo) avec ONNX Runtime 1.32 chargé à
l'exécution (`ort`, `load-dynamic`) : l'exécutable n'importe aucune DLL de plus et
démarre même sans le modèle. Le modèle, `tokenizer.json` et `onnxruntime.dll` (tirée du
paquet PyPI officiel) sont téléchargés à la demande dans
`%LOCALAPPDATA%\io.github.nalro-ia.virgule\modeles\camembert-base`, empreintes SHA-256
vérifiées. Le mot est masqué et on compare `log P(variante) − log P(écrit)` ; seuil 5
(6 pour ces/ses) jusqu'au 23 décembre 2026, 2,5 depuis (voir plus bas), dans `src/lib/correction/homophones-modele.ts`. Mesures de décembre
2026 : banc graine 11, et/est 100 %, son/sont 100 %, a/à 95 %, ce/se 96 %, ou/où 80 %,
ces/ses 16 à 36 %, 0 fausse alerte ; 7 765 homophones de LanguageTool : 31 alertes, toutes
de vraies fautes ; 37 757 homophones de Wikipédia : 10 alertes dont 7 vraies fautes ;
WiCoPaCo (310 vraies fautes) : 37 % → 66 %. Environ 40 ms par homophone. Test sur le vrai
modèle : `MODELE_ESSAI=<dossier> cargo test --release -- --ignored modele_vrai`.

Seuil abaissé à 2,5 le 23 décembre 2026 (ces 3,2 ; ses 6 ; ou 2 ; ça 5 ; là 7), et trois paires
de plus : la/là (seulement là où « là » est possible, pour ne pas interroger le modèle à chaque
article), sa/ça, quand/quant. Dans un message court et plein d'autres fautes, l'écart est plus
faible que dans un article. Mesures : langage courant (deux corpus), 94 → 194 fautes trouvées sur
230, dont 51 → 101 sur 116 dans les moitiés aveugles ; 7 688 homophones de Wikipédia, tous seuils
à 2,5 : 18 alertes, dont 12 sur ces/ses (d'où leurs seuils plus hauts) et 4 vraies fautes ; 648
homophones des phrases justes de `tests/corpus` : aucune alerte.

Dix-neuf groupes et « c'est / s'est » ajoutés ensuite (non publié ; liste `GROUPES`), au seuil
commun de 2,5 (1,5 pour « voir »). Un groupe peut avoir trois formes (peu, peut, peux) : la meilleure est proposée.
Pour « c'est », seule la première lettre est masquée. Mesures avec le vrai code, sur ces seuls
groupes : fautes de WiCoPaCo, moitié jamais lue, 240 → 329 sur 385 (y compris les fautes de
groupes écartés), sans mauvaise correction ; sur les 1 500 mots mal employés, 9 fautes de plus
seulement, car ces fautes y sont rares ; 0 alerte sur les 487 phrases justes de `tests/corpus`
et les 1 330 textes corrigés du langage courant ; 1 671 mots de Wikipédia : 2 alertes, dont « en
tous cas » (admis, exclu depuis) et « peu[ven]t » (crochets, exclus depuis). Près d'une autre faute, le modèle peut accuser le mot juste (« Tu es
faim » → « fin ») : cet avis isolé ne bloque plus la correction voisine si deux sources la
donnent (`evidentes`, `corrections.ts`). Coût : environ 40 %
de questions en plus. Écartés : s'y, qu'elle, n'y et « plus tôt » (plusieurs jetons, trop
d'erreurs), censé/sensé (« sensé » a deux jetons, le modèle ne peut pas répondre en un passage),
sur/sûr, du/dû, mais/mes, sans/sens (trop fréquents pour le gain). Mesurer :
`HOMOPHONES_ESSAI=<questions.json>` avec le test `modele_vrai`.

**Accords vérifiés par le modèle.** Même modèle, commande `modele_accords`. Le moteur
Grammalecte donne les noms, adjectifs et participes de chaque phrase avec leurs autres
formes (`candidatsAccord`, `static/analyse-grammalecte.js`) ; le mot est masqué et deux
écarts sont calculés : sur le mot (`log P(autre forme) − log P(écrit)`) et sur l'accord
(somme des probabilités de tous les mots du vocabulaire portant chaque accord, d'après
`src-tauri/ressources/traits-camembert.bin`, refait par `node outils/traits-modele.mjs
<tokenizer.json>`). `src/lib/correction/accords-modele.ts` ne signale que si les deux
désignent la même forme : seuils 2 et 1,5 (aussi pour un mot découpé en plusieurs
jetons ; 4 et 3,5 après « de », « à », « sans »… où les deux nombres sont permis), et
garde-fous (participes après avoir, genre des personnes). Mesures du 22 décembre 2026 :
WiCoPaCo (1 500 vraies fautes jamais lues) 579 → 615 trouvées (38,6 → 41 %), 35 des 36
nouvelles bien corrigées, 5 alertes de plus sur les phrases corrigées ; 0 fausse alerte sur
les 593 phrases justes des corpus ; 800 phrases de Wikipédia neuves : 5 alertes dont 2
vraies fautes. Environ 40 ms par mot vérifié sur un i7-6700K (80 ms si le PC est
occupé), soit 8 à 18 s pour une page de 500 mots la première fois ; ensuite seules les phrases modifiées sont revues. Test sur
le vrai modèle : `MODELE_ESSAI=<dossier> cargo test --release -- --ignored accords_vrais`.

**Verbes vérifiés par le modèle.** Même commande et même double écart, avec les formes
verbales (bits 8 à 11 des traits : 3ᵉ personne du singulier, du pluriel, participe passé,
infinitif). `voisinsVerbe` (`static/analyse-grammalecte.js`) donne l'autre nombre au même
temps et les formes du même verbe qui sonnent ou s'écrivent presque pareil. Un nom après
un déterminant n'est pas interrogé. Seuils 2 et 1,5 (2,5 et 2,5 pour un mot découpé) ; pas
de changement de nombre après un nom collectif (« une foule de détails restait »). Règle
`modele_verbes`. Mesures du 23 décembre 2026 : WiCoPaCo à l'aveugle, 34 fautes de plus,
aucune en commun avec les accords, soit 649 sur 1 500 (43 %) pour les deux ; 0 alerte sur
les 593 phrases justes des corpus ; 900 phrases de Wikipédia neuves : 4 alertes dont 1
vraie faute. Environ 3 verbes par phrase, 30 ms chacun (60 ms si le PC est occupé) ; quand
un mot pose les deux questions, le passage du modèle sert deux fois.

**Ce que Virgule rate encore (24 décembre 2026).** 1 500 mots mal employés de la moitié
« dev » de WiCoPaCo, pris au-delà des corrections déjà lues : 755 trouvés avec le modèle de
langue, 745 ratés. Sur 150 ratés tirés au hasard et relus une fois (par une IA), 58 ne
sont pas des fautes vérifiables (style, variantes, faits), soit 39 % (± 8 points). Restent
environ 450 vraies fautes. Pour les 373 accords et verbes ratés, le motif :

- 147 : le modèle ne signale rien (l'écart d'accord est sous `ACCORD_MIN`). 44 de ces mots sont à
  la fois nom et adjectif (« deux affluent ») : `ecart_accord` y garde le plus prudent des deux
  calculs. Essayé : garder la lecture dominante n'en rattrape que 5 (voir plus bas) ;
- 82 : juste sous les seuils, et 26 nets mais retenus par un garde-fou. Baisser les seuils ne
  paie pas : à 1,2 et 1, 17 fautes de plus, mais les alertes passent de 5 à 10 sur 5 089 mots
  justes de Wikipédia ;
- 37 : mot jamais interrogé (« une », « un », « tel », « certaine » n'ont pas de candidat) ;
- 31 : la bonne forme n'est pas dans les choix ; 14 : participe après « avoir » ou pronominal.

Pour les petits mots (174), le modèle n'est interrogé que sur les groupes de `GROUPES` : les
fautes de frappe qui donnent un autre petit mot (pas / par, an / en, or / ou, ds / des) lui
échappent. Chiffre corrigé au passage : avec le modèle, 1.7 et 1.8 trouvent 47,2 % des mots mal
employés de la moitié « test », et non 46,4 % (mesure faite avant le dernier réglage des seuils).

**La compression du modèle coûte cher (24 décembre 2026).** Sur les 1 362 questions d'accord et de
verbe tirées de ces 1 500 cas (moitié « dev »), même calcul et mêmes seuils :

- modèle compressé actuel : 250 corrections justes, 12 autres ; modèle complet : 365 justes, 7 autres.
  Les justes que les règles ne voient pas passent de 74 à 138. Sur 1 254 mots de Wikipédia (écrits
  juste pour la plupart), 1 et 2 alertes : trop peu pour conclure, à refaire sur plus de mots ;
- la perte vient surtout des activations arrondies à 8 bits. Sur la moitié des questions, compressions
  simulées avec PyTorch : actuel 120 justes, complet 178, poids seuls en 8 bits 177 (par ligne) ou
  178 (par blocs de 32), poids en 4 bits 164 ;
- pistes sans intérêt : retirer de l'accord le début d'un mot coupé (« affluent » + « s »), noter les
  morceaux l'un après l'autre.

**Nouveau modèle (24 décembre 2026).** `outils/modele-camembert.py` range les poids en 8 bits (une
échelle par sortie, 113 Mo) ; ONNX Runtime les reconstitue en virgule flottante au chargement, et la
tête du modèle ne calcule que les places masquées (entrée « positions »). Mesures avec le vrai code,
mêmes seuils, ancien → nouveau (nouveaux groupes d'homophones compris) :

- moitié « test » : 717 → 767 trouvés sur 1 500 (47,8 → 51,1 %), 664 → 715 bien corrigés ; ensemble
  avec les pièges, pondérés de même : 73,7 → 75,4 %. Moitié « dev » : 755 → 814 ;
- alertes sur Wikipédia : accords 5 → 6 sur 5 089, verbes 4 → 5 sur 2 525 (plusieurs sont de vraies
  fautes) ; homophones ajoutés 0 → 0 ; phrases justes du dépôt 0 → 0 ;
- i7-6700K, phrase de 41 jetons : 44 → 37 ms ; chargement 0,4 → 1,0 s ; mémoire du processus d'essai
  670 → 719 Mo, avec une pointe brève à 1,4 Go au chargement ;
- écartés : `MatMulNBits` en 8 bits (aussi fidèle, mais 55 ms, ou 270 ms selon le réglage).

Les anciens modèles restent utilisables (`ANCIENS` dans `modele.rs`). `mettreAJourModele` le
remplace en arrière-plan 10 s après le démarrage, si l'option et la vérification des mises à jour
sont actives ; sinon, un bouton dans les réglages.

**Mots pris pour un autre (24 décembre 2026).** Commande `modele_surprises`, règle `modele_mots`
(`src/lib/correction/mots-modele.ts`). La phrase est lue une fois sans masque ; un mot étonne si sa
log-probabilité passe sous -0,02 (moins de 2 mots justes sur 100). Lui seul est ensuite masqué et
comparé aux mots du vocabulaire à une lettre près (écart 5 ; 6 si seul le pluriel change, et pour
ces/ses). Mesures avec le vrai code :

- moitié « test » : 767 → 826 trouvés sur 1 500 (55,1 %), 715 → 777 bien corrigés ; ensemble 77,3 %.
  Moitié « dev », qui a servi au réglage : 814 → 872 ;
- alertes : 0 sur 487 phrases justes du dépôt, 0 sur 772 du langage courant, 7 sur 1 496 phrases de
  Wikipédia ayant servi au réglage, 4 sur 1 500 neuves (au moins 2 vraies fautes) ;
- coût : une lecture par phrase, soit autant qu'un homophone ; dans l'application, 1,1 s pour 624 mots ;
- écarté : la même recherche pour les mots coupés en morceaux ou après une apostrophe (3 de plus).

**Seuils des accords revus pour le nouveau modèle (24 décembre 2026).** Mot découpé : 2 et 1,5 au
lieu de 2,5 et 2 ; part minimale 0,15 au lieu de 0,3 ; un mot nom ou adjectif peut changer de genre
s'il est collé à un nom (« la lèvre supérieur ») ou de rang (« les derniers pages »), écarts d'au
moins 3 ; pluriel plus facile après « une série de », « le nombre de » (3 et 2,5).

- moitié « dev » : 872 → 886 trouvés, 14 nouveaux tous bien corrigés ; moitié « test » : 826 → 837
  (55,8 %), 777 → 788 bien corrigés ; ensemble 77,7 % ;
- alertes : 0 sur les corpus et sur 776 phrases du langage courant ; 1 200 phrases neuves de
  Wikipédia (11 772 mots) : 11 → 16, dont 2 des 5 nouvelles sont de vraies fautes ;
- écarté : baisser le seuil après « de », « en », « à » (10 de plus au test, mais « entrée en
  fonctions » et « bateaux à aubes » signalés à tort) ; baisser ceux des verbes ou des mots
  étonnants (plus d'alertes que de fautes) ; tout changement de genre après un article ou « de »
  (« le poste de déléguée »).

**Noms propres inconnus (27 décembre 2026).** `nomInconnu` (`static/analyse-grammalecte.js`) : en
pleine phrase, un mot inconnu à majuscule n'est plus souligné, sauf s'il a les lettres d'un nom connu
(accent, lettre doublée) ou en diffère d'une seule lettre dans un mot long, ou s'il est tout près d'un
mot courant. LanguageTool seul ne le souligne pas non plus (`fusionner`).

- 4 263 phrases justes : 3 182 → 520 mots à majuscule soulignés ; autres mots inchangés (695) ;
- 900 phrases de Wikipédia : 452 → 211 touchées ; 265 phrases courantes : 13 → 12 ;
- prix payé, sur 1 500 vraies corrections de noms : 1 024 → 385 soulignées, 345 → 272 bien corrigées.

**Modèle entraîné sur des fautes (27 décembre 2026, publié avec la 1.10 : `modele-2`).** `outils/modele-camembert.py`
sait ajouter au graphe deux sorties, `fautes` et `gestes` ; la liste des gestes est dans les métadonnées
du fichier. Commande `modele_fautes`, source `src/lib/correction/fautes-modele.ts`, règles
`modele_fautes`, `modele_gestes`, `modele_ne`. Sans ces métadonnées (modèles précédents), la source se tait.
Elle se tait aussi là où une autre source a parlé (`DISCRETES` dans `signalement.ts`) : jamais de
doublon, jamais d'accord entre deux sources, donc jamais de correction d'office.

- seuils : faute 0,8 ; avance du mot proposé 1,5 ; geste 0,2 ;
- textes courants, moitié lisible (543 fautes) : 88,2 % bien corrigées avec le modèle actuel, 91,3 %
  avec le n° 23 seul pour tout ;
- moitié aveugle (563 fautes, une seule mesure) : 81,2 → 87,0 % ; textes justes touchés 22 → 28 sur 252 ;
- coût : 0,6 à 0,9 s de plus pour 30 phrases, mémoire inchangée (environ 530 Mo) ;
- WiCoPaCo, moitié « test », mesure faite une fois pour la 1.10, totaux seulement : 826 (1.9.0) → 913 trouvés
  sur 1 500 (60,9 %), 777 → 862 bien corrigés. Règles et anciennes sources seules, avec ce modèle : 861 ;
- un entraînement 16 fois plus long (n° 32, 31 décembre 2026) ne fait pas mieux : 91,2 % à alertes égales ;
- ces pourcentages ignorent les remarques de typographie. En les comptant (« au jour d'hui », « après midi »),
  avec les règles de la 1.10, la moitié lisible passe à 90,6 → 93,7 % ; textes justes touchés 35 → 43 sur 265 ;
- tests avec le vrai modèle : un par un (un seul environnement ONNX par processus) ;
- données d'entraînement, citées avec le modèle (CC BY-SA 4.0) : Wikipédia et `French_GEC` d'Isak Biderre
  (CC BY-SA 4.0), Tatoeba (CC BY 2.0 FR).

Pour ajouter un cas : une faute réelle et courante, une phrase naturelle, et sa
version correcte dans `correctes` si elle apporte quelque chose.

### Dictionnaire hors ligne

`outils/dictionnaire.py` fabrique `dictionnaire.zip` (32 Mo, en 45 s) à partir de deux
fichiers gardés dans `ressources/Dictionnaires-sources`, hors du dépôt ; leurs adresses sont en tête du script :

```
python -I -B -X utf8 outils/dictionnaire.py francais.jsonl.gz Lexique4.15.txt dictionnaire.zip
```

Couverture : 99,5 % des 5 000 mots les plus fréquents de Lexique, 98,5 % des 20 000
premiers. Sont écartés les noms propres, les formes fléchies et les citations datées
d'après 1920.

Pour publier une nouvelle version : la mettre dans une publication GitHub **à part**, avec
un nouveau nom (`dictionnaire-2`…), puis reporter l'adresse, la taille et l'empreinte
SHA-256 dans `src-tauri/src/dictionnaire.rs`. Cette publication ne doit jamais devenir la
« dernière » (`gh release create dictionnaire-2 --latest=false …`) : Virgule cherche ses
mises à jour dans la dernière publication. Vérification avec le vrai fichier :
`DICO_ESSAI=<dictionnaire.zip> cargo test -- --ignored dictionnaire_vrai`.

### Essais manuels

Ce qui ne se teste pas automatiquement (à refaire avant chaque version) :
1. Sélectionner un texte dans le Bloc-notes, Ctrl+Alt+R : la fenêtre s'ouvre avec le texte.
2. « Corriger l'évident », puis « Remplacer » : le texte corrigé remplace la sélection.
3. Rien de sélectionné : la fenêtre s'ouvre vide avec un message.
4. Dans un terminal : aucun Ctrl+C n'est envoyé.
5. Réglages : changer le raccourci, le thème ; relancer Virgule, ils sont conservés.
6. Pause (bouton ou menu de l'icône) : le raccourci n'agit plus.
7. IA : « Tout corriger » puis « Reformuler » ; annuler une modification, puis tout.
   « Traduire ▾ → En anglais » avec une faute restante : rappel, puis « Traduire quand
   même » ; aucune faute signalée sur l'anglais ; « Texte d'origine » ramène le français.
8. IA : Ollama arrêté → message clair ; « Arrêter » pendant une réponse.
9. Clé d'API : l'enregistrer, vérifier qu'elle apparaît dans le Gestionnaire
   d'identification de Windows (entrée « Virgule »), puis la supprimer.
10. Assistant : supprimer `assistant_vu` de `reglages.json` (ou « Relancer
    l'assistant ») ; vérifier la carte graphique et le palier détectés.
11. Téléchargement d'un petit modèle (Qwen 2.5 3B, 1,9 Go) depuis Réglages → IA,
    puis « Arrêter » sur un second.
12. Fiche de faute : déplier « La règle », puis « Pourquoi ? » (réponse de l'IA en flux).
13. Clic droit sur un mot : Synonymes (un clic remplace le mot), Conjuguer (« suis » →
    être), Analyser ; onglet Outils → Statistiques.
14. Réglages → Correction → Style : choisir un seuil de phrase longue ; la phrase est
    signalée.
15. Règles Virgule : « Se serait bien », « Dis-moi ou tu vas », « Ils se sont parlés »
    sont signalés, avec une fiche du guide.
16. Analyse renforcée : lancer un serveur LanguageTool local
    (`java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081`),
    l'activer dans Réglages → Correction, « Tester » ; serveur arrêté → message clair.
    Java 21 (Eclipse Temurin) suffit : `winget install EclipseAdoptium.Temurin.21.JRE`.
    Mesure : `npm run corpus -- --languagetool`. Démarrage automatique : cocher « Lancer
    le serveur automatiquement », indiquer le dossier décompressé → « Java trouvé » et
    « Serveur trouvé » ; le serveur démarre (processus java enfant de Virgule), la barre
    du bas passe à « LanguageTool actif » sans alerte ; décocher ou quitter Virgule
    l'arrête.
17. Accessibilité : tout faire au clavier (Tab, Maj+Tab, Entrée, Échap) ; à l'ouverture
    des réglages le focus entre dans la fenêtre et Tab y reste ; touche Menu sur un mot →
    menu des outils, flèches haut et bas ; lecteur d'écran (Narrateur, Ctrl+Win+Entrée)
    qui annonce les boutons et les fiches.
18. Apparence : couleur d'accent et taille du texte appliquées tout de suite, en clair et
    en sombre.
19. Démarrage avec Windows : cocher l'option, fermer la session, la rouvrir → icône
    présente, fenêtre cachée, raccourci actif ; décocher → plus de lancement.
20. Installeur (`npm run tauri build`, puis `src-tauri/target/release/bundle/nsis/`) :
    installation sans droits d'administrateur, raccourci du menu Démarrer,
    désinstallation propre depuis les paramètres de Windows.
21. Mises à jour : lancer une version plus ancienne que la dernière publiée → au bout
    de 3 secondes, carte « Nouvelle version disponible » → « Installer et relancer » →
    téléchargement, vérification de la signature, installation, redémarrage dans la
    nouvelle version. Sans installer d'ancienne version, une copie de développement
    peut se faire passer pour plus ancienne, avec un fichier de réglages à part
    contenant `{"version": "0.6.3", "identifier": "io.github.nalro-ia.virgule.essai"}` :
    `npm run tauri dev -- --config chemin/du/fichier.json`. L'identifiant différent
    évite le conflit avec le Virgule installé. Attention : « Installer et relancer »
    met vraiment à jour le Virgule installé.

## Mettre à jour Grammalecte

1. Télécharger la nouvelle extension Firefox depuis
   [addons.mozilla.org](https://addons.mozilla.org/fr/firefox/addon/grammalecte-fr/).
2. Remplacer le contenu de `vendor/grammalecte` par le dossier `grammalecte` de
   l'extension, sans rien y modifier.
3. Mettre à jour `vendor/PROVENANCE.md` (version, adresse, empreinte SHA-256).
4. Vérifier que les fichiers chargés dans `static/worker-grammalecte.js` et
   `outils/grammalecte-node.cjs` existent toujours.
5. `npm test` et `npm run corpus` : comparer les résultats avant de valider.

## Où sont les données de l'utilisateur

Dans `%APPDATA%\io.github.nalro-ia.virgule\` (les fichiers de l'ancien dossier
`fr.virgule.app` y sont repris au premier lancement) :
- `reglages.json` : réglages (un champ manquant reprend sa valeur par défaut) ;
- `dictionnaire.txt` : dictionnaire personnel, un mot par ligne, modifiable à la main.

Le modèle de langue, s'il est téléchargé, est dans
`%LOCALAPPDATA%\io.github.nalro-ia.virgule\modeles\` (« Supprimer le modèle du disque »
dans les réglages l'efface).

Supprimer ce dossier remet Virgule à zéro.
