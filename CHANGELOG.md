# Journal des modifications

Toutes les modifications notables de Virgule sont consignées ici.

Le format suit [Tenir un journal des modifications](https://keepachangelog.com/fr/1.1.0/)
et le projet respecte la [gestion sémantique de version](https://semver.org/lang/fr/).
Avant la version 1.0, chaque version mineure (0.x) correspond à une étape de la
[feuille de route](docs/FEUILLE-DE-ROUTE.md).

## [Non publié]

## [1.10.1] — 2027-01-01

### Corrigé
- Majuscule oubliée au milieu d'un paragraphe : Virgule ne la voyait qu'après un point. Il la signale
  aussi après « ! » et « ? » (« Ça va ? j'arrive »), et après un nom propre ou un nombre suivi d'un point.
  Les minuscules justes restent acceptées (« Viens ! dit-elle », « Ah ! quel dommage »).
- Quand l'espace manque aussi (« là-haut!j'ai vu »), la correction met l'espace et la majuscule d'un coup.
- « Il on mangé » : « Ils ont mangé » passe en tête, et non plus « Il ont mangé ». « Elle on dit oui »
  est signalé (« Elles ont »), à vérifier.

## [1.10.0] — 2026-12-31

### Ajouté
- Nouveau modèle de langue, entraîné sur des fautes : mot fautif (« le marcher » → « marché »), trait
  d'union ou apostrophe oubliés, et « ne » oublié (règle à part, que l'on peut désactiver). Toujours
  « à vérifier », jamais corrigé d'office. Si l'option est active, Virgule le télécharge seul après la
  mise à jour ; l'ancien sert en attendant.
- Sept règles : « il ny a plus » (n'y), « comment est ce que » (est-ce), « ces gens la sont » (gens-là),
  « demain après midi » (après-midi), « il ne reste plus qu'a finir » (qu'à), « avec impatiente »
  (impatience), « ci joint » (ci-joint).

### Amélioré
- Noms propres : en pleine phrase, un nom inconnu (« Stoyanov », « University Press ») n'est plus
  souligné, sauf s'il ressemble beaucoup à un nom ou à un mot connu (« Mitterand », « Marseile »).
- Le modèle de langue voit plus de fautes d'accord : « les derniers pages », « la lèvre supérieur »,
  « une série de contrepet ». Un nom de personne (« le poste de déléguée ») garde son genre.

### Corrigé
- « Plus qu'a finaliser » était corrigé en « finalisé » au lieu de « qu'à finaliser ».
- Un texte ancien avec des « s longs » (« ſa ») empêchait le modèle de langue de vérifier le reste.

## [1.9.0] — 2026-12-24

### Ajouté
- Le modèle de langue vérifie d'autres homophones : c'est et s'est, voir et voire, donc et dont,
  peu, peut et peux, tout et tous, par et part, leur et leurs, près et prêt, parti et partie,
  voie et voix, quelque et quelques, cour et cours, mer et mère, fin et faim, pris et prix…
  Une faute qu'il est seul à voir reste « à vérifier », jamais corrigée d'office.
- Mots pris pour un autre : le modèle de langue repère le mot qui étonne dans la phrase et propose
  le mot voisin d'une lettre (« considérée comme nue ébauche » → « une », « élus directement pas
  l'assemblée » → « par »). Toujours « à vérifier », jamais corrigé d'office. Demande le nouveau modèle.

### Amélioré
- Modèle de langue plus sûr (113 Mo) : avec lui et le repérage des mots pris pour un autre,
  Virgule trouve 55 % des mots mal employés de notre test sur Wikipédia, contre 48 % avec l'ancien,
  pour une lecture de plus par phrase. Si l'option est active, Virgule le télécharge seul après
  la mise à jour ; l'ancien sert en attendant. Quand la vérification des mises à jour est désactivée, un bouton
  le propose dans les réglages.

## [1.8.0] — 2026-12-23

### Ajouté
- Tournures fautives : « l'outil que j'ai besoin » (dont), « c'est de cela dont je parle » (que),
  « la raison pour laquelle que », « je sais pas c'est quoi », « remédier ce problème »,
  « ressembler son père », « je lui ai aidé », « convenu à un prix », « plus grand comme moi ».
- Mots pris l'un pour l'autre : infraction et effraction, différent et différend, recouvert et
  recouvré, fatiguant et fatigant, « en négligent », balade et ballade, repère et repaire…
- Expressions : « pas le tant », « coup de point », « à sa fin », « d'or et déjà », « hors paire »,
  « rien avoir avec », « de mauvaise augure », « au dépend de », « une fois pour toute »…
- Homophones : donc et dont, voir et voire, faim et fin, mer, mère et maire, temps et tant,
  plutôt et plus tôt, sans et sens, cou et coup, cœur et chœur, poing et point, champ et chant,
  seau, saut et sceau, pain et pin, air et aire, tente et tante, balai et ballet, hors et or…
- Mots coupés en deux par erreur : « par fois », « sur tout », « bien tôt », « près que ».

### Corrigé
- « Corriger l'évident » abîmait certaines phrases. Il attend maintenant l'avis de toutes les
  sources avant chaque passage et ne touche plus à un mot sur lequel elles ont hésité.
  Quand plusieurs corrections existent, il applique la première seulement si deux sources sont
  d'accord, et uniquement en grammaire et en conjugaison.
- « Une bonne fois », « ma fois préférée » : « foi » n'est plus appliqué d'office.
- « Lucas a bien récupérer » ne devient plus « Lucas à bien récupéré ».
- Corrections fausses : « elle c'est trompée » (s'est trompée), « elles c'est perdues » (se sont),
  « je vous serez reconnaissant » (serais ou serai, au choix), « tu es faim » (as), « il ni a plus »
  (n'y), « il sans moque » (s'en), « de le conservé » (conserver), « rez de chaussé »
  (rez-de-chaussée), « la porte et le volet sont ouverte » (ouverts), et « ni lui ni elle ne sera
  élu », qui est juste.
