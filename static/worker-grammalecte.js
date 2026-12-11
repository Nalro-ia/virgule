// Fil d'analyse de Virgule : fait tourner Grammalecte hors du fil de l'interface.
//
// Le moteur vient de l'extension Firefox officielle (voir vendor/PROVENANCE.md) et
// s'utilise ici comme dans l'extension : fichiers chargés à la suite par
// importScripts, données lues par XMLHttpRequest synchrone (permis dans un worker).
// Les fichiers du moteur sont copiés dans static/grammalecte par `npm run vendor`.

/* global importScripts, helpers, conj, phonet, mfsp, thesaurus, gc_engine */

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
);

// Options désactivées par défaut : l'apostrophe courbe et l'espace insécable
// multiplient les remarques sans intérêt dans un message courant.
const OPTIONS = new Map([
  ["apos", false],
  ["nbsp", false],
]);

let correcteur = null;

function initialiser() {
  const debut = performance.now();
  conj.init(helpers.loadFile("grammalecte/fr/conj_data.json"));
  phonet.init(helpers.loadFile("grammalecte/fr/phonet_data.json"));
  mfsp.init(helpers.loadFile("grammalecte/fr/mfsp_data.json"));
  thesaurus.init(
    helpers.loadFile("grammalecte/fr/thesaurus1_data.json"),
    helpers.loadFile("grammalecte/fr/thesaurus2_data.json"),
  );
  gc_engine.load("JavaScript", "aHSL", "grammalecte/graphspell/_dictionaries");
  gc_engine.setOptions(OPTIONS);
  correcteur = gc_engine.getSpellChecker();
  return { version: gc_engine.version, duree: performance.now() - debut };
}

/** Analyse un paragraphe et rend les erreurs au format commun de Virgule. */
function analyserParagraphe(texte) {
  const erreurs = [];
  for (const e of gc_engine.parse(texte, "FR", false, null, false)) {
    erreurs.push({
      debut: e.nStart,
      fin: e.nEnd,
      type: e.sType,
      regle: e.sRuleId,
      message: e.sMessage,
      suggestions: e.aSuggestions || [],
      lien: e.URL || "",
      source: "grammalecte",
    });
  }
  for (const e of correcteur.parseParagraph(texte)) {
    // Un mot déjà signalé par la grammaire n'est pas signalé une seconde fois.
    if (erreurs.some((g) => g.debut < e.nEnd && g.fin > e.nStart)) continue;
    const suggestions = [];
    for (const lot of correcteur.suggest(e.sValue, 8)) {
      suggestions.push(...lot);
      if (suggestions.length >= 8) break;
    }
    erreurs.push({
      debut: e.nStart,
      fin: e.nEnd,
      type: "ortho",
      regle: "ortho",
      message: `Mot inconnu du dictionnaire : « ${e.sValue} ».`,
      suggestions: suggestions.slice(0, 8),
      lien: "",
      source: "grammalecte",
    });
  }
  return erreurs.sort((a, b) => a.debut - b.debut);
}

onmessage = (evenement) => {
  const { id, commande, donnees } = evenement.data;
  try {
    let resultat;
    switch (commande) {
      case "init":
        resultat = initialiser();
        break;
      case "analyser": {
        const debut = performance.now();
        resultat = {
          paragraphes: donnees.paragraphes.map((p) => analyserParagraphe(p)),
          duree: performance.now() - debut,
        };
        break;
      }
      case "synonymes":
        resultat = thesaurus.getSyns(donnees.mot);
        break;
      default:
        throw new Error(`Commande inconnue : ${commande}`);
    }
    postMessage({ id, resultat });
  } catch (e) {
    postMessage({ id, erreur: String(e && e.message ? e.message : e) });
  }
};
