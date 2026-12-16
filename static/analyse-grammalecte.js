// Analyse d'un paragraphe par Grammalecte, au format brut de Virgule.
//
// Ce script est partagé : le fil d'analyse de l'application le charge par
// importScripts (static/worker-grammalecte.js), et les tests le chargent sous Node
// (outils/grammalecte-node.cjs). Il suppose que les fichiers du moteur Grammalecte
// sont déjà chargés dans la même portée.

/* global conj, phonet, mfsp, thesaurus, helpers, gc_engine, lexgraph_fr, Verb */
/* exported VirguleGrammalecte */

var VirguleGrammalecte = (function () {
  "use strict";

  const MAX_SUGGESTIONS = 8;
  let correcteur = null;
  let stricte = false;

  /** Options Grammalecte selon les réglages de Virgule. */
  function options(reglages) {
    stricte = Boolean(reglages && reglages.typographieStricte);
    return new Map([
      // L'apostrophe droite et l'espace insécable multiplient les remarques sans
      // intérêt dans un message courant : signalées seulement en typographie stricte.
      ["apos", stricte],
      ["nbsp", stricte],
      // Espaces en trop (doubles espaces, espace en début de ligne) : désactivé par
      // défaut dans l'extension Firefox, car le HTML des pages en est plein ; utile ici.
      ["esp", true],
    ]);
  }

  function initialiser(reglages) {
    const debut = performance.now();
    conj.init(helpers.loadFile("grammalecte/fr/conj_data.json"));
    phonet.init(helpers.loadFile("grammalecte/fr/phonet_data.json"));
    mfsp.init(helpers.loadFile("grammalecte/fr/mfsp_data.json"));
    thesaurus.init(
      helpers.loadFile("grammalecte/fr/thesaurus1_data.json"),
      helpers.loadFile("grammalecte/fr/thesaurus2_data.json"),
    );
    gc_engine.load("JavaScript", "aHSL", "grammalecte/graphspell/_dictionaries");
    gc_engine.setOptions(options(reglages));
    correcteur = gc_engine.getSpellChecker();
    return { version: gc_engine.version, duree: performance.now() - debut };
  }

  function definirOptions(reglages) {
    gc_engine.setOptions(options(reglages));
  }

  /**
   * Analyse un paragraphe. Chaque erreur : positions dans le paragraphe, type de règle
   * Grammalecte (converti en famille par l'interface), identifiant de règle, message,
   * suggestions et lien éventuel.
   */
  function analyser(texte) {
    const erreurs = [];
    for (const e of gc_engine.parse(texte, "FR", false, null, false)) {
      // « deux cent un visiteurs » : « un » fait partie d'un nombre, le nom reste au pluriel.
      if (/^g3__gn_un_/.test(e.sRuleId) && /(?:vingt|trente|quarante|cinquante|soixante|cent|mille)(?:-| et | )un[e]?\s+$/i.test(texte.slice(0, e.nStart))) continue;
      let suggestions = e.aSuggestions || [];
      if (!stricte) {
        // « 1er », « XIXe », « 3e » sont justes ; seule la typographie soignée les veut
        // en exposant (1ᵉʳ, XIXᵉ). Signalés seulement en typographie stricte.
        if (/_exposants__/.test(e.sRuleId)) continue;
        // « 50 000 » → « 50 000 » : seule l'espace change (insécable), rien de visible.
        const sansEspaces = (x) => x.replace(/[\u00a0\u202f]/g, " ");
        const original = sansEspaces(texte.slice(e.nStart, e.nEnd));
        if (suggestions.length && suggestions.every((x) => sansEspaces(x) === original)) continue;
        // « 2ème » → « 2e » d'abord (au clavier), puis la forme en exposant « 2ᵉ ».
        suggestions = suggestions.flatMap((x) => {
          const simple = x.replace(/[ᵉʳᵈˢ]/g, (c) => ({ ᵉ: "e", ʳ: "r", ᵈ: "d", ˢ: "s" })[c]);
          return simple !== x ? [simple, x] : [x];
        });
      }
      erreurs.push({
        debut: e.nStart,
        fin: e.nEnd,
        type: e.sType,
        regle: e.sRuleId,
        message: e.sMessage,
        suggestions,
        lien: e.URL || "",
      });
    }
    for (const e of correcteur.parseParagraph(texte)) {
      // « place Bellecour », « chez Dupont » : nom propre inconnu du dictionnaire.
      if (/^\p{Lu}/u.test(e.sValue) && /(?:^|\s)(?:place|rue|avenue|boulevard|quai|cours|impasse|allée|chemin|gare|pont|parc|square|lycée|collège|hôpital|musée|château|église|chez|M\.|Mme|monsieur|madame|famille)\s+$/iu.test(texte.slice(0, e.nStart))) continue;
      // Un mot déjà signalé par la grammaire n'est pas signalé une seconde fois.
      if (erreurs.some((g) => g.debut < e.nEnd && g.fin > e.nStart)) continue;
      const suggestions = [];
      for (const lot of correcteur.suggest(e.sValue, MAX_SUGGESTIONS)) {
        suggestions.push(...lot);
        if (suggestions.length >= MAX_SUGGESTIONS) break;
      }
      // Fautes de frappe que le moteur range mal ou oublie (« dasn » → « dans »,
      // « écivain » → « écrivain », « copurs » → « cours ») : ajoutées en fin de liste,
      // l'interface les retrie par distance. Jusqu'à 4 places leur sont réservées.
      const frappe = fautesDeFrappe(e.sValue).filter((p) => !suggestions.includes(p)).slice(0, 4);
      if (frappe.length) suggestions.splice(MAX_SUGGESTIONS - frappe.length, Infinity, ...frappe);
      const passeSimple = passeSimpleInvente(e.sValue, suggestions, texte.slice(0, e.nStart));
      if (passeSimple) suggestions.unshift(passeSimple);
      erreurs.push({
        debut: e.nStart,
        fin: e.nEnd,
        type: "ortho",
        regle: "ortho",
        message: `Mot inconnu du dictionnaire : « ${e.sValue} ».`,
        suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
        // Gardée en tête quand l'interface retrie les suggestions par ressemblance.
        prioritaire: passeSimple || undefined,
        lien: "",
      });
    }
    return erreurs.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  }

  const LETTRES = "abcdefghijklmnopqrstuvwxyzéèêëàâîïôûùüç";

  /**
   * Mots du dictionnaire à une faute de frappe de `mot` : deux lettres voisines
   * inversées, une lettre oubliée, une lettre en trop. L'élision de tête (« l' ») est
   * gardée telle quelle. Au plus 6 mots.
   */
  function fautesDeFrappe(mot) {
    const m = /^((?:[a-zA-Z]{1,5})['’])?(.+)$/u.exec(mot);
    const tete = m[1] || "";
    const corps = m[2];
    if (corps.length < 3 || /[^\p{L}-]/u.test(corps) || /^\p{Lu}/u.test(corps)) return [];
    const vus = new Set();
    const essayer = (c) => {
      if (c !== corps && c.length > 2 && !vus.has(c) && correcteur.isValid(c)) vus.add(c);
    };
    for (let i = 0; i < corps.length - 1; i++) essayer(corps.slice(0, i) + corps[i + 1] + corps[i] + corps.slice(i + 2));
    for (let i = 0; i <= corps.length; i++) for (const l of LETTRES) essayer(corps.slice(0, i) + l + corps.slice(i));
    for (let i = 0; i < corps.length; i++) essayer(corps.slice(0, i) + corps.slice(i + 1));
    return [...vus].slice(0, 6).map((c) => tete + c);
  }

  // Terminaisons du passé simple des verbes en -er, avec la personne qu'elles désignent.
  const FINALES_PASSE_SIMPLE = [
    ["èrent", ":3p"],
    ["âmes", ":1p"],
    ["âtes", ":2p"],
    ["ai", ":1s"],
    ["as", ":2s"],
    ["a", ":3s"],
  ];

  /**
   * Passé simple d'un verbe qui n'est pas en -er, conjugué comme s'il l'était
   * (« elle réponda » → « répondit », « je prena » → « pris »). Le verbe est cherché parmi
   * les suggestions du correcteur (« répond », « réponde »… → répondre). `avant` : le texte
   * qui précède, pour « je prena » (1re personne malgré la finale -a). `null` sinon.
   */
  function passeSimpleInvente(mot, suggestions, avant) {
    const m = mot.toLowerCase();
    const finale = FINALES_PASSE_SIMPLE.find(([f]) => m.endsWith(f) && m.length > f.length + 1);
    if (!finale) return null;
    const radical = m.slice(0, -finale[0].length);
    const apresJe = /(?:^|[^\p{L}])j(?:e\s+|['’]\s*)(?:(?:ne|me|te|se|nous|vous|lui|leur|le|la|les|y|en)\s+|[nmtsl]['’]\s*)*$/iu.test(avant);
    const personne = finale[1] === ":3s" && apresJe ? ":1s" : finale[1];
    for (const s of suggestions) {
      for (const verbe of infinitifs(s)) {
        if (verbe.endsWith("er") || !verbe.startsWith(radical.slice(0, -1))) continue;
        if (!conj.hasConj(verbe, ":Is", personne)) continue;
        const forme = conj.getConj(verbe, ":Is", personne);
        if (forme && forme !== m && !suggestions.includes(forme)) {
          return mot[0] === mot[0].toUpperCase() ? forme[0].toUpperCase() + forme.slice(1) : forme;
        }
        return null;
      }
    }
    return null;
  }

  function synonymes(mot) {
    return thesaurus.getSyns(mot);
  }

  /** Infinitifs possibles d'un mot : lui-même s'il est un infinitif, sinon ses lemmes verbaux. */
  function infinitifs(mot) {
    const m = mot.trim().toLowerCase().replace(/’/g, "'");
    if (!m) return [];
    if (conj.isVerb(m)) return [m];
    const lemmes = correcteur
      .getMorph(m)
      .filter((x) => x.includes(":V"))
      .map((x) => x.slice(1, x.indexOf("/")));
    // Verbes très courants d'abord : « suis » → être (pas suivre), « allions » → aller.
    const courants = ["être", "avoir", "aller", "faire", "dire", "pouvoir", "voir", "savoir", "venir", "devoir"];
    const rang = (v) => (courants.includes(v) ? courants.indexOf(v) : courants.length);
    return [...new Set(lemmes)].filter((v) => conj.isVerb(v)).sort((x, y) => rang(x) - rang(y));
  }

  /**
   * Tableau de conjugaison d'un verbe (ou d'une forme conjuguée : « allions » → aller).
   * `formes` : pronominal, negatif, composes (temps composés), interrogatif, feminin.
   * `null` si le mot n'est pas un verbe connu.
   */
  function conjuguer(mot, formes) {
    const f = formes || {};
    const verbes = infinitifs(mot);
    if (!verbes.length) return null;
    const verbe = new Verb(verbes[0]);
    const pronominalPossible = verbe.nPronominable !== -1;
    const table = verbe.createConjTable(
      pronominalPossible && !!f.pronominal,
      !!f.negatif,
      !!f.composes,
      !!f.interrogatif,
      !!f.feminin,
    );
    return { verbe: verbes[0], autres: verbes.slice(1), info: verbe.sInfo, pronominalPossible, table };
  }

  /** Analyse d'un mot : nature, genre, nombre, lemme (lexicographe de Grammalecte). */
  function analyserMot(mot) {
    const m = mot.trim().replace(/’/g, "'");
    let morphs = correcteur.getMorph(m);
    if (!morphs.length && m !== m.toLowerCase()) morphs = correcteur.getMorph(m.toLowerCase());
    return [...new Set(morphs)].map((x) => ({
      lemme: x.slice(1, x.indexOf("/")),
      description: lexgraph_fr.readableMorph(x).trim(),
    }));
  }

  return { initialiser, definirOptions, analyser, synonymes, conjuguer, analyserMot };
})();