- « Aucune faute détectée » ne s'affiche plus tant que l'analyse n'est pas finie.
- Un mot de plus de 30 lettres ne bloque plus l'analyse pendant 3 secondes.

## [1.7.0] — 2026-12-23

### Ajouté
- Verbes vérifiés par le modèle de langue (même option, sans nouveau téléchargement) :
  singulier ou pluriel (« les ouvriers, venus de loin, **travaille** ») et formes que l'on
  confond (« un disque, **enregistrer** à Londres », « crée » et « créé », « sortit » et
  « sorti »). Toujours signalés « à vérifier », jamais corrigés d'office.

- Réglage « Langage familier » (éteint par défaut) : accepte « j'ai pas », « t'as vu » et les
  abréviations des messages (tkt, bcp, mdr…). Les vraies fautes restent signalées.

- Fautes de tous les jours : « elle ma dit » (m'a), « sa fait » (ça), « es ce que » (est-ce),
  « la réunion c'est bien passé » (s'est), « nous somme » (sommes), « prés du » (près),
  « à bien été » (a), « on a tout ranger » (rangé), « avons choisis un » (choisi), « les
  guides nous on expliqué » (ont), « je confirme que je serais » (serai).
- Accords : « il a mangé les pomme », « les justificatifs manquant », « les abonnements
  deviennent trop chère ».
- Petits mots vérifiés par le modèle de langue : « la » et « là », « sa » et « ça », « quand » et
  « quant » s'ajoutent à et/est, a/à, ou/où…
- Écriture des messages comprise : « jspr » (j'espère), « jsuis », « jveux », « jai », « slt », « tjrs »,
  « pk », « ya », « c trop bien » (c'est), « g faim » (j'ai), « on c pas vu » (s'est)…
- « tu la reçu » (l'as), « ses dommage » et « ces trop bien » (c'est), « elle ses rendu compte »
  (s'est), « il on dit » (ils ont), « il faut qu'on se voit » (voie), « la fin du moi » (mois),
  « la situation c'est améliorée » (s'est).

### Modifié
- Verbe et sujet : « le chat des voisins mangent », « c'est eux qui range », « les enfants lui parle »,
  « il le rangé », « vous m'avait dit » (avez)… Une faute claire (« Jai pas dormis ») n'empêche plus
  de voir la suivante dans la même phrase.
- Fautes du quotidien : « facile à préparé », « mon fils a commencer », « tout le mondes », « la mise à
  jours », « 10 minute », « beaucoup de chose », « un peu stressant, mai ça va », « Léa ma prêté »,
  « on ce rejoint », « quant tu veux », « S'est l'heure », « Ces vraiment gentil », « Mais voisins »,
  « Tas vu », « à l'heur », « Suit à votre lettre », « déjà près, on y va ».
- Quand « Ces vraiment gentil » devient « C'est », Virgule ne propose plus en même temps
  « gentils ».
- Accords : « une voiture blanche et cher », « tout la maison », « les voisines se sont trompé », « mes
  camions, je les ai vendue », « les voitures qui sont réparé », « du camion vendue hier », « le voisin a
  réparer le portail ».
- « T'a vu » (T'as), « tu et » (tu es), « je ne c'est pas » (sais), « mes parents mon dit » (m'ont),
  « il nous a invité » (invités), « très exigent » (exigeant).
- Mots mal écrits : la bonne correction arrive bien plus souvent en première place, grâce à la
  fréquence des mots (« duex » → deux, et non due) et au mot d'avant (« je vien » → viens). Accents,
  « œ » et apostrophes oubliés mieux retrouvés (« greve », « soeur », « lecole »).
- Modèle de langue : deux fois plus de petits mots confondus trouvés dans les messages courts, sans
  fausse alerte de plus. Quand Grammalecte hésite, la forme choisie par le modèle passe devant.
- Plus rapide : les mots déjà analysés et leurs suggestions sont gardés en mémoire. Pendant la
  frappe, une analyse passe d'environ 13 à 8 ms.
