# Modèles d'IA : évaluation maison

Virgule conseille des modèles d'après des mesures, pas d'après leur réputation
(cahier des charges, 5.3). L'outil `outils/evaluer-ia.mjs` passe le
[corpus de référence](../tests/corpus/reference.json) à chaque modèle, avec la
consigne de relecture de Virgule (`src/lib/ia/consignes.ts`).

```powershell
npm.cmd run evaluer-ia -- qwen2.5 gemma3:4b
```

## Ce qui est mesuré

| Mesure | Définition |
|---|---|
| **Corrigées** | phrases fautives rendues exactement comme la correction attendue |
| **Phrases justes abîmées** | phrases sans faute que le modèle a quand même modifiées |
| **Réécritures** | phrases fautives où le modèle a changé bien plus que la faute |
| **Vitesse** | secondes par phrase, modèle déjà chargé |

Une phrase « abîmée » est plus grave qu'une faute manquée : l'utilisateur fait
confiance à la relecture. Le meilleur modèle est celui qui corrige le plus **sans**
abîmer.

## Résultats du 12 décembre 2026

PC de référence : GTX 1060 6 Go, 32 Go de RAM, Ollama 0.40, modèles en 4 bits.
Corpus : 59 phrases fautives, 29 phrases correctes.

| Modèle | Taille | Corrigées | Justes abîmées | Réécritures | s/phrase |
|---|---|---|---|---|---|
| **qwen2.5 (7B)** | 4,7 Go | **90 %** | **3 %** | 0 % | 0,8 |
| **gemma3:4b** | 3,4 Go | 86 % | 7 % | 0 % | 0,6 |
| mistral-nemo (12B) | 7,1 Go | 84 % | 7 % | 0 % | 2,7 |
| llama3.2 (3B) | 2,0 Go | 82 % | 31 % | 0 % | 0,3 |
| mistral (7B) | 4,4 Go | 69 % | 45 % | 2 % | 1,7 |
| gemma2 (9B) | 5,4 Go | 67 % | 17 % | 0 % | 3,1 |

**Conseillés** : **qwen2.5** par défaut, **gemma3:4b** pour un PC plus modeste.
Depuis la version 0.4, le conseil dépend de la machine : voir le catalogue
`static/catalogue-modeles.json`, rangé du plus conseillé au moins conseillé ; les
modèles plus gros (Gemma 3 12B, Mistral Small 24B, Qwen 2.5 32B et 72B) y figurent
pour les cartes de 10 Go et plus, **sans évaluation maison pour l'instant** (pas de
carte assez grosse pour les mesurer). Au premier usage, Virgule choisit d'office le meilleur
modèle conseillé déjà installé.

Points notables :
- La taille ne fait pas tout : gemma2 (9B) et mistral-nemo (12B), plus gros et plus
  lents, font moins bien que qwen2.5.
- llama3.2 et mistral « améliorent » trop souvent des phrases déjà justes.
- Erreurs restantes de qwen2.5 : « Quand à moi » non corrigé (→ « Quant à moi »),
  « Sa ira » et « Se serait » transformés en phrases bancales, « Toute les
  semaines » devenu « Tout les week-ends ».

Observé sur un long texte (conte d'une vingtaine de paragraphes) : environ 40 fautes
corrigées pour une seule erreur, « personne ne le crut » devenu « personne ne lui
crut ». Isolée, la même phrase est bien corrigée : le contexte long rend le modèle
un peu moins prudent. La revue des modifications permet d'annuler ce genre d'écart.

## Résultats du 18 décembre 2026 (WiCoPaCo)

Mesure plus dure : 120 vraies phrases fautives de WiCoPaCo (corrections de
Wikipédia), même PC. Outil : `node outils/wicopaco-ia.mjs <fichier> <modèle> --n 120`.
« Abîmées » compte toute modification d'une phrase censée juste ; une partie sont en
fait de vraies corrections (« à été crée » → « a été créé »), le chiffre exagère donc
un peu.

| Modèle | Réparées | Abîmées | Durée (120 phrases) |
|---|---|---|---|
| **qwen3.5:4b** | **57 %** | 26 % | **6,5 min** |
| mimo-v2.6:9b | 58 % | 23 % | 24 min |
| qwen3.5:9b | 57 % | 27 % | 24 min |
| qwen2.5 (7B) | 54 % | 26 % | 12 min |
| gemma3:4b | 48 % | 21 % | 6 min |
| mistral-nemo (12B) | 1 % | 6 % | 57 min |

Sur le corpus maison (même jour, même consigne), qwen3.5:4b fait moins bien que
qwen2.5 : 83 % corrigées contre 87 %, et 9 % de phrases justes abîmées contre 3 %, dont
de vrais changements de sens (« dix-huit heures » → « dix-sept heures », « je te
réponds » → « je te répondrai »). **qwen2.5 reste donc conseillé en premier**, gemma3:4b
ensuite, qwen3.5:4b en troisième (deux fois plus rapide). Les modèles de 9B débordent
d'une carte de 6 Go : 4 fois plus lents pour à peine mieux. mistral-nemo recopie presque
toujours la phrase. qwen3.5 « réfléchit » avant de répondre : Virgule envoie
`think: false` à Ollama pour qu'il réponde directement (sans effet sur les autres).

### Garde-fou contre les changements de sens

En relecture, Virgule ne garde pas d'office une modification qui change un nombre, le
temps d'un verbe (auxiliaire ajouté ou retiré, passage au futur), le singulier ou le
pluriel d'un déterminant ou d'un pronom, « ou » en « et », ou qui déforme un nom propre
(`src/lib/ia/garde-fous.ts`). Elle reste proposée dans la revue, un clic suffit à la garder.
Les deux outils de mesure donnent aussi le résultat « avec garde-fous » :

| Corpus maison | Corrigées | Abîmées sans filtre | Abîmées avec filtre |
|---|---|---|---|
| qwen2.5 | 87 % | 3 % | 3 % |
| qwen3.5:4b | 83 % | 9 % | **0 %** |
| gemma3:4b | 81 % | 6 % | 6 % |

Le filtre ne coûte aucune correction. Les phrases encore abîmées ne changent pas le
sens : ce sont des fautes du modèle (« ne t'inquiète pas » → « ne t'inquiètes pas »).

## Complémentarité avec Grammalecte

L'IA corrige des fautes que Grammalecte ne voit pas (ou / où, ces / ses, a / à selon
le sens…), et Grammalecte reste plus sûr sur les règles mécaniques. Les deux restent
donc visibles : Grammalecte en continu, l'IA à la demande avec une revue des
modifications.

## Refaire l'évaluation

À refaire à chaque nouveau modèle intéressant, ou après un changement de consigne.
Mettre ce tableau à jour, le champ `qualite` du catalogue, son ordre, et
`MODELES_CONSEILLES` (`src/lib/ia/modeles.ts`, choix automatique au premier usage).
