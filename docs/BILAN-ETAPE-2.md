# Bilan de l'étape 2 — IA

12 décembre 2026. Version **0.3.0**. Voir l'étape 2 dans le
[cahier des charges](CAHIER-DES-CHARGES.md#11-étapes-de-construction).

## Ce qui a été fait

| Fonction (cahier des charges) | État |
|---|---|
| Ollama, en local (5.4) | ✅ |
| Service compatible OpenAI : LM Studio, llama.cpp, services en ligne (5.4) | ✅ adresse, modèle, clé |
| Clés dans le coffre sécurisé du système (5.4) | ✅ Gestionnaire d'identification de Windows |
| Relecture contextuelle sans reformuler (4.5) | ✅ « Tout corriger », Ctrl+Maj+E |
| Reformuler : 6 tons (4.5) | ✅ menu « Reformuler » |
| Comparaison avant/après mot à mot (garde-fou) | ✅ revue des modifications |
| Contrôle des références : chiffres, dates, heures, liens, e-mails, codes | ✅ alerte |
| Annulation en un clic | ✅ par modification, « Tout annuler », Ctrl+Z |
| Texte anglais : pas de correction française | ✅ |
| Longs textes découpés en blocs | ✅ blocs traités l'un après l'autre (voir plus bas) |
| Évaluation maison des modèles (5.3) | ✅ [MODELES-IA.md](MODELES-IA.md) |
| Confirmation avant d'envoyer un secret en ligne (8) | ✅ |

En plus du cahier des charges :
- **Réponse affichée au fil de l'eau** et bouton **Arrêter** ;
- **choix automatique du modèle** au premier usage (le meilleur conseillé installé) ;
- **réponses nettoyées** : préambules, guillemets et blocs de code ajoutés par le
  modèle sont retirés ;
- **longueur de réponse bornée** : un modèle qui part en boucle s'arrête de lui-même.

Reporté (P2 du cahier des charges) : retoucher, raccourcir / développer, écriture
inclusive, traduction, proposer une réponse, avis sur le ton, onglet Discussion.

## Mesures

| Mesure | Résultat |
|---|---|
| Phrases du corpus corrigées par qwen2.5 | **90 %** (Grammalecte seul : 80 % détectées) |
| Phrases justes abîmées par qwen2.5 | **3 %** (1 sur 29) |
| Temps par phrase, modèle chargé (GTX 1060) | ~0,8 s |
| Premier chargement de qwen2.5 en mémoire vidéo | ~15 s |
| Tests automatiques | 23 tests TypeScript, 7 tests Rust |

Sur la phrase d'essai « Bonjour a tous, les dossier sont livré demain a 14h30. Je vous
est envoyer le devis… ou vous en ete. », qwen2.5 corrige les 7 fautes, dont « ou →
où », que Grammalecte rate, et « ete → êtes », pour lequel Grammalecte propose à tort
« été ».

## Choix faits pendant l'étape

- **Les requêtes passent par le Rust** (`src-tauri/src/ia.rs`) : pas de blocage CORS
  et la clé d'API ne transite jamais par la fenêtre.
- **Blocs traités l'un après l'autre**, pas en parallèle : un modèle local sur une
  carte de 6 Go ne traite qu'une demande à la fois, et Ollama met les autres en file.
  Le parallélisme sera utile avec un service en ligne (à voir à l'étape 3).
- **Grammalecte reste affiché pendant la revue de l'IA** : les deux se complètent.

## Points à traiter

1. **Essais dans l'application** (le navigateur ne passe pas par le Rust) : relecture et
   reformulation, clé d'API enregistrée puis supprimée, service compatible OpenAI (par
   exemple LM Studio), Ollama arrêté (message clair attendu).
2. Ollama occupé par un autre modèle : la demande attend sans explication. Afficher
   « chargement du modèle » à l'étape 3 (paliers et catalogue).
3. Erreurs restantes de qwen2.5 (« Quand à moi », « Sa ira ») : à suivre avec les
   règles Virgule (étape 5).