- Meilleures suggestions : « elle serai » → serait, « les documents que tu as demander » →
  demandés. Une faute corrigée aide à voir la suivante (« elle c'est trompé » → s'est trompée).
- Mots de tous les jours reconnus : dispo, notif, stp, slides, checker, Teams, Excel…
- Virgule devant « mais » et heures « 18 h 30 » : signalées seulement en typographie stricte.
- LanguageTool : trois remarques de goût retirées (« les prix ont explosé », « voir le
  match », « des personnages très différents »).
- Première mesure sur le langage courant : textes justes signalés à tort divisés par deux
  (40 → 20 sur 217), 6 avec le langage familier.

### Documentation
- README : graphique de progression depuis la version 0.2, mesure sur 3 000 vraies fautes, et
  consigne pour fournir des textes du langage courant.

## [1.6.0] — 2026-12-23

### Ajouté
- Accords vérifiés par le modèle de langue (option déjà présente, sans nouveau
  téléchargement) : « de deux **manière** », « né à Lyon et **décédée** à Paris ». Une
  correction n'est proposée que si le modèle répond deux fois la même chose ; elle est
  signalée « à vérifier » et arrive au fur et à mesure sur un long texte.
- « ne » oublié dans la négation : « je sais pas » (je ne sais pas), « c'est pas grave »,
  « mon frère aime pas », « on peut plus avancer », « y a pas de lait ».
- Subjonctif : « il est temps que tu **pars** » (partes), « je suis content que tu **es** là »
  (sois), « j'ai peur qu'il **vient** », « exigea que l'on **punit** » (punît).
- Accord du participe avec un complément placé avant : « la lettre que tu m'as
  **envoyé** », « sa candidature, le jury l'a **retenu** », « je les ai **vu** hier », « les
  pianistes que j'ai **entendu** jouer » ; et invariable après un prix ou un poids (« les
  cent euros que cela a coûté »).
- Accord avec un sujet suivi d'une relative (« la décision qu'ils ont prise est
  **contesté** ») et accord de « tel que » (« la situation est **tel** que »).
- Accords dans le groupe du nom : « les **participant** », « 100 **balle** », « **tout**
  personne », « une ville **situé** au nord », « des actes **volontaire** ».
- Accords après « être » dans les phrases complexes : « une série qui était **devenu** »,
  « la plupart des mutations sont **retrouvés** », « où sont **rangés** les bouteilles » ; et
  participe accordé à tort (« il a **redéfinie** cette notion »).
- « Demain, je **serais** absent » (serai), « il partirait dès que le bus **arrivera** »
  (arriverait), « le montant **du** par le client » (dû), « de votre **par** » (part), « **pied
  nu** » (pieds nus), « elle **à** toujours aimé » (a), « et **s'est** lunettes » (ses).

### Corrigé
- Une même faute ne donne plus deux fiches quand deux règles proposent la même correction
  (« de **deux manière** », « il se met **a courir** », « **leur enfants** »).
- Fautes qui passaient à travers : « Ce tableau **et** entièrement peint » (est), « La
  lettre **à** sans doute été perdue » (a), « par chèque **où** carte bancaire » et « entre
  le thé **où** le café » (ou), « un de **ses** soirs » (ces), « La maison…, près du lac, est
  **vendu** » (vendue).
- Fausses alertes retirées : « un de ses jours de congé », « La même année est construit un
  pont » (le sujet suit le verbe), « Le Canada est partie à la convention », « la maison qu'il a
  décidé de vendre », « le livre de ma sœur que j'ai lu », « open space », et plusieurs
  « où » justes que Virgule voulait changer en « ou » dans des textes littéraires.

## [1.5.0] — 2026-12-22

### Ajouté
- Dictionnaire hors ligne (option, 32 Mo) : clic droit sur un mot → « Définition », ou
  onglet Outils. 358 000 mots avec définitions, exemples, prononciation, étymologie,
  synonymes, contraires et fréquence. Un verbe conjugué mène à son infinitif, et « ecole »
  trouve « école ». Téléchargé à la demande (empreinte vérifiée), il marche ensuite sans
  Internet. Sources : Wiktionnaire et Lexique 4 (CC BY-SA 4.0).
- Catalogue des règles ([docs/REGLES.md](docs/REGLES.md)) : les 102 règles écrites pour
  Virgule, rangées par fiche du guide, chacune avec un exemple et sa précision mesurée
  seule (corpus du dépôt et 51 000 phrases de Wikipédia). Un test refuse une règle sans
  fiche, sans exemples ou sans mesure.
- Modèle des homophones (option, Réglages → Correction) : CamemBERT (Inria, licence MIT)
  lit la phrase et dit quelle orthographe convient pour et/est, a/à, ou/où, son/sont,
  on/ont, ce/se et ces/ses. Téléchargé à la demande (131 Mo, empreintes vérifiées), il
  tourne ensuite sans Internet. Mesure sur 310 vraies fautes de WiCoPaCo : 37 % trouvées
  sans le modèle, 66 % avec ; sur 37 757 homophones justes de Wikipédia, 2 vraies
  fausses alertes.
