# Catalogue des règles de Virgule

<!-- Fichier produit par `npm run catalogue` : ne pas modifier à la main. -->

Toutes les règles écrites pour Virgule, rangées par fiche du guide. Pour chacune : son
identifiant, un exemple de faute, et sa précision mesurée seule (sans les autres sources).
La liste de référence est `src/lib/correction/catalogue.ts` ; un test refuse une règle
sans fiche, sans exemples ou sans mesure.

Mesure du 2027-01-01 (`node outils/mesurer-regles.mjs --wikipedia <textes.json>`) :
- **Corpus** : les 682 fautes et 614 phrases correctes de `tests/corpus`.
  « Trouvées » : la règle touche la faute ; « bien corrigées » : sa suggestion donne la phrase
  attendue ; « fausses » : alertes sur les phrases correctes.
- **Wikipédia** : alertes sur 51 255 phrases d'articles (hors du dépôt).
  Wikipédia contient des fautes : une alerte n'est pas forcément fausse, chacune se relit
  avec `--voir`.

Moteurs :
- **Règles à motif** (`src/lib/correction/regles-virgule.ts, tournures.ts et homophones.ts`) : 144 règles.
- **Analyse de la phrase (verbe, sujet)** (`static/analyse-grammalecte.js`) : 65 règles.
- **Style** (`src/lib/correction/style.ts`) : 2 règles.
- **Mémoire statistique (option)** (`src/lib/correction/ngrammes.ts`) : 1 règle.
- **Modèle de langue (option)** (`src/lib/correction/homophones-modele.ts, accords-modele.ts, mots-modele.ts et fautes-modele.ts`) : 7 règles.

## a ou à

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « a » pour « à » après une salutation `virgule_a_tous` | regles | Bonjour a tous et bienvenue. | 2 (2 bien corrigées) | 0 | 0 |
| « a » pour « à » dans une locution (à cause de, à vélo…) `virgule_a_locution` | regles | Il est venu a cause de toi. | 2 (2 bien corrigées) | 0 | 1 |
| « a » pour « à » devant une date ou une heure `virgule_a_date` | regles | La réunion est déplacée a jeudi. | 2 (2 bien corrigées) | 0 | 0 |
| « a » pour « à » après un verbe de mouvement `virgule_a_mouvement` | regles | Il est parti a la plage. | 1 (1 bien corrigée) | 0 | 0 |
| « à bien été » pour « a bien été » `virgule_a_adverbe_participe` | regles | Le matériel à bien été réceptionné. | 3 (3 bien corrigées) | 0 | 0 |
| « à lieu » pour « a lieu » `virgule_a_lieu` | regles | La commémoration à lieu le 10e jour. | 2 (2 bien corrigées) | 0 | 0 |
| « il ne reste plus qu'a finir » pour « qu'à » `virgule_plus_qu_a` | regles | Il reste plus qu'a finaliser le devis. | 2 (2 bien corrigées) | 0 | 0 |
| « elle là dit » pour « l'a dit » `virgule_la_participe` | regles | Elle là dit. | 0 | 0 | 0 |
| « a » pour « à » quand la phrase a déjà son verbe `virgule_verbe_a` | phrase | Détroit termine la saison de manière catastrophique a la dernière place. | 1 (1 bien corrigée) | 0 | 2 |
| « à » pour « a » devant un participe (à été, elle à aimé) `virgule_verbe_a_ete` | phrase | Elle à toujours aimé la mer. | 4 (4 bien corrigées) | 0 | 0 |
| « bravo a l'équipe », « quant a moi » `virgule_a_locution_2` | phrase | Bravo a l'équipe. | 1 (1 bien corrigée) | 0 | 0 |

## ou ou où

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « ou » pour « où » (lieu, moment, question) `virgule_ou_relatif` | regles | Dis-moi ou tu vas. | 5 (4 bien corrigées) | 0 | 0 |
| « où » pour « ou » (choix) `virgule_ou_choix` | regles | Entre 1898 et 1905 où 1906. | 2 (2 bien corrigées) | 0 | 0 |
| « ou » pour « où » dans une locution (dans la mesure où…) `virgule_ou_lieu` | regles | Dans la mesure ou un des thèmes est la liberté. | 1 (1 bien corrigée) | 0 | 0 |
| « où » pour « ou » quand aucun verbe ne suit `virgule_verbe_ou` | phrase | Les édits doivent être appliqués par le maire où majordome du palais. | 4 (4 bien corrigées) | 0 | 0 |

## on ou ont

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « ont » pour « on » devant un verbe conjugué `virgule_verbe_ont` | phrase | La ville ne compte aucune exploitation, mais ont dénombre 250 agriculteurs. | 2 (2 bien corrigées) | 0 | 0 |
| « mes parents mon dit » pour « m'ont dit » `virgule_mon_m_ont` | phrase | Mes parents mon dit non. | 0 | 0 | 0 |
| « Léa ma prêté un stylo », « je rends m'a lettre » `virgule_ma_participe` | phrase | Léa ma prêté un stylo. | 0 | 0 | 0 |
| « les personnages son bien écrits » `virgule_son_sont` | phrase | Les personnages son bien écrits. | 2 (2 bien corrigées) | 0 | 0 |
| « il on dit » pour « ils ont dit » `virgule_il_on` | phrase | Il on dit qu'il pleuvrait demain. | 0 | 0 | 0 |
| « les guides nous on expliqué » pour « ont » `virgule_on_ont` | phrase | Les guides nous on expliqué l'histoire. | 3 (3 bien corrigées) | 0 | 0 |

## son ou sont

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « son » pour « sont » devant un participe `virgule_verbe_son` | phrase | Les deux sarcophages son photographiés et ouverts sur place. | 1 (1 bien corrigée) | 0 | 0 |
| « sont » pour « son » devant un nom `virgule_verbe_sont` | phrase | Il ne pouvait endommager davantage sont genou. | 3 (3 bien corrigées) | 0 | 0 |

