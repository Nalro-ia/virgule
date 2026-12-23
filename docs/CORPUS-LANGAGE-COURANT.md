# Corpus du langage courant

Les corpus actuels contiennent des pièges de grammaire et des phrases de Wikipédia. Il
manque le français de tous les jours : messages, forums, courriels, école. Ces nouveaux
corpus spécialisés servent à mesurer Virgule sur ce que les gens écrivent vraiment.

| Corpus | Contenu |
|---|---|
| `messages` | SMS, WhatsApp, Discord |
| `forums` | questions, avis, commentaires, réseaux sociaux |
| `travail` | courriels, candidatures, comptes rendus |
| `ecole` | rédactions, exposés, lettres à une administration |

## Règles du jeu

- **À l'aveugle** : chaque corpus passe dans Virgule *avant* toute nouvelle règle, et ce
  premier résultat est publié tel quel. Ensuite, une moitié sert à progresser ; l'autre
  n'est jamais lue et sert à toutes les mesures suivantes.
- **Plusieurs auteurs** : au moins deux IA différentes, ou de vraies personnes, pour ne pas
  apprendre les habitudes d'une seule.
- **Vrais messages de forums** : utiles pour mesurer sur son propre PC, mais jamais mis dans
  ce dépôt public (ils appartiennent à leurs auteurs). Retirer noms et pseudos.

## Consigne à copier dans une IA

Remplacer `THÈME` par une ligne du tableau, une demande par thème.

```text
Tu écris des textes pour tester un correcteur de français. Thème : THÈME.

Écris 60 textes courts (1 à 3 phrases), très variés : auteurs de tous âges, sujets
différents, tons différents.
- 40 textes contiennent des fautes que de vraies personnes font sans s'en rendre compte :
  accords oubliés, é/er/ez, homophones (a/à, et/est, ces/ses, sa/ça, on/ont, quand/quant…),
  terminaisons de verbes, lettres oubliées ou doublées, accents, mots collés ou séparés,
  négation oubliée, apostrophes. De 1 à 4 fautes par texte, réparties naturellement.
- 20 textes n'ont AUCUNE faute, mais ressemblent aux autres : langage familier, phrases
  incomplètes, mots anglais courants, prénoms, tournures orales correctes.

Pour chaque texte, donne la version corrigée. Corrige seulement les fautes : ne change ni
le style, ni les mots, ni le ton. Garde « on », « ça », « super » et le vocabulaire
familier. N'invente pas de fautes que personne ne fait. N'explique rien.

Réponds uniquement avec un tableau JSON :
[{"ecrit": "texte tel qu'écrit", "corrige": "texte corrigé"}]
Pour un texte sans faute, "ecrit" et "corrige" sont identiques.
```

Enregistrer chaque réponse dans `nouveaux-corpus/`, avec le thème et l'IA dans le nom
(`messages-gemini.json`). Ce dossier reste hors du dépôt jusqu'à la vérification des textes.