- Accord du participe avec un sujet éloigné du verbe être : Virgule remonte jusqu'au
  nom principal du sujet (« Une nouvelle équipe de hockey est implanté » → « implantée »,
  « un sixième autel, consacré aux trois rois, est consacrée » → « consacré »). Il se tait
  quand la phrase est ambiguë : sujets coordonnés, noms collectifs, comparaisons.
- Homophones tranchés par le verbe de la phrase : « Le paracétamol et stable » → « est »
  (pas d'autre verbe), « termine la saison a la dernière place » → « à » (la phrase a déjà
  son verbe), « les sarcophages son photographiés » → « sont », « mais ont dénombre » →
  « on », « le maire où majordome » → « ou » (aucun verbe ne suit), « l'Allemagne est le
  Royaume-Uni » → « et » (fin d'énumération).

- « est » écrit pour « et » : « tombe gravement malade est peut participer », « une
  croissance forte est régulière » → « et » (la proposition a déjà son verbe). Et dans
  l'autre sens : « celle-ci et cependant retirée », « ce qui y et instauré » → « est ».

- ces/ses dans les tournures figées seulement : « augmenter ces chances », « à ces
  débuts », « ces propres bureaux » → « ses » ; « un de ses jours », « ses derniers ont… »
  → « ces ». Ailleurs, « ces activités » et « ses activités » sont justes toutes les deux :
  Virgule ne touche à rien.

- Garde-fou contre les changements de sens : en relecture, une modification de l'IA qui
  change un nombre (« dix-huit » → « dix-sept »), le temps d'un verbe (« réponds » →
  « répondrai »), le singulier ou le pluriel du sujet (« Les dossiers » → « Le dossier »),
  « ou » en « et », ou qui déforme un nom propre n'est plus gardée d'office : elle reste
  proposée dans la revue.
- qwen3.5:4b rejoint les modèles conseillés, en troisième (rapide, mais change plus
  souvent le sens que qwen2.5 ; mesures dans docs/MODELES-IA.md).

### Modifié
- Virgule demande aux modèles qui « réfléchissent » (qwen3.5…) de répondre directement
  (`think: false`) : sans cela, leurs réponses étaient très lentes, voire vides.

### Corrigé
- « sitôt » juste devant un nom ou un participe (« parti sitôt le repas fini », « Sitôt le
  matin venu ») n'est plus changé en « si tôt ». Les deux règles qui s'en chargeaient n'en
  font plus qu'une.
- « Le facteur posa le colis, pris son vélo » → « prit » : la règle du passé simple accepte
  un sujet nom et un complément.
