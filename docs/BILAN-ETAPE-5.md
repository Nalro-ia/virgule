# Bilan de l'étape 5 — détection renforcée

12 décembre 2026. Version **0.6.0**. Voir l'étape 5 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Premier jeu de règles Virgule (4.2) | ✅ 15 règles, chacune testée sur des phrases fautives et justes |
| Module LanguageTool facultatif, serveur local (4.2, 7) | ✅ branché, réglable, testé avec un faux serveur |
| Téléchargement de LanguageTool à la demande (4.2) | ⚠️ page officielle ouverte ; l'installation reste manuelle (Java requis) |
| Fusion multi-sources : doublons, conflits, confiance (4.2) | ✅ chevauchements, vote sur le texte produit, arbitrage |
| Corpus de référence (feuille de route 0.6) | ✅ référence + nouveau corpus de validation |

## Mesures

| Corpus | Grammalecte seul | Toutes les sources |
|---|---|---|
| Référence : fautes détectées (60) | 82 % | **98 %** |
| Référence : fausses alertes (30 phrases justes) | 0 | **0** |
| Validation : fautes détectées (20) | 20 % | **100 %** |
| Validation : fausses alertes (30 phrases justes) | 0 | **0** |

Le corpus de validation a été écrit **après** les règles. Sa première mesure donnait
85 % et une fausse alerte. Elle a révélé trois défauts, corrigés ensuite :
- « J'aimerai » n'était pas reconnu ;
- « a vélo » était trop large ;
- une phrase du corpus était fausse : « se sont menti » est juste.

Ce corpus reste petit. Il faudra l'élargir avec de vrais textes avant de tirer des
conclusions plus fortes.

Tests automatiques : 63 tests TypeScript, 12 tests Rust.

## Choix faits pendant l'étape

- **Règles au contexte étroit** : chaque règle n'agit que dans des tournures sûres. Par
  exemple, « ou » devient « où » après « sais », « dis-moi » ou « le pays », et devant
  un sujet. On manque quelques fautes, mais on évite les fausses alertes.
- **Exemples justes dans chaque règle** : les tests échouent si une règle signale une
  phrase correcte voisine, ou une phrase juste du corpus.
- **LanguageTool en local uniquement** : l'analyse a lieu à chaque frappe. Une adresse
  en ligne enverrait donc tout le texte en continu. Le Rust refuse toute adresse qui ne
  désigne pas l'ordinateur.
- **Pas de téléchargement automatique de LanguageTool** : il demande Java et environ
  250 Mo. Virgule ouvre la page officielle, comme pour Ollama.
- **LanguageTool sans son orthographe** : Grammalecte et le dictionnaire personnel s'en
  chargent déjà. Cela évite des doublons et les mots perso signalés à tort.
- **Fusion par le texte produit** : « a » corrigé en « à » par Grammalecte, et « a vélo »
  corrigé en « à vélo » par une règle Virgule, donnent le même texte. Ils votent donc
  ensemble.

## Points à traiter

1. Essayer l'analyse renforcée avec un vrai serveur LanguageTool : je ne l'ai pas
   installé sans ton accord, et l'essai s'est fait avec un faux serveur.
2. « ces / ses » (« Il a oublié ces clés ») reste non détecté : le contexte est trop
   ambigu pour une règle sûre. C'est un bon cas pour l'IA.
3. Élargir le corpus de validation avec de vrais textes, comme le conte de Lucas.