## ces, ses, c'est, s'est

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « la réunion c'est bien passé » pour « s'est » `virgule_sest_passe` | regles | Le point de ce matin c'est bien passé. | 2 (2 bien corrigées) | 0 | 0 |
| « ces » pour « ses » dans les tournures figées (ses chances, à ses débuts) `virgule_ces_ses` | phrase | Le joueur augmentera ces chances de succès. | 2 (2 bien corrigées) | 0 | 0 |
| « ses » pour « ces » dans les tournures figées (un de ces jours, ces derniers) `virgule_ses_ces` | phrase | On se reverra un de ses jours. | 3 (3 bien corrigées) | 0 | 0 |
| « s'est » pour « ses » devant un nom pluriel `virgule_verbe_sest` | phrase | Elle a oublié ses clés et s'est lunettes. | 1 (1 bien corrigée) | 0 | 0 |
| Lettres seules des messages (« c trop bien », « g faim », « on c pas vu ») `virgule_lettre_seule` | phrase | C trop bien. | 0 | 0 | 0 |
| « je ne c'est pas » pour « je ne sais pas » `virgule_je_sais` | phrase | Je ne c'est pas comment faire. | 0 | 0 | 0 |
| « mai » pour « mais », « dan » pour « dans » `virgule_mai_dan` | phrase | Un peu stressant, mai ça va. | 1 (1 bien corrigée) | 0 | 0 |
| « on ce rejoint », « j'adore se groupe » `virgule_ce_se` | phrase | On ce rejoint devant la gare. | 2 (2 bien corrigées) | 0 | 0 |
| « répondre à mais questions » `virgule_mes_mais` | phrase | Il a répondu à mais questions. | 0 | 0 | 0 |
| « quant tu veux », « qu'en j'aurai fini » `virgule_quant_quand` | phrase | Je te tiens au courant quant j'aurai fini. | 2 (2 bien corrigées) | 0 | 0 |
| « s'est une bonne idée » `virgule_sest_cest` | phrase | S'est l'heure de partir. | 0 | 0 | 0 |
| « ces bon », « ses n'importe quoi », « elle ces trompée » `virgule_ses_cest_2` | phrase | Ces vraiment trop gentil. | 0 | 0 | 0 |
| « elles c'est perdues » pour « se sont » `virgule_se_sont` | phrase | Elles c'est perdues en route. | 0 | 0 | 0 |
| « ses dommage », « ces trop bien » pour « c'est » `virgule_ses_cest` | phrase | Cette appli consomme trop, ses dommage. | 0 | 0 | 0 |
| « elle ses trompée » pour « s'est » `virgule_ses_sest` | phrase | Elle ses vite rendu compte que le colis était perdu. | 1 (1 bien corrigée) | 0 | 0 |

## ce ou se

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « Se serait » pour « ce serait » `virgule_ce_serait` | regles | Se serait bien de se revoir. | 2 (2 bien corrigées) | 0 | 0 |

## sa ou ça

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « elle ma dit » pour « elle m'a dit » `virgule_ma_m_a` | phrase | Elle ma dit qu'elle viendrait. | 2 (2 bien corrigées) | 0 | 0 |
| « tu la reçu » pour « tu l'as reçu » `virgule_la_l_as` | phrase | Je t'ai envoyé le fichier, tu la reçu ? | 0 | 0 | 0 |
| « sa fait » pour « ça fait » `virgule_sa_ca` | phrase | Sa fait trois fois que je demande. | 3 (3 bien corrigées) | 0 | 0 |

## quand, quant, qu'en

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « qu'en à » pour « quant à » `virgule_quen_a` | regles | Qu'en à nos prévisions, elles restent prudentes. | 1 (1 bien corrigée) | 0 | 0 |

## quel que ou quelque

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « quel que » pour « quelque » devant un adjectif `virgule_quelque_adj` | regles | Quel que habile qu'il soit, il échoue. | 2 (2 bien corrigées) | 0 | 0 |

## tout, tous, toute, toutes

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « tout » pour « toutes » devant un adjectif féminin `virgule_toutes_feminin` | regles | Les filles sont tout contentes. | 1 (1 bien corrigée) | 0 | 0 |
| « tout une » pour « toute une » `virgule_toute_une` | regles | C'est tout une page qui se tourne. | 2 (2 bien corrigées) | 0 | 0 |

## Accord dans le groupe nominal

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Accord de « tel » (de tels agissements) `virgule_de_tel` | regles | De tel agissements nuisent. | 2 (2 bien corrigées) | 0 | 0 |
| Pluriel après « de nombreux », « quelques » `virgule_quantite_pluriel` | regles | De nombreux mouvement sont dérivés. | 2 (2 bien corrigées) | 0 | 2 |
| Pluriel après un nombre ou « plusieurs » `virgule_types_pluriel` | regles | La conductivité est liée à deux type de comportement. | 2 (2 bien corrigées) | 0 | 0 |
| Accord de « suivant » adjectif `virgule_suivants` | regles | Les algorithmes suivant sont utilisés. | 2 (2 bien corrigées) | 0 | 0 |
| « un certains » pour « un certain » `virgule_un_certain` | regles | Un titre utilisé dans un certains nombre d'Églises. | 2 (2 bien corrigées) | 0 | 0 |
| « tout la maison », « tous les maisons » `virgule_tout` | phrase | Il a nettoyé tout la maison. | 0 | 0 | 1 |
| Deux adjectifs reliés par « et » (« une voiture blanche et cher ») `virgule_adjectifs_et` | phrase | Il a une voiture blanche et cher. | 0 | 0 | 0 |
| « elle est trop petit » : adjectif après un pronom `virgule_pronom_adjectif` | phrase | J'aime la voiture, mais elle est trop gris. | 3 (3 bien corrigées) | 0 | 0 |
| « il parle du camion vendue hier » `virgule_nom_suivi` | phrase | Il parle du camion vendue hier par Paul. | 0 | 0 | 1 |
| « tout le mondes », « la formations » `virgule_nom_singulier` | phrase | Salut tout le mondes. | 0 | 0 | 6 |
| « touts », « supers contents » `virgule_touts` | phrase | Merci à touts les participants. | 0 | 0 | 0 |
| « 10 minute », « les photo », « beaucoup de chose » `virgule_nombre_pluriel` | phrase | J'arrive dans 10 minute. | 2 (2 bien corrigées) | 0 | 2 |
| « ça faite longtemps », « la mise à jours », « en retards » `virgule_locutions` | phrase | Ça faite longtemps. | 0 | 0 | 0 |
| Pluriel du nom après « les », « des », « deux »… et « toute » devant un nom féminin `virgule_accord_nom` | phrase | Les participant au conseil sont venus. | 1 (1 bien corrigée) | 0 | 0 |
| Accord de l'adjectif ou du participe avec le nom juste avant (une ville située) `virgule_accord_adjectif` | phrase | Il s'est caché dans une maison construit en 1900. | 1 (1 bien corrigée) | 0 | 4 |
| Accord que le modèle de langue juge improbable dans la phrase `modele_accords` | modele | Ce problème peut se résoudre de deux manière. | voir note | voir note | voir note |