- Deux fausses alertes trouvées en mesurant les règles sur Wikipédia : « une place où
  s'asseoir » (le relatif « où » suivi d'un infinitif à pronom) et « l'infime fraction… a été
  multipliée » (le nom principal est « fraction », pas l'adjectif « infime »).

## [1.4.0] — 2026-12-17

### Ajouté

- **Mémoire statistique** (option de l'analyse renforcée) : Virgule compare chaque passage
  aux n-grammes français de LanguageTool (des milliards de mots de français correct) et
  signale un mot quand une variante proche est des millions de fois plus courante dans
  le même contexte (« et a Taiwan » → « à », « a été créer » → « créé », « tout les
  programmes » → « tous »). Demande Java, LanguageTool et le fichier `ngrams-fr`
  (1,8 Go). Mesuré à l'aveugle sur de vraies fautes : 20 fautes de plus sur 1 045,
  4 alertes sur 2 500 phrases justes de Wikipédia, dont 3 vraies fautes.

- Règles Virgule : « de nombreux mouvement », « quelques jour » → pluriel ; « c'est tout
  une histoire » → « toute une » ; « a » → « à » dans d'autres locutions (« a proximité
  de », « a l'exception de », « a elle seule », « de 30 a 40 % »).
- Mesure sur de vraies fautes tirées de l'historique de Wikipédia (corpus WiCoPaCo) :
  `outils/wicopaco.mjs`.
- Banc de fautes fabriquées (`outils/banc-fautes.mjs`) : 16 types de fautes glissées
  dans des phrases justes, avec un score par type.
- Règles et/est et ou/où : « La mission et liée à… » → « est », « entre 320 est 790 »
  → « et », « de Tournai où de Bruges » → « ou », « dans la mesure ou », « là ou »,
  « la seule région ou il… » → « où ».
- Autres règles : « a eut » → « a eu », « deux type de » → « types », « les cas
  suivant : » → « suivants », « à l'age de » → « âge », « de part son » → « de par »,
  « bien évidement » → « évidemment », « un certains » → « certain », « à lieu » →
  « a lieu », « à partie de » → « à partir de », participe après un sujet féminin
  éloigné (« La Coupe de Croatie a été créé » → « créée »).
- Suggestions : les fautes de frappe (lettres inversées, oubliées, en trop) sont
  cherchées dans le dictionnaire (« dasn » → « dans », « écivain » → « écrivain ») ;
  une consonne doublée ou une confusion an/en passe devant (« appele » → « appelle »).
  Sur 955 vraies fautes jamais vues, la bonne suggestion passe de 89 % à 91 %.
- `outils/wicopaco-ia.mjs` : mesure de la relecture par IA locale.

### Corrigé

- Certaines règles Virgule à plusieurs branches (« de 30 a 40 % ») soulignaient tout le
  passage au lieu du seul mot fautif, et leur correction remplaçait tout le passage.

- Beaucoup moins de fausses alertes, d'après un test sur 120 articles de qualité de
  Wikipédia (6,4 millions de caractères) :
  - « XIXe », « 1er », « 3e » ne sont plus signalés (l'exposant XIXᵉ n'est demandé
    qu'en typographie stricte) ; « 2ème » propose d'abord « 2e » ;
  - « 50 000 » n'est plus signalé pour une espace insécable invisible ;
  - les répétitions ignorent les noms propres (Paris, Oxford) et les mots de liaison
    (après, selon, lors) ;
  - « Bart Starr manque plusieurs occasions », « apparaît plusieurs fois », « et que tu
    pries », « des thèses contredites », « ce qui aurait été accuser » ne sont plus
    signalés.
- « Même s'il semblerait » proposait « sembleait » : la suggestion est maintenant
  « semblait » (et « lançait », « mangeait »).

## [1.3.1] — 2026-12-13

### Ajouté

- Règle Virgule pour le passé simple à la 3e personne : « Julien se leva, pris son
  téléphone » → « prit » ; avec une fiche « Le passé simple » dans le guide.

### Corrigé

- Extension : la bulle de correction restait invisible ou se refermait aussitôt dans les
  fenêtres modales qui défilent au clic (la fenêtre de publication de LinkedIn, par exemple).
  Le calque de l'extension s'affiche désormais au premier plan du navigateur, au-dessus de
  toutes les fenêtres des sites.
- Extension : après une correction ou pendant la frappe, les autres fautes restent
  soulignées à leur place au lieu de disparaître quelques secondes.
- Extension : après un rechargement ou une mise à jour de l'extension, l'ancienne copie
  s'efface de la page ; deux pastilles ne se superposent plus.
- Extension : les boutons disent « Souligner les fautes » au lieu de « Corriger », et une
  ligne rappelle de cliquer sur un mot souligné pour le corriger.

## [1.3.0] — 2026-12-13

### Ajouté

- Dix-neuf règles Virgule pour des fautes courantes que seul LanguageTool repérait
  jusqu'ici, afin que la correction reste solide sans Java : « si j'aurais su », « je
  t'aurai accompagné » après « si », « bien qu'il fait », « une heure et demi »,
  « demie-journée », « de tel agissements », « la plupart des invités est arrivé »,
  « tout prêt de », « la cours », « une analyse censée », « quoique vous décidiez »,
  « quel que habile », « arriver sitôt », « achète-en », « s'avérer faux », « se
  rappeler de », « je vous serais gré », « subsiste quelques ateliers », « les
  conventions que j'ai relu ».
- Deux fiches du guide : le subjonctif après « bien que, pour que… » et l'impératif.
- Un troisième corpus de test externe (Gemini, 122 fautes, 109 phrases justes).
- Préparation de l'extension navigateur : réglage « Extension navigateur » (décoché par
  défaut) qui inscrit Virgule auprès de Chrome et d'Edge par la messagerie native, sans
  port réseau ouvert ; la désinstallation retire cette inscription.
- Première version de l'extension (dossier `extension/`, à installer à la main) : activée
  site par site, elle souligne les fautes des zones de texte et des éditeurs riches (Gmail,
  Outlook, LinkedIn) ; un clic sur une faute ouvre une bulle avec les corrections. Elle ne
  lit jamais les mots de passe, cartes, codes et IBAN, ni les sites de banque et de paiement.

## [1.2.0] — 2026-12-13

### Ajouté

- Dix nouvelles règles Virgule pour des pièges courants : « parti a la plage », « ni sel
  n'y poivre », « elle et repartie », « ils se sont battu », « elle s'est coupée le
  doigt », « les décisions prisent », « a été envoyer », « mes amis et moi sommes allé »,
  « elles sont tout contentes », et les formes fautives (« vous faisez », « envoyerons »,
  « résoud », « croivent », « connection »…).
- Subjonctif rattrapé là où Grammalecte le laissait passer : après un « que » coordonné
  (« il faut que tu ailles le voir et que tu lui **dis** ») et après une opinion niée ou
  un doute (« je ne crois pas qu'il **peut** venir »). Le futur reste admis (« je ne
  pense pas qu'il gagnera »).
- Règle « plutôt que prévu » → « plus tôt que prévu ».
- Nouvelles règles, trouvées grâce à un corpus écrit par Gemini : « perdu sa voie » /
  « voix d'accès », « qu'en à » → « quant à », « combien de pages as-tu lu », la
  concordance des temps (« je pensais qu'il viendra », « tu m'avais dit que tu as
  réglé »), le « ne » oublié (« on a plus le temps »), « quatre-vingts mille », « le
  Ministère de », « vigilent ».
- Seize règles de plus, venues d'un second corpus Gemini de niveau expert : mur/mûr,
  plus cour → court, résonner/raisonner, prémices/prémisses, filtre/philtre, quoique/quoi
  que, sitôt/si tôt, couleurs composées (bleu-marine → bleu marine), pieds-nus, tête-nue,
  « le plus de… possibles », « Ci-joints les pièces », « les heures qu'il a dormies »,
  « il en a commises », « beaucoup de temps ont », « appèle », « jète ».
- Corpus externe (`npm run corpus -- --externe`) : phrases écrites par Gemini,
  vérifiées une à une, jamais vues en écrivant les règles.
- Corpus difficile de 166 pièges et 84 phrases justes (`npm run corpus -- --difficile`),
  avec ponctuation, majuscules, nombres et « quelque / même / leur ».

### Corrigé

- Fausses alertes écartées : participe suivi d'un infinitif (« la pièce que nous avons
  vu jouer », « les maisons qu'ils ont fait construire »), « elle lui a rappelé de beaux
  souvenirs », « elles se sont parlé », « dès qu'elle le pourrait » dans un récit au
  passé, « deux cent un visiteurs », et répétitions de nombres ou d'unités (« vingt-quatre
  heures sur vingt-quatre »).
- LanguageTool : plus d'alerte sur « le tribunal a statué », « leurs efforts mêmes »,
  « ce sont de véritables chefs-d'œuvre ». Les noms propres après « place, rue, chez… »
  (« place Bellecour ») ne sont plus signalés comme fautes d'orthographe.
- LanguageTool : fausses alertes écartées sur « les heures que j'ai dormi » et « elles
  sont tout étonnées ».
- « Le train a traversé » n'est plus pris pour « à travers », « un mois ou je m'abonne »
  n'est plus corrigé en « où », et « Demain, je souhaiterai » (futur) n'est plus signalé.
- Une faute dans une phrase soulignée en gris (conseil de style) n'était pas soulignée
  dans le texte : les deux soulignements s'affichent maintenant ensemble.
- Passé simple : « elle réponda » propose « répondit », « je prena » propose « pris »,
  « je alluma » propose d'abord « allumai » et « aperçu » d'abord « aperçus ».
- LanguageTool : fausse alerte écartée sur « mes mails avaient disparu et même mon profil
  avait été supprimé » (le verbe s'accorde avec « mon profil »).

### Modifié

- « Tout corriger » : une modification de l'IA qui change plus qu'une faute (mot supprimé,
  « alluma » → « allai allumer ») n'est plus gardée d'office ; elle est marquée « à
  vérifier » dans la revue, avec ses morceaux voisins dans la même phrase (pour ne
  jamais garder une reformulation à moitié).
- « Tout corriger » envoie le texte à l'IA paragraphe par paragraphe : sur un long texte,
  le modèle sautait parfois un paragraphe entier.

## [1.1.0] — 2026-12-13

### Ajouté

- **Traduire** : le menu « Traduire ▾ » traduit tout le texte par l'IA, sur ton
  ordinateur, en anglais, français, espagnol, allemand ou italien. « Texte d'origine »
  ramène le texte d'avant ; une alerte signale un chiffre, une date ou un lien qui
  aurait changé.
- Avant de traduire, Virgule rappelle les fautes qui restent dans le texte français
  (« Traduire quand même » pour passer outre).
- Un texte en anglais, espagnol, allemand ou italien n'est plus analysé par la
  correction française : plus de fausses fautes sur une traduction.

### Modifié

- La barre du bas affiche l'état de LanguageTool dès l'ouverture (« en démarrage… »,
  puis « actif » ou « injoignable »), sans attendre qu'un texte soit analysé.
- La recherche de mise à jour démarre 3 secondes après l'ouverture (au lieu de 8).

## [1.0.2] — 2026-12-12

### Corrigé

- LanguageTool : deux fausses alertes écartées, relevées sur le corpus de validation
  (« se sont souri » → « ont », et le futur « je souhaiterai » pris pour une faute).

### Ajouté

- LanguageTool peut être lancé par Virgule : case « Lancer le serveur automatiquement »
  et dossier du serveur dans les réglages ; Java est trouvé tout seul. Le serveur
  démarre sans fenêtre, Virgule l'attend pendant son démarrage, et l'arrête en quittant.
- Mesure du corpus avec un serveur LanguageTool local (`npm run corpus -- --languagetool`).

## [1.0.1] — 2026-12-12

### Ajouté

- Conditions supplémentaires de la licence (article 7 de la GPL v3) : mention d'auteur
  conservée, versions modifiées marquées, nom non cédé.
- Section « À propos » dans les réglages.
- Lien de téléchargement et badges en haut du README.

### Corrigé

- Mises à jour : l'annonce restait cachée derrière le message d'accueil, et le bouton
  « Installer et relancer » n'agissait pas. Elles sont maintenant annoncées par une
  carte au centre de la fenêtre (« Plus tard » ou « Installer et relancer »).
- Les boutons d'action des bandeaux (« Choisir un modèle »…) n'agissaient pas.

## [1.0.0] — 2026-12-12

Finition 1.0 (étape 6). Bilan : [docs/BILAN-ETAPE-6.md](docs/BILAN-ETAPE-6.md).

### Ajouté

- Démarrage avec Windows (fenêtre cachée, icône et raccourci prêts).
- Couleur d'accent (cinq choix) et taille du texte réglables.
- Mises à jour automatiques signées : vérification au démarrage (désactivable),
  installation sur accord, signature vérifiée avant installation.
- Publication automatique des versions par GitHub Actions, en brouillon.
- Installeur Windows en français, sans droits d'administrateur (environ 7 Mo).

### Modifié

- Accessibilité : focus clavier gardé dans les dialogues et rendu à la fermeture, menus
  au clavier (flèches, touche Menu), contrastes AA (gris pâle, texte des boutons en thème
  sombre), titre principal pour les lecteurs d'écran.
- Identifiant définitif `io.github.nalro-ia.virgule` ; les réglages de l'ancien dossier
  sont repris au premier lancement.

### Corrigé

- Règle « à » devant une date ou une heure : « déplacé a jeudi », « rendez-vous a midi ».

## [0.6.3] — 2026-12-12

### Ajouté

- Seconde passe Grammalecte : quand un nom n'est pas accordé au pluriel (« Les enfant
  dorme »), le paragraphe est réanalysé avec le nom corrigé pour trouver aussi le verbe
  mal accordé (« dorment »). Deux cas ajoutés au corpus de référence (61/62, 0 fausse alerte).

## [0.6.2] — 2026-12-12

### Modifié

- Conseils de style (répétitions, phrases longues) : soulignés en gris discret et en
  pointillés fins au lieu du vert, qui pouvait passer pour une validation ; ils sont
  rangés après les fautes dans la liste « À corriger ».

## [0.6.1] — 2026-12-12

Correctifs issus des essais manuels 12 à 15 sur un vrai texte.

### Corrigé

- Règle « où » : reconnaît aussi nuit, semaine, mois, heure, minute, seconde, fois et
  période (« La nuit ou tout a basculé », « la fois ou il est venu »).
- Répétitions : les formes d'être et d'avoir (était, avait, été…) ne sont plus signalées.
- Synonymes : le mot choisi est mis au pluriel quand le mot remplacé l'était
  (« les meubles » → « les mobiliers ») ; sinon un message invite à vérifier l'accord.

## [0.6.0] — 2026-12-12

Détection renforcée (étape 5). Bilan : [docs/BILAN-ETAPE-5.md](docs/BILAN-ETAPE-5.md).

### Ajouté

- Règles Virgule : 15 règles écrites pour le projet (ce/se serait, où, à, participes des
  verbes pronominaux, « permis de », « se rappeler de », « pallier à », pléonasmes,
  conditionnel de politesse, « chez le », espace après une ponctuation…), chacune avec
  sa fiche dans le guide.
- Analyse renforcée facultative : un serveur LanguageTool installé sur l'ordinateur
  (Réglages → Correction) ; adresses non locales refusées.
- Corpus de validation (phrases nouvelles) ; `npm run corpus` mesure toutes les sources.

### Modifié

- Fusion multi-sources : passages qui se chevauchent réunis, corrections comparées sur
  le texte produit, règle précise préférée à « mot inconnu », style tenu à part.

## [0.5.0] — 2026-12-12

Explications et outils (étape 4). Bilan : [docs/BILAN-ETAPE-4.md](docs/BILAN-ETAPE-4.md).

### Ajouté

- Guide de grammaire : 24 fiches rédigées pour le projet (règle, exemples juste et
  fautif, astuce), dépliables sur chaque fiche de faute.
- « Pourquoi ? » : l'IA explique la faute dans le contexte de la phrase.
- Onglet Outils : conjugueur (négatif, temps composés, interrogatif, féminin,
  pronominal), synonymes, analyse d'un mot, statistiques et indice de lisibilité.
- Clic droit sur un mot du texte : Synonymes, Conjuguer, Analyser ; un synonyme cliqué
  remplace le mot.
- Règles de style Virgule : répétitions proches (activées) et phrases longues (seuil
  réglable, désactivé par défaut), dans Réglages → Correction → Style.

### Modifié (corrections après les essais d'Orlan, prévues en 0.4.1)

- « Remplacer » est grisé quand le texte n'a pas été pris dans une autre application
  (texte collé ou écrit dans Virgule) ; une bulle explique quoi faire.
- Corpus : « personne ne le cru » (faute) et « Personne ne le crut. » (phrase juste), après
  une erreur de l'IA observée sur un long texte (« ne le crut » devenu « ne lui crut »).

## [0.4.0] — 2026-12-12

Paliers matériels (étape 3). Bilan : [docs/BILAN-ETAPE-3.md](docs/BILAN-ETAPE-3.md).

### Ajouté

- Détection du matériel : cartes graphiques et leur mémoire, mémoire vive, présence
  d'Ollama.
- Paliers matériels (0 à 4) et vitesse estimée de chaque modèle sur la machine.
- Catalogue de modèles (`static/catalogue-modeles.json`), modifiable sans toucher au
  programme : taille, mémoire nécessaire, licence, qualité mesurée.
- Modèle conseillé selon la machine ; téléchargement d'un modèle depuis Virgule, avec
  progression et arrêt.
- Assistant de premier lancement : présentation, raccourci, matériel, choix de l'IA,
  installation guidée d'Ollama. Relançable depuis les réglages.
- Réglages → IA : matériel détecté et catalogue.

### Modifié

- « Chargement du modèle en mémoire » s'affiche quand Ollama doit d'abord charger le
  modèle, au lieu d'une attente sans explication.

## [0.3.0] — 2026-12-12

IA (étape 2). Bilan : [docs/BILAN-ETAPE-2.md](docs/BILAN-ETAPE-2.md).

### Ajouté

- Fournisseurs d'IA : Ollama (local) et tout service compatible OpenAI (LM Studio,
  serveur llama.cpp, services en ligne). Réponses affichées au fil de l'eau,
  demande annulable.
- « Tout corriger » (Ctrl+Maj+E) : relecture complète par l'IA, sans reformuler.
- « Reformuler » : professionnel, plus court, plus simple, plus diplomate, plus
  chaleureux, plus formel.
- Revue des modifications de l'IA : chacune peut être gardée ou annulée ;
  « Tout annuler », et Ctrl+Z.
- Garde-fous : alerte si un chiffre, une date, une heure, un lien, une adresse
  e-mail ou un code disparaît ; pas de relecture française d'un texte anglais ;
  confirmation avant d'envoyer en ligne un texte qui ressemble à un secret.
- Longs textes découpés en blocs.
- Clés d'API rangées dans le Gestionnaire d'identification de Windows.
- Réglages de l'IA : fournisseur, adresse, modèle, test de connexion, clé.
- Évaluation maison des modèles sur le corpus (`npm run evaluer-ia`).

## [0.2.0] — 2026-12-11

Noyau de correction (étape 1). Bilan : [docs/BILAN-ETAPE-1.md](docs/BILAN-ETAPE-1.md).

### Ajouté

- Réglages enregistrés : thème (clair, sombre, système), raccourci modifiable,
  typographie stricte, libération de la mémoire.
- Dictionnaire personnel : « Ajouter au dictionnaire » depuis une fiche, liste
  modifiable dans les réglages et dans `dictionnaire.txt`.
- « Ne plus signaler cette règle », réversible dans les réglages.
- Pause du raccourci (bouton, menu de l'icône de notification).
- Annuler et rétablir (Ctrl+Z, Ctrl+Y), y compris pour les corrections appliquées.
- Passages modifiés surlignés en vert ; « Revenir à l'original ».
- Format commun des signalements (sources, confiance) et fusion multi-sources.
- Corpus de référence (59 fautes, 29 phrases correctes) et tests automatiques.
- Intégration continue GitHub Actions.
- Icône propre au projet.
- Documentation : guide de développement, architecture, versions, contribution,
  sécurité.

### Modifié

- Suggestions d'orthographe retriées selon une distance adaptée au français.
- Les suggestions reprennent l'apostrophe utilisée dans le texte.
- Les espaces en trop sont signalés.
- Fenêtre fermée, le moteur libère sa mémoire après un délai réglable.
- « Corriger l'évident » n'applique que les corrections de confiance haute.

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

[Non publié]: https://github.com/Nalro-IA/virgule/compare/v1.10.1...HEAD
[1.10.1]: https://github.com/Nalro-IA/virgule/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/Nalro-IA/virgule/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/Nalro-IA/virgule/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/Nalro-IA/virgule/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/Nalro-IA/virgule/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/Nalro-IA/virgule/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/Nalro-IA/virgule/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/Nalro-IA/virgule/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/Nalro-IA/virgule/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Nalro-IA/virgule/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/Nalro-IA/virgule/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Nalro-IA/virgule/compare/v1.0.2...v1.1.0
[1.0.2]: https://github.com/Nalro-IA/virgule/compare/v1.0.1...v1.0.2
[1.0.1]: https://github.com/Nalro-IA/virgule/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Nalro-IA/virgule/compare/v0.6.3...v1.0.0
[0.6.3]: https://github.com/Nalro-IA/virgule/compare/v0.6.2...v0.6.3
[0.6.2]: https://github.com/Nalro-IA/virgule/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/Nalro-IA/virgule/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/Nalro-IA/virgule/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/Nalro-IA/virgule/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Nalro-IA/virgule/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Nalro-IA/virgule/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Nalro-IA/virgule/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Nalro-IA/virgule/releases/tag/v0.1.0
