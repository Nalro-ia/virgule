// Fil d'analyse de Virgule : fait tourner Grammalecte hors du fil de l'interface.
//
// Le moteur vient de l'extension Firefox officielle (voir vendor/PROVENANCE.md) et
// s'utilise ici comme dans l'extension : fichiers chargés à la suite par
// importScripts, données lues par XMLHttpRequest synchrone (permis dans un worker).
// Les fichiers du moteur sont copiés dans static/grammalecte par `npm run vendor`.

/* global importScripts, VirguleGrammalecte */

importScripts(
  "grammalecte/graphspell/helpers.js",
  "grammalecte/graphspell/str_transform.js",
  "grammalecte/graphspell/char_player.js",
  "grammalecte/graphspell/lexgraph_fr.js",
  "grammalecte/graphspell/ibdawg.js",
  "grammalecte/graphspell/spellchecker.js",
  "grammalecte/text.js",
  "grammalecte/graphspell/tokenizer.js",
  "grammalecte/fr/conj.js",
  "grammalecte/fr/mfsp.js",
  "grammalecte/fr/phonet.js",
  "grammalecte/fr/thesaurus.js",
  "grammalecte/fr/cregex.js",
  "grammalecte/fr/gc_options.js",
  "grammalecte/fr/gc_functions.js",
  "grammalecte/fr/gc_rules.js",
  "grammalecte/fr/gc_rules_graph.js",
  "grammalecte/fr/gc_engine.js",
  "analyse-grammalecte.js",
);

onmessage = (evenement) => {
  const { id, commande, donnees } = evenement.data;
  try {
    let resultat;
    switch (commande) {
      case "init":
        resultat = VirguleGrammalecte.initialiser(donnees);
        break;
      case "options":
        VirguleGrammalecte.definirOptions(donnees);
        resultat = true;
        break;
      case "analyser": {
        const debut = performance.now();
        resultat = {
          paragraphes: donnees.paragraphes.map((p) => VirguleGrammalecte.analyser(p)),
          duree: performance.now() - debut,
        };
        break;
      }
      case "synonymes":
        resultat = VirguleGrammalecte.synonymes(donnees.mot);
        break;
      case "conjuguer":
        resultat = VirguleGrammalecte.conjuguer(donnees.mot, donnees.formes);
        break;
      case "analyserMot":
        resultat = VirguleGrammalecte.analyserMot(donnees.mot);
        break;
      case "candidatsAccord":
        resultat = VirguleGrammalecte.candidatsAccord(donnees.phrases);
        break;
      default:
        throw new Error(`Commande inconnue : ${commande}`);
    }
    postMessage({ id, resultat });
  } catch (e) {
    postMessage({ id, erreur: String(e && e.message ? e.message : e) });
  }
};