- `modele_accords` : WiCoPaCo (1 500 vraies fautes jamais lues) : 579 → 615 trouvées, 35 des 36 nouvelles bien corrigées ; corpus du projet : 0 fausse alerte sur 593 phrases justes ; 800 phrases de Wikipédia jamais utilisées : 5 alertes, dont 2 vraies fautes. Seuils revus le 24 décembre 2026 pour le nouveau modèle : 11 trouvées de plus.

## Accord du verbe avec son sujet

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « nous somme » pour « nous sommes » `virgule_nous_somme` | regles | Nous somme arrivés hier. | 2 (2 bien corrigées) | 0 | 0 |
| Accord avec « la foule des… » (s'avançait) `virgule_foule` | regles | La foule des badauds s'avançaient lentement. | 2 (2 bien corrigées) | 0 | 0 |
| Accord après « beaucoup de » + singulier `virgule_beaucoup_de_temps` | regles | Beaucoup de temps ont été perdus. | 2 (1 bien corrigée) | 0 | 0 |
| Accord après « la plupart des » `virgule_la_plupart` | regles | La plupart des invités est arrivé. | 4 (3 bien corrigées) | 0 | 0 |
| Accord avec un sujet placé après le verbe `virgule_inversion_pluriel` | regles | Dans ce village subsiste encore quelques ateliers. | 2 (2 bien corrigées) | 0 | 0 |
| Le verbe et son sujet (« le chat des voisins mangent », « c'est eux qui range ») `virgule_verbe_sujet` | phrase | Le chat des voisins mangent le poisson. | 1 (1 bien corrigée) | 0 | 5 |
| « T'a vu ? » pour « T'as vu ? » `virgule_tas` | phrase | T'a vu le dernier épisode ? | 0 | 0 | 0 |

## et ou est

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « et » pour « est » après un pronom sujet `virgule_et_est` | regles | Elle et repartie aussitôt. | 1 (1 bien corrigée) | 0 | 0 |
| « es ce que » pour « est-ce que » `virgule_est_ce_que` | regles | Bonjour, es ce que cette carte marche ? | 2 (2 bien corrigées) | 0 | 0 |
| « et » pour « est » après un nom sujet `virgule_et_est_sujet` | regles | La mission et profondément liée à la foi. | 1 (1 bien corrigée) | 0 | 0 |
| « est » pour « et » dans « entre… et… » `virgule_et_entre` | regles | Son altitude varie entre 320 est 790 mètres. | 2 (2 bien corrigées) | 0 | 0 |
| « comment est ce qu'on fait ? » pour « est-ce » `virgule_est_ce_question` | regles | Comment est ce qu'on fait ? | 2 (2 bien corrigées) | 0 | 0 |
| « et » pour « est » quand la phrase n'a pas d'autre verbe `virgule_verbe_et` | phrase | Le paracétamol et stable dans l'eau, mais sa stabilité diminue. | 7 (7 bien corrigées) | 0 | 0 |
| « est » pour « et » quand la proposition a déjà son verbe `virgule_verbe_est` | phrase | Plusieurs pays, notamment les États-Unis, les Pays-Bas, l'Allemagne est le Royaume-Uni. | 1 (1 bien corrigée) | 0 | 0 |
| « tu et » pour « tu es » `virgule_tu_et` | phrase | Tu et pas venue. | 0 | 0 | 0 |

## plutôt ou plus tôt

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « plutôt » pour « plus tôt » `virgule_plus_tot` | regles | Nous sommes partis plutôt que prévu. | 1 (1 bien corrigée) | 0 | 0 |
| « il est plus tôt sympa » pour « plutôt » `virgule_plutot_2` | regles | Il est plus tôt sympa. | 0 | 0 | 0 |
| « il est parti plutôt que d'habitude » pour « plus tôt » `virgule_plutot_que_prevu` | regles | Il est parti plutôt que d'habitude. | 1 (1 bien corrigée) | 0 | 0 |

## voie ou voix

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « voie » pour « voix » `virgule_voix` | regles | Il a perdu sa voie après le concert. | 1 (1 bien corrigée) | 0 | 0 |
| « voix » pour « voie » `virgule_voie` | regles | C'est la seule voix d'accès au refuge. | 1 (1 bien corrigée) | 0 | 0 |

## Concordance des temps

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Concordance des temps (s'il viendra → viendrait) `virgule_concordance` | regles | Nous nous demandions s'il viendra. | 8 (8 bien corrigées) | 0 | 0 |
| Concordance des temps (il viendrait quand il aura → aurait) `virgule_concordance_quand` | regles | Il a promis qu'il appellerait quand il arrivera. | 2 (2 bien corrigées) | 0 | 0 |
| Conditionnel après « si » (si j'aurais) `virgule_si_conditionnel` | regles | Si j'aurais su, je serais venu. | 5 (5 bien corrigées) | 0 | 1 |
| Futur pour conditionnel après « si » + passé `virgule_si_futur` | regles | Si tu m'avais prévenu, je t'aurai accompagné. | 2 (2 bien corrigées) | 0 | 0 |

## Ne pas oublier « ne »

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « ne » oublié dans la négation `virgule_ne_oublie` | regles | Y a pas de lait. | 5 (5 bien corrigées) | 0 | 0 |
| « ne » oublié après un nom sujet (mon frère n'aime pas) `virgule_ne_sujet` | phrase | Mon frère aime pas le poisson. | 1 (1 bien corrigée) | 0 | 0 |
| « ne » oublié, vu par le modèle de langue `modele_ne` | modele | Il y a plus de réseau depuis ce matin. | voir note | voir note | voir note |

- `modele_ne` : Modèle 2 (n° 23 du laboratoire). 12 alertes sur les textes fautifs du laboratoire ; 10 sur 265 phrases courantes dites justes, où « ne » manque presque toujours ; 1 sur 900 phrases de Wikipédia.

## Écrire les nombres

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « vingts mille » pour « vingt mille » `virgule_vingt_mille` | regles | Plus de quatre-vingts mille ouvrages. | 1 (1 bien corrigée) | 0 | 0 |

## Majuscules des institutions

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Majuscule de « ministère » `virgule_ministere` | regles | Le Ministère de la Justice a publié un texte. | 1 (1 bien corrigée) | 0 | 4 |

## Mots qui se ressemblent

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « la fin du moi » pour « la fin du mois » `virgule_fin_du_mois` | regles | Je dois rendre ma lettre avant la fin du moi. | 0 | 0 | 0 |
| « prés du » pour « près du » `virgule_pres_accent` | regles | Les résultats sont affichés prés du bureau. | 2 (2 bien corrigées) | 0 | 0 |
| « mûr » pour « mur » `virgule_mur` | regles | Le vieux mûr de pierre menace. | 2 (2 bien corrigées) | 0 | 0 |
| « cour » pour « court » `virgule_court` | regles | Le chemin le plus cour passe ici. | 2 (2 bien corrigées) | 0 | 0 |
| « raisonner » pour « résonner » `virgule_resonner` | regles | Les cloches ont raisonné longtemps. | 2 (2 bien corrigées) | 0 | 0 |
| « résonner » pour « raisonner » `virgule_raisonner` | regles | Il faut savoir résonner calmement. | 2 (2 bien corrigées) | 0 | 0 |
| « prémisses » pour « prémices » `virgule_premices` | regles | Les prémisses d'une reprise économique. | 2 (2 bien corrigées) | 0 | 0 |
| « prémices » pour « prémisses » `virgule_premisses` | regles | Les prémices de votre syllogisme sont fausses. | 2 (2 bien corrigées) | 0 | 0 |
| « philtre » pour « filtre » `virgule_filtre` | regles | Nettoie le philtre de la machine. | 2 (2 bien corrigées) | 0 | 0 |
| « filtre » pour « philtre » `virgule_philtre` | regles | Elle lui fit boire un filtre d'amour. | 1 (1 bien corrigée) | 0 | 0 |
| « quoi que » pour « quoique » (bien que) `virgule_quoique` | regles | Quoi qu'il soit très fatigué, il travaille. | 2 (2 bien corrigées) | 0 | 0 |
| « de part » pour « de par » `virgule_de_par` | regles | De part son principe, le train est rapide. | 2 (2 bien corrigées) | 0 | 0 |
| « à partie de » pour « à partir de » `virgule_partir_de` | regles | Des bambous plantés à partie de 1855. | 2 (2 bien corrigées) | 0 | 0 |
| « prêt de » pour « près de » `virgule_pret_pres` | regles | La pharmacie est tout prêt de la gare. | 2 (2 bien corrigées) | 0 | 0 |
| « cours » pour « cour » `virgule_cour_cours` | regles | Ils jouent dans la cours. | 4 (4 bien corrigées) | 0 | 0 |
| « censé » et « sensé » `virgule_sense` | regles | Votre analyse est tout à fait censée. | 3 (3 bien corrigées) | 0 | 0 |
| « quoique » pour « quoi que » (quelle que soit la chose) `virgule_quoi_que` | regles | Quoique vous décidiez en réunion, prévenez-moi. | 2 (2 bien corrigées) | 0 | 0 |
| « sitôt » pour « si tôt » (de si bonne heure) `virgule_sitot` | regles | Je ne pensais pas te voir arriver sitôt à la gare. | 4 (4 bien corrigées) | 0 | 0 |
| « un travail fatiguant » pour « fatigant » `virgule_adjectif_verbal` | regles | C'est un travail fatiguant. | 0 | 0 | 0 |
| « en négligent ce détail » pour « négligeant » `virgule_participe_present` | regles | En négligent ce détail, il a tout perdu. | 0 | 0 | 0 |
| Mots pris l'un pour l'autre (effraction, différend, recouvré, balade) `virgule_paronymes` | regles | Il a fait une infraction pour entrer dans la maison. | 1 (1 bien corrigée) | 0 | 2 |
| Le bon mot dans l'expression (coup de poing, tout compte fait, à jeun) `virgule_homophones_locutions` | regles | Je n'ai pas le tant de venir. | 0 | 0 | 0 |
| « avec impatiente » pour « avec impatience » `virgule_avec_impatience` | regles | J'attends ta réponse avec impatiente. | 2 (2 bien corrigées) | 0 | 0 |
| « des jours, voir des semaines » pour « voire » `virgule_voire_2` | regles | C'est rare, voir même unique. | 0 | 0 | 0 |
| « la faim du film », « à la faim du mois » pour « fin » `virgule_faim_fin` | regles | La fin lui donnait mal au ventre. | 0 | 0 | 0 |
| « partir à la mère », « sa mer travaille » `virgule_mer_mere` | regles | Nous partons à la mère cet été. | 0 | 0 | 0 |
| « je t'aime temps », « il fait beau tant » `virgule_tant_temps_2` | regles | Il est tant de partir. | 0 | 0 | 0 |
| « les invités sont près à manger » pour « prêts à » `virgule_prets_a` | regles | Les invités sont près à manger. | 1 (1 bien corrigée) | 0 | 0 |
| « partir sens dire au revoir », « ça n'a pas de sans » `virgule_sans_sens` | regles | Il s'en va sens dire au revoir. | 0 | 0 | 0 |
| cou et coup, cœur et chœur, poing et point `virgule_corps` | regles | Il a une plaie au coup. | 0 | 0 | 1 |
| Noms qui se prononcent pareil (seau et saut, pain et pin, champ et chant) `virgule_homophones_noms` | regles | Il a eu un amande de cent euros. | 0 | 0 | 0 |
| Homophones à vérifier (le compte est bon, un seau d'eau) `virgule_homophones_doute` | regles | Le comte est bon. | 0 | 0 | 0 |
| « je suis déjà près, on y va » `virgule_pret_pres_2` | phrase | Je suis déjà près, on y va. | 0 | 0 | 0 |

## Couleurs composées, nu, possible, ci-joint

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Couleur composée sans trait d'union (bleu marine) `virgule_couleur_trait` | regles | Une veste bleu-marine. | 8 (8 bien corrigées) | 0 | 0 |
| « pieds-nus » pour « pieds nus » `virgule_nu` | regles | Il marchait pieds-nus. | 4 (4 bien corrigées) | 0 | 0 |
| « possible » invariable après « le plus de » `virgule_possible` | regles | Il a rassemblé le plus d'informations possibles. | 2 (2 bien corrigées) | 0 | 2 |
| « ci-joint » invariable en tête de phrase `virgule_ci_joint` | regles | Ci-joints les pièces demandées. | 2 (2 bien corrigées) | 0 | 0 |
| « et demi » pour « et demie » `virgule_demie` | regles | Il a attendu une heure et demi. | 5 (5 bien corrigées) | 0 | 0 |
| « demie-heure » pour « demi-heure » `virgule_demi_trait` | regles | Une demie-heure de pause. | 3 (3 bien corrigées) | 0 | 0 |
| « par fois », « sur tout », « bien tôt », « près que » en un seul mot `virgule_un_ou_deux_mots` | regles | Par fois je doute. | 0 | 0 | 0 |
| « par ce que j'étais malade » pour « parce que » `virgule_parce_que` | regles | Je suis resté par ce que j'étais malade. | 0 | 0 | 0 |

## ni ou n'y

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « n'y » pour « ni » dans ni… ni… `virgule_ni_ny` | regles | Il n'y a ni sel n'y poivre. | 1 (1 bien corrigée) | 0 | 0 |
| « il ny a plus » pour « il n'y a plus » `virgule_il_ny_a` | regles | Il ny a plus de pain. | 2 (2 bien corrigées) | 0 | 0 |

## Formes de verbes fautives

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Formes inventées (vous faisez, ils croivent…) `virgule_barbarismes` | regles | Vous faisez trop de bruit. | 13 (13 bien corrigées) | 0 | 1 |
| « du par » pour « dû par » `virgule_du_par` | regles | Le montant du par le client est élevé. | 2 (2 bien corrigées) | 0 | 0 |
| « pied nu » pour « pieds nus » `virgule_pieds_nus` | regles | Les gamins jouent pied nu dans la cour. | 3 (3 bien corrigées) | 0 | 0 |
| « de votre par » pour « de votre part » `virgule_de_ma_part` | regles | Une réponse favorable de votre par. | 2 (2 bien corrigées) | 0 | 0 |
| Expressions mal écrites (d'ores et déjà, à bon escient, hors pair) `virgule_locutions_figees` | regles | C'est une histoire à dormir de bout. | 0 | 0 | 0 |
| « ces gens la sont » pour « ces gens-là » `virgule_gens_la` | regles | Ces gens la sont gentils. | 2 (2 bien corrigées) | 0 | 0 |
| « demain après midi » pour « demain après-midi » `virgule_jour_apres_midi` | regles | Il vient demain après midi. | 2 (2 bien corrigées) | 0 | 0 |
| « ci joint » pour « ci-joint » `virgule_ci_trait` | regles | Vous trouverez ci joint mon CV. | 2 (2 bien corrigées) | 0 | 0 |
| « à l'heur », « Suit à votre lettre », « ver 20h » `virgule_lettre_oubliee` | phrase | Il est arrivé à l'heur. | 0 | 0 | 0 |
| « Bonjours », « devants le jury », « demains » `virgule_lettre_en_trop` | phrase | Bonjours, je cherche un livre. | 0 | 0 | 0 |

## Participe passé avec être

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « prisent » pour « prises » `virgule_prisent` | regles | Les décisions prisent hier. | 1 (1 bien corrigée) | 0 | 0 |
| Accord avec « … et moi sommes » `virgule_et_moi_sommes` | regles | Mes amis et moi sommes allé au concert. | 1 (1 bien corrigée) | 0 | 0 |
| Accord du participe avec un sujet féminin (a été créée) `virgule_ppas_sujet_feminin` | regles | La Coupe de Croatie de football a été créé en 1941. | 1 (1 bien corrigée) | 0 | 1 |
| Accord du participe avec un sujet éloigné du verbe être `virgule_accord_sujet` | phrase | La même année, une nouvelle équipe de hockey est implanté à Montréal. | 8 (8 bien corrigées) | 0 | 11 |
| « les voisines se sont trompé » `virgule_ppas_pronominal` | phrase | Les voisines se sont trompé ce matin. | 0 | 0 | 0 |
| « les voitures qui sont réparé » `virgule_ppas_qui` | phrase | C'est la voiture qui est réparés depuis hier. | 1 (1 bien corrigée) | 0 | 0 |
| « je suis trop fatiguer » `virgule_etre_infinitif` | phrase | Je suis trop fatiguer pour sortir. | 0 | 0 | 0 |
| Accord après « être » dans une phrase complexe (une série qui était devenue) `virgule_accord_attribut` | phrase | C'est une langue rare, qui est parlé par mille personnes. | 1 (1 bien corrigée) | 0 | 3 |

## Participe passé avec avoir

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Accord après « combien de » (as-tu lues) `virgule_combien_ppas` | regles | Combien de pages as-tu lu hier ? | 2 (2 bien corrigées) | 0 | 0 |
| Participe invariable sans complément direct (les heures dormi) `virgule_invariables_avoir` | regles | Les cent euros que ce manteau a coûtés. | 9 (9 bien corrigées) | 0 | 0 |
| Participe invariable après « en » `virgule_en_ppas` | regles | Des erreurs, il en a commises plusieurs. | 4 (4 bien corrigées) | 0 | 0 |
| « avoir eut » pour « avoir eu » `virgule_avoir_eut` | regles | Des jeux qui n'auraient pas eut la possibilité. | 2 (2 bien corrigées) | 0 | 0 |
| Accord avec le complément placé avant (que j'ai relues) `virgule_cod_avant_pluriel` | regles | Les conventions que j'ai relu ce matin. | 5 (5 bien corrigées) | 0 | 0 |
| « il nous a invité » : accord avec « nous » `virgule_ppas_nous` | phrase | Elle nous a invité à dîner. | 0 | 0 | 0 |
| « mes camions, je les ai ouverte » `virgule_ppas_reprise` | phrase | Mes jardins, je les ai ouvertes hier. | 1 (1 bien corrigée) | 0 | 0 |
| « mamie a adorée les photos » `virgule_ppas_sans_cod` | phrase | Mamie a adorée les photos. | 2 (2 bien corrigées) | 0 | 0 |
| Accord du participe avec le complément placé avant (la lettre que tu m'as envoyée) `virgule_ppas_que` | phrase | La lettre que tu m'as envoyé est arrivée. | 9 (9 bien corrigées) | 0 | 0 |
| Accord du participe devant un infinitif (les acteurs que j'ai vus jouer) `virgule_ppas_infinitif` | phrase | Les fleurs que j'ai vu éclore sentent bon. | 7 (7 bien corrigées) | 0 | 0 |
| Participe accordé à tort avec « avoir » (il a redéfini cette notion) `virgule_ppas_sans_accord` | phrase | Le juriste Hans Kelsen a redéfinie cette notion. | 1 (1 bien corrigée) | 0 | 0 |

## Participe passé (-é) ou infinitif (-er)

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Infinitif après « été » (a été envoyer) `virgule_ete_infinitif` | regles | Le dossier a été envoyer au client. | 1 (1 bien corrigée) | 0 | 0 |
| « facile à préparé », « je vais tout recopié » `virgule_infinitif_attendu` | phrase | Vous pouvez commencer à préparé le dossier. | 4 (4 bien corrigées) | 0 | 0 |
| « de le conservé » pour « conserver » `virgule_de_le_infinitif` | phrase | Merci de le conservé. | 0 | 0 | 0 |
| Infinitif après « avoir » et un adverbe (a tout ranger) `virgule_avoir_infinitif` | phrase | On a tout ranger dans le garage. | 1 (1 bien corrigée) | 0 | 0 |

## Participe passé des verbes pronominaux

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Participe invariable : ils se sont parlé `virgule_participe_pronominal` | regles | Ils se sont parlés hier. | 7 (7 bien corrigées) | 0 | 0 |
| « s'est permise de » pour « s'est permis de » `virgule_permis_de` | regles | Elle s'est permise de partir. | 2 (2 bien corrigées) | 0 | 0 |
| Accord du pronominal : ils se sont battus `virgule_pronominal_pluriel` | regles | Ils se sont battu pour ce poste. | 2 (2 bien corrigées) | 0 | 0 |
| Pronominal suivi du complément : elle s'est coupé le doigt `virgule_pronominal_corps` | regles | Elle s'est coupée le doigt. | 4 (4 bien corrigées) | 0 | 0 |

## Conditionnel de politesse

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « je voudrai » pour « je voudrais » (politesse) `virgule_conditionnel_politesse` | regles | Je voudrai un café, s'il vous plaît. | 3 (3 bien corrigées) | 0 | 0 |
| « demain, je serais » pour « je serai » `virgule_demain_futur` | regles | Demain, je serais absent toute la journée. | 3 (3 bien corrigées) | 0 | 0 |
| « je confirme que je serais » pour « je serai » `virgule_futur_promis` | regles | Je vous confirme que je serais présent à la réunion. | 2 (2 bien corrigées) | 0 | 0 |
| « je serais disponible mardi » pour « je serai » `virgule_je_serais_date` | regles | Je serais disponible mardi après-midi si cela vous convient. | 3 (3 bien corrigées) | 0 | 0 |

## Chez ou à

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « au coiffeur » pour « chez le coiffeur » `virgule_chez_le` | regles | Je vais au coiffeur demain. | 1 (1 bien corrigée) | 0 | 0 |

## Constructions fautives courantes

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « s'en rappeler de » pour « se rappeler » `virgule_en_rappeler_de` | regles | Je m'en rappelle de cette histoire. | 2 (1 bien corrigée) | 0 | 0 |
| « pallier à » pour « pallier » `virgule_pallier_a` | regles | Il faut pallier à ce problème. | 5 (2 bien corrigées) | 0 | 0 |
| « la faute à » pour « la faute de » `virgule_faute_de` | regles | C'est la faute à Paul. | 2 (2 bien corrigées) | 0 | 0 |
| « pour pas que » pour « pour que… ne… pas » `virgule_pour_pas_que` | regles | Pour pas que tu partes. | 1 (0 bien corrigée) | 0 | 0 |
| « se rappeler de » pour « se rappeler » `virgule_rappeler_de` | regles | Je me rappelle très bien de la signature. | 3 (3 bien corrigées) | 0 | 0 |
| « serais gré » pour « saurais gré » `virgule_saurais_gre` | regles | Je vous serais gré de répondre. | 2 (2 bien corrigées) | 0 | 0 |
| « l'outil que j'ai besoin » pour « dont » `virgule_que_dont` | regles | C'est l'outil que j'ai besoin. | 0 | 0 | 0 |
| « c'est de cela dont je parle » pour « que » `virgule_dont_que` | regles | C'est de cela dont je parle. | 0 | 0 | 0 |
| « la raison pour laquelle que », « là où que » `virgule_relatif_double` | regles | La raison pour laquelle que je t'écris est simple. | 0 | 0 | 0 |
| « dis-moi qu'est-ce qui ne va pas », « je sais pas c'est quoi » `virgule_interrogation_indirecte` | regles | Dis-moi qu'est-ce qui ne va pas. | 0 | 0 | 0 |
| « ressembler son père », « remédier ce problème » `virgule_verbe_preposition` | regles | Il faut remédier ce problème. | 0 | 0 | 0 |
| « je lui ai aidé » pour « je l'ai aidé » `virgule_lui_aider` | regles | Je lui ai aidé à déménager. | 0 | 0 | 0 |
| « il habite sur Paris » pour « à Paris » `virgule_sur_ville` | regles | Il habite sur Paris depuis dix ans. | 0 | 0 | 0 |
| « nous avons convenu à un prix » pour « d'un prix » `virgule_convenir_de` | regles | Nous avons convenu à un prix. | 0 | 0 | 0 |
| « plus grand comme moi » pour « que moi » `virgule_plus_comme` | regles | Il est plus grand comme moi. | 0 | 0 | 0 |
| « la façon donc il parle » pour « dont » `virgule_donc_dont` | regles | La façon donc il parle me gêne. | 0 | 0 | 0 |
| « je suis malade dont je reste », « un ami donc je suis fier » `virgule_donc_ou_dont` | regles | Le livre donc je parle est épuisé. | 0 | 0 | 0 |
| « Dont je suis resté » en début de phrase pour « donc » `virgule_dont_debut` | regles | Il pleuvait. Dont je suis resté chez moi. | 0 | 0 | 0 |
| « trois enfants, donc deux filles » pour « dont » `virgule_donc_dont_nombre` | regles | Il a trois enfants, donc deux filles. | 0 | 0 | 0 |
| « il faut si habituer » pour « s'y habituer » `virgule_sy_verbe` | regles | Si rendre à pied prend une heure. | 0 | 0 | 0 |
| « je ne sais pas qu'elle robe mettre » pour « quelle » `virgule_quelle_nom` | regles | Je ne sais pas qu'elle robe mettre. | 1 (1 bien corrigée) | 0 | 0 |
| « n'y ne dort », « n'y toi n'y moi » pour « ni » `virgule_ni_repete` | regles | Elle ne mange n'y ne dort. | 0 | 0 | 0 |

## Répétition

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Répétition proche d'un mot plein `virgule_repetition` | style | Le jardin est beau. Dans le jardin, il y a des fleurs. | 0 | 0 | 0 |

## Phrase longue

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Phrase trop longue (seuil réglable, désactivé par défaut) `virgule_phrase_longue` | style | Celle-ci est un peu plus longue que la précédente, vraiment, et elle continue encore longtemps sans jamais vraiment s'arrêter ni reprendre son souffle avant la fin. | 0 | 0 | 0 |

## Bien que, pour que… + subjonctif

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| « il faut qu'on se voit » pour « voie » `virgule_faut_subjonctif` | regles | Il faut qu'on se voit cette semaine. | 0 | 0 | 1 |
| Indicatif après « bien que » (subjonctif attendu) `virgule_bien_que_indicatif` | regles | Bien qu'il fait nuit, ils cherchent. | 5 (5 bien corrigées) | 0 | 0 |
| Subjonctif oublié (il est temps que tu partes) `virgule_subjonctif` | phrase | Il est temps que tu pars. | 5 (5 bien corrigées) | 0 | 0 |

## L'impératif : donne, donnes-en

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Impératif + en/y : achètes-en, vas-y `virgule_imperatif_s` | regles | Achète-en trois. | 8 (8 bien corrigées) | 0 | 0 |

## Le passé simple : il prit, je pris

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Passé simple en -is pour -it (il prit) `virgule_passe_simple_is` | regles | Julien se leva, pris son téléphone et se dirigea vers le garage. | 2 (2 bien corrigées) | 0 | 0 |

## Pléonasme

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Pléonasmes courants (monter en haut…) `virgule_pleonasme` | regles | Il faut monter en haut de la tour. | 9 (7 bien corrigées) | 0 | 0 |
| « s'avérer vrai / faux » `virgule_avere` | regles | Il s'est avéré faux que les colis étaient partis. | 4 (4 bien corrigées) | 0 | 0 |

## Espaces et ponctuation

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Espace manquante après la ponctuation `virgule_espace_apres_point` | regles | Il a dit : « oui ».Puis il est parti. | 2 (1 bien corrigée) | 0 | 2 |
| Majuscule oubliée après « ! », « ? » ou un point `virgule_majuscule_phrase` | phrase | Comment ça va ? j'espère que tu vas bien. | 2 (2 bien corrigées) | 0 | 0 |

## Mot inconnu

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Mot rare pris pour un mot courant (encor → encore) `virgule_mots_rares` | regles | Je n'ai pas encor reçu le colis. | 3 (3 bien corrigées) | 0 | 0 |
| « age » pour « âge » `virgule_age` | regles | Il termina sa carrière à l'age de 43 ans. | 2 (2 bien corrigées) | 0 | 0 |
| « évidement » pour « évidemment » `virgule_evidemment` | regles | Il joue de l'alto bien évidement. | 2 (2 bien corrigées) | 0 | 0 |
| « rez de chaussé » `virgule_rez_de_chaussee` | phrase | Il habite au rez de chaussé. | 0 | 0 | 0 |

## Sources statistiques (fiche selon le mot signalé)

| Règle | Moteur | Exemple fautif | Corpus : trouvées | Fausses | Wikipédia |
|---|---|---|---|---|---|
| Mot moins fréquent qu'une variante proche dans le même contexte `ngrammes` | statistique | Il est partit hier soir. | voir note | voir note | voir note |
| Homophone que le modèle de langue juge improbable dans la phrase `modele_homophones` | modele | Le fleuve compte quatorze barrages, dont trois au Canada est onze aux États-Unis. | voir note | voir note | voir note |
| Mot qui étonne le modèle de langue, à une lettre d'un mot bien plus probable `modele_mots` | modele | Cette page est considérée comme nue ébauche. | voir note | voir note | voir note |
| Mot que le modèle de langue juge fautif, à une ou deux lettres du mot attendu `modele_fautes` | modele | Le marcher sanctionne le possesseur du bien. | voir note | voir note | voir note |
| Trait d'union, apostrophe, espace ou petit mot que le modèle de langue attend `modele_gestes` | modele | Il est décidé à venger sa belle sœur. | voir note | voir note | voir note |
| Forme du verbe que le modèle de langue juge improbable dans la phrase `modele_verbes` | modele | Les ouvriers, venus de loin, travaille la nuit. | voir note | voir note | voir note |

- `ngrammes` : WiCoPaCo (partie test) : 20 fautes de plus sur 1 045 mots existants ; 4 alertes sur 2 500 phrases de Wikipédia, dont 3 vraies fautes.
- `modele_homophones` : WiCoPaCo : 37 % → 66 % de 310 vraies fautes d'homophones ; 7 765 homophones de LanguageTool : 31 alertes, toutes de vraies fautes ; 37 757 homophones de Wikipédia : 10 alertes dont 7 vraies fautes. Seuil abaissé de 5 à 2,5 (23 décembre 2026) : langage courant, 94 → 194 fautes trouvées sur 230 ; sur 7 688 homophones de Wikipédia, les nouvelles alertes portent surtout sur ces/ses, gardés à un seuil plus haut.
- `modele_mots` : WiCoPaCo (1 500 mots mal employés jamais lus) : 59 trouvés de plus (767 → 826), dont 55 avec un autre mot bien choisi ; corpus du projet et langage courant : 0 alerte sur 1 259 phrases justes ; 1 500 phrases de Wikipédia jamais utilisées : 4 alertes, dont au moins 2 vraies fautes.
- `modele_fautes` : Modèle 2 (n° 23 du laboratoire). Textes courants et historiques du laboratoire : 40 alertes là où aucune autre source ne parlait, dont 35 avec la correction attendue ; 265 phrases courantes justes : 0 alerte ; 900 phrases de Wikipédia : 3 alertes.
- `modele_gestes` : Modèle 2 (n° 23 du laboratoire). Rare : 2 alertes sur les textes fautifs du laboratoire, dont 1 bien corrigée ; 265 phrases courantes justes : 0 alerte ; 900 phrases de Wikipédia : 1 alerte.
- `modele_verbes` : WiCoPaCo (1 500 vraies fautes jamais lues) : 34 fautes de plus, dont 28 avec la correction attendue ; corpus du projet : 0 fausse alerte sur 593 phrases justes ; 900 phrases de Wikipédia jamais utilisées : 4 alertes, dont 1 vraie faute.

## Règles qu'aucun corpus ne met à l'épreuve

Ces règles n'ont trouvé aucune faute des corpus : elles viennent souvent du banc de
Wikipédia. Il leur manque des cas dans `tests/corpus` pour les surveiller.

`virgule_faut_subjonctif`, `virgule_fin_du_mois`, `virgule_que_dont`, `virgule_dont_que`, `virgule_relatif_double`, `virgule_interrogation_indirecte`, `virgule_verbe_preposition`, `virgule_lui_aider`, `virgule_sur_ville`, `virgule_convenir_de`, `virgule_plus_comme`, `virgule_adjectif_verbal`, `virgule_participe_present`, `virgule_homophones_locutions`, `virgule_plutot_2`, `virgule_donc_dont`, `virgule_locutions_figees`, `virgule_donc_ou_dont`, `virgule_dont_debut`, `virgule_donc_dont_nombre`, `virgule_voire_2`, `virgule_faim_fin`, `virgule_mer_mere`, `virgule_tant_temps_2`, `virgule_sans_sens`, `virgule_sy_verbe`, `virgule_ni_repete`, `virgule_la_participe`, `virgule_un_ou_deux_mots`, `virgule_parce_que`, `virgule_corps`, `virgule_homophones_noms`, `virgule_homophones_doute`, `virgule_lettre_seule`, `virgule_tas`, `virgule_tu_et`, `virgule_je_sais`, `virgule_mon_m_ont`, `virgule_ppas_nous`, `virgule_tout`, `virgule_adjectifs_et`, `virgule_ppas_pronominal`, `virgule_nom_suivi`, `virgule_nom_singulier`, `virgule_touts`, `virgule_ma_participe`, `virgule_mes_mais`, `virgule_sest_cest`, `virgule_etre_infinitif`, `virgule_locutions`, `virgule_ses_cest_2`, `virgule_se_sont`, `virgule_de_le_infinitif`, `virgule_rez_de_chaussee`, `virgule_lettre_oubliee`, `virgule_lettre_en_trop`, `virgule_pret_pres_2`, `virgule_la_l_as`, `virgule_ses_cest`, `virgule_il_on`.
