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
      // « Je sais pas » → « je ne sais pas » : éteint par défaut dans Grammalecte, mais
      // Virgule corrige de l'écrit, où « ne » est obligatoire.
      ["neg", true],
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
   * « La maison qu'il a décidé de vendre » : « que » est complément de l'infinitif, pas
   * d'accord. « Le livre de ma sœur que j'ai lu » : l'accord se fait peut-être avec « livre ».
   */
  function codDouteux(texte, debut, fin) {
    const infinitif = /^ (?:de |d['’]|à )(?:(?:ne |me |te |se |le |la |les |lui |leur |nous |vous |y |en |[mtsl]['’]))*(\p{L}+)/u.exec(texte.slice(fin));
    if (infinitif && natures(infinitif[1]).some((d) => /infinitif/.test(d))) return true;
    const double = /(\p{L}+) (?:de (?:la |l['’]|ma |ta |sa |mon |ton |son |mes |tes |ses |notre |votre |leurs? |nos |vos |cet?t?e? |ces )|du |des )\p{L}+(?: \p{L}+)? (?:que |qu['’])[^,.;:!?]*$/u.exec(texte.slice(0, debut));
    const gn = double && genreNombreNom(double[1]);
    return Boolean(gn && [...accordsParticipe(texte.slice(debut, fin))].some((x) => (!gn.g || x[0] === gn.g) && (!gn.n || x[1] === gn.n)));
  }

  // Verbes en h aspiré : « il ne hurle pas », mais « il n'habite pas ».
  const H_ASPIRE = /^(?:hai|hur|heurt|hauss|hiss|harc|hant|hoch|hach|hâ|hal[eè]t)/i;

  /**
   * Remet d'aplomb les suggestions de Grammalecte pour un « ne » oublié : « J'ai pas » donne
   * « Je n'ai » (et non « J'n'ai »), « C'est pas » donne « Ce n' ». `null` : rien à signaler
   * (« il avance pas à pas »).
   */
  function negationPropre(texte, debut, fin, suggestions) {
    if (/^(?: ?\p{L}+)? pas à pas(?!\p{L})/u.test(texte.slice(fin))) return null;
    const mot = texte.slice(debut, fin);
    // « n'suis », « n'va » : « n' » seulement devant une voyelle ou un h.
    let formes = suggestions.map((x) => x.replace(/[’]/g, "'").toLowerCase().replace(/^n'(?![aeiouyhàâéèêëîïôûœ])/u, "ne ").replace(/^ne (?=h)/u, (n) => (H_ASPIRE.test(x.replace(/^n(?:e |['’])/u, "")) ? n : "n'")));
    const elision = /(?:^|[^\p{L}])(j)['’]$/iu.exec(texte.slice(0, debut));
    if (elision) {
      debut -= 2;
      formes = formes.map((x) => "je " + x);
      return { debut, suggestions: formes.map((x) => (elision[1] === "J" ? "J" + x.slice(1) : x)) };
    }
    return { debut, suggestions: formes.map((x) => (/^\p{Lu}/u.test(mot) ? x[0].toUpperCase() + x.slice(1) : x)) };
  }

  // Un sujet placé après le participe (« est nommé un président »), pas « une première fois ».
  const SUJET_APRES = /^ (?:un|une|des) (?!(?:\p{L}+ )?fois(?!\p{L}))/u;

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
      if (/^g2__neg_/.test(e.sRuleId)) {
        const n = negationPropre(texte, e.nStart, e.nEnd, e.aSuggestions || []);
        if (n) erreurs.push({ debut: n.debut, fin: e.nEnd, type: e.sType, regle: e.sRuleId, message: "Négation : à l'écrit, « ne » est obligatoire avec « pas », « jamais », « rien » (je ne sais pas).", suggestions: n.suggestions, lien: e.URL || "" });
        continue;
      }
      if (/COD_que_avoir/.test(e.sRuleId) && codDouteux(texte, e.nStart, e.nEnd)) continue;
      if (/^gv1__ppas_sujet_être_accord/.test(e.sRuleId)) {
        const apres = texte.slice(e.nEnd);
        // « Le Canada est partie à la convention » : « être partie à », sans accord.
        if (texte.slice(e.nStart, e.nEnd).endsWith("partie") && /^ (?:au|aux|à (?:la|l['’]|ce|cet|cette|un|une)) ?(?:présente? )?(?:traités?|conventions?|accords?|contrat|protocole|pacte|procès|procédure|litige|instance|conflit)(?![\p{L}])/u.test(apres)) continue;
        // « La même année est construit un pont » : après une date, le sujet suit le verbe.
        if (SUJET_APRES.test(apres) && /(?:^|[\s'’])(?:année|semaine|journée|nuit|soirée|époque|décennie|saison)(?: \p{L}+)? (?:est|sont|était|étaient|fut|furent|sera|seront)(?: \p{L}+)? $/iu.test(texte.slice(0, e.nEnd).replace(/\S+$/, ""))) continue;
      }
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
        suggestions: mieuxSuggerer(texte, e.nStart, e.nEnd, e.sRuleId, suggestions),
        lien: e.URL || "",
      });
    }
    // « Elle ma dit », « nous on expliqué » : la vraie faute remplace celle que Grammalecte
    // croit voir à côté (« mon dite », « on explique »).
    for (const e of tournures(texte)) {
      const voisines = erreurs.filter((g) => g.debut < e.fin + (e.portee || 0) && g.fin > e.debut);
      if (voisines.some((g) => !/gn_ma_ta_sa|gn_det_epi_plur|conj_tu_|conj_on_|conf_on_|conf_il_non_verbe|conf_tu_non_verbe|conf_je_non_verbe|conf_se_ceux_ce|conj_je_|conf_déterminant_fem_sing_verbe/.test(g.regle))) continue;
      for (const g of voisines) erreurs.splice(erreurs.indexOf(g), 1);
      delete e.portee;
      erreurs.push(e);
    }
    for (const e of correcteur.parseParagraph(texte)) {
      // « place Bellecour », « chez Dupont » : nom propre inconnu du dictionnaire.
      if (/^\p{Lu}/u.test(e.sValue) && /(?:^|\s)(?:place|rue|avenue|boulevard|quai|cours|impasse|allée|chemin|gare|pont|parc|square|lycée|collège|hôpital|musée|château|église|chez|M\.|Mme|monsieur|madame|famille)\s+$/iu.test(texte.slice(0, e.nStart))) continue;
      // « open space » : seul « open » est dans le dictionnaire.
      if (/^spaces?$/i.test(e.sValue) && /(?:^|[^\p{L}])open[ -]$/iu.test(texte.slice(0, e.nStart))) continue;
      // Un mot déjà signalé par la grammaire n'est pas signalé une seconde fois.
      if (erreurs.some((g) => g.debut < e.nEnd && g.fin > e.nStart)) continue;
      const suggestions = [...suggestionsOrtho(e.sValue)];
      const avant = texte.slice(0, e.nStart);
      if (nomInconnu(e.sValue, avant, texte.slice(e.nEnd), suggestions)) continue;
      const passeSimple = passeSimpleInvente(e.sValue, suggestions, avant);
      if (passeSimple) suggestions.unshift(passeSimple);
      const abrege = abreviation(e.sValue, avant);
      if (abrege) suggestions.unshift(...abrege.filter((x) => !suggestions.includes(x)));
      erreurs.push({
        debut: e.nStart,
        fin: e.nEnd,
        type: "ortho",
        regle: "ortho",
        message: `Mot inconnu du dictionnaire : « ${e.sValue} ».`,
        // L'interface les trie (lettres, fréquence, contexte) et garde les premières.
        suggestions,
        // Gardée en tête après le tri.
        prioritaire: abrege?.[0] || passeSimple || undefined,
        favorables: favorables(avant, suggestions),
        lien: "",
      });
    }
    // Accord du participe avec un sujet éloigné, quand Grammalecte n'a rien vu à cet endroit.
    for (const e of accordsSujet(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
    // Homophones tranchés par le verbe de la phrase (et/est, a/à, son/sont, où/ou…).
    for (const e of homophonesVerbe(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
    // Subjonctif, accords avec « avoir », négation : ce que la phrase entière permet de voir.
    for (const e of accordsEtModes(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
    // Le verbe et son sujet : l'avis de la phrase entière passe devant celui de Grammalecte.
    const { fautes, justes } = accordsVerbe(texte);
    for (const e of [...fautes, ...accordsSimples(texte), ...fautesCourantes(texte)]) {
      const memes = erreurs.filter((g) => g.debut < e.fin && g.fin > e.debut);
      if (e.discret && memes.length) continue;
      delete e.discret;
      if (e.portee !== undefined) for (const g of erreurs.filter((x) => x.debut === e.portee && /conf_à_a|conf_a_à/.test(x.regle))) erreurs.splice(erreurs.indexOf(g), 1);
      delete e.portee;
      if (memes.some((g) => g.debut !== e.debut || g.fin !== e.fin || g.regle.startsWith("virgule_"))) continue;
      for (const g of memes) erreurs.splice(erreurs.indexOf(g), 1);
      if (memes.some((g) => /conj_|conf_non_verbe/.test(g.regle))) e.suggestions = [...new Set([...e.suggestions, ...memes.flatMap((g) => g.suggestions)])].slice(0, MAX_SUGGESTIONS);
      erreurs.push(e);
    }
    // « Quelle beau film » : le nom tranche, un seul des deux mots est faux.
    for (const g of erreurs.filter((x) => /^g3__gn_quel(?:le)?s?_1m/.test(x.regle))) {
      const m = /^\p{L}+ (\p{L}+) (\p{L}+)/u.exec(texte.slice(g.debut));
      const genre = m && genreNombreNom(m[2])?.g;
      if (!genre) continue;
      const inutile = erreurs.find((x) => x !== g && x.debut === g.fin + 1 && /^g3__gn_quel/.test(x.regle));
      if (inutile) erreurs.splice(erreurs.indexOf(/^quelle/i.test(m[0]) === (genre === "f") ? g : inutile), 1);
    }
    // « C'est moi qui finis » est juste.
    for (const j of justes) for (const g of erreurs.filter((x) => x.debut === j.debut && /conf_qui_adj/.test(x.regle))) erreurs.splice(erreurs.indexOf(g), 1);
    for (const e of accordsAttribut(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
    // Accords dans le groupe du nom : « les participant », « une ville situé ».
    // (« ses dommage » → « c'est dommage » : pas de pluriel à corriger en plus.)
    const sansNom = erreurs.filter((g) => /^virgule_ses_(?:cest(?:_2)?|sest)$/.test(g.regle));
    // « Ces vraiment gentil » → « C'est » : « gentil » n'a plus à passer au pluriel.
    for (const x of sansNom) {
      const g = erreurs.find((y) => y.debut > x.fin && /^g3__gn_(?:ces_aux|det_epi)_plur/.test(y.regle));
      if (g && /^(?:\s+\p{L}+){0,3}\s+$/u.test(texte.slice(x.fin, g.debut))) erreurs.splice(erreurs.indexOf(g), 1);
    }
    for (const e of accordsGroupe(texte)) {
      if (erreurs.some((g) => g.debut < e.fin && g.fin > e.debut) || sansNom.some((g) => /^(?:\s+\p{L}+){0,3}\s+$/u.test(texte.slice(g.fin, e.debut)))) continue;
      erreurs.push(e);
    }
    majusculesPhrase(texte, erreurs);
    return sansPieges(texte, erreurs).sort((a, b) => a.debut - b.debut || a.fin - b.fin);
  }

  // ── Majuscule en début de phrase, au milieu d'un paragraphe ─────────────────
  // Grammalecte ne la réclame qu'après un point suivi d'une espace. Après « ! » et « ? », la
  // minuscule est parfois juste : incise (« Viens ! dit-elle »), interjection (« Ah ! quel
  // dommage »), questions en chaîne (« Où ? quand ? comment ? »), nom de marque (« Yahoo! est »).

  const INTERJECTION = /^(?:a+h+|o+h+|e+h+|hé|ô|ha|ho|hi|hélas|hein|tiens|tenez|ouf|aïe|ouïe|bah|ben|bof|chut|hop|hum|hem|euh|fi|hourra|holà|eh bien|hé bien|eh quoi|quoi|mon dieu|grand dieu|dieu|ciel|diable|parbleu|morbleu|pardieu|ma foi|allons|las|pan|boum|paf|vlan|crac|bang|clac|ah (?:ça|oui|non)|oh (?:oui|non|là là))$/iu;
  const PAROLE = "(?:dis|dit|disent|disait|disaient|dirent|fis|fit|firent|fait|répli\\p{L}+|répond\\p{L}*|demand\\p{L}+|cri\\p{L}+|écri\\p{L}+|exclam\\p{L}+|lanc\\p{L}+|lanç\\p{L}+|murmur\\p{L}+|hurl\\p{L}+|soupir\\p{L}+|souffl\\p{L}+|chuchot\\p{L}+|interrog\\p{L}+|questionn\\p{L}+|ajout\\p{L}+|repr(?:is|it|end|irent|ennent|enait)|poursuiv\\p{L}+|poursuit|continu\\p{L}+|insist\\p{L}+|protest\\p{L}+|grogn\\p{L}+|gromm\\p{L}+|grond\\p{L}+|gémi\\p{L}*|rétorqu\\p{L}+|ripost\\p{L}+|interrompi\\p{L}+|interromp\\p{L}*|enchaîn\\p{L}+|conclu\\p{L}*|pens\\p{L}+|song\\p{L}+|plaisant\\p{L}+|ironis\\p{L}+|ricann\\p{L}+|rugi\\p{L}*|balbuti\\p{L}+|bégay\\p{L}+|articul\\p{L}+|déclar\\p{L}+|observ\\p{L}+|remarqu\\p{L}+|appel\\p{L}+|supplia\\p{L}*|suppli\\p{L}+|implor\\p{L}+|ordonn\\p{L}+|chant\\p{L}+|clam\\p{L}+|scand\\p{L}+|écriv\\p{L}+|écrit|étonn\\p{L}+|inquiét\\p{L}+|inquièt\\p{L}+|indign\\p{L}+|émerveill\\p{L}+|moqu\\p{L}+|enqu[ié]\\p{L}+|coup\\p{L}+|tonn\\p{L}+|gueul\\p{L}+|brail\\p{L}+|aboy\\p{L}+|glapi\\p{L}*|hasard\\p{L}+|risqu\\p{L}+|sangl\\p{L}+|pleur\\p{L}+|ri(?:t|rent)|sourit)";
  // « dit-elle », « s'écria Paul », « lui demanda le garde », mais pas « dis-moi la vérité ».
  const INCISE = new RegExp(`^(?:(?:me|te|se|lui|leur|nous|vous|m['’]|t['’]|s['’])\\s?)*(?:(?:a|ai|ont|avait|avaient|est|était|s['’]est|s['’]était)(?:-t)?(?:-(?:je|il|elle|on|ils|elles))? ?)?${PAROLE}(?:(?:-t)?-(?:je|il|elle|on|ils|elles)(?!\\p{L})|\\s+(?:\\p{Lu}|(?:le|la|les|un|une|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|leurs?|ce|cet|cette|ces|quelqu|l['’])))`, "u");
  /** Sujets et mots d'appel : ils ouvrent une phrase, même après un nom propre. */
  const OUVRE_PHRASE = /^(?:je|j|tu|il|elle|on|nous|vous|ils|elles|c|ça|cela|comment|pourquoi|merci|bonjour|bonsoir|salut)$/;
  /** Ils ouvrent une phrase si un verbe suit ; sinon, ce peut être la suite d'un titre (« Ça marche ! le magazine »). */
  const OUVRE_AVEC_VERBE = /^(?:le|la|les|l|un|une|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leurs?|ce|cet|cette|ces|quel|quels|quelle|quelles|quand|où|que|qu|qui|si|tout|tous|demain|hier|maintenant|aujourd|ici|là|voilà|voici|peut|sinon|ensuite|après|alors|ne|n)$/;
  const REPONSE = /^(?:oui|non|ok|okay|d|bref|super|parfait|désolée?|bravo|pardon)$/;
  // « propose », « présente » suivent souvent un titre : seuls les ordres courants comptent, ou une forme en -ez, -ons.
  const ORDRE = /^(?:regarde|écoute|attends|viens|dis|arrête|va|vas|fais|donne|prends|laisse|sois|appelle|envoie|réponds|imagine|essaie|essaye|oublie|rappelle|reviens|mets|lis|ouvre|ferme|montre|explique|aide|tiens)$/;
  const ABREGE = /^(?:etc|\p{L}|chap|cf|ex|fig|hab|litt|circ|coll|parag|r[eé]f|étym|suppl|bibl|bibliogr|cit|op|vol|déc|nov|oct|janv|févr|juil|avr|sept|sg|pl|pers|av|apr|env|max|min|tél|art|éd|trad|vs|mme|mlle|dr|pr|st|ste|no|pp)$/iu;
  const capitale = (mot) => mot[0].toUpperCase() + mot.slice(1);

  /**
   * Le mot en minuscule placé en `debut`, après la ponctuation `signe`, ouvre-t-il une phrase ?
   * « sûr », « prudent » (à vérifier) ou `null`.
   */
  function ouverture(texte, debut, signe) {
    const mot = /^\p{Ll}[\p{L}]*/u.exec(texte.slice(debut))?.[0];
    if (!mot) return null;
    const avant = texte.slice(0, debut).replace(/[\s.!?]+$/u, "");
    const dernier = /[\p{L}\p{N}-]+$/u.exec(avant)?.[0];
    if (!dernier) return null; // parenthèse, guillemet : la phrase continue souvent
    const suite = texte.slice(debut);
    if (/^[\p{L}-]*[\p{N}=/_@]|^\p{L}+\.\p{L}/u.test(suite)) return null; // adresse, code
    if (signe === ".") return ABREGE.test(dernier) ? null : "sûr";
    const phrase = avant.split(/[.!?…;:«»"“”()[\]\n]/u).pop().trim();
    if (INTERJECTION.test(phrase.split(",").pop().trim()) || INCISE.test(suite)) return null;
    const b = mot.toLowerCase();
    // « Prends-la ! prends-la ! » : un cri répété.
    if (phrase.toLowerCase().split(/[^\p{L}]+/u)[0] === b && !OUVRE_PHRASE.test(b)) return null;
    // « Yahoo! est une société », « Who Wants? présente » : un nom de marque ou un titre.
    if (b === "est" && !/^est(?:-ce|-il|-elle)(?!\p{L})/u.test(suite)) return null;
    const colle = /[!?]/.test(texte[avant.length]);
    if (!OUVRE_PHRASE.test(b) && /^\p{Lu}/u.test(dernier) && (colle || phrase !== dernier)) return null;
    if (REPONSE.test(b) && (b !== "d" || /^d['’]accord(?!\p{L})/iu.test(suite))) return "prudent";
    const verbe = (x) => jetonsDe(texte).some((j) => j.debut >= x.debut && j.fin <= x.fin && natures(j.b.split("-")[0]).some(conjugue)); // « fais-tu »
    const aVerbe = verbe({ debut, fin: debut + (/[.!?…]/u.exec(suite)?.index ?? suite.length) });
    // « … les ont réveillés ! qui présente six cinéastes » : après un titre, un pronom relatif. Seule une question en fait un début.
    if (/^(?:qui|que|qu|où)$/.test(b) && /[.!?…]/u.exec(suite)?.[0] !== "?") return null;
    // « Où ? quand ? comment ? » : des questions en chaîne.
    if (!aVerbe && signe === "?" && /[.!?…]/u.exec(suite)?.[0] === "?") return null;
    const ordre = ORDRE.test(b) || (/(?:ez|ons)$/.test(b) && natures(b).some(conjugue));
    const ouvre = OUVRE_PHRASE.test(b) || ordre || b === "est" || (aVerbe && OUVRE_AVEC_VERBE.test(b));
    if (!ouvre) return null;
    return aVerbe && verbe({ debut: avant.length - phrase.length, fin: avant.length }) ? "sûr" : "prudent";
  }

  /** Ajoute les majuscules oubliées, et la met aussi quand l'espace manque (« va!regarde » → « va! Regarde »). */
  function majusculesPhrase(texte, erreurs) {
    for (const e of erreurs) {
      // « là-haut!j'ai » en typographie stricte : l'alerte sur l'apostrophe cache celle sur l'espace.
      if (/apostrophe_typographique/.test(e.regle) && /[\p{L}\p{N}][!?]$/u.test(texte.slice(0, e.debut)) && e.suggestions.length === 1 && ouverture(texte, e.debut, texte[e.debut - 1])) {
        Object.assign(e, { type: "typo", regle: "typo_espace_manquant_après2", message: "Il manque une espace, et une majuscule au début de la phrase suivante.", suggestions: [` ${capitale(e.suggestions[0])}`] });
        continue;
      }
      if (!/^typo_espace_manquant_après[23]$/.test(e.regle)) continue;
      const signe = texte[e.debut - 1];
      if (!/[.!?]/.test(signe) || !/^\p{Ll}/u.test(texte.slice(e.debut, e.fin))) continue;
      // « vatican.va », « alt.country » : une adresse ou un nom, pas une nouvelle phrase.
      if (signe === "." && !/^(?:['’]|\s+\p{L})/u.test(texte.slice(e.fin))) continue;
      if (!ouverture(texte, e.debut, signe)) continue;
      const mot = texte.slice(e.debut, e.fin);
      e.message = "Il manque une espace, et une majuscule au début de la phrase suivante.";
      e.suggestions = [` ${capitale(mot)}`];
    }
    for (const m of texte.matchAll(/([.!?])[ \u00a0\u202f]+(?=(\p{Ll}\p{L}*))/gu)) {
      const debut = m.index + m[0].length;
      const fin = debut + m[2].length;
      // Après un point, Grammalecte s'en charge, sauf après un nom propre ou un nombre.
      if (m[1] === "." && (texte[m.index - 1] === "." || !OUVRE_PHRASE.test(m[2]))) continue;
      const voisines = erreurs.filter((g) => g.debut < fin && g.fin > debut);
      // « j' » → « j’ » (typographie stricte) : la majuscule s'ajoute à la même correction.
      const apostrophe = voisines.length === 1 && /apostrophe_typographique/.test(voisines[0].regle) && voisines[0].debut === debut && voisines[0].suggestions.length === 1 ? voisines[0] : null;
      if (voisines.length && !apostrophe) continue;
      const avis = ouverture(texte, debut, m[1]);
      if (!avis) continue;
      if (apostrophe) {
        erreurs.splice(erreurs.indexOf(apostrophe), 1);
        erreurs.push({ ...apostrophe, type: "maj", regle: "virgule_majuscule_phrase", message: `Après « ${m[1]} », une nouvelle phrase commence : elle prend une majuscule.`, suggestions: [capitale(apostrophe.suggestions[0])], ...(avis === "sûr" ? {} : { prudent: true }) });
        continue;
      }
      erreurs.push({ debut, fin, type: "maj", regle: "virgule_majuscule_phrase", message: `Après « ${m[1]} », une nouvelle phrase commence : elle prend une majuscule.`, suggestions: [capitale(m[2])], lien: "", ...(avis === "sûr" ? {} : { prudent: true }) });
    }
  }

  /**
   * Alertes justes dans l'idée, mais dont la correction abîmerait la phrase : « elle c'est
   * trompée » (le participe est juste, c'est « c'est » qui est faux), « ni lui ni elle ne sera
   * élu », « de le conservé » (le verbe est à l'infinitif), « rez de chaussé »…
   */
  function sansPieges(texte, erreurs) {
    let liste = erreurs;
    const remplacer = (debut, fin, forme, type, regle, message, portee = fin, depart = debut) => {
      liste = liste.filter((g) => g.debut >= portee || g.fin <= depart);
      liste.push({ debut, fin, type, regle, message, suggestions: [].concat(forme), lien: "" });
    };
    liste = liste.filter((g) => {
      const avant = texte.slice(0, g.debut);
      // Le participe s'accorde avec le sujet, pas avec « c' ».
      if (/^gv1__ppas_3sg_mas_verbe_état/.test(g.regle)) {
        const m = /(\p{L}+) c['’](?:est|était) (?:\p{L}+ )?$/iu.exec(avant);
        if (m && (/^elles?$/i.test(m[1]) || PRONOMINAL_ACCORDE.test(texte.slice(g.debut, g.fin)) || /^(?:pass|déroul)ée?s?$/.test(texte.slice(g.debut, g.fin)))) return false;
      }
      // « Ni lui ni elle ne sera élu », « lui ou elle sera choisi ».
      if (/^gv1__ppas_3sg_fem_verbe_état/.test(g.regle) && /(?:^|[^\p{L}])(?:ni|ou|et) elle (?:ne |n['’])?\p{L}+ (?:\p{L}+ )?$/iu.test(avant)) return false;
      return true;
    });
    for (const m of texte.matchAll(/(?<![\p{L}])(ils|elles|elle|il|on) (c['’])(est|était) ((?:pas |bien |mal |encore |déjà |vraiment |trop )?)(\p{Ll}+)/giu)) {
      if (!PRONOMINAL_ACCORDE.test(m[5]) && !/^(?:pass|déroul)ée?s?$/.test(m[5])) continue;
      const debut = m.index + m[1].length + 1;
      const finEtre = debut + m[2].length + m[3].length;
      const pluriel = /s$/i.test(m[1]);
      const debutParticipe = m.index + m[0].length - m[5].length;
      if (pluriel) {
        const forme = `se ${m[3] === "est" ? "sont" : "étaient"}`;
        const accorde = /s$/.test(m[5]) && (/^elles$/i.test(m[1]) === /es$/.test(m[5]));
        remplacer(debut, finEtre, forme, "conf", "virgule_se_sont", `Confusion : avec « ${m[1]} », on écrit « ${forme} » (elles se sont trompées).`, accorde ? m.index + m[0].length : debutParticipe, m.index);
      } else if (!liste.some((g) => g.debut < debut + m[2].length && g.fin > debut)) {
        remplacer(debut, debut + m[2].length, m[2].replace("c", "s").replace("C", "S"), "conf", "virgule_se_sont", "Confusion : avec un verbe comme « se tromper », on écrit « s'est » (elle s'est trompée).");
      }
    }
    // « Merci de le conservé » → conserver ; « de le blessé » reste « du blessé ».
    for (const g of liste.filter((x) => /^g2__conf_de_vconj/.test(x.regle) && /^de l(?:e|es|a|eur)$/i.test(texte.slice(x.debut, x.fin)))) {
      const m = /^ (\p{Ll}+é)(e?s?)(?![\p{L}])/u.exec(texte.slice(g.fin));
      const infinitif = m && m[1].slice(0, -1) + "er";
      if (!m || !natures(infinitif).some((d) => /infinitif/.test(d)) || natures(m[1] + m[2]).some((d) => NOM.test(d))) continue;
      const debut = g.fin + 1;
      remplacer(debut, debut + m[1].length + m[2].length, infinitif, "infi", "virgule_de_le_infinitif", `Infinitif : après « ${texte.slice(g.debut, g.fin)} », le verbe est à l'infinitif (« ${infinitif} »).`, debut + m[0].length - 1, g.debut);
    }
    for (const m of texte.matchAll(/(?<![\p{L}])(rez)[- ]de[- ]chauss(?:ée?|er|ez)s?(?![\p{L}])/giu)) {
      if (/^rez-de-chaussée$/i.test(m[0])) continue;
      remplacer(m.index, m.index + m[0].length, `${m[1]}-de-chaussée`, "ortho", "virgule_rez_de_chaussee", "On écrit « rez-de-chaussée », avec deux traits d'union.");
    }
    // « Lucas a bien récupérer » : « à bien récupérer » ou « a bien récupéré », jamais les deux à la fois.
    for (const g of liste.filter((x) => texte.slice(x.debut, x.fin) === "a" && x.suggestions[0] === "à")) {
      const verbe = liste.find((x) => x.debut > g.fin && /ppas_avoir/.test(x.regle) && /er$/.test(texte.slice(x.debut, x.fin)) && /^ (?:\p{L}+ ){0,2}$/u.test(texte.slice(g.fin, x.debut)));
      if (!verbe) continue;
      if (/conf_à_a_après_verbes/.test(g.regle)) {
        liste = liste.filter((x) => x !== verbe); // « il commence à bien manger »
        continue;
      }
      const proposition = texte.slice(0, g.debut).split(/[.!?;:,]|(?<![\p{L}])(?:que |qu['’]|si |quand |et |mais |car )/iu).pop();
      const dejaUnVerbe = (proposition.match(/\p{L}+/gu) || []).some((m) => natures(m).some(conjugue) && !natures(m).some((d) => /grammatical/.test(d)));
      if (dejaUnVerbe) g.prudent = verbe.prudent = true; // « il reste une chose à bien vérifier »
      else liste = liste.filter((x) => x !== g);
    }
    // « Mon fisse » : un verbe à la place du nom, plusieurs noms possibles. La correction devinée n'est pas sûre.
    for (const g of liste) if (/^g2__conf_déterminant_.*_verbe/.test(g.regle)) g.prudent = true;
    // « hors nous étions absents » : « hors » (pour « or ») cache le sujet, le verbe est juste.
    liste = liste.filter((g) => !(/conj_[12]p_sans_sujet/.test(g.regle) && /(?<!\p{L})hors (?:nous|vous) $/iu.test(texte.slice(0, g.debut))));
    // « une bonne fois », « ma fois préférée » : « foi » n'est sûr qu'après « de bonne / mauvaise » ou dans « ma foi, oui ».
    for (const g of liste) {
      if (!/conf_foi_fois_foie/.test(g.regle) || texte.slice(g.debut, g.fin) !== "fois") continue;
      if (!/(?:de (?:bonne|mauvaise)|digne de) $/i.test(texte.slice(0, g.debut)) && !/^(?:,| (?:oui|non|vrai|bien|très|assez|plutôt)(?!\p{L}))/u.test(texte.slice(g.fin))) g.prudent = true;
    }
    // « je serez » : « serai » ou « serais », les autres sources n'y voient qu'une des deux formes.
    for (const g of liste) {
      if (!/conj_je/.test(g.regle) || !/rez$/.test(texte.slice(g.debut, g.fin)) || g.suggestions.length !== 2) continue;
      g.prudent = true;
      g.prioritaire = g.suggestions[0];
    }
    return liste;
  }

  // ── Accord du participe avec le sujet du verbe être ─────────────────────────
  // « Sa présidence est écourté » : on part de « être » et on remonte vers la gauche
  // jusqu'au début du groupe sujet (déterminant + nom + compléments). Le nom principal
  // donne le genre et le nombre ; le participe qui suit « être » doit les reprendre.
  // On ne signale que les cas nets : sujet au début d'une proposition, nom de genre et de
  // nombre sûrs, pas de nom collectif (« la plupart des… »), pas de coordination.

  const FORMES_ETRE = new Set("est sont était étaient fut furent sera seront serait seraient soit soient fût".split(" "));
  const FORMES_AVOIR = new Set("a ont avait avaient eut eurent aura auront aurait auraient ait aient".split(" "));
  const MODAUX = new Set("peut peuvent pouvait pouvaient pourra pourront pourrait pourraient doit doivent devait devaient devra devront devrait devraient va vont allait allaient semble semblent semblait semblaient paraît paraissent".split(" "));
  const ADVERBES = new Set("ne n' pas plus jamais aussi très bien déjà toujours souvent encore désormais alors ensuite également ainsi enfin parfois peu trop tôt vite mal longtemps aujourd'hui depuis".split(" "));
  const PREPOSITIONS = new Set("de d' du des à au aux en sur pour par avec dans entre contre sous chez vers selon sans".split(" "));
  const DETERMINANTS = {
    le: "ms", la: "fs", "l'": "s", un: "ms", une: "fs", ce: "ms", cet: "ms", cette: "fs",
    mon: "s", ton: "s", son: "s", ma: "fs", ta: "fs", sa: "fs", notre: "s", votre: "s", leur: "s", chaque: "s",
    aucun: "ms", aucune: "fs",
    les: "p", des: "p", ces: "p", mes: "p", tes: "p", ses: "p", nos: "p", vos: "p", leurs: "p", plusieurs: "p",
  };
  const FRONTIERES = new Set("mais dont où que qu' lorsque lorsqu' quand si car puis puisque puisqu'".split(" "));
  const ETRE_PLURIEL = /^(?:sont|étaient|furent|seront|seraient|soient|ont|avaient|eurent|auront|auraient|aient|peuvent|pouvaient|pourront|pourraient|doivent|devaient|devront|devraient|vont|allaient|semblent|semblaient|paraissent)$/;
  const INTRODUCTEURS = /^(?:en|dans|à|au|aux|après|avant|lors|depuis|pendant|durant|selon|malgré|dès|vers|sous|sur|par|pour|avec|chez|entre|près|cependant|pourtant|toutefois|ainsi|enfin|ensuite|alors|puis|néanmoins|finalement|aujourd'hui|désormais|par|de|d'|du|des|le|la|l'|les|\d.*)$/;
  const COLLECTIFS = /^(?:plupart|partie|part|majorité|minorité|moitié|totalité|ensemble|nombre|total|série|foule|groupe|centaines?|dizaines?|douzaines?|vingtaines?|trentaines?|quarantaines?|cinquantaines?|soixantaines?|milliers?|millions?|milliards?|quantité|multitude|infinité|reste|tiers|quart|pourcentage|proportion|poignée|masse|grande?|plus|moins|personne|famille|couple|paire)$/;

  const ANTEPOSES = /^(?:(?:premi|derni)(?:er|ère)s?|\p{L}+ièmes?|nouve(?:au|l|lle)(?:s|x)?|grand(?:e|s|es)?|petit(?:e|s|es)?|seul(?:e|s|es)?|même(?:s)?|autres?|ancien(?:ne|s|nes)?|jeunes?|vie(?:ux|il|ille|illes)|bon(?:ne|s|nes)?|mauvais(?:e|es)?|be(?:au|l|lle|aux|lles)|haut(?:e|s|es)?|prochain(?:e|s|es)?|gros(?:se|ses)?|long(?:ue|s|ues)?|vrai(?:e|s|es)?|véritables?|principa(?:l|le|ux|les)|seconde?s?|faux|fausses?|large?s?|simples?|unique)$/u;

  // Mémoire des mots déjà analysés : les mêmes reviennent sans cesse, dans un texte comme à
  // chaque frappe. Vidée quand elle devient grande, pour ne pas gonfler la mémoire du PC.
  const MAX_MEMOIRE = 20000;
  function memoriser(memoire, cle, calculer) {
    let v = memoire.get(cle);
    if (v === undefined) {
      if (memoire.size >= MAX_MEMOIRE) memoire.clear();
      memoire.set(cle, (v = calculer()));
    }
    return v;
  }
  const NATURES = new Map();
  const SUGGESTIONS = new Map();
  const LONGUEUR_MAX_SUGGESTIONS = 30;

  /** Lectures d'un mot dans le dictionnaire (tableau partagé : ne pas le modifier). */
  function natures(mot) {
    return memoriser(NATURES, mot, () => analyserMot(mot).map((x) => x.description));
  }

  /** Suggestions pour un mot inconnu : la partie la plus lente de l'analyse. */
  function suggestionsOrtho(mot) {
    // Aucun mot français n'est si long : chercher des voisins bloquerait l'analyse 3 secondes.
    if (mot.length > LONGUEUR_MAX_SUGGESTIONS) return [];
    return memoriser(SUGGESTIONS, mot, () => {
      const suggestions = [];
      for (const lot of correcteur.suggest(mot, MAX_SUGGESTIONS)) {
        suggestions.push(...lot);
        if (suggestions.length >= MAX_SUGGESTIONS) break;
      }
      // Fautes de frappe que le moteur range mal ou oublie (« dasn » → « dans »,
      // « écivain » → « écrivain », « copurs » → « cours ») : ajoutées en fin de liste,
      // l'interface les retrie par distance. Jusqu'à 4 places leur sont réservées.
      const frappe = fautesDeFrappe(mot).filter((p) => !suggestions.includes(p)).slice(0, 4);
      if (frappe.length) suggestions.splice(MAX_SUGGESTIONS - frappe.length, Infinity, ...frappe);
      suggestions.push(...variantes(mot).filter((p) => !suggestions.includes(p)));
      return suggestions;
    });
  }

  /** Genre (m/f/null) et nombre (s/p/null) d'un nom d'après le dictionnaire. */
  function genreNombreNom(mot) {
    const noms = natures(mot).filter((d) => /^nom/.test(d));
    if (!noms.length) return null;
    const g = noms.every((d) => /féminin/.test(d)) ? "f" : noms.every((d) => /masculin/.test(d)) ? "m" : null;
    const n = noms.every((d) => /singulier/.test(d)) ? "s" : noms.every((d) => /pluriel/.test(d)) ? "p" : null;
    return { g, n };
  }

  /** Accords possibles d'un participe passé : ensemble de « ms », « fs », « mp », « fp ». */
  function accordsParticipe(mot) {
    const res = new Set();
    for (const d of natures(mot)) {
      if (!/participe passé/.test(d)) continue;
      const gs = /épicène/.test(d) ? ["m", "f"] : /féminin/.test(d) ? ["f"] : /masculin/.test(d) ? ["m"] : [];
      const ns = /invariable/.test(d) ? ["s", "p"] : /pluriel/.test(d) ? ["p"] : /singulier/.test(d) ? ["s"] : [];
      for (const g of gs) for (const n of ns) res.add(g + n);
    }
    return res;
  }

  /** Forme du participe accordée en `gn` (« fs »…), si elle existe ; sinon null. */
  function accorderParticipe(mot, gn) {
    const base = mot.replace(/(?:es|e|s)$/, (f) => (/[éiu]$/.test(mot.slice(0, -f.length)) || f === "s" || f === "es" || f === "e" ? "" : f));
    const candidats = [base, base + "e", base + "s", base + "es", mot + "e", mot + "es", mot.replace(/e?s$/, "") + (gn[0] === "f" ? "e" : "") + (gn[1] === "p" ? "s" : "")];
    for (const c of candidats) if (c && c !== mot && accordsParticipe(c).has(gn)) return c;
    return null;
  }

  /** Améliore ou réordonne les suggestions de Grammalecte quand la phrase dit laquelle est la bonne. */
  function mieuxSuggerer(texte, debut, fin, regle, suggestions) {
    const mot = texte.slice(debut, fin);
    const avantMot = texte.slice(0, debut);
    // « je vous serez reconnaissant » : « serai » et « serais » s'entendent pareil, à l'utilisateur de choisir.
    if (/conj_je/.test(regle) && /rez$/.test(mot) && suggestions.length) {
      const deux = [mot.slice(0, -2) + "ai", mot.slice(0, -2) + "ais"].filter((x) => correcteur.isValid(x));
      if (/^ (?:très |vraiment |infiniment )?(?:reconnaissante?|gré|obligée?)(?![\p{L}])/u.test(texte.slice(fin))) deux.reverse();
      if (deux.length === 2) return deux;
    }
    // « tu es faim » → « as » : la personne du sujet choisit la forme d'« avoir ».
    if (/conf_ait_est_faim/.test(regle)) {
      const sujet = /(?:^|[^\p{L}])(je|j['’]|tu|il|elle|on|ils|elles) ?(?:n['’]|ne )?$/iu.exec(avantMot)?.[1].toLowerCase();
      const forme = sujet && (sujet[0] === "j" ? "ai" : sujet === "tu" ? "as" : /^(?:ils|elles)$/.test(sujet) ? "ont" : "a");
      if (forme && forme !== mot) return [forme];
    }
    // « il ni a plus » → « n'y », « il sans moque » → « s'en » : jamais « nie » ni « sent ».
    if (/conf_(?:il|je|tu|on|ils)_non_verbe/.test(regle)) {
      const suite = texte.slice(fin);
      if (/^ni$/i.test(mot) && /^ (?:a|avait|aura|aurait|ait|est|était|va|vais|vas|vont|ont|ai|as|arrive\p{L}*|pense\p{L}*|crois|croit|comprend\p{L}*|connai\p{L}*|vo(?:is|it))(?![\p{L}])/u.test(suite)) return ["n'y"];
      if (/^sans$/i.test(mot)) {
        const m = /^ (\p{Ll}+)/u.exec(suite);
        if (m && natures(m[1]).some(conjugue)) return ["s'en"];
      }
    }
    // « La porte et le volet sont ouverte » : un nom masculin suffit pour accorder au masculin pluriel.
    if (/ppas_être_accord_plur/.test(regle)) {
      const m = /(?:^|[^\p{L}])(\p{L}+)(?: | l['’])?(\p{L}+) et (?:(\p{L}+) |l['’])(\p{L}+) \p{L}+ $/u.exec(avantMot);
      const noms = m ? [genreNombreNom(m[2])?.g, genreNombreNom(m[4])?.g] : [];
      const forme = noms.includes("m") && accorderParticipe(mot, "mp");
      if (forme) return [forme];
    }
    // « elle serai », « ça éviterai » : « serait » se prononce pareil, il passe avant « sera ».
    // « tu devrai » → « devrais », pour la même raison.
    if (/conj_tu/.test(regle) && /rai$/.test(mot) && suggestions.length && correcteur.isValid(mot + "s")) {
      return [mot + "s", ...suggestions.filter((x) => x !== mot + "s" && x !== mot + "t")];
    }
    if (/conj_/.test(regle) && /rai$/.test(mot) && suggestions.length && correcteur.isValid(mot + "t")) {
      return [mot + "t", ...suggestions.filter((x) => x !== mot + "t")];
    }
    // « les petite camions » : l'adjectif prend le genre et le nombre du nom qui suit.
    if (/^g3__gn_(?:les|det_epi_plur)_[12]m/.test(regle) && suggestions.length) {
      const suivant = /^ (\p{Ll}+)/u.exec(texte.slice(fin));
      const g = suivant && ANTEPOSES.test(mot) ? genreNombreNom(suivant[1])?.g : null;
      const forme = g && formeAccordee(mot, g + "p", ADJ);
      if (forme) return [forme, ...suggestions.filter((x) => x !== forme)];
    }
    // « toute les jardins » → tous.
    if (/^g2__gn_tou(?:t|te|s|tes)_det/.test(regle)) {
      const nom = /^ (?:les|des|ces|mes|tes|ses|nos|vos|leurs) (\p{Ll}+)/u.exec(texte.slice(fin));
      const g = nom && genreNombreNom(nom[1])?.g;
      const forme = g && (g === "f" ? "toutes" : "tous");
      if (forme) return [/^\p{Lu}/u.test(mot) ? "T" + forme.slice(1) : forme];
    }
    // « très exigent » → exigeant : l'adjectif en -ant que l'on entend.
    if (/conf_très_verbe/.test(regle) && /ent$/.test(mot)) {
      const adj = [mot.slice(0, -3) + "eant", mot.slice(0, -3) + "ant"].filter((x) => natures(x).some((d) => ADJ.test(d)));
      if (adj.length) return [...adj, ...suggestions.filter((x) => !adj.includes(x))];
    }
    // « les documents que vous m'avez demander » → demandés : le nom placé avant commande l'accord.
    if (/ppas_(?:n_m_t_l_)?avoir/.test(regle) && /er$/.test(mot)) {
      const avant = texte.slice(0, debut);
      const m = [/(?:^|[^\p{L}])(\p{L}+) (\p{L}+) (?:que |qu['’])[^,.;:!?]{1,40}$/u, /(?:^|[^\p{L}])(\p{L}+) (\p{L}+) \p{L}+ (?:que |qu['’])[^,.;:!?]{1,40}$/u].map((r) => r.exec(avant)).find((x) => x && DETERMINANTS[x[1].toLowerCase()]);
      const det = m && DETERMINANTS[m[1].toLowerCase()];
      const gn = det && genreNombreNom(m[2]);
      if (gn && gn.g) {
        const accord = accorderParticipe(mot.slice(0, -2) + "é", gn.g + (det.includes("p") ? "p" : "s"));
        if (accord) return [accord, ...suggestions.filter((x) => x !== accord)];
      }
    }
    return suggestions;
  }

  // ── Tournures du langage courant ────────────────────────────────────────────

  const AVOIR_TOUS = /^(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aurai|auras|aura|aurons|aurez|auront|aurais|aurait|auraient)$/;
  const ENTRE_AVOIR_ET_PARTICIPE = /^(?:tout|tous|toutes|bien|déjà|presque|enfin|toujours|trop|beaucoup|mal|vraiment|encore|jamais|pas|plus|rien|aussi|même|également)$/;
  const VERBE_APRES_CA = /^(?:fait|va|sera|serait|était|dépend|devient|deviendra|vaut|veut|peut|doit|suffit|me|te|nous|vous|ne|n'|m'|t')$/;
  const QUALIFIANTS_ANT = /^(?:manquant|restant|existant|correspondant)$/;

  /** Participes dont le complément est toujours direct : « inviter quelqu'un ». */
  const COD_DIRECT = /^(?:invité|félicité|remercié|aidé|prévenu|informé|contacté|accueilli|rassuré|convaincu|impressionné|encouragé|soutenu|averti|sauvé|accompagné|oublié|rejoint|trompé|dérangé|retrouvé|embauché|recruté|convoqué|appelé|déposé|ramené|énervé|amusé|touché)$/;

  /** Fautes de tous les jours que l'on reconnaît aux deux ou trois mots voisins. */
  function tournures(texte) {
    const erreurs = [];
    const J = jetonsDe(texte);
    const b = (k) => J[k]?.b ?? "";
    const signaler = (k, forme, type, regle, message, portee = 0) =>
      erreurs.push({ debut: J[k].debut, fin: J[k].fin, type, regle, message, suggestions: [/^\p{Lu}/u.test(J[k].t) ? forme[0].toUpperCase() + forme.slice(1) : forme], lien: "", portee });
    const infinitifEr = (k) => /er$/.test(b(k)) && natures(J[k].t).some((d) => /infinitif/.test(d));
    const participeSur = (k) => accordsParticipe(J[k]?.t ?? "").size > 0 && !natures(J[k].t).some(conjugue);
    const finGroupe = (k) => !J[k] || FIN_PHRASE.test(b(k)) || b(k) === "," || PREPOSITIONS.has(b(k)) || /^(?:et|ou|mais|qui|que|qu')$/.test(b(k));

    for (let i = 0; i < J.length; i++) {
      const t = b(i);
      // Lettres seules des messages : « c trop bien », « g faim », « on c pas vu », « je c pas ».
      if ((t === "c" || t === "g" || t === "t") && !/^['’.)]/.test(texte.slice(J[i].fin))) {
        const suite = b(i + 1);
        // En pleine phrase, une majuscule est un symbole (« …, C un coefficient »).
        const minuscule = /^\p{Ll}$/u.test(J[i].t);
        const tete = i === 0 || FIN_PHRASE.test(b(i - 1)) || (minuscule && /^(?:,|que|qu'|car|mais|et|quand|si|pcq|psk|parce)$/.test(b(i - 1)));
        let forme = null;
        if (t === "c" && /^(?:on|il|elle)$/.test(b(i - 1))) {
          let k = i + 1;
          while (k - i <= 2 && (ENTRE_AVOIR_ET_PARTICIPE.test(b(k)) || ADVERBES.has(b(k)))) k++;
          if (participeSur(k) || /^(?:vu|dit|fait|mis)$/.test(b(k))) forme = "s'est";
        } else if (t === "c" && /^(?:je|tu)$/.test(b(i - 1)) && /^(?:pas|plus|même|rien|que|qu'|bien|tout)$/.test(suite)) forme = "sais";
        else if (tete && /^\p{Ll}/u.test(J[i + 1]?.t ?? "")) {
          if (t === "c" && /^(?:pas|trop|bien|un|une|quoi|qui|mon|ton|ma|ta|super|vraiment|très|tout|cool|bon|nul|chaud|mort|toujours|même|où|ça|ouf|quand|dommage|grave|abusé|juste|moi|toi|lui|elle)$/.test(suite)) forme = "c'est";
          else if (t === "g" && (/^(?:pas|trop|bien|un|une|faim|soif|froid|chaud|envie|besoin|peur|mal|rien|tout|plus|déjà|même|sommeil|hâte)$/.test(suite) || participeSur(i + 1))) forme = "j'ai";
          else if (t === "t" && /^(?:où|ou|qui|pas|trop|sûr|sur|là|la|prêt|prête|sérieux|sérieuse|malade|chez|au|en|dispo|libre|un|une)$/.test(suite)) forme = "t'es";
        }
        if (forme) {
          signaler(i, forme, "conf", "virgule_lettre_seule", `Abréviation de message : « ${J[i].t} » se lit « ${forme} ».`, 1 + suite.length);
          continue;
        }
      }
      const apresFin = i === 0 || FIN_PHRASE.test(b(i - 1));
      // « T'a vu ? », « t'a pas compris » → t'as : « tu » avalé en tête de phrase.
      if (t === "t'" && apresFin && b(i + 1) === "a" && !/-/.test(J[i + 1].t)) {
        const p = /^(?:pas|déjà|bien|tout|rien|vraiment|encore|jamais|trop|même)$/.test(b(i + 2)) ? i + 3 : i + 2;
        if (participeSur(p) || /^(?:dit|fait|mis|pris)$/.test(b(p)) || /^(?:pas|raison|tort|vu)$/.test(b(i + 2))) {
          signaler(i + 1, "as", "conj", "virgule_tas", "« T'as » est mis pour « tu as » : le verbe prend un « s ».");
          continue;
        }
      }
      // « Tu et pas venue », « tu et en retard » → es.
      if (t === "et" && b(i - 1) === "tu" && (i === 1 || !/^(?:et|ou|entre|avec)$/.test(b(i - 2))) && !/^(?:moi|lui|elle|eux|nous|toi|je|il)$/.test(b(i + 1))) {
        signaler(i, "es", "conf", "virgule_tu_et", "Confusion : après « tu », il faut le verbe être, « es » (tu es venu).");
        continue;
      }
      // « Je ne c'est pas » → sais.
      if (/^[cs]'$/.test(t) && b(i + 1) === "est" && (b(i - 1) === "je" || (b(i - 1) === "ne" && b(i - 2) === "je"))) {
        erreurs.push({ debut: J[i].debut, fin: J[i + 1].fin, type: "conf", regle: "virgule_je_sais", message: "Confusion : après « je », c'est le verbe savoir, « sais » (je ne sais pas).", suggestions: ["sais"], lien: "", portee: 0 });
        continue;
      }
      // « Sa marche pas » → Ça : un verbe suivi de « pas », et non un nom.
      if (t === "sa" && apresFin && (b(i + 2) === "pas" || (/^(?:plus|jamais)$/.test(b(i + 2)) && (!J[i + 3] || FIN_PHRASE.test(b(i + 3))))) && b(i + 3) !== "à" && natures(J[i + 1].t).some((d) => conjugue(d) && /3ᵉ p\. sg/.test(d)) && !/^(?:pas|plus|jamais)$/.test(b(i + 1)) && !J.slice(i + 3).some((x, q) => !FIN_PHRASE.test(b(i + 2 + q)) && verbeSur(J, i + 3 + q))) {
        signaler(i, "ça", "conf", "virgule_sa_ca", "Confusion : devant un verbe, on écrit « ça » (cela) : « ça ne marche pas ».", 1 + b(i + 1).length);
        continue;
      }
      // « Mes parents mon dit non » → m'ont.
      if (/^(?:mon|ton)$/.test(t) && i >= 2 && DET_PLURIEL.test(b(i - 2)) && [...accordsDe(b(i - 1), NOM)].some((x) => x[1] === "p") && (participeSur(i + 1) || /^(?:dit|fait|mis|pris)$/.test(b(i + 1))) && (/^(?:dit|fait|mis|pris)$/.test(b(i + 1)) || !natures(J[i + 1].t).some((d) => NOM.test(d)))) {
        signaler(i, `${t[0]}'ont`, "conf", "virgule_mon_m_ont", `Confusion : devant un participe passé, il faut le verbe avoir : « ${t[0]}'ont » (ils m'ont dit).`, 1 + b(i + 1).length);
        continue;
      }
      // « Elle nous a invité » → invités : « nous », complément direct placé avant.
      if (t === "nous" && AVOIR_TOUS.test(b(i + 1)) && !/ons$/.test(b(i + 1)) && COD_DIRECT.test(b(i + 2)) && !DETERMINANTS[b(i + 3)] && !/^(?:que|qu')$/.test(b(i + 3))) {
        signaler(i + 2, b(i + 2) + "s", "ppas", "virgule_ppas_nous", "Accord : « nous », complément direct placé avant « avoir », commande l'accord du participe (elle nous a invités).");
        continue;
      }
      // « Elle ma dit » → m'a : après un sujet, « ma » n'est pas un possessif.
      if ((t === "ma" || t === "ta") && /^(?:il|elle|on|ça|sa|cela|qui|personne|rien)$/.test(b(i - 1)) && accordsParticipe(J[i + 1]?.t ?? "").size) {
        signaler(i, `${t[0]}'a`, "conf", "virgule_ma_m_a", `Confusion : après « ${J[i - 1].t} », il faut le verbe avoir : « ${t[0]}'a » (elle m'a dit).`, 1 + b(i + 1).length);
        continue;
      }
      // « Tu la reçu ? » → l'as : après un sujet, « la » suivi d'un participe seul est « l'a ».
      if (t === "la" && b(i - 1) === "tu" && participeSur(i + 1)) {
        signaler(i, "l'as", "conf", "virgule_la_l_as", "Confusion : devant un participe passé, il faut le verbe avoir : « l'as » (tu l'as reçu).", 1 + b(i + 1).length);
        continue;
      }
      if (t === "ces" || t === "ses") {
        const adv = /^(?:très|trop|pas|bien|vraiment|super|vite|plutôt|assez|tellement|déjà|mal)$/;
        let k = i + 1;
        while (k - i <= 2 && adv.test(b(k))) k++;
        // « Elle ses vite rendu compte » → s'est.
        if (/^(?:il|elle|on|ça|cela)$/.test(b(i - 1)) && participeSur(k)) {
          signaler(i, "s'est", "conf", "virgule_ses_sest", `Confusion : après « ${J[i - 1].t} », il faut « s'est » (elle s'est trompée).`, J[k].fin - J[i].fin);
          continue;
        }
        // « Ces trop bien », « ses dommage. » → c'est : en tête de proposition, sans nom pluriel derrière.
        const tete = i === 0 || FIN_PHRASE.test(b(i - 1)) || /^(?:,|que|qu'|car|mais|et|parce)$/.test(b(i - 1));
        const n = J[k] ? natures(J[k].t) : [];
        const seul = !J[k + 1] || FIN_PHRASE.test(b(k + 1)) || /^(?:,|de|d'|que|qu'|ce|mais|et|pour|quand|si)$/.test(b(k + 1));
        const singulier = n.length > 0 && n.every((d) => !conjugue(d)) && n.some((d) => ADJ.test(d) || /participe passé/.test(d)) && n.every((d) => !/pluriel|invariable/.test(d)) && !/[sxz]$/.test(b(k));
        if (tete && ((k > i + 1 && (singulier || /^(?:bien|mal)$/.test(b(k - 1))) && seul) || (k === i + 1 && seul && (b(k) === "dommage" || (singulier && n.every((d) => !NOM.test(d))))))) {
          signaler(i, "c'est", "conf", "virgule_ses_cest", "Confusion : il n'y a pas de nom au pluriel après ce mot ; on écrit « c'est » (cela est).", J[k].fin - J[i].fin);
          continue;
        }
      }
      // « Sa fait trois fois » → Ça.
      if (t === "sa" && VERBE_APRES_CA.test(b(i + 1)) && (i === 0 || FIN_PHRASE.test(b(i - 1)) || /^(?:,|que|qu'|si|quand|mais|comme|et|car)$/.test(b(i - 1)))) {
        signaler(i, "ça", "conf", "virgule_sa_ca", "Confusion : devant un verbe, on écrit « ça » (cela) : « ça fait longtemps ».", 1 + b(i + 1).length);
        continue;
      }
      // « Il on dit » → Ils ont.
      if (t === "on" && /^ils?$/.test(b(i - 1)) && (participeSur(i + 1) || /^(?:dit|fait|mis|pris)$/.test(b(i + 1)))) {
        const forme = /^\p{Lu}/u.test(J[i - 1].t) ? "Ils ont" : "ils ont";
        erreurs.push({ debut: J[i - 1].debut, fin: J[i].fin, type: "conf", regle: "virgule_il_on", message: "Confusion : après « ils », il faut le verbe avoir, « ont » (ils ont dit).", suggestions: [forme], lien: "", portee: 1 + b(i + 1).length });
        continue;
      }
      // « Elle on dit oui » → Elles ont. En tête de phrase seulement (« chez elle on dit oui » est juste).
      if (t === "on" && b(i - 1) === "elle" && (i === 1 || /^[.!?]$/.test(b(i - 2))) && (participeSur(i + 1) || /^(?:dit|fait|mis|pris)$/.test(b(i + 1)))) {
        erreurs.push({ debut: J[i - 1].debut, fin: J[i].fin, type: "conf", regle: "virgule_il_on", message: "Confusion : après « elles », il faut le verbe avoir, « ont » (elles ont dit).", suggestions: [/^\p{Lu}/u.test(J[i - 1].t) ? "Elles ont" : "elles ont"], lien: "", prudent: true, portee: 1 + b(i + 1).length });
        continue;
      }
      // « Les guides nous on expliqué » → ont.
      if (t === "on" && participeSur(i + 1)) {
        let k = i - 1;
        while (k > 0 && /^(?:nous|vous|leur|lui|les|me|te|y|en)$/.test(b(k))) k--;
        const debutNom = DET_PLURIEL.test(b(k - 1)) ? k : DET_PLURIEL.test(b(k - 2)) ? k - 1 : -1;
        if (k < i - 1 && debutNom > 0 && [...accordsDe(b(debutNom), NOM)].some((x) => x[1] === "p")) {
          signaler(i, "ont", "conf", "virgule_on_ont", `Confusion : le sujet est « ${J[k - 1].t} ${J[k].t} » ; il faut le verbe avoir, « ont » (ils ont expliqué).`, 1 + b(i + 1).length);
          continue;
        }
      }
      if (AVOIR_TOUS.test(t) && !(t === "a" && b(i - 1) === "y")) {
        let p = i + 1;
        while (p - i <= 2 && ENTRE_AVOIR_ET_PARTICIPE.test(b(p))) p++;
        // « On a tout ranger » → rangé.
        if (p > i + 1 && J[p] && infinitifEr(p)) {
          signaler(p, b(p).slice(0, -2) + "é", "ppas", "virgule_avoir_infinitif", "Participe passé : après « avoir », on écrit -é et non -er (on a tout rangé, comme « on a tout vendu »).");
          continue;
        }
        const accords = J[p] ? accordsParticipe(J[p].t) : new Set();
        // « Il a mangé les pomme » : « les » suit un participe, c'est un article, pas un pronom.
        const n = b(p + 1) === "les" && J[p + 2] && accords.size && finGroupe(p + 3) ? natures(J[p + 2].t) : [];
        if (n.some(conjugue) && n.some((d) => NOM.test(d)) && n.every((d) => conjugue(d) || (NOM.test(d) && /singulier/.test(d)))) {
          const forme = formeAccordee(b(p + 2), [...accordsDe(b(p + 2), NOM)][0], NOM) || formeAccordee(b(p + 2), [...accordsDe(b(p + 2), NOM)][0][0] + "p", NOM);
          if (forme) signaler(p + 2, forme, "gn", "virgule_accord_nom", `Accord : après « les », le nom est au pluriel (« ${forme} »).`);
        }
        continue;
      }
      // « les justificatifs manquant. » : rien ne le complète, c'est un adjectif.
      if (QUALIFIANTS_ANT.test(t) && DET_PLURIEL.test(b(i - 2)) && (!J[i + 1] || FIN_PHRASE.test(b(i + 1)))) {
        const g = [...accordsDe(b(i - 1), NOM)].filter((x) => x[1] === "p");
        if (g.length) signaler(i, t + (g.every((x) => x[0] === "f") ? "es" : "s"), "gn", "virgule_accord_nom", `Accord : « ${t} » se rapporte à « ${J[i - 1].t} » (pluriel).`);
        continue;
      }
      // « Où sont ranger les factures ? » → rangées.
      if (/^(?:est|sont|était|étaient)$/.test(t) && b(i - 1) === "où" && J[i + 1] && infinitifEr(i + 1) && DETERMINANTS[b(i + 2)] && J[i + 3]) {
        const g = genreNombreNom(J[i + 3].t);
        const gn = g && g.g ? g.g + (/^(?:sont|étaient)$/.test(t) ? "p" : "s") : null;
        const base = b(i + 1).slice(0, -2) + "é";
        const forme = gn === "ms" ? base : gn && accorderParticipe(base, gn);
        if (forme) signaler(i + 1, forme, "ppas", "virgule_avoir_infinitif", `Participe passé : après « ${J[i].t} », on écrit -é et non -er ; il s'accorde avec « ${J[i + 3].t} ».`);
      }
    }
    return erreurs;
  }

  function accordsSujet(texte) {
    const erreurs = [];
    const jetons = [...texte.matchAll(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*['’]?|[^\s\p{L}\p{N}]/gu)].map((m) => {
      let t = m[0];
      let fin = m.index + t.length;
      // « l'Allemagne » → « l' » + « Allemagne ».
      const el = /^((?:qu|lorsqu|puisqu|[ldnjmtsc]))['’](?=\p{L})/iu.exec(t);
      if (el) return [{ t: el[1].toLowerCase() + "'", debut: m.index, fin: m.index + el[0].length }, { t: t.slice(el[0].length), debut: m.index + el[0].length, fin }];
      return [{ t, debut: m.index, fin }];
    }).flat();
    const bas = (i) => (jetons[i] ? jetons[i].t.toLowerCase().replace(/’/g, "'") : "");
    for (let i = 0; i < jetons.length; i++) {
      // 1. Le participe : précédé de « être » (est, sont…, a été, peut être), et d'adverbes.
      const p = bas(i);
      // « La situation est tel que… » : « tel que » s'accorde comme un participe.
      const tel = /^tel(?:le)?s?$/.test(p) && /^qu(?:e|')$/.test(bas(i + 1));
      if (!tel && (!/[ée]s?$|[iu]e?s?$|[st]e?s?$/.test(p) || p === "été")) continue;
      let k = i - 1;
      while (k >= 0 && ADVERBES.has(bas(k)) && i - k <= 3) k--;
      let v = k;
      if (FORMES_ETRE.has(bas(v))) {
        // rien
      } else if (bas(v) === "été" && FORMES_AVOIR.has(bas(v - 1))) {
        v--;
      } else if (bas(v) === "être" && MODAUX.has(bas(v - 1))) {
        v--;
      } else continue;
      const verbePluriel = ETRE_PLURIEL.test(bas(v - (bas(v) === "été" || bas(v) === "être" ? 1 : 0))) || /^(?:sont|étaient|furent|seront|seraient|soient)$/.test(bas(v));
      const accords = tel ? new Set([(/^telle/.test(p) ? "f" : "m") + (/s$/.test(p) ? "p" : "s")]) : accordsParticipe(jetons[i].t);
      if (!accords.size) continue;
      // « est, bien entendu, insuffisante » : locution, pas un participe.
      if (p === "entendu" && bas(i - 1) === "bien") continue;
      // Ce mot doit être seulement un participe ou un adjectif (pas un nom : « est sorti »
      // reste ambigu avec « la sortie »). Exception : un nom masculin singulier (« vendu »).
      const lectures = tel ? [] : natures(jetons[i].t);
      if (lectures.some((d) => /^verbe/.test(d) || (/^nom/.test(d) && !/masculin singulier/.test(d)))) continue;
      // « L'année suivante est nommé un nouveau président » : le sujet suit le verbe.
      if (SUJET_APRES.test(texte.slice(jetons[i].fin)) || (lectures.some((d) => /^nom/.test(d)) && DETERMINANTS[bas(i + 1)] && !/^\d/.test(bas(i + 2)))) continue;
      // 2. Le groupe sujet, de droite à gauche : noms, adjectifs, déterminants, prépositions.
      let j = v - 1;
      while (j >= 0 && ADVERBES.has(bas(j)) && bas(j) !== "pas") j--;
      const fin = j;
      let debut = -1;
      let ok = true;
      let inciseLieu = false;
      for (; j >= 0; j--) {
        const t = bas(j);
        if (t === ")") {
          // Une parenthèse entière est sautée ; sans parenthèse ouvrante (« a) »), on se tait.
          let o = j - 1;
          while (o >= 0 && bas(o) !== "(" && !/^[.;:!?]$/.test(bas(o))) o--;
          if (o < 0 || bas(o) !== "(") {
            ok = false;
            break;
          }
          j = o;
          continue;
        }
        if (t === ",") {
          // Une incise « , comprenant deux spots, » est sautée si le groupe reprend avant.
          let c = j - 1;
          while (c >= 0 && bas(c) !== "," && !/^[.;:!?«»"]$/.test(bas(c))) c--;
          const ouvre = bas(c + 1);
          const nette = /^(?:qui|dont|où|notamment|lequel|laquelle|lesquels|lesquelles)$/.test(ouvre) || natures(jetons[c + 1]?.t ?? "").some((d) => /participe/.test(d));
          // « , près du lac, » : un complément de lieu, sauf si le sujet suit le verbe
          // (« Le matin, dans la cuisine, est posée une table »).
          const lieu = /^(?:près|loin|dans|sur|sous|devant|derrière|face|chez|au|à|en)$/.test(ouvre) && !DETERMINANTS[bas(i + 1)];
          if (c > 0 && bas(c) === "," && c < j - 1 && (nette || lieu) && /\p{Ll}/u.test(bas(c - 1)) && natures(jetons[c - 1].t).some((d) => /^nom|adjectif/.test(d))) {
            if (inciseLieu) ok = false;
            if (!nette) inciseLieu = true;
            j = c;
            continue;
          }
          // Deux incises de suite (« le bras nu, à gauche, ») : trop complexe.
          if (inciseLieu) {
            ok = false;
            break;
          }
          // Virgule après un complément d'introduction (« En 1926, », « Cependant, ») : le
          // groupe sujet commence après. Sinon, la phrase est trop complexe : on se tait.
          let a = j - 1;
          while (a >= 0 && !/^[.;:!?«»"()]$/.test(bas(a))) {
            if (bas(a) === "," || natures(jetons[a].t).some((x) => /^verbe/.test(x) && !/participe|infinitif/.test(x)) && !natures(jetons[a].t).some((x) => /^nom|adjectif/.test(x))) break;
            a--;
          }
          if (a >= 0 && bas(a) === ",") ok = false;
          else if (a >= 0 && !/^[.;:!?«»"()]$/.test(bas(a))) ok = false;
          else if (!INTRODUCTEURS.test(bas(a + 1))) ok = false;
          debut = j + 1;
          break;
        }
        if (t === "et" || t === "ou" || t === "ni") {
          // « … et sa présidence est écourtée » : « et » relie deux propositions seulement
          // si le verbe est au singulier et qu'un verbe conjugué ou une virgule le précède.
          const av = jetons[j - 1] ? natures(jetons[j - 1].t) : [];
          const verbeAvant = av.length && av.every((x) => /^verbe/.test(x) && !/infinitif|participe/.test(x));
          if (verbePluriel || !(bas(j - 1) === "," || verbeAvant)) ok = false;
          debut = j + 1;
          break;
        }
        // « Le portrait ainsi que les lettres sont… » : comparaison, le sujet est avant.
        if ((t === "que" || t === "qu'") && /^(?:ainsi|autant|plus|moins|même|aussi|tant)$/.test(bas(j - 1))) {
          ok = false;
          break;
        }
        if (/^[.;:!?«»"(]$/.test(t) || FRONTIERES.has(t)) {
          debut = j + 1;
          break;
        }
        if (t === "qui" || t === "comme" || t === "on" || t === "il" || t === "elle" || t === "ils" || t === "elles" || t === "ce" && bas(j + 1) === "qui") {
          ok = false;
          break;
        }
        if (DETERMINANTS[t] || PREPOSITIONS.has(t) || /^\d/.test(t)) continue;
        const n = natures(jetons[j].t);
        if (!n.length) {
          // Nom propre ou mot inconnu dans un complément : accepté, sauf en tête de groupe.
          if (/^\p{Lu}/u.test(jetons[j].t)) continue;
          ok = false;
          break;
        }
        // « dont la quille a été posée en 1975 doit être muni » : un autre verbe est passé.
        if ((FORMES_AVOIR.has(t) || FORMES_ETRE.has(t)) && !DETERMINANTS[bas(j - 1)] && !PREPOSITIONS.has(bas(j - 1))) {
          ok = false;
          break;
        }
        // Un verbe conjugué (et rien d'autre) met fin au groupe sujet : ce n'est pas lui.
        if (n.every((d) => /^verbe/.test(d) && !/infinitif|participe/.test(d))) {
          ok = false;
          break;
        }
        if (n.some((d) => /^nom|adjectif|participe|déterminant|adverbe/.test(d))) continue;
        ok = false;
        break;
      }
      if (!ok) continue;
      if (debut < 0) debut = 0;
      if (debut > fin) continue;
      // 3. Le nom principal : premier nom après le premier déterminant, en tête de groupe.
      let d = debut;
      if (/^(?:seul|seule|seuls|seules|tout|toute|tous|toutes)$/.test(bas(d)) && DETERMINANTS[bas(d + 1)]) d++;
      const det = DETERMINANTS[bas(d)];
      // « chaque jour une tentative est faite » : le premier nom n'est pas le sujet.
      if (!det || (bas(d) === "chaque" && /^(?:jour|mois|année|an|semaine|fois|nuit|soir|matin|été|hiver|saison|heure|minute|dimanche|samedi|lundi)$/.test(bas(d + 1)))) continue;
      // « Le cas échéant la régularité est mesurée » : le premier nom n'est pas le sujet.
      if (/^(?:cas|moment)$/.test(bas(d + 1)) && /^(?:échéant|venu)$/.test(bas(d + 2))) continue;
      let h = d + 1;
      // Adjectifs placés avant le nom (« une nouvelle équipe », « la première partie »).
      // Aussi un mot à la fois nom et adjectif suivi d'un nom (« l'infime fraction »).
      const adjectifAvant = (k) => ANTEPOSES.test(bas(k)) || (natures(jetons[k].t).some((x) => /^adjectif/.test(x)) && /\p{Ll}/u.test(jetons[k + 1]?.t ?? ""));
      while (h < fin && adjectifAvant(h) && natures(jetons[h + 1]?.t ?? "").some((x) => /^nom/.test(x))) h++;
      if (h > fin) continue;
      const nom = jetons[h].t;
      if (!natures(nom).some((x) => /^nom/.test(x))) continue;
      if (/^\p{Lu}/u.test(nom) || COLLECTIFS.test(nom.toLowerCase())) continue;
      const gnNom = genreNombreNom(nom);
      if (!gnNom) continue;
      const g = gnNom.g ?? (det.length === 2 ? det[0] : null);
      const n = det.endsWith("p") ? (gnNom.n === "s" ? null : "p") : gnNom.n === "p" ? null : gnNom.n ?? "s";
      if (!g || !n || (n === "p") !== verbePluriel) continue;
      // Le déterminant ne doit pas contredire le nom (« son armée » est permis : « son »
      // n'a pas de genre).
      if (det.length === 2 && det[0] !== g) continue;
      const voulu = g + n;
      if (accords.has(voulu)) continue;
      const bonne = tel ? { ms: "tel", fs: "telle", mp: "tels", fp: "telles" }[voulu] : accorderParticipe(jetons[i].t, voulu);
      if (!bonne) continue;
      const libelle = { ms: "masculin singulier", fs: "féminin singulier", mp: "masculin pluriel", fp: "féminin pluriel" }[voulu];
      erreurs.push({
        debut: jetons[i].debut,
        fin: jetons[i].fin,
        type: "ppas",
        regle: "virgule_accord_sujet",
        message: `Accord avec le sujet « ${nom} » (${libelle}) : après le verbe être, le participe s'accorde avec le sujet.`,
        suggestions: [bonne],
        lien: "",
      });
    }
    return erreurs;
  }

  // ── Homophones tranchés par le verbe de la phrase ───────────────────────────
  // « Le paracétamol et stable » : la phrase n'a aucun verbe conjugué, « et » doit être
  // « est ». « Détroit termine la saison a la dernière place » : la phrase a déjà son
  // verbe, ce « a » est la préposition « à ». Même idée pour son/sont, ont/on, où/ou et
  // « est » au bout d'une énumération. On ne signale que les cas nets : au moindre doute
  // (subordonnée, relative, mot à la fois nom et verbe), on se tait.

  // Toutes les règles découpent le même texte : le dernier découpage est gardé.
  let dernierDecoupage = { texte: null, jetons: [] };
  function jetonsDe(texte) {
    if (dernierDecoupage.texte !== texte) dernierDecoupage = { texte, jetons: decouper(texte) };
    return dernierDecoupage.jetons.slice();
  }

  function decouper(texte) {
    // Les nombres à virgule (« 18,63 ») restent d'un seul tenant.
    return [...texte.matchAll(/\p{N}+(?:[,.]\p{N}+)+|[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*['’]?|[^\s\p{L}\p{N}]/gu)]
      .map((m) => {
        const t = m[0];
        const fin = m.index + t.length;
        const el = /^((?:qu|lorsqu|puisqu|jusqu|[ldnjmtsc]))['’](?=\p{L})/iu.exec(t);
        if (el) return [{ t: el[1] + "'", debut: m.index, fin: m.index + el[0].length }, { t: t.slice(el[0].length), debut: m.index + el[0].length, fin }];
        return [{ t, debut: m.index, fin }];
      })
      .flat()
      .map((j) => ({ ...j, b: j.t.toLowerCase().replace(/’/g, "'") }));
  }

  const FIN_PHRASE = /^[.!?;:…«»"“”()[\]]$/;
  const ARTICLES = new Set("le la l' les un une des du au aux ce cet cette ces mon ma mes ton ta tes son sa ses notre nos votre vos leur leurs chaque plusieurs quelques".split(" "));
  const SUBORDONNANTS = new Set("qui que qu' dont où lequel laquelle lesquels lesquelles quand lorsque lorsqu' si s' comme puisque puisqu' car et ou ni mais tandis alors donc".split(" "));
  const CLITIQUES = new Set("il elle on ils elles y en n' l' lui leur nous vous m' t' s' se me te j' je tu qui ce c' ça cela ceci chacun tout rien personne".split(" "));
  const conjugue = (d) => /^verbe/.test(d) && !/infinitif|participe/.test(d);
  const adverbeSeul = (mot) => {
    const n = natures(mot);
    return n.length > 0 && n.every((d) => /^adverbe|^\[mot grammatical\] adverbe/.test(d));
  };

  /** Le jeton `i` peut-il être un verbe conjugué ? Un mot précédé d'un article est un nom. */
  function verbePossible(J, i) {
    const n = natures(J[i].t);
    if (!n.some(conjugue)) return false;
    if (n.every(conjugue)) return true;
    return !(ARTICLES.has(J[i - 1]?.b) || PREPOSITIONS.has(J[i - 1]?.b));
  }
  /** Le jeton `i` est-il sûrement un verbe conjugué (aucune autre lecture) ? */
  function verbeSur(J, i) {
    if (AUX_SURS.has(J[i].t) && !ARTICLES.has(J[i - 1]?.b) && !PREPOSITIONS.has(J[i - 1]?.b) && J[i - 1]?.b !== "l'") return true;
    const n = natures(J[i].t);
    return n.length > 0 && n.every(conjugue);
  }
  // « est », « fut »… ont aussi une lecture de nom (le point cardinal) : hors article, c'est le verbe.
  const AUX_SURS = new Set("est sont était étaient fut furent sera seront ont avait avaient eut eurent".split(" "));
  // Mots qui ouvrent une autre proposition : le verbe d'avant n'est plus celui de « est ».
  const OUVRE_PROPOSITION = new Set([..."cependant pourtant puis ensuite sinon néanmoins toutefois or enfin voire soit ainsi aussi auquel auxquels auxquelles duquel desquels desquelles quoi quiconque pourquoi comment combien quel quelle quels quelles point tant tellement autant — – [ ] ( )".split(" ")]);
  // Après ces mots, « est » est le point cardinal (« la façade est du château »).
  const ORIENTABLES = /^(?:nord|sud|ouest|façade|aile|côte|rive|frontière|partie|flanc|mur|muraille|côté|entrée|porte|pignon|tour|bras|transept|zone|secteur|quartier|banlieue|région|versant|bordure|limite|sortie|extrémité|bout|pointe|face|galerie|nef|chapelle|travée|abside|portail|terrasse|bâtiment|corps|cour|jardin|parc|gare|quai|ligne|voie|route|autoroute|rocade|périphérique|accès|bassin|massif|plateau|faubourg|district|arrondissement|province|État|état|pavillon|tribune|virage|aire|lisière|marge|pente|crête|vallée|berge|digue|jetée|môle|pile|culée|arche|travée|baie|fenêtre|vitrail|rose|clocher|campanile|chevet|croisillon|déambulatoire|cloître|enceinte|rempart|bastion|fossé|glacis|courtine|demi-lune|lunette|redoute|fort|front|camp|cimetière|domaine)$/i;

  function homophonesVerbe(texte) {
    const erreurs = [];
    const J = jetonsDe(texte);
    const signaler = (j, forme, regle, message) =>
      erreurs.push({ debut: j.debut, fin: j.fin, type: "conf", regle, message, suggestions: [/^\p{Lu}/u.test(j.t) ? forme[0].toUpperCase() + forme.slice(1) : forme], lien: "" });
    // Bornes de la phrase autour du jeton i.
    const bornes = (i) => {
      let a = i;
      while (a > 0 && !FIN_PHRASE.test(J[a - 1].b)) a--;
      let z = i;
      while (z < J.length - 1 && !FIN_PHRASE.test(J[z + 1].b)) z++;
      return [a, z];
    };
    const aucunVerbe = (a, z, sauf) => {
      for (let k = a; k <= z; k++) if (k !== sauf && verbePossible(J, k)) return false;
      return true;
    };

    for (let i = 0; i < J.length; i++) {
      const b = J[i].b;
      const suivant = J[i + 1];
      if (!suivant) break;
      const ns = natures(suivant.t);

      // 1. « Les deux sarcophages son photographiés » → sont.
      const avantSon = J[i - 1] ? natures(J[i - 1].t) : [];
      const adjectifAvant = avantSon.length > 0 && avantSon.every((d) => /adjectif/.test(d));
      if (J[i].t === "son" && !ARTICLES.has(J[i - 1]?.b) && !PREPOSITIONS.has(J[i - 1]?.b) && !/^(?:du|beau|bon|grand|petit|seul|même|premier|dernier|nouveau|vrai|meilleur)$/.test(J[i - 1]?.b ?? "")) {
        // Un mot seulement pluriel (« photographiés », « présents ») : jamais après le possessif.
        const pluriel = /^\p{Ll}/u.test(suivant.t) && ns.length > 0 && ns.every((d) => /pluriel/.test(d) && !/invariable|^verbe|nom propre/.test(d));
        const outil = /^(?:le|la|les|un|une|des|à|dans|pour|sur|par|en)$/.test(suivant.b) || (adverbeSeul(suivant.t) && !/^(?:plus|moins|très|si|aussi|trop|tout|bien|assez|fort|peu|beaucoup|tant|autant|presque|là)$/.test(suivant.b));
        // Devant un participe pluriel, « son » n'est jamais possessif ; devant un outil, il peut
        // être le nom « son » (« Meilleur son pour… ») : pas après un adjectif.
        if (pluriel || (outil && !adjectifAvant)) signaler(J[i], "sont", "virgule_verbe_son", "Confusion : devant un participe, un adjectif ou un complément, c'est le verbe être « sont » (« ils sont »), pas le possessif « son ».");
      }

      // 2. « annonce sont souhait » → son : « sont » devant un nom masculin singulier.
      // Le mot d'avant doit être un verbe ou un adverbe : après un nom, « sont » a un sujet.
      const avantSont = J[i - 1] ? natures(J[i - 1].t) : [];
      const verbeAvant = avantSont.length > 0 && (avantSont.every((d) => /^verbe/.test(d)) || avantSont.every((d) => /adverbe/.test(d)));
      if (J[i].t === "sont" && (verbeAvant || J[i - 1]?.b === "et") && !CLITIQUES.has(J[i - 1]?.b)) {
        const nomSing = ns.length > 0 && ns.every((d) => /^nom,/.test(d) && /(?:masculin|épicène) singulier/.test(d));
        const attribut = /^(?:légion|partie|témoin|maître|monnaie|membre|source|fonction|cause|objet|matière|gage|sujet|propriété|nombre|signe|preuve|fruit|lieu|chose|leader|champion|vainqueur|premier|dernier)$/.test(suivant.b);
        if (nomSing && !attribut && !/^(?:de|d'|du|des)$/.test(J[i + 2]?.b ?? "") && /^\p{Ll}/u.test(suivant.t)) {
          signaler(J[i], "son", "virgule_verbe_sont", "Confusion : devant un nom, c'est le possessif « son » (« son genou »), pas le verbe « sont ».");
        }
      }

      // « ses clés et s'est lunettes » → ses : « s'est » devant un nom seulement pluriel.
      if (J[i].b === "s'" && suivant.b === "est" && J[i + 2]) {
        const n2 = natures(J[i + 2].t);
        if (/^\p{Ll}/u.test(J[i + 2].t) && n2.length > 0 && n2.every((d) => /^nom, (?!adjectif)/.test(d) && /pluriel/.test(d))) {
          erreurs.push({ debut: J[i].debut, fin: suivant.fin, type: "conf", regle: "virgule_verbe_sest", message: "Confusion : devant un nom pluriel, c'est le possessif « ses » (« ses lunettes »), pas « s'est ».", suggestions: [J[i].t === "S'" ? "Ses" : "ses"], lien: "" });
        }
      }

      // 3. « mais ont dénombre » → on : « ont » devant un verbe conjugué.
      if (J[i].t === "ont" && (i === 0 || /^(?:,|mais|et|ou|que|qu'|si|où|quand|lorsque|lorsqu'|comme|puis|alors|donc)$/.test(J[i - 1].b) || FIN_PHRASE.test(J[i - 1].b)) && verbeSur(J, i + 1) && !natures(suivant.t).some((d) => /participe/.test(d))) {
        signaler(J[i], "on", "virgule_verbe_ont", "Confusion : devant un verbe conjugué, c'est le pronom « on » (« on dénombre »), pas le verbe « ont ».");
      }

      // 4. « termine la saison a la dernière place » → à : la proposition a déjà son verbe.
      if (J[i].t === "a" && ((ARTICLES.has(suivant.b) && suivant.b !== "du" && suivant.b !== "des") || /^\d/.test(suivant.t) || (/^\p{Lu}/u.test(suivant.t) && natures(suivant.t).some((d) => /^nom propre/.test(d)))) && !CLITIQUES.has(J[i - 1]?.b) && J[i - 1]?.b !== ",") {
        const [a] = bornes(i);
        let verbe = -1;
        let net = true;
        for (let k = i - 1; k >= a; k--) {
          if (SUBORDONNANTS.has(J[k].b) || J[k].b === "," || /^\p{Lu}/u.test(J[k].t) && k === a && natures(J[k].t).some(conjugue)) {
            if (verbe < 0) net = false;
            break;
          }
          if (verbeSur(J, k)) verbe = k;
        }
        // Rien qui puisse ouvrir une nouvelle proposition avant le verbe (« Le livre que… »).
        if (verbe >= 0 && net) {
          for (let k = a; k < verbe; k++) if (SUBORDONNANTS.has(J[k].b)) net = false;
        }
        if (verbe >= 0 && net) signaler(J[i], "à", "virgule_verbe_a", "Confusion : la phrase a déjà son verbe ; devant ce complément, c'est la préposition « à ».");
      }

      // 5. « La série à en effet été interrompue » → a : « à » devant « été ».
      if (b === "à") {
        let k = i + 1;
        const locution = `${J[k]?.b} ${J[k + 1]?.b}`;
        if (/^(?:en effet|en fait|en partie|en outre|sans doute|sans cesse|de nouveau|à nouveau|bien sûr)$/.test(locution)) k += 2;
        while (k < J.length && k - i <= 3 && adverbeSeul(J[k].t)) k++;
        if (k > i + 1 && J[k]?.b === "été") signaler(J[i], "a", "virgule_verbe_a_ete", "Confusion : devant « été », c'est l'auxiliaire avoir « a » (« a été »), pas la préposition « à ».");
        // « Elle à toujours aimé », « Il à perdu » : un pronom sujet en tête de proposition, puis un participe.
        const participeSeul = J[k] && natures(J[k].t).some((d) => /^participe passé/.test(d)) && !natures(J[k].t).some((d) => /^nom|infinitif/.test(d) && !/masculin singulier/.test(d));
        const tete = i === 1 || /^(?:,|et|mais|car|que|qu'|quand|si|puis|où|donc|lorsqu'|puisqu')$/.test(J[i - 2]?.b ?? "") || FIN_PHRASE.test(J[i - 2]?.b ?? "");
        if (/^(?:il|elle|on)$/.test(J[i - 1]?.b ?? "") && tete && participeSeul && J[k].b !== "été") signaler(J[i], "a", "virgule_verbe_a_ete", "Confusion : entre le sujet et un participe, c'est l'auxiliaire avoir « a » (« elle a aimé »), pas la préposition « à ».");
      }

      // 6. « Le paracétamol et stable » → est : aucune autre lecture possible de la phrase.
      if (J[i].t === "et") {
        const [a, fin] = bornes(i);
        // À droite, la proposition s'arrête à la première virgule (« …stable dans l'eau, mais… »).
        let z = i;
        while (z < fin && J[z + 1].b !== ",") z++;
        let k = i + 1;
        if (J[k]?.b === "de" && J[k + 1]?.b === "nouveau") k += 2;
        if (/^(?:lui-même|elle-même)$/.test(J[k]?.b ?? "")) k++;
        while (k <= z && k - i <= 3 && adverbeSeul(J[k].t)) k++;
        const w = J[k];
        const nw = w ? natures(w.t) : [];
        // « indispensable » est « nom, adjectif » ; « connu » a une lecture de nom, mais pas
        // derrière un adverbe (« généralement connu »).
        const nomPur = (d) => /^nom/.test(d) && !/^nom, adjectif/.test(d);
        // « général », « demie » sont aussi « nom, adjectif » : seulement derrière un adverbe.
        const lu = (d) => /^(?:participe passé|adjectif)/.test(d) || (k > i + 1 && /^nom, adjectif/.test(d));
        const participe = nw.some((d) => /^participe passé/.test(d));
        const avant = J[i - 1];
        const na = avant ? natures(avant.t) : [];
        // Derrière un adverbe : « propre » est aussi un nom, « peint » aussi un verbe. Le mot
        // d'avant doit alors être seulement un nom (pas « une cuisine simple et toujours propre »).
        const nomAvant = na.length > 0 && na.every((d) => /^nom,(?! adjectif)/.test(d) || (conjugue(d) && ARTICLES.has(J[i - 2]?.b)));
        const lectureEnPlus = (d) => k > i + 1 && ((nomPur(d) && (participe || nomAvant)) || (conjugue(d) && nomAvant));
        const attributSeul = /^\p{Ll}/u.test(w?.t ?? "") && nw.length > 0 && nw.some(lu) && nw.every((d) => lu(d) || lectureEnPlus(d));
        const avantOk = avant && (na.some((d) => /^nom/.test(d)) || (!na.length && /^\p{Lu}/u.test(avant.t))) && !na.some((d) => /participe/.test(d)) && !(na.every((d) => /adjectif/.test(d)) && !participe) && !(k === i + 1 && na.some((d) => /adjectif/.test(d)));
        // Un fragment entre guillemets (« un petit homme bossu et ratatiné ») n'est pas une phrase.
        const debutSujet = !/^[«"“]$/.test(J[a - 1]?.b ?? "") && ARTICLES.has(J[a].b) && !/^(?:au|aux|du)$/.test(J[a].b) || (/^\p{Lu}/u.test(J[a].t) && !natures(J[a].t).length);
        // Un participe dans le sujet (« dominée par les locaux et concrétisée ») : coordination.
        const participeAvant = J.slice(a, i).some((x, r) => !ARTICLES.has(J[a + r - 1]?.b) && natures(x.t).some((d) => /^participe passé/.test(d)));
        // « celle-ci et cependant retirée », « ce qui y et instauré » : sujet pronom, sans doute possible.
        const pronomSujet = /^(?:celui-ci|celle-ci|celui-là|celle-là|cela|ceci|ça|elle|il|on)$/.test(avant?.b ?? "") || (avant?.b === "qui" || (/^(?:y|en)$/.test(avant?.b ?? "") && J[i - 2]?.b === "qui"));
        if (w && k <= z && attributSeul && pronomSujet && !nw.some((d) => /pluriel/.test(d) && !/invariable/.test(d))) {
          signaler(J[i], "est", "virgule_verbe_et", "Confusion : devant un participe ou un adjectif, après ce sujet, c'est le verbe être « est », pas la conjonction « et ».");
        } else if (w && k <= z && attributSeul && avantOk && debutSujet && !participeAvant && aucunVerbe(a, z, k) && !J.slice(a, i).some((x) => x.b === ",")) {
          // Le nom principal du sujet doit s'accorder avec l'attribut (« Sa partie… alimentée »).
          let h = a + (ARTICLES.has(J[a].b) ? 1 : 0);
          while (h < i && !natures(J[h].t).some((d) => /^nom/.test(d))) h++;
          const gn = h < i ? genreNombreNom(J[h].t) : null;
          const accords = participe ? accordsParticipe(w.t) : new Set(nw.flatMap((d) => (/épicène/.test(d) ? ["m", "f"] : /féminin/.test(d) ? ["f"] : ["m"]).map((g) => g + (/pluriel/.test(d) ? "p" : /invariable/.test(d) ? "s" : "s"))));
          const ok = !gn || !gn.g || !gn.n || accords.has(gn.g + gn.n) || [...accords].some((x) => x[1] === gn.n && /épicène/.test(nw.join()));
          if (gn && gn.n === "s" && ok) signaler(J[i], "est", "virgule_verbe_et", "Confusion : la phrase n'a pas d'autre verbe ; c'est le verbe être « est », pas la conjonction « et ».");
        }
      }

      // 7. « l'Allemagne est le Royaume-Uni » → et : « est » au bout d'une énumération.
      if (J[i].t === "est" && (ARTICLES.has(suivant.b) || /^\d/.test(suivant.t))) {
        const nominal = (de, a) => {
          if (de > a) return false;
          if (!(ARTICLES.has(J[de].b) || /^\p{Lu}/u.test(J[de].t) || /^\d/.test(J[de].t))) return false;
          for (let k = de; k <= a; k++) if (verbePossible(J, k) || SUBORDONNANTS.has(J[k].b)) return false;
          return true;
        };
        let c1 = i - 1;
        while (c1 >= 0 && J[c1].b !== "," && !FIN_PHRASE.test(J[c1].b)) c1--;
        if (c1 > 0 && J[c1].b === "," && nominal(c1 + 1, i - 1)) {
          let c2 = c1 - 1;
          while (c2 >= 0 && J[c2].b !== "," && !FIN_PHRASE.test(J[c2].b)) c2--;
          if (c2 > 0 && J[c2].b === "," && nominal(c2 + 1, c1 - 1)) {
            // Avant l'énumération : un verbe sûr dans la même phrase.
            const [a] = bornes(i);
            let verbe = false;
            for (let k = a; k < c2; k++) if (verbeSur(J, k) || /^(?:notamment|comme|dont|tels|telles|tel|telle)$/.test(J[k].b)) verbe = true;
            if (verbe) signaler(J[i], "et", "virgule_verbe_est", "Confusion : au bout d'une énumération, c'est la conjonction « et », pas le verbe « est ».");
          }
        }
      }

      // 9. « tombe gravement malade est peut de moins en moins » → et : la proposition a
      // déjà son verbe, ou « est » est suivi d'un verbe conjugué.
      if (J[i].t === "est" && !CLITIQUES.has(J[i - 1]?.b) && !ARTICLES.has(J[i - 1]?.b) && !PREPOSITIONS.has(J[i - 1]?.b) && !FIN_PHRASE.test(J[i - 1]?.b ?? ".") && J[i - 1].b !== "," && !SUBORDONNANTS.has(J[i - 1].b) && !OUVRE_PROPOSITION.has(J[i - 1].b) && !/^(?:quel|quelle|quels|quelles|tel|telle|tels|telles|comment|combien|pourquoi|où|là|ici)$/.test(J[i - 1].b) && !ORIENTABLES.test(J[i - 1].t) && !/^\p{Lu}/u.test(J[i - 1].t)) {
        // « est peut », « est organise » : un verbe conjugué à la 3ᵉ personne, qui ne soit pas un
        // participe mal écrit (« est rétablit », « est récrée ») ni un passé simple rare (« dosai »).
        const nsv = natures(suivant.t);
        const participeMalEcrit = [suivant.b.replace(/e$/, "é"), suivant.b.replace(/es$/, "és"), suivant.b.replace(/[ts]$/, ""), suivant.b.replace(/ent$/, "és")].some((c) => c !== suivant.b && natures(c).some((d) => /^participe passé/.test(d)));
        const suivantVerbe = verbeSur(J, i + 1) && /^\p{Ll}/u.test(suivant.t) && !nsv.some((d) => /participe/.test(d)) && nsv.some((d) => /3ᵉ p/.test(d) && !/passé simple/.test(d)) && !participeMalEcrit;
        const [a] = bornes(i);
        let verbe = -1;
        let net = true;
        for (let k = i - 1; k >= a; k--) {
          if (SUBORDONNANTS.has(J[k].b) || OUVRE_PROPOSITION.has(J[k].b) || J[k].b === "," || J[k].b === "-" || (/^\p{Lu}/u.test(J[k].t) && k === a && natures(J[k].t).some(conjugue))) {
            if (verbe < 0) net = false;
            break;
          }
          // « J'accepte L'unité de mesure est… » : une majuscule au milieu ouvre une autre phrase.
          if (k > a && /^(?:L'|Le|La|Les|Un|Une|Des|Ce|Cette|Ces)$/.test(J[k].t)) {
            net = false;
            break;
          }
          // « Ce met est… » : après un déterminant, c'est un nom. « Noir c'est noir est… » : un titre.
          if (verbeSur(J, k) && !ARTICLES.has(J[k - 1]?.b)) {
            if (J[k - 1]?.b === "c'") net = false;
            verbe = k;
          }
        }
        if (verbe >= 0 && net) for (let k = a; k < verbe; k++) if (SUBORDONNANTS.has(J[k].b) || OUVRE_PROPOSITION.has(J[k].b)) net = false;
        const suite = !FIN_PHRASE.test(suivant.b) && suivant.b !== "," && suivant.b !== "-" && !/^(?:que|qu'|du|des|de|d')$/.test(suivant.b) && !/^\p{Lu}/u.test(suivant.t);
        if ((suivantVerbe && J[i - 1].b !== "ne") || (verbe >= 0 && net && suite)) {
          signaler(J[i], "et", "virgule_verbe_est", "Confusion : la proposition a déjà son verbe ; pour relier deux éléments, c'est la conjonction « et », pas le verbe « est ».");
        }
      }

      // 10. ces/ses : seulement les tournures figées, le reste dépend du sens.
      // « ces propres bureaux », « augmenter ces chances », « à ces débuts » → ses.
      if (b === "ces") {
        const n2 = J[i + 2]?.b ?? "";
        const avantB = J[i - 1]?.b ?? "";
        const avantVerbe = J[i - 1] && natures(J[i - 1].t).some((d) => /^verbe/.test(d));
        const fige =
          /^(?:propres|moindres)$/.test(suivant.b) ||
          (suivant.b === "chances" && avantVerbe) ||
          (suivant.b === "distances" && /^(?:gard|pren|pri)/.test(avantB)) ||
          (/^(?:preuves|adieux)$/.test(suivant.b) && /^(?:fait|faire|font|fit|firent|fera|feront|ferait|feraient|faisait|faisaient|faisant)$/.test(avantB)) ||
          (avantB === "à" && /^(?:côtés|dépens|trousses|débuts)$/.test(suivant.b) && !/^(?:de|du|des|d')$/.test(n2) && !(J[i + 2] && natures(J[i + 2].t).some((d) => /adjectif/.test(d)))) ||
          (avantB === "de" && suivant.b === "propres");
        if (fige && n2 !== "-ci" && n2 !== "-là") signaler(J[i], "ses", "virgule_ces_ses", "Confusion : dans cette tournure, c'est le possessif « ses » (« ses chances », « à ses débuts »), pas le démonstratif « ces ».");
      }
      // « ses années-là », « ses derniers ont… », « un de ses jours » → ces.
      if (b === "ses") {
        // Rien ne précise le nom : ni complément, ni adjectif.
        const finTournure = (k) => !J[k] || (!/^(?:de|d'|du|des|à)$/.test(J[k].b) && !natures(J[k].t).some((d) => /adjectif|participe/.test(d)));
        const demonstratif =
          /-(?:ci|là)$/.test(suivant.b) ||
          (J[i + 2] && /-(?:ci|là)$/.test(J[i + 2].b) && natures(suivant.t).some((d) => /^adjectif|^nom, adjectif/.test(d)) && !natures(suivant.t).some((d) => /^nom,/.test(d))) ||
          (/^(?:derniers|dernières)$/.test(suivant.b) && J[i + 2] && (J[i + 2].b === "," || (verbeSur(J, i + 2) && !natures(J[i + 2].t).some((d) => /^nom|^adjectif/.test(d))))) ||
          (J[i + 2]?.b === "en" && J[i + 3]?.b === "question") ||
          // « un de ces jours », « un de ces quatre », mais « un de ses jours de congé ».
          (J[i - 2]?.b === "un" && J[i - 1]?.b === "de" && /^(?:jours|soirs|matins)$/.test(suivant.b) && finTournure(i + 2)) ||
          (J[i - 2]?.b === "un" && J[i - 1]?.b === "de" && suivant.b === "quatre" && (!J[i + 2] || FIN_PHRASE.test(J[i + 2].b) || J[i + 2].b === "matins")) ||
          (J[i - 1]?.b === "par" && suivant.b === "temps");
        if (demonstratif) signaler(J[i], "ces", "virgule_ses_ces", "Confusion : pour désigner (« ces années-là », « ces derniers »), c'est le démonstratif « ces », pas le possessif « ses ».");
      }

      // 8. « le maire où majordome » → ou : aucun verbe ne suit ce « où ».
      // Après « où » : ni déterminant, ni nombre, ni nom propre, qui ouvriraient le sujet d'une
      // relative dont le verbe vient plus loin (« où Michel Ange Doukas, un gouverneur, … »).
      const avantOu = J[i - 1] ? natures(J[i - 1].t) : [];
      if (J[i].t === "où" && avantOu.length > 0 && avantOu.every((d) => /^nom|adjectif/.test(d))) {
        // Le reste de la phrase, sans virgule, jusqu'à un vrai point.
        let z = i;
        while (z < J.length - 1 && !FIN_PHRASE.test(J[z + 1].b)) z++;
        const reste = J.slice(i + 1, z + 1);
        const clos = (!J[z + 1] || /^[.?!;]$/.test(J[z + 1].b)) && reste.length > 0;
        const nomSeul = (x) => /^\p{Ll}/u.test(x.t) && natures(x.t).some((d) => /^nom/.test(d));
        const adjectifSeul = (x) => natures(x.t).length > 0 && natures(x.t).every((d) => /^adjectif/.test(d));
        // « le thé où le café. » : un groupe nominal entier, et rien qui puisse être un verbe.
        const groupe = ARTICLES.has(suivant.b) && ARTICLES.has(J[i - 2]?.b) && reste.length >= 2 && nomSeul(reste[1]) && reste.slice(2).every(adjectifSeul);
        // « par chèque où carte bancaire. » : « carte » serait un verbe sans sujet.
        const nomNu = PREPOSITIONS.has(J[i - 2]?.b) && nomSeul(suivant) && natures(suivant.t).some(conjugue) && reste.slice(1).every(adjectifSeul);
        if (clos && (groupe || nomNu)) signaler(J[i], "ou", "virgule_verbe_ou", "Confusion : aucun verbe ne suit ; pour une alternative, c'est « ou » sans accent (« le maire ou le majordome »).");
      }
      const ouvreSujet = ARTICLES.has(suivant.b) || /^\p{N}/u.test(suivant.t) || /^\p{Lu}/u.test(suivant.t) || /^(?:et|ou|l'|que|qu')$/.test(suivant.b);
      if (J[i].t === "où" && !ouvreSujet && !(suivant.b === "en" && /^(?:est|sont|suis|es|était|étaient)$/.test(J[i + 2]?.b ?? "")) && !/^(?:d'|là|par|partout|importe|jusqu')$/.test(J[i - 1]?.b ?? "")) {
        let z = i + 1;
        // Jusqu'à la fin de la proposition : « où son père et sa sœur ont décidé » a bien un verbe.
        while (z < J.length && !FIN_PHRASE.test(J[z].b) && J[z].b !== ",") z++;
        z--;
        // « une place où s'asseoir », « où le mettre » : l'infinitif peut suivre des pronoms.
        let w = i + 1;
        while (J[w] && /^(?:se|s'|me|m'|te|t'|nous|vous|le|la|les|l'|lui|leur|y|en)$/.test(J[w].b)) w++;
        const infinitif = (J[w] ? natures(J[w].t) : ns).some((d) => /infinitif/.test(d));
        const avantInfinitif = J[i - 1] && natures(J[i - 1].t).some((d) => /infinitif/.test(d));
        // Après une préposition, le verbe peut venir après une virgule : toute la phrase compte.
        const [, finPhrase] = bornes(i);
        const zz = finPhrase;
        // Un mot inconnu (« où se couline l'Aisne ») peut être un verbe : on se tait.
        const inconnu = J.slice(i + 1, zz + 1).some((x) => /^\p{Ll}/u.test(x.t) && x.b !== "où" && !natures(x.t).length && !/'$/.test(x.b));
        // « on ne sait où exactement » : un adverbe seul après « où », c'est l'interrogatif.
        if (z === i + 1 && adverbeSeul(suivant.t)) z = -1;
        if (z >= i + 1 && !inconnu && aucunVerbe(i + 1, zz, -1) && (!infinitif || (avantInfinitif && !/^(?:savoir|voir|trouver|demander|indiquer|dire|choisir|chercher|décider|comprendre|montrer|expliquer|deviner)$/.test(J[i - 1].b))) && J[i - 1] && !FIN_PHRASE.test(J[i - 1].b) && J[i - 1].b !== ",") {
          // Le relatif « où » aurait un verbe après lui ; ici, rien : c'est l'alternative « ou ».
          if (!J.slice(i + 1, z + 1).some((x) => /^(?:il|elle|ils|elles|on|je|j'|tu|nous|vous)$/.test(x.b))) {
            signaler(J[i], "ou", "virgule_verbe_ou", "Confusion : aucun verbe ne suit ; pour une alternative, c'est « ou » sans accent (« le maire ou le majordome »).");
          }
        }
      }
    }
    return erreurs;
  }

  // ── Accords avec « avoir », subjonctif, négation ────────────────────────────

  const AVOIR = new Set("ai as a avons avez ont avais avait avions aviez avaient aurai auras aura aurons aurez auront aurais aurait aurions auriez auraient".split(" "));
  // « Il est important que », « c'est dommage que » : le subjonctif est obligatoire.
  const IMPERSONNEL_SUBJ = /^(?:temps|important|nécessaire|possible|impossible|normal|dommage|rare|urgent|préférable|indispensable|essentiel|étonnant|regrettable|utile|inutile|triste|honteux|inadmissible|inacceptable|primordial|crucial|souhaitable|bizarre|étrange|anormal|scandaleux)$/;
  const SENTIMENT_SUBJ = /^(?:contente?s?|heureux|heureuses?|tristes?|ravie?s?|désolée?s?|fiers?|fières?|surprise?s?|étonnée?s?|déçue?s?|furieux|furieuses?|soulagée?s?)$/;
  const ORDRE_SUBJ = /^(?:ordonn|exig|command|réclam|souhait|désir|interdi|refus|suppli)/;
  const PERSONNES = { je: ":1s", "j'": ":1s", tu: ":2s", il: ":3s", elle: ":3s", on: ":3s", nous: ":1p", vous: ":2p", ils: ":3p", elles: ":3p" };
  const LIBELLES = { ms: "masculin singulier", fs: "féminin singulier", mp: "masculin pluriel", fp: "féminin pluriel" };
  // Un nom de temps en tête de phrase n'est pas un complément repris par « l' ».
  const TEMPS = /^(?:fois|nuit|semaine|année|journée|matinée|soirée|veille|minute|heure|seconde|époque|saison|période|après-midi)$/;
  // « L'idée que Paul a volé… » : « que » n'y est pas un pronom relatif.
  const NOMS_COMPLETIVE = /^(?:idées?|preuves?|certitude|impression|hypothèse|nouvelle|crainte|peur|possibilité|conviction|rumeur|théorie|thèse|condition|fois|manière|façon|date|époque|période|durée|assurance|sensation|croyance|chance|confirmation|information|annonce|affirmation|probabilité|promesse|supposition|garantie|heures?|minutes?|secondes?|semaines?|années?|nuits?|journées?|jours|mois|ans|euros|kilos|tonnes|mètres|kilomètres|francs|dollars|litres|grammes)$/;
  const PATIENT = /^(?:abattre|construire|démolir|détruire|bâtir|couper|planter|fabriquer|condamner|restaurer|réparer)$/;
  const INTRANSITIF = /^(?:éclore|venir|partir|arriver|tomber|naître|mourir|entrer|sortir|courir|grandir|pousser|rire|pleurer|dormir|marcher|crier)$/;
  const ARTISTES = /(?:istes?|euses?|eurs?|rices?|iens?|iennes?|enfants?|filles?|garçons?|femmes?|hommes?)$/;
  const transitif = (mot) => correcteur.getMorph(mot.toLowerCase()).some((x) => /:V\d_.t/.test(x) && /:Q/.test(x));
  const estInfinitif = (j) => Boolean(j) && natures(j.t).some((d) => /infinitif/.test(d));
  const nomPossible = (mot) => natures(mot).some((d) => /^nom/.test(d));

  function accordsEtModes(texte) {
    const erreurs = [];
    const J = jetonsDe(texte);
    const signaler = (j, forme, type, regle, message) => erreurs.push({ debut: j.debut, fin: j.fin, type, regle, message, suggestions: Array.isArray(forme) ? forme : [forme], lien: "" });
    const debutProposition = (i) => i === 0 || FIN_PHRASE.test(J[i - 1].b) || J[i - 1].b === ",";
    const passeAdverbes = (k) => {
      while (J[k] && (ADVERBES.has(J[k].b) || adverbeSeul(J[k].t))) k++;
      return k;
    };
    /** Groupe « déterminant (adjectif) nom (adjectif) » commençant en `d` : nom, accord, fin. */
    const groupe = (d) => {
      const det = DETERMINANTS[J[d]?.b];
      if (!det) return null;
      let h = d + 1;
      while (J[h + 1] && natures(J[h].t).some((x) => /adjectif|numéral|nombre/.test(x)) && /^\p{Ll}/u.test(J[h + 1].t) && nomPossible(J[h + 1].t) && !natures(J[h + 1].t).every((x) => /adjectif/.test(x)) && natures(J[h].t).every((x) => !/^nom, (?!adjectif)/.test(x) || ANTEPOSES.test(J[h].b))) h++;
      if (!J[h] || !/^\p{Ll}/u.test(J[h].t) || !nomPossible(J[h].t) || COLLECTIFS.test(J[h].b) || /^gens$/.test(J[h].b)) return null;
      const gn = genreNombreNom(J[h].t);
      if (!gn) return null;
      const g = gn.g ?? (det.length === 2 ? det[0] : null);
      const n = det.endsWith("p") ? (gn.n === "s" ? null : "p") : gn.n === "p" ? null : "s";
      if (!n || (!g && n !== "p") || (det.length === 2 && det[0] !== g)) return null;
      let fin = h;
      if (J[fin + 1] && natures(J[fin + 1].t).length && natures(J[fin + 1].t).every((x) => /adjectif/.test(x))) fin++;
      // « les pianistes » : le nom ne dit pas s'il est masculin ou féminin (« xp »).
      return { nom: J[h].t, gn: (g ?? "x") + n, fin, seul: fin === h };
    };

    const conforme = (accords, gn) => (gn[0] === "x" ? accords.has("mp") || accords.has("fp") : accords.has(gn));
    /** Formes accordées du participe ; les deux genres quand le nom ne tranche pas. */
    const accorder = (mot, gn) => {
      const formes = (gn[0] === "x" ? ["mp", "fp"] : [gn]).map((x) => accorderParticipe(mot, x)).filter(Boolean);
      return formes.length ? formes : null;
    };
    const libelle = (gn) => LIBELLES[gn] ?? "pluriel";

    for (let i = 0; i < J.length; i++) {
      const b = J[i].b;

      // 1. Subjonctif : « il est temps que tu pars » → partes, « exigea que l'on punit » → punît.
      if (/^qu(?:e|')$/.test(b) && i >= 1) {
        const m1 = J[i - 1].b;
        let e = i - 2;
        while (e > 0 && (ADVERBES.has(J[e].b) || adverbeSeul(J[e].t))) e--;
        const avantEtre = J[e - 1]?.b ?? "";
        const etre = /^(?:est|était|serait|sera|suis|es|sommes|êtes|sont|étais|étaient|serais)$/.test(J[e]?.b ?? "");
        const impersonnel = etre && IMPERSONNEL_SUBJ.test(m1) && /^(?:il|c'|ce)$/.test(avantEtre);
        const sentiment = etre && SENTIMENT_SUBJ.test(m1);
        const peur = m1 === "peur" && AVOIR.has(J[i - 2]?.b);
        const ordre = ORDRE_SUBJ.test(m1) && natures(J[i - 1].t).some(conjugue);
        if (impersonnel || sentiment || peur || ordre) {
          // Le sujet de la subordonnée : un pronom, « l'on » ou un groupe nominal court.
          let k = i + 1;
          let personne = null;
          if (J[k]?.b === "l'" && J[k + 1]?.b === "on") k++;
          if (PERSONNES[J[k]?.b]) personne = PERSONNES[J[k++].b];
          else {
            const s = groupe(k);
            if (s) {
              personne = s.gn[1] === "p" ? ":3p" : ":3s";
              k = s.fin + 1;
            }
          }
          while (J[k] && /^(?:ne|n'|me|m'|te|t'|se|s'|nous|vous|le|la|l'|les|lui|leur|y|en)$/.test(J[k].b)) k++;
          const v = J[k];
          const nv = v ? natures(v.t) : [];
          const finies = nv.filter(conjugue);
          const temps = ordre ? /présent|futur|passé simple/ : /présent|futur/;
          if (personne && finies.length && finies.every((d) => !/subjonctif/.test(d)) && finies.some((d) => temps.test(d) && !/impératif/.test(d)) && !(ordre && !finies.some((d) => /passé simple/.test(d)))) {
            const verbe = infinitifs(v.t)[0];
            const formes = [];
            if (verbe && ordre && conj.hasConj(verbe, ":Sq", personne)) formes.push(conj.getConj(verbe, ":Sq", personne));
            if (verbe && conj.hasConj(verbe, ":Sp", personne)) formes.push(conj.getConj(verbe, ":Sp", personne));
            const bonnes = formes.filter((x) => x && x !== v.b);
            if (bonnes.length) signaler(v, bonnes, "vmode", "virgule_subjonctif", `Subjonctif : après « ${m1} que », le verbe se met au subjonctif (il faut que tu partes).`);
          }
        }
      }

      // 2. « La lettre que tu m'as envoyé » → envoyée : le complément est placé avant « avoir ».
      const presente = /^(?:voici|voilà)$/.test(J[i - 1]?.b ?? "") || (/^(?:est|sont)$/.test(J[i - 1]?.b ?? "") && /^(?:c'|ce)$/.test(J[i - 2]?.b ?? ""));
      if (DETERMINANTS[b] && (debutProposition(i) || presente)) {
        const g = groupe(i);
        if (g && /^qu(?:e|')$/.test(J[g.fin + 1]?.b ?? "") && !NOMS_COMPLETIVE.test(g.nom.toLowerCase())) {
          let k = g.fin + 2;
          const debutSujet = k;
          let net = true;
          while (J[k] && !AVOIR.has(J[k].b) && k - debutSujet <= 6) {
            if (J[k].b === "," || FIN_PHRASE.test(J[k].b) || SUBORDONNANTS.has(J[k].b) || J[k].b === "y" || verbeSur(J, k)) net = false;
            k++;
          }
          if (net && k > debutSujet && AVOIR.has(J[k]?.b)) {
            const p = passeAdverbes(k + 1);
            const pp = J[p];
            const accords = pp ? accordsParticipe(pp.t) : new Set();
            const suite = J[p + 1];
            if (/^(?:entendu|vu|regardé|écouté|senti)e?s?$/.test(pp?.b ?? "") && estInfinitif(suite)) {
              // 3. « Les chanteuses que j'ai entendu chanter » : accord si le nom fait l'action
              // de l'infinitif ; « les arbres que l'on a vu abattre » : pas d'accord s'il la subit.
              const cod = J[p + 2] && (ARTICLES.has(J[p + 2].b) || nomPossible(J[p + 2].t) && !verbeSur(J, p + 2) && !PREPOSITIONS.has(J[p + 2].b) && !adverbeSeul(J[p + 2].t));
              const agent = INTRANSITIF.test(suite.b) || (/^(?:jouer|chanter|parler|danser)$/.test(suite.b) && ARTISTES.test(g.nom));
              const base = pp.b.replace(/e?s?$/, "").replace(/(regard|écout)$/, "$1é");
              const invariable = pp.b.replace(/(?<=[éui])e?s?$/, "");
              if (agent && !conforme(accords, g.gn)) {
                const bonne = accorder(pp.t, g.gn);
                if (bonne) signaler(pp, bonne, "ppas", "virgule_ppas_infinitif", `Accord : « ${g.nom} » fait l'action de « ${suite.b} » et est placé avant ; le participe s'accorde (${libelle(g.gn)}).`);
              } else if (PATIENT.test(suite.b) && !cod && !accords.has("ms") && base) {
                signaler(pp, invariable, "ppas", "virgule_ppas_infinitif", `« ${g.nom} » subit l'action de « ${suite.b} » : le participe reste invariable (les arbres que j'ai vu abattre).`);
              }
            } else if (accords.size && !conforme(accords, g.gn) && pp.b !== "été" && transitif(pp.t) && !/^(?:fait|laissé|dû|pu|voulu|su|cru|pensé|dit|fallu|coûté|pesé|valu|duré|vécu|couru|marché|dormi)(?:e?s?)$/.test(pp.b)) {
              // Rien qui puisse être un autre complément, ni un infinitif dont « que » dépendrait.
              const infinitifPlusLoin = suite && (estInfinitif(suite) || (/^(?:à|de|d')$/.test(suite.b) && (estInfinitif(J[p + 2]) || estInfinitif(J[p + 3]))));
              const autre = suite && (ARTICLES.has(suite.b) && !/^(?:au|aux|du|des|ce|cet|cette)$/.test(suite.b) || /^qu(?:e|')$/.test(suite.b));
              const bonne = !infinitifPlusLoin && !autre ? accorder(pp.t, g.gn) : null;
              if (bonne) signaler(pp, bonne, "ppas", "virgule_ppas_que", `Accord : « ${g.nom} », repris par « que », est placé avant « avoir » ; le participe s'accorde avec lui (${libelle(g.gn)}).`);
            }
          }
        }

        // 4. « Sa candidature, le jury l'a retenu » → retenue : « l' » reprend le nom en tête.
        if (g && g.seul && g.gn === "fs" && (i === 0 || FIN_PHRASE.test(J[i - 1].b)) && J[g.fin + 1]?.b === "," && !TEMPS.test(g.nom.toLowerCase())) {
          let k = g.fin + 2;
          while (J[k] && !(J[k].b === "l'" && AVOIR.has(J[k + 1]?.b)) && J[k].b !== "," && !FIN_PHRASE.test(J[k].b) && !verbeSur(J, k)) k++;
          if (k > g.fin + 2 && J[k]?.b === "l'" && AVOIR.has(J[k + 1]?.b)) {
            const p = passeAdverbes(k + 2);
            const pp = J[p];
            const accords = pp ? accordsParticipe(pp.t) : new Set();
            const suite = J[p + 1];
            if (accords.has("ms") && !accords.has("fs") && transitif(pp.t) && suite?.b !== "," && !estInfinitif(suite) && !(/^(?:à|de|d')$/.test(suite?.b ?? "") && estInfinitif(J[p + 2])) && !/^qu(?:e|')$/.test(suite?.b ?? "") && !/^(?:dit|su|cru|pensé|voulu|fait|laissé|promis|juré|reconnu|avoué|pu|dû)$/.test(pp.b)) {
              const bonne = accorderParticipe(pp.t, "fs");
              if (bonne) signaler(pp, bonne, "ppas", "virgule_ppas_que", `Accord : « l' » reprend « ${g.nom} » et est placé avant « avoir » ; le participe s'accorde (féminin singulier).`);
            }
          }
        }

        // 5. « Les lettres qu'il a écrites ont été retrouvés » : le sujet est avant la relative.
        if (g && debutProposition(i) && /^(?:que|qu'|qui|dont)$/.test(J[g.fin + 1]?.b ?? "")) {
          let k = g.fin + 2;
          let verbes = 0;
          let net = true;
          for (; J[k] && net; k++) {
            const w = J[k].b;
            if (w === "," || FIN_PHRASE.test(w) || SUBORDONNANTS.has(w)) net = false;
            else if (verbePossible(J, k)) {
              if (verbes === 1) break;
              verbes = 1;
              // Un temps composé (« a écrites », « se sont écrites ») compte pour un seul verbe.
              if (AVOIR.has(w) || FORMES_ETRE.has(w)) {
                let q = passeAdverbes(k + 1);
                if (J[q]?.b === "été") q = passeAdverbes(q + 1);
                if (J[q] && accordsParticipe(J[q].t).size) k = q;
              }
            }
          }
          let v = k;
          if (net && verbes === 1 && J[v]) {
            const verbe = J[v].b;
            const pluriel = ETRE_PLURIEL.test(verbe);
            v = passeAdverbes(v + 1);
            let ok = FORMES_ETRE.has(verbe);
            if (FORMES_AVOIR.has(verbe) && J[v]?.b === "été") ok = true;
            if (MODAUX.has(verbe) && J[v]?.b === "être") ok = true;
            if (ok && /^(?:été|être)$/.test(J[v]?.b ?? "")) v = passeAdverbes(v + 1);
            const pp = J[v];
            const lectures = pp ? natures(pp.t) : [];
            const accords = pp ? accordsParticipe(pp.t) : new Set();
            if (ok && accords.size && !conforme(accords, g.gn) && pluriel === (g.gn[1] === "p") && !lectures.some((d) => /^verbe/.test(d) || (/^nom/.test(d) && !/masculin singulier/.test(d))) && !SUJET_APRES.test(texte.slice(pp.fin))) {
              const bonne = accorder(pp.t, g.gn);
              if (bonne) signaler(pp, bonne, "ppas", "virgule_accord_sujet", `Accord avec le sujet « ${g.nom} » (${libelle(g.gn)}) : après le verbe être, le participe s'accorde avec le sujet.`);
            }
          }
        }
      }

      // 6. « Je les ai vu hier » → vus ou vues (sauf devant un infinitif : « je les ai vu partir »).
      if (b === "les" && AVOIR.has(J[i + 1]?.b) && !(J[i - 1] && PREPOSITIONS.has(J[i - 1].b))) {
        const p = passeAdverbes(i + 2);
        const pp = J[p];
        if (/^(?:vu|entendu|lu|écouté|regardé)$/.test(pp?.b ?? "")) {
          let infinitif = false;
          for (let k = p + 1; J[k] && k <= p + 5 && !FIN_PHRASE.test(J[k].b); k++) if (estInfinitif(J[k])) infinitif = true;
          if (!infinitif) signaler(pp, [pp.t + "s", pp.t + "es"], "ppas", "virgule_ppas_que", "Accord : « les » est placé avant « avoir » ; le participe s'accorde (vus, ou vues si « les » reprend un nom féminin).");
        }
      }

      // 7. « Mon frère aime pas », « les enfants dorment pas » : « ne » oublié après un nom sujet.
      if ((b === "pas" || (b === "plus" && /^(?:rien|jamais|aucun|aucune|personne)$/.test(J[i + 1]?.b ?? ""))) && i >= 2 && !(J[i + 1]?.b === "à" && J[i + 2]?.b === "pas") && J[i + 1]?.b !== "mal") {
        const v = J[i - 1];
        const nv = natures(v.t);
        const sujet = J[i - 2];
        const nomSujet = (/^\p{Ll}/u.test(sujet.t) && nomPossible(sujet.t) && ARTICLES.has(J[i - 3]?.b)) || (i === 2 && /^\p{Lu}/u.test(sujet.t) && !ARTICLES.has(sujet.b) && !/'$|^(?:me|te|se|y|en)$/.test(sujet.b) && !PERSONNES[sujet.b] && !natures(sujet.t).some(conjugue) && !SUBORDONNANTS.has(sujet.b));
        const ne = J.slice(Math.max(0, i - 6), i).some((x) => /^n(?:e|'|i)$/.test(x.b) || x.b === "sans");
        if (nomSujet && !ne && /^\p{Ll}/u.test(v.t) && (AVOIR.has(v.b) || FORMES_ETRE.has(v.b) || (nv.length > 0 && nv.every(conjugue))) && nv.some((d) => conjugue(d) && /3ᵉ p/.test(d))) {
          signaler(v, (/^[aeiouyéèêàâîïôûh]/.test(v.b) && !H_ASPIRE.test(v.b) ? "n'" : "ne ") + v.t, "neg", "virgule_ne_sujet", "Négation : à l'écrit, « ne » est obligatoire avec « pas » (mon frère n'aime pas).");
        }
      }
    }
    return erreurs;
  }

  // ── Accords dans le groupe du nom ───────────────────────────────────────────
  // « Les participant », « la dette extérieur », « une ville situé au nord ». L'adjectif peut
  // se rapporter à un nom plus loin (« un système de fichiers distribué ») : on ne signale que
  // s'il ne s'accorde avec aucun des noms du groupe.

  // ── Accords d'un seul coup d'œil ───────────────────────────────────────────
  // « une voiture blanche et cher », « tout la maison », « les voisines se sont trompé », « mes
  // lettres, je les ai vendu », « la voiture qui est réparé », « du camion vendue hier ».

  const DEGRES = /^(?:trop|très|vraiment|si|assez|plutôt|super|tellement|hyper)$/;
  /** Verbes pronominaux dont le participe s'accorde avec le sujet (« elles se sont trompées »). */
  const PRONOMINAL_ACCORDE = /^(?:trompé|perdu|levé|couché|réveillé|arrêté|enfui|évanoui|marié|disputé|blessé|installé|inscrit|retrouvé|rencontré|réuni|amusé|ennuyé|énervé|fâché|endormi|promené|préparé|excusé|éloigné|rapproché|effondré|développé|transformé|déroulé|terminé|ouvert|fermé|cassé|brisé|battu|engagé|habillé|reposé|dépêché|baissé|relevé|échappé|envolé|réfugié|étendu|répandu|spécialisé|établi|plaint|aperçu|moqué|occupé|concentré|entraîné|calmé|réconcilié|séparé|rassemblé|regroupé|lancé|présenté|connecté|déconnecté)(?:e|s|es)?$/;

  function accordsSimples(texte) {
    const fautes = [];
    const J = jetonsDe(texte);
    const b = (k) => J[k]?.b ?? "";
    const minuscule = (k) => /^\p{Ll}/u.test(J[k]?.t ?? "");
    const signaler = (k, forme, type, regle, message) => {
      if (forme && forme !== J[k].b) fautes.push({ debut: J[k].debut, fin: J[k].fin, type, regle, message, suggestions: [/^\p{Lu}/u.test(J[k].t) ? forme[0].toUpperCase() + forme.slice(1) : forme], lien: "" });
    };
    /** Genre et nombre du nom en `h`, dont le déterminant est juste devant (un adjectif antéposé permis) ; sinon null. */
    const accordNom = (h) => {
      if (!minuscule(h) || COLLECTIFS.test(b(h)) || !natures(J[h].t).some((d) => NOM.test(d))) return null;
      const d = DETERMINANTS[b(h - 1)] || /^(?:du|au|aux)$/.test(b(h - 1)) ? h - 1 : ANTEPOSES.test(b(h - 1)) ? h - 2 : -1;
      const det = { du: "ms", au: "ms", aux: "p" }[b(d)] ?? DETERMINANTS[b(d)];
      const x = det && genreNombreNom(J[h].t);
      if (!x) return null;
      const g = x.g ?? (det.length === 2 ? det[0] : null);
      const n = det.endsWith("p") ? "p" : "s";
      if (!g || (x.n && x.n !== n) || (det.length === 2 && det[0] !== g)) return null;
      return { gn: g + n, det: d };
    };
    const finGroupe = (k) => !J[k] || FIN_PHRASE.test(b(k)) || b(k) === "," || PREPOSITIONS.has(b(k)) || /^(?:et|ou|mais|qui|que|qu'|hier|depuis|car|quand|ce|cette)$/.test(b(k));
    /** Un autre mot d'avant, dans la phrase, peut-il commander cet accord ? (« la maison du voisin vendue ») */
    const autreMaitre = (avant, accords, pronoms = true) => {
      let k = avant - 1;
      for (; k >= 0 && !FIN_PHRASE.test(b(k)); k--) {
        if (!pronoms && (/^(?:ils?|elles?|je|j'|tu|on|nous|vous)$/.test(b(k)) || natures(J[k].t).some(conjugue))) continue;
        if (/^(?:je|j'|tu|nous|vous|me|m'|te|t'|on|se|s'|les|l'|la|en|que|qu'|et|ou)$/.test(b(k)) || !natures(J[k].t).length) return true;
        if (/^elles?$/.test(b(k)) && [...accords].some((x) => x[0] === "f")) return true;
        if (/^ils?$/.test(b(k)) && [...accords].some((x) => x === (b(k) === "il" ? "ms" : "mp"))) return true;
        if ([...accordsDe(J[k].t, NOM)].some((x) => accords.has(x))) return true;
      }
      return k >= 0 && !/^[.!?]$/.test(b(k));
    };
    const enParticipe = (k) => (/er$/.test(b(k)) && natures(J[k].t).some((d) => /infinitif/.test(d)) ? b(k).slice(0, -2) + "é" : b(k));
    const formeEn = (mot, gn) => (accordsDe(mot, ADJ).has(gn) ? mot : formeAccordee(mot, gn, ADJ));

    for (let i = 0; i < J.length; i++) {
      const t = b(i);
      // « tout la maison », « toute le jardin », « tous le monde ».
      if (/^(?:tout|toute|tous|toutes)$/.test(t) && /^(?:le|la|ce|cet|cette|mon|ma|ton|ta|son|sa)$/.test(b(i + 1))) {
        const n = J[i + 2] ? natures(J[i + 2].t) : [];
        const a = accordNom(i + 2);
        const juste = a && a.gn[1] === "s" ? (a.gn[0] === "f" ? "toute" : "tout") : null;
        const pluriel = J.slice(Math.max(0, i - 15), i).some((x) => /^(?:ils|elles|nous|vous|eux|sont|les|des|ces|mes|tes|ses|nos|vos|leurs|et)$/.test(x.b) || /p$/.test(DETERMINANTS[x.b] ?? ""));
        if (juste && juste !== t && !n.some(conjugue) && !(/^tou(?:s|tes)$/.test(t) && pluriel) && !(t === "toute" && /^elle$/.test(b(i - 2))) && !/^(?:avant|après|malgré|dessus|par-dessus|surtout)$/.test(b(i - 1))) {
          signaler(i, juste, "gn", "virgule_tout", `Accord : devant « ${J[i + 1].t} ${J[i + 2].t} », on écrit « ${juste} ».`);
          continue;
        }
      }
      // « tous les maisons » → toutes.
      if (/^(?:tous|toutes)$/.test(t) && DET_PLURIEL.test(b(i + 1)) && b(i + 1) !== "des" && minuscule(i + 2) && !NOMBRE.test(b(i + 2)) && natures(J[i + 2].t).some((d) => NOM.test(d))) {
        const a = accordNom(i + 2);
        if (a && a.gn !== (t === "tous" ? "mp" : "fp")) signaler(i, a.gn === "mp" ? "tous" : "toutes", "gn", "virgule_tout", `Accord avec « ${J[i + 2].t} » (${LIBELLES[a.gn]}).`);
      }
      // « une voiture blanche et cher » : les deux adjectifs suivent le même nom.
      if (t === "et" && minuscule(i + 1) && accordsDe(J[i + 1].t, ADJ).size && !accordsParticipe(J[i + 1].t).size && !SANS_ACCORD.test(b(i + 1)) && finGroupe(i + 2) && J[i - 1] && accordsDe(J[i - 1].t, ADJ).size) {
        const a = accordNom(i - 2);
        const accords = accordsDe(J[i + 1].t, ADJ);
        if (a && accordsDe(J[i - 1].t, ADJ).has(a.gn) && !accords.has(a.gn) && !autreMaitre(a.det, accords, false)) {
          signaler(i + 1, formeEn(b(i + 1), a.gn), "gn", "virgule_adjectifs_et", `Accord avec « ${J[i - 2].t} » (${LIBELLES[a.gn]}), comme « ${J[i - 1].t} ».`);
          continue;
        }
      }
      // « elle est trop grise » : après « trop », « très », c'est un adjectif.
      if (/^(?:il|elle|ils|elles)$/.test(t) && /^(?:est|sont|était|étaient)$/.test(b(i + 1)) && DEGRES.test(b(i + 2)) && J[i + 3] && finGroupe(i + 4)) {
        const gn = { il: "ms", elle: "fs", ils: "mp", elles: "fp" }[t];
        const accords = accordsDe(J[i + 3].t, ADJ);
        if (accords.size && !accords.has(gn) && !SANS_ACCORD.test(b(i + 3))) signaler(i + 3, formeEn(b(i + 3), gn), "gn", "virgule_pronom_adjectif", `Accord avec « ${J[i].t} » (${LIBELLES[gn]}).`);
      }
      const a = accordNom(i);
      if (!a) continue;
      // « mes lettres, je les ai vendu ».
      if (b(i + 1) === "," && (a.det === 0 || FIN_PHRASE.test(b(a.det - 1)))) {
        let k = i + 2;
        if (/^(?:je|tu|il|elle|on|nous|vous|ils|elles)$/.test(b(k))) k++;
        if (/^(?:ne|n')$/.test(b(k))) k++;
        if (k > i + 2 && b(k) === (a.gn[1] === "p" ? "les" : "l'") && AVOIR.has(b(k + 1))) {
          k += 2;
          while (ENTRE_AVOIR_ET_PARTICIPE.test(b(k))) k++;
          const pp = J[k] ? enParticipe(k) : "";
          const accords = pp ? accordsParticipe(pp) : new Set();
          let suite = k + 1;
          if (accords.size && (!accords.has(a.gn) || pp !== b(k)) && !natures(J[suite]?.t ?? "").some((d) => /infinitif/.test(d)) && !/^(?:fait|laissé)/.test(pp)) signaler(k, formeEn(pp, a.gn), "ppas", "virgule_ppas_reprise", `Accord avec « ${J[i].t} » (${LIBELLES[a.gn]}), repris par « ${b(k - 2) === "les" ? "les" : a.gn[1] === "p" ? "les" : "l'"} » avant le verbe.`);
          continue;
        }
      }
      // Les compléments du nom : « les voisines du dessus se sont trompé ».
      let k = i + 1;
      const complement = /^(?:du|des|de|d')$/.test(b(k));
      if (complement) {
        k++;
        if (DETERMINANTS[b(k)]) k++;
        if (!minuscule(k) || !natures(J[k].t).some((d) => NOM.test(d))) continue;
        k++;
      }
      const debut = a.det === 0 || FIN_PHRASE.test(b(a.det - 1)) || /^(?:que|qu'|quand|si|car|mais)$/.test(b(a.det - 1));
      // « les voisines se sont trompé ».
      if (debut && ((b(k) === "s'" && /^(?:est|était)$/.test(b(k + 1)) && a.gn[1] === "s") || (b(k) === "se" && b(k + 1) === "sont" && a.gn[1] === "p") || (b(k) === "s'" && b(k + 1) === "étaient" && a.gn[1] === "p"))) {
        k += 2;
        while (ENTRE_AVOIR_ET_PARTICIPE.test(b(k)) && !/^tou/.test(b(k))) k++;
        const pp = J[k] ? enParticipe(k) : "";
        if (PRONOMINAL_ACCORDE.test(pp) && (!ARTICLES.has(b(k + 1)) || /^(?:ce|cet|cette|ces|du|au|aux)$/.test(b(k + 1)) || NOMS_TEMPS.test(b(k + 2))) && (!accordsParticipe(pp).has(a.gn) || pp !== b(k))) signaler(k, formeEn(pp, a.gn), "ppas", "virgule_ppas_pronominal", `Accord avec « ${J[i].t} » (${LIBELLES[a.gn]}) : le sujet fait l'action sur lui-même.`);
        continue;
      }
      // « le voisin a réparer le magasin » → réparé.
      if (debut && /^(?:a|ont|avait|avaient)$/.test(b(k)) && /er$/.test(b(k + 1)) && natures(J[k + 1].t).every((d) => /infinitif/.test(d)) && ARTICLES.has(b(k + 2)) && !NOMS_TEMPS.test(b(k + 3)) && !J.slice(k + 2).some((x, q) => verbePossible(J, k + 2 + q))) {
        signaler(k + 1, enParticipe(k + 1), "ppas", "virgule_avoir_infinitif", "Participe passé : après « avoir », on écrit -é et non -er (il a réparé, comme « il a vendu »).");
        fautes[fautes.length - 1].portee = J[k].debut;
        continue;
      }
      if (complement) continue;
      // « la voiture qui est réparé ».
      if (b(k) === "qui" && (a.gn[1] === "s" ? /^(?:est|était|sera|serait)$/ : /^(?:sont|étaient|seront|seraient)$/).test(b(k + 1))) {
        k += 2;
        while (ENTRE_AVOIR_ET_PARTICIPE.test(b(k)) && !/^tou/.test(b(k))) k++;
        const pp = J[k] ? enParticipe(k) : "";
        const accords = pp ? accordsParticipe(pp) : new Set();
        if (accords.size && !natures(pp).some(conjugue) && (!accords.has(a.gn) || pp !== b(k)) && !autreMaitre(a.det, accords)) signaler(k, formeEn(pp, a.gn), "ppas", "virgule_ppas_qui", `Accord avec « ${J[i].t} » (${LIBELLES[a.gn]}), repris par « qui ».`);
        continue;
      }
      // « le camion vendue hier », « je trouve la maison trop important ».
      if (b(i) === "fois" || NOMS_TEMPS.test(b(i))) continue;
      const degre = DEGRES.test(b(k));
      if (degre) k++;
      if (!J[k] || !minuscule(k) || !finGroupe(k + 1) || b(k + 1) === "et" || SANS_ACCORD.test(b(k))) continue;
      // « le principal musée », « le joueur recrue » : le second mot est un nom.
      if (analyserMot(J[k].t).some((x) => NOM.test(x.description) && /es?$/.test(x.lemme))) continue;
      const accords = degre ? accordsDe(J[k].t, ADJ) : accordsParticipe(J[k].t);
      if (!accords.size || accords.has(a.gn) || (!degre && natures(J[k].t).some(conjugue)) || autreMaitre(a.det, accords, !(degre && /^trouv/.test(b(a.det - 1))))) continue;
      signaler(k, formeEn(b(k), a.gn), "gn", "virgule_nom_suivi", `Accord avec « ${J[i].t} » (${LIBELLES[a.gn]}).`);
    }
    return fautes;
  }

  // ── Fautes de frappe et confusions du quotidien ────────────────────────────
  // « facile à préparé », « mon fils a commencer », « tout le mondes », « fatigué mai content »,
  // « tous le monde », « Léa ma prêté », « on ce rejoint », « les personnages son bien écrits ».

  const CLITIQUES_OBJET = /^(?:me|m'|te|t'|se|s'|le|la|l'|les|lui|leur|nous|vous|y|en)$/;
  /** Verbes suivis d'un infinitif (« je vais tout recopier », « tu pourrais l'installer »). */
  const VERBES_INFINITIF = /^(?:vais|vas|va|allons|allez|vont|irai|iras|ira|veux|veut|voulons|voulez|veulent|voulais|voulait|voudrais|voudrait|peux|peut|pouvons|pouvez|peuvent|pouvais|pouvait|pourrais|pourrait|pourriez|pourra|pourrez|dois|doit|devons|devez|doivent|devais|devait|devrais|devrait|devriez|faut|faudra|faudrait|fallait|vouloir|pouvoir|devoir|aller)$/;
  const SUITE_MAIS = /^(?:c'|ça|cela|je|j'|tu|il|elle|on|ils|elles|personne|non|bon|sinon|là|franchement|pas|rien|quand|si|toujours|surtout|aussi|sérieux|reste)$/;

  function fautesCourantes(texte) {
    const fautes = [];
    const J = jetonsDe(texte);
    const b = (k) => J[k]?.b ?? "";
    const nat = (k) => (J[k] ? natures(J[k].t) : []);
    const debutPhrase = (k) => k < 0 || FIN_PHRASE.test(b(k)) || b(k) === "-" || b(k) === "–";
    const teteStricte = (k) => k < 0 || /^[.!?;:]$/.test(b(k));
    const signaler = (k, forme, type, regle, message, fin = k) => {
      const suggestions = [].concat(forme).filter(Boolean).map((f) => (/^\p{Lu}/u.test(J[k].t) ? f[0].toUpperCase() + f.slice(1) : f));
      if (suggestions.length && suggestions[0] !== J[k].t) fautes.push({ debut: J[k].debut, fin: J[fin].fin, type, regle, message, suggestions, lien: "" });
    };
    /** Le mot n'est qu'un participe (« préparé »), jamais un nom (« côté ») ni un verbe conjugué. */
    const participeSeul = (k) => nat(k).length > 0 && nat(k).every((d) => /participe passé/.test(d));
    const participe = (k) => nat(k).some((d) => /participe passé/.test(d));
    const nomSans = (k) => nat(k).length > 0 && nat(k).some((d) => NOM.test(d)) && !nat(k).some((d) => conjugue(d) || /participe|infinitif|grammatical/.test(d));
    /** Sujet pluriel juste avant `k` : « les personnages », « ils », « les explications données ». */
    const sujetPluriel = (k) => {
      if (/^(?:ils|elles)$/.test(b(k - 1))) return true;
      for (let h = k - 1; h >= Math.max(0, k - 5) && !FIN_PHRASE.test(b(h)) && b(h) !== ","; h--) {
        if (!DET_PLURIEL.test(b(h))) { if (nat(h).some((d) => /^verbe/.test(d)) && !nat(h).some((d) => NOM.test(d) || ADJ.test(d))) return false; continue; }
        return h < k - 1 && (debutPhrase(h - 1) || /^(?:que|qu'|si|et|mais|car|,|quand|où|pourquoi)$/.test(b(h - 1))) && nat(h + 1).some((d) => /pluriel|invariable/.test(d));
      }
      return false;
    };

    /** « facile à… », « il reste à… » : un verbe ou un adjectif précède ; sinon, « Mamie à adoré » veut « a ». */
    const infinitifPossible = (k) => {
      if (nat(k - 1).length && nat(k - 1).every((d) => !/^nom/.test(d) && (ADJ.test(d) || /participe|infinitif/.test(d)))) return true;
      for (let h = k - 1; h >= 0 && !FIN_PHRASE.test(b(h)) && b(h) !== ","; h--) if (nat(h).some((d) => /infinitif/.test(d) || (conjugue(d) && !nat(h).some((x) => /^nom|adjectif|grammatical/.test(x)))) || /^(?:ai|as|a|ont|est|sont|avons|avez)$/.test(b(h))) return true;
      return false;
    };
    /** Rien de pluriel dans les trois mots qui suivent `k` (« ces très bons amis »). */
    const sansPluriel = (k) => {
      for (let h = k; h < k + 3 && J[h] && !FIN_PHRASE.test(b(h)) && b(h) !== ","; h++) {
        if (nat(h).some((d) => /^(?:nom|adjectif|participe).*(?:pluriel|invariable)/.test(d)) && !/^(?:pas|plus|trop|bien|super|cool)$/.test(b(h))) return false;
        if (ARTICLES.has(b(h)) || /^qu/.test(b(h))) break;
      }
      return true;
    };

    for (let i = 0; i < J.length; i++) {
      const t = b(i);
      const avant = b(i - 1);

      // « Ces bon pour moi », « ses n'importe quoi », « elle ces vite rendu compte ».
      if (/^[cs]es$/.test(t) && J[i + 1] && texte[J[i].fin] !== "-") {
        const ouvre = teteStricte(i - 1) || /^(?:,|que|qu'|mais|car|franchement|donc|et)$/.test(avant);
        const s = b(i + 1);
        const seul = (/^(?:dommage|cool|mort|noté|sûr|pas|trop|très|vraiment|bien|quoi|même|juste|toujours|moi|toi|lui|nous|vous|clair|génial|n'|qui)$/.test(s) || (nat(i + 1).length > 0 && nat(i + 1).some((d) => /^adjectif|^nom, adjectif|^participe passé, adjectif/.test(d)) && nat(i + 1).every((d) => !/pluriel|invariable/.test(d)))) && sansPluriel(i + 1);
        if (/^(?:il|elle|on|ne)$/.test(avant)) {
          let k = i + 1;
          while (ENTRE_AVOIR_ET_PARTICIPE.test(b(k)) || /^vite$/.test(b(k))) k++;
          if (participe(k)) signaler(i, "s'est", "conf", "virgule_ses_cest_2", "« s'est » : le verbe se conjugue avec « être » (elle s'est rendu compte).");
        } else if (ouvre && seul && !(nomSans(i + 1) && !/^dommage$/.test(s) && !nat(i + 1).some((d) => /adjectif/.test(d))) && !(nat(i + 1).some((d) => NOM.test(d)) && nat(i + 2).some((d) => ADJ.test(d) && !/adverbe/.test(d)) && !/^(?:bon|pas|bien|cool|noté)$/.test(s)) && !(nat(i + 1).some((d) => ADJ.test(d)) && nat(i + 2).length && nat(i + 2).every((d) => /^nom/.test(d)) && !/^(?:bon|mauvais|pas|bien|cool|noté|vraiment|dommage)$/.test(s))) signaler(i, "c'est", "conf", "virgule_ses_cest_2", "« c'est » = « cela est » (c'est important).");
      }

      // « facile à préparé », « je vais tout recopié », « commencer à préparez ».
      if (/(?:é|ez)$/.test(t) && t.length > 3 && /^\p{Ll}/u.test(J[i].t)) {
        const inf = t.replace(/(?:é|ez)$/, "er");
        const pur = t.endsWith("ez") ? nat(i).length > 0 && nat(i).every(conjugue) : participeSeul(i);
        if (pur && natures(inf).some((d) => /infinitif/.test(d))) {
          let k = i - 1;
          while (CLITIQUES_OBJET.test(b(k)) || (/^(?:tout|bien|encore|vite|pas|plus|jamais)$/.test(b(k)) && k < i)) k--;
          // « quant à lui considéré », « ayant pour lui influencé » : « lui » n'est pas un complément du verbe.
          const clitique = CLITIQUES_OBJET.test(avant) && !(/^(?:à|pour|de)$/.test(b(k)) && /^(?:lui|leur|nous|vous|en)$/.test(avant));
          const prep = /^(?:pouvoir|devoir|vouloir|passe|laisse)$/.test(b(k)) && (DETERMINANTS[b(k - 1)] || /^(?:du|de|d'|au)$/.test(b(k - 1)) || nat(k - 1).some((d) => ADJ.test(d))) ? "" : b(k);
          const ok =
            (prep === "à" && (k === i - 1 || clitique) && (t.endsWith("ez") || infinitifPossible(k)) && !/^(?:prêt-à-porter)$/.test(b(k - 1))) ||
            (prep === "pour" && (clitique || (k === i - 1 && ARTICLES.has(b(i + 1))))) ||
            (/^(?:passer|venir|viens|vient|venez|passe|passez|partir|laisser|laisse)$/.test(prep) && k === i - 1 && ARTICLES.has(b(i + 1))) ||
            (/^(?:de|d')$/.test(prep) && (clitique || t.endsWith("ez")) && !/^(?:rien|quoi|chose|ce|plus|moins|beaucoup|peu)$/.test(b(k - 1))) ||
            (VERBES_INFINITIF.test(prep) && !(clitique && /^(?:nous|vous)$/.test(avant) && t.endsWith("ez")) && !/^(?:mieux|mal|bien)$/.test(b(k + 1)));
          if (ok) {
            signaler(i, inf, "infi", "virgule_infinitif_attendu", `Infinitif après « ${J[k].t} » : on écrit -er, comme « vendre » (et non « vendu »).`);
            if (prep === "à") fautes[fautes.length - 1].portee = J[k].debut;
            continue;
          }
        }
      }

      // « il leur a expliquer », « mon fils a commencer le collège ».
      if (/^(?:a|ont|ai|as|avons|avez|avait|avaient|avais)$/.test(t) && /er$/.test(b(i + 1)) && nat(i + 1).some((d) => /infinitif/.test(d)) && nat(i + 1).every((d) => /infinitif|^nom/.test(d))) {
        const clitique = /^(?:lui|leur|nous|vous|les|l'|m'|t'|s'|j'|tu|il|elle|on|ils|elles)$/.test(avant);
        const article = (ARTICLES.has(b(i + 2)) && !NOMS_TEMPS.test(b(i + 3))) || (/^(?:de|d')$/.test(b(i + 2)) && nat(i + 3).some((d) => /infinitif/.test(d)));
        let verbe = false;
        for (let k = i + 2; J[k] && !FIN_PHRASE.test(b(k)) && !/^(?:,|et|mais|qui|que|qu'|où|car|quand|pour)$/.test(b(k)); k++) if (verbePossible(J, k)) verbe = true;
        const nomPropre = /^\p{Lu}\p{Ll}/u.test(J[i - 1]?.t ?? "") && debutPhrase(i - 2) && !nat(i - 1).some(conjugue);
        const groupe = DETERMINANTS[b(i - 2)] && nat(i - 1).some((d) => NOM.test(d)) && (debutPhrase(i - 3) || /^(?:que|qu'|si|et|mais|,)$/.test(b(i - 3)));
        if (clitique || (article && !verbe && (nomPropre || groupe))) {
          const e = b(i + 1).slice(0, -2) + "é";
          const relatif = J.slice(Math.max(0, i - 5), i).some((x) => /^qu[e']$/.test(x.b));
          signaler(i + 1, avant === "les" ? [e + "s", e + "es", e] : avant === "l'" ? [e, e + "e"] : relatif ? [e, e + "s", e + "es"] : e, "ppas", "virgule_avoir_infinitif", "Participe passé : après « avoir », on écrit -é et non -er (il a réparé, comme « il a vendu »).");
          fautes[fautes.length - 1].portee = J[i].debut;
          fautes[fautes.length - 1].discret = clitique;
          continue;
        }
      }

      // « mamie a adorée les photos » : le complément vient après, pas d'accord.
      if (/^(?:a|ont|avait|avaient)$/.test(t) && /(?:ée|ées|és)$/.test(b(i + 1)) && participe(i + 1) && (ARTICLES.has(b(i + 2)) || /^qu[e']/.test(b(i + 2))) && !/^(?:lui|leur|nous|vous|les|l'|m'|t'|en|n')$/.test(avant)) {
        let relatif = false;
        for (let k = i - 1; k >= 0 && !FIN_PHRASE.test(b(k)); k--) if (/^(?:que|qu'|combien|quels?|quelles?|dont|où|lesquels|lesquelles)$/.test(b(k))) relatif = true;
        if (!relatif) signaler(i + 1, b(i + 1).replace(/é(?:e|es|s)$/, "é"), "ppas", "virgule_ppas_sans_cod", "Avec « avoir », le participe ne s'accorde pas quand le complément vient après (elle a adoré les photos).");
        continue;
      }

      // « tout le mondes », « le boutons », « la formations » : déterminant singulier, nom pluriel.
      if (/^(?:le|la|un|une|ce|cet|cette|mon|ma|ton|ta|son|sa|chaque|l')$/.test(t) && !(/^une?$/.test(t) && (/^(?:et|cents?|mille)$/.test(avant) || NOMBRE.test(avant))) && /^\p{Ll}{4,}$/u.test(J[i + 1]?.t ?? "") && /[sx]$/.test(b(i + 1)) && b(i + 2) !== "-" && texte[J[i + 1].fin] !== "-") {
        const n = nat(i + 1);
        const sujet = J.slice(Math.max(0, i - 4), i).some((x) => /^(?:nous|tu|t')$/.test(x.b));
        const nom = n.some((d) => /^nom.*pluriel/.test(d)) && n.every((d) => /^nom.*pluriel|^adjectif.*pluriel/.test(d) || (!sujet && /1ʳᵉ p\. pl\.|2ᵉ p\. sg\./.test(d) && !/1ʳᵉ p\. sg|3ᵉ p\. sg/.test(d)));
        const genre = nom && genreNombreNom(J[i + 1].t)?.g;
        const singulier = nom && formeAccordee(b(i + 1), (genre || (/^(?:la|une|cette|ma|ta|sa)$/.test(t) ? "f" : "m")) + "s", NOM);
        if (singulier && (DETERMINANTS[t].length < 2 || !genre || DETERMINANTS[t][0] === genre)) signaler(i + 1, singulier, "gn", "virgule_nom_singulier", `Accord : après « ${J[i].t} », le nom est au singulier.`);
      }

      // « 10 minute », « les photo », « beaucoup de chose » : le pluriel est sûr.
      const nombre = (/^\p{N}+$/u.test(avant) && +avant > 1 && !/^(?:1[0-9]|20)\d\d$/.test(avant) && b(i - 2) !== "," && b(i - 2) !== ".") || (NOMBRE.test(avant) && !/^cent$/.test(avant));
      const compte = /^(?:minute|heure|seconde|jour|semaine|année|an|euro|personne|kilomètre|kilo|mètre|page|photo|enfant|élève|message|colis|fois|point|place|jeu|livre|film|question|exercice|ami|amie|copain|copine|fille|garçon|client|collègue)$/.test(t) && !/[sx]$/.test(t);
      const abrege = /^(?:photo|vidéo|info|appli|promo|perso|pub|ordi|resto|clope|manif|exam|prof)$/.test(t);
      if ((nombre && compte && !/^(?:page|point|place)$/.test(t) && texte[J[i].fin] !== "-" && !/^(?:chapitre|numéro|n°|article|à|du|le)$/.test(b(i - 2))) || (abrege && DET_PLURIEL.test(avant) && texte[J[i].fin] !== "-") || (/^(?:de|d')$/.test(avant) && /^(?:beaucoup|trop|plein|tant|autant|assez|tellement|énormément|tas|centaine|dizaine|centaines|dizaines)$/.test(b(i - 2)) && (compte || abrege || /^(?:chose|chaise|problème|erreur|faute|voiture|maison|truc|commentaire|gen|mail|document|fichier|dossier|devoir|cours|note|avis|idée|idee|post|jouet|participation|bug|ami|client|abonné|vue|gâteau|légume|fruit|facture|commande|produit|service|magasin|entreprise|animal|animaux|difficulté|solution|raison|option|réponse|occasion|projet|bouchon|croissant|vacance)$/.test(t)) && !/[sx]$/.test(t))) signaler(i, /(?:eu|eau|âteau)$/.test(t) ? t + "x" : /al$/.test(t) ? t.slice(0, -2) + "aux" : t + "s", "gn", "virgule_nombre_pluriel", "Il y en a plusieurs : le nom prend la marque du pluriel.");
      if (t === "vacance" && /^(?:en|les|ces|mes|tes|ses|vos|nos|leurs|bonnes)$/.test(avant)) signaler(i, "vacances", "gn", "virgule_nombre_pluriel", "« vacances » (le repos) s'emploie au pluriel.");

      // Lettre oubliée ou en trop : « mai » (mais), « dan » (dans), « touts », « supers contents ».
      if (J[i].t === "mai" && SUITE_MAIS.test(b(i + 1)) && !/^(?:\p{N}+|en|de|du|le|au|mi|fin|début|ce|mois|et|ou|1er|depuis|premier|dernier|prochain)$/u.test(avant) && !MOIS.test(b(i - 2)) && i > 0 || J[i].t === "mai" && ((avant === "," && !/^(?:,|et|ou|\p{N}+|puis|soit)$/u.test(b(i + 1)) && !MOIS.test(b(i + 1)) && !MOIS.test(b(i - 2)) && !/^\p{N}+$/u.test(b(i - 2)) && J[i + 1] && !FIN_PHRASE.test(b(i + 1))) || (nat(i - 1).length && nat(i - 1).every((d) => ADJ.test(d)) && !/^(?:premier|dernier|prochain)$/.test(avant) && (ARTICLES.has(b(i + 1)) || nat(i + 1).some((d) => ADJ.test(d)))))) signaler(i, "mais", "conf", "virgule_mai_dan", "« mai » est le mois ; pour opposer deux idées, on écrit « mais ».");
      if (J[i].t === "dan" && avant !== "le" && (ARTICLES.has(b(i + 1)) || /^\p{N}+/u.test(b(i + 1)) || NOMBRE.test(b(i + 1)))) signaler(i, "dans", "conf", "virgule_mai_dan", "Il manque un « s » : on écrit « dans ».");
      if (t === "touts" && !DET_PLURIEL.test(avant)) signaler(i, /^(?:les|des|ces|mes|tes|ses|nos|vos|leurs)$/.test(b(i + 1)) ? "tous" : "tout", "gn", "virgule_touts", "« touts » ne s'emploie pas ici : on écrit « tout » ou « tous ».");
      if (t === "supers" && nat(i + 1).some((d) => ADJ.test(d)) && !DET_PLURIEL.test(avant)) signaler(i, "super", "gn", "virgule_touts", "Devant un adjectif, « super » est invariable (super contents).");

      // « tous le monde », « tous de suite », « pas mal du tous », « merci à tout pour ».
      if (/^(?:tous|toute|toutes|touts)$/.test(t) && b(i + 1) === "le" && /^mondes?$/.test(b(i + 2))) signaler(i, "tout", "gn", "virgule_tout", "On écrit « tout le monde ».");
      else if (t === "tous" && ((b(i + 1) === "de" && b(i + 2) === "suite") || (b(i + 1) === "à" && /^(?:l'|fait)$/.test(b(i + 2)) && (b(i + 2) === "fait" || (b(i + 3) === "heure" && !J.slice(Math.max(0, i - 6), i).some((x) => /^(?:ils|elles|nous|vous|sont|sommes|êtes|étaient|soyez|soient)$/.test(x.b))))) || (avant === "du" && b(i - 2) !== "de"))) signaler(i, "tout", "gn", "virgule_tout", "Dans cette expression, « tout » est invariable (tout de suite, tout à fait, pas du tout).");
      else if (t === "tout" && avant === "à" && /^(?:merci|bonjour|salut|bonsoir|bienvenue|bravo)$/.test(b(i - 2)) && (debutPhrase(i + 1) || !J[i + 1] || /^(?:pour|et|,|de|d'|ceux)$/.test(b(i + 1)))) signaler(i, "tous", "gn", "virgule_tout", "« merci à tous » : à tout le monde, au pluriel.");

      // « Léa ma prêté », « ça ma aidé » ; et l'inverse : « je dois rendre m'a lettre ».
      if (/^(?:ma|ta)$/.test(t)) {
        let k = i + 1;
        if (/^(?:vraiment|bien|trop|pas|jamais|déjà|toujours|beaucoup|tout)$/.test(b(k))) k++;
        if ((participeSeul(k) || /^(?:dit|fait|pris|mis|permis|appris)$/.test(b(k))) && !/e$|es$/.test(b(k)) && (k > i + 1 || !nat(k).some((d) => /féminin/.test(d)))) signaler(i, t[0] + "'a", "conf", "virgule_ma_participe", `« ${t[0]}'a » : le verbe « avoir » devant un participe (il ${t[0]}'a dit).`);
      }
      if (/^[mt]'$/.test(t) && b(i + 1) === "a" && nomSans(i + 2) && nat(i + 2).every((d) => /féminin/.test(d)) && !/^(?:il|elle|on|ça|cela|qui)$/.test(avant)) signaler(i, t[0] + "a", "conf", "virgule_ma_participe", `Devant un nom, on écrit « ${t[0]}a » (${t[0]}a sœur).`, i + 1);

      // « les personnages son bien écrits », « les photos sons magnifiques ».
      if (/^sons?$/.test(t) && !/^(?:du|de|le|un|au|ce)$/.test(avant) && sujetPluriel(i) && (t === "sons" ? !(nat(i - 1).some((d) => /^adjectif/.test(d)) && !nat(i - 1).some((d) => /^nom/.test(d))) : /^(?:bien|très|trop|super|toujours|déjà|plutôt|assez|si|pas|sur|en|à|hors|les|des|tous|toutes|vraiment)$/.test(b(i + 1)) || nat(i + 1).some((d) => /(?:adjectif|participe passé).*pluriel/.test(d)))) signaler(i, "sont", "conf", "virgule_son_sont", "« sont » : le verbe « être » (ils sont), à remplacer par « étaient ».");
      // « il a oublié sont téléphone ».
      if (t === "sont" && nomSans(i + 1) && nat(i + 1).every((d) => /singulier/.test(d)) && (/^(?:sur|dans|avec|de|à|pour|chez|sans)$/.test(avant) || (participe(i - 1) && AVOIR.has(b(i - 2))))) signaler(i, "son", "conf", "virgule_son_sont", "« son » : le déterminant (son téléphone = le sien).");

      // « on ce rejoint », « elles ce sont parlées » ; « j'adore se groupe », « le retard de se devoir ».
      if (t === "ce" && (/^(?:on|ils|elles)$/.test(avant) || (b(i + 1) === "sont" && participe(i + 2) && nat(i - 1).some((d) => /^nom.*pluriel/.test(d)))) && nat(i + 1).some(conjugue) && !/^(?:qui|que|dont|qu')$/.test(b(i + 1)) && !/-/.test(texte[J[i].debut - 1 - avant.length] ?? "")) signaler(i, "se", "conf", "virgule_ce_se", "« se » devant un verbe (on se voit = nous nous voyons).");
      if (t === "se" && nomSans(i + 1) && nat(i + 1).every((d) => /masculin|épicène/.test(d) && /singulier|invariable/.test(d))) signaler(i, "ce", "conf", "virgule_ce_se", "« ce » devant un nom (ce groupe = celui-ci).");

      // « répondre à mais questions » ; « tu es fatigué, mes reste encore ».
      if (t === "mais" && /^(?:à|de|avec|dans|sur|pour|depuis|chez)$/.test(avant) && (nat(i + 1).some((d) => /^nom.*pluriel/.test(d)) || /^\p{N}+$/u.test(b(i + 1)))) signaler(i, "mes", "conf", "virgule_mes_mais", "« mes » : le déterminant (mes questions = les miennes).");
      if (t === "mes" && SUITE_MAIS.test(b(i + 1)) && i > 0) signaler(i, "mais", "conf", "virgule_mes_mais", "« mais » : pour opposer deux idées (= cependant).");

      if (t === "mais" && teteStricte(i - 1) && b(i + 1) !== "gens" && /^\p{Ll}/u.test(J[i + 1]?.t ?? "") && nat(i + 1).length && nat(i + 1).every((d) => /^nom.*pluriel/.test(d)) && b(i + 2) !== ",") signaler(i, "mes", "conf", "virgule_mes_mais", "« mes » : le déterminant (mes parents = les miens).");
      if (t === "met" && /^(?:je|j'|tu|il|ils|on|c')$/.test(b(i + 1)) && !/^(?:il|elle|on|qui|se|ne)$/.test(avant)) signaler(i, "mais", "conf", "virgule_mes_mais", "« mais » : pour opposer deux idées (= cependant).");
      if (t === "met" && (teteStricte(i - 1) || /^(?:à|de|avec|dans|sur|pour|chez)$/.test(avant)) && nat(i + 1).length && nat(i + 1).every((d) => /^nom.*pluriel/.test(d))) signaler(i, "mes", "conf", "virgule_mes_mais", "« mes » : le déterminant (mes parents = les miens).");

      // « Tas vu ? », « tu mas envoyé ».
      if (/^[mt]as$/.test(t) && participe(i + 1) && (t === "tas" ? !/^(?:un|le|les|des|en|de|du|ce|ces|au|deux|gros|petits?)$/.test(avant) : avant === "tu")) signaler(i, t[0] + "'as", "conf", "virgule_tas", `« ${t[0]}'as » : le verbe « avoir » avec « tu » (tu as vu).`);

      // « à l'heur », « Suit à votre lettre », « tout de suit », « le musé », « ver 20h ».
      if (t === "heur" && avant === "l'" && !/^(?:de|d')$/.test(b(i + 1))) signaler(i, "heure", "ortho", "virgule_lettre_oubliee", "Il manque un « e » : on écrit « heure ».");
      if (t === "suit" && ((teteStricte(i - 1) && /^(?:à|au|aux)$/.test(b(i + 1))) || (avant === "de" && b(i - 2) === "tout") || (avant === "la" && /^(?:du|de|des|d'|[!.?,])$/.test(b(i + 1)) && !/^(?:près|loin)$/.test(b(i + 2)) && !/^(?:il|elle|on|qui)$/.test(b(i - 2))))) signaler(i, "suite", "ortho", "virgule_lettre_oubliee", "Il manque un « e » : on écrit « suite ».");
      if (t === "musé" && /^(?:le|un|au|du|ce)$/.test(avant)) signaler(i, "musée", "ortho", "virgule_lettre_oubliee", "Il manque un « e » : on écrit « musée ».");
      if (J[i].t === "ver" && (/^\p{N}+\s?h?/u.test(b(i + 1)) || /^(?:midi|minuit)$/.test(b(i + 1))) && !ARTICLES.has(avant)) signaler(i, "vers", "ortho", "virgule_lettre_oubliee", "Il manque un « s » : « vers » indique l'heure ou la direction.");

      // « Bonjours », « demains », « devants le jury ».
      if (/^(?:bonjours|bonsoirs|saluts|coucous|mercis|bravos)$/.test(t) && teteStricte(i - 1)) signaler(i, t.slice(0, -1), "ortho", "virgule_lettre_en_trop", `On écrit « ${t.slice(0, -1)} », sans « s ».`);
      if ((t === "demains" && !DET_PLURIEL.test(avant) && avant !== "de") || (/^(?:devants|avants|pendants)$/.test(t) && ARTICLES.has(b(i + 1)) && !DET_PLURIEL.test(avant) && !/^(?:du|des|de)$/.test(b(i + 1))) || (t === "riens" && /^(?:ai|as|a|avons|avez|ont|est|sait|sais|dit|voit|fait)$/.test(avant))) signaler(i, t.slice(0, -1), "ortho", "virgule_lettre_en_trop", `« ${t.slice(0, -1)} » est invariable.`);

      // « je suis déjà près, on y va » ; « une maison prêt de la mer ».
      if (t === "près" && /^(?:,|[.!?]|pour)?$/.test(b(i + 1)) && (/^(?:suis|es|est|sommes|êtes|sont|était|serait|sera|sois|soit)$/.test(avant) || (/^(?:déjà|enfin|pas|toujours|presque)$/.test(avant) && /^(?:suis|es|est|sommes|êtes|sont|était|serait|sera)$/.test(b(i - 2))))) signaler(i, "prêt", "conf", "virgule_pret_pres_2", "« prêt » : préparé (je suis prêt) ; « près » indique la distance.");
      if (t === "prêt" && /^(?:du|de|d'|des)$/.test(b(i + 1)) && nat(i - 1).length && !/^(?:de|d'|du)$/.test(avant) && !ARTICLES.has(avant) && (participe(i - 1) || nat(i - 1).some((d) => /^nom, féminin/.test(d)))) signaler(i, "près", "conf", "virgule_pret_pres_2", "« près de » : à côté de.");

      // « ça m'a faite plaisir », « ça sera fais ».
      if (t === "faite" && avant === "a" && /^(?:plaisir|mal|peur|rire|mourir|penser|du|bizarre)$/.test(b(i + 1))) signaler(i, "fait", "ppas", "virgule_locutions", "« ça m'a fait plaisir » : le participe reste invariable ici.");
      if (t === "fais" && /^(?:est|sera|était|serait|vite|été)$/.test(avant)) signaler(i, "fait", "ppas", "virgule_locutions", "Participe passé : « fait » (c'est fait).");

      // « les débats sont super intéressant ».
      if (/^(?:sont|étaient)$/.test(t) && /^(?:super|hyper|trop|vraiment|très)$/.test(b(i + 1)) && sujetPluriel(i) && nat(i + 2).length && nat(i + 2).every((d) => ADJ.test(d) && /singulier/.test(d))) {
        let g = avant === "elles" ? "f" : avant === "ils" ? "m" : null;
        for (let h = i - 1; !g && h > 0; h--) if (DET_PLURIEL.test(b(h - 1))) { g = genreNombreNom(J[h].t)?.g; break; }
        const forme = g && formeAccordee(b(i + 2), g + "p", ADJ);
        if (forme) signaler(i + 2, forme, "gn", "virgule_pronom_adjectif", `Accord avec le sujet (${LIBELLES[g + "p"]}).`);
      }

      // « que tous irait bien », « et tous est mouillé ».
      if (t === "tous" && !teteStricte(i - 1) && !PREPOSITIONS.has(avant) && /^(?:est|va|ira|irait|était|sera|serait|reste|fonctionne|marche)$/.test(b(i + 1))) signaler(i, "tout", "gn", "virgule_tout", "Le verbe est au singulier : « tout va bien ».");

      // « bravo a l'équipe », « quant a la formation ».
      if (J[i].t === "a" && /^(?:bravo|merci|quant|jusqu'|grâce|bah)$/.test(avant) && !nat(i + 1).some((d) => /participe passé/.test(d))) signaler(i, "à", "conf", "virgule_a_locution_2", "« à », avec un accent : la préposition (merci à toi).");

      // « quant tu veux », « qu'en j'aurai fini ».
      if (t === "quant" && !/^(?:à|au|aux|a|eux|lui|elles?|moi|toi)$/.test(b(i + 1))) signaler(i, "quand", "conf", "virgule_quant_quand", "« quand » : le moment ; « quant » s'emploie seulement avec « à ».");
      if (t === "qu'" && b(i + 1) === "en" && (/^(?:je|j'|tu|il|on|ils|est-ce|t'|même)$/.test(b(i + 2)) || (/^(?:elle|vous|nous|elles)$/.test(b(i + 2)) && nat(i + 3).some(conjugue))) && avant !== "ce") signaler(i, "quand", "conf", "virgule_quant_quand", "« quand » : le moment où (quand tu veux).", i + 1);

      if (t === "qu'" && b(i + 1) === "en" && /^(?:au|aux)$/.test(b(i + 2)) && teteStricte(i - 1)) signaler(i, "quant", "conf", "virgule_quant_quand", "« quant à » : en ce qui concerne.", i + 1);

      // « ont fait comme prévu » en tête de phrase ; « mes parents on pris rendez-vous ».
      if (t === "ont" && (teteStricte(i - 1) || /^(?:quand|si)$/.test(avant) || (avant === "qu'" && /^(?:va|peut|doit|veut|y|en|se)$/.test(b(i + 1)))) && !/^(?:-|été)$/.test(b(i + 1)) && texte[J[i].fin] !== "-" && (nat(i + 1).some((d) => conjugue(d) && /3ᵉ p\. sg/.test(d)) || /^(?:en|y|les|le|la|se|a|va|est)$/.test(b(i + 1)))) signaler(i, "on", "conf", "virgule_on_ont", "« on » : le pronom sujet (on fait = il fait).");
      if (t === "on" && participe(i + 1) && !nat(i + 1).some((d) => conjugue(d)) && sujetPluriel(i)) signaler(i, "ont", "conf", "virgule_on_ont", "« ont » : le verbe « avoir » (ils ont pris = ils avaient pris).");

      // « S'est une bonne idée ».
      if (t === "s'" && b(i + 1) === "est" && (teteStricte(i - 1) || (avant === "," && /^(?:un|une|l'|la|le|mon|ma|quoi|exactement|bien|trop|pas)$/.test(b(i + 2)))) && !participe(i + 2) && !/^(?:il|elle|on|t)$/.test(b(i + 2)) && texte[J[i + 1].fin] !== "-") signaler(i, "c'est", "conf", "virgule_sest_cest", "« c'est » = « cela est » ; « s'est » s'emploie avec un sujet (il s'est trompé).", i + 1);

      // « je suis trop fatiguer » ; « mes salutations distinguer ».
      if (/^(?:suis|es|est|sommes|êtes|sont|étais|était|étaient)$/.test(t) && !/^(?:c'|ce)$/.test(avant) && /^(?:trop|très|super|hyper|vraiment|si|tellement|bien)$/.test(b(i + 1)) && /er$/.test(b(i + 2)) && nat(i + 2).length && nat(i + 2).every((d) => /infinitif/.test(d))) {
        const e = b(i + 2).slice(0, -2) + "é";
        const pluriel = /^(?:sont|sommes|étaient)$/.test(t);
        signaler(i + 2, /^elles?$/.test(avant) ? e + (pluriel ? "es" : "e") : pluriel ? [e + "s", e + "es"] : avant === "il" ? e : [e, e + "e"], "ppas", "virgule_etre_infinitif", "Participe passé : après « être », on écrit -é et non -er (il est fatigué, comme « il est vendu »).");
      }
      if (/^distingu(?:er|é|és|ée|ez)$/.test(t) && avant === "salutations") signaler(i, "distinguées", "gn", "virgule_locutions", "Accord avec « salutations » (féminin pluriel).");

      // « ça faite longtemps », « la mise à jours ».
      if (t === "faite" && /^(?:ça|cela)$/.test(avant)) signaler(i, "fait", "conj", "virgule_locutions", "« ça fait » : le verbe « faire ».");
      if (t === "jours" && avant === "à" && /^(?:mise?s?|mets|met|mettre|mettez|mettons)$/.test(b(i - 2))) signaler(i, "jour", "gn", "virgule_locutions", "On écrit « à jour », au singulier.");
      if (/^(?:retards|trains|faces|pannes|colères|avances|attentes)$/.test(t) && avant === "en" && (!/^(?:trains|faces)$/.test(t) || (/^(?:de|d'|du)$/.test(b(i + 1)) && (t === "faces" || nat(i + 2).some((d) => /infinitif/.test(d)))))) signaler(i, t.slice(0, -1), "gn", "virgule_locutions", `On écrit « en ${t.slice(0, -1)} », au singulier.`);
    }
    return fautes;
  }

  // ── Le verbe et son sujet ───────────────────────────────────────────────────
  // « Le chat des voisins mangent », « c'est eux qui range », « les enfants lui voit », « mon
  // frère ranger sa chambre », « il le rangé », « vous rangeait » : on lit le sujet au début de
  // la proposition, on saute les petits pronoms, et le verbe doit être à la bonne personne.

  const TEMPS_PERSONNELS = ["ipre", "iimp", "ifut", "conda", "ipsi", "spre", "simp"];
  const LIB_PERSONNES = ["1ʳᵉ p. sg.", "2ᵉ p. sg.", "3ᵉ p. sg.", "1ʳᵉ p. pl.", "2ᵉ p. pl.", "3ᵉ p. pl."];
  const NOMS_PERSONNES = ["« je »", "« tu »", "le singulier", "« nous »", "« vous »", "le pluriel"];
  const PRONOMS_TONIQUES = { moi: 0, toi: 1, lui: 2, elle: 2, nous: 3, vous: 4, eux: 5, elles: 5 };
  const PRONOMS_DEVANT_VERBE = /^(?:ne|n'|me|m'|te|t'|se|s'|le|la|l'|les|lui|leur|y|nous|vous)$/;
  const FORMES_PERSONNE = new Map();

  /** Formes d'un verbe à la personne `p` : au même temps, ou présent et imparfait pour « ranger », « rangé ». */
  function formesPersonne(mot, p) {
    return memoriser(FORMES_PERSONNE, `${p}${mot}`, () => {
      const formes = new Set();
      for (const lemme of new Set(analyserMot(mot).filter((x) => /^(?:verbe|participe)/.test(x.description)).map((x) => x.lemme))) {
        const c = conjuguer(lemme);
        if (!c || c.verbe !== lemme) continue;
        const forme = (cle) => (c.table[cle] || "").replace(/^(?:que? |qu['’])?(?:je |j['’]|tu |il |ils |nous |vous )/, "").trim();
        const temps = TEMPS_PERSONNELS.filter((t) => [1, 2, 3, 4, 5, 6].some((k) => forme(t + k) === mot));
        // « vous rangeait » : à l'oreille, c'est « rangez ».
        if (!temps.length || (p === 4 && /(?:ais|ait|aient)$/.test(mot))) formes.add(forme("ipre" + (p + 1)));
        // « elle serai », « tu devrai » : à l'oreille, c'est « serait », « devrais ».
        if (/rai$/.test(mot) && temps.includes("ifut") && (p === 1 || p === 2)) formes.add(forme("conda" + (p + 1)));
        for (const t of temps.length ? temps : ["iimp"]) formes.add(forme(t + (p + 1)));
      }
      formes.delete("");
      formes.delete(mot);
      return [...formes];
    });
  }

  function accordsVerbe(texte) {
    const fautes = [];
    const justes = [];
    const J = jetonsDe(texte);
    const minuscule = (j) => /^\p{Ll}/u.test(j?.t ?? "");
    const nomSeul = (j) => minuscule(j) && natures(j.t).some((d) => NOM.test(d));
    /** Fin d'un groupe du nom commençant par un déterminant en `d`, avec son nombre ; `null` si douteux. */
    const groupe = (d) => {
      const det = DETERMINANTS[J[d]?.b];
      if (!det) return null;
      let h = d + 1;
      if (ANTEPOSES.test(J[h]?.b ?? "") && nomSeul(J[h + 1])) h++;
      if (/^(?:deux|trois|quatre|cinq|six|dix)$/.test(J[h]?.b ?? "") && det === "p" && nomSeul(J[h + 1])) h++;
      if (!nomSeul(J[h]) || COLLECTIFS.test(J[h].b) || /^(?:huit|quinz|cinquant|soixant)aines?$/.test(J[h].b)) return null;
      const gn = genreNombreNom(J[h].t);
      const pluriel = det === "p";
      if (!gn || (gn.n && gn.n !== (pluriel ? "p" : "s"))) return null;
      return { fin: h, p: pluriel ? 5 : 2 };
    };
    for (let i = 0; i < J.length; i++) {
      const b = J[i].b;
      const debutPhrase = i === 0 || /^[.!?;:…«(]$/.test(J[i - 1].b);
      const apresIntro = J[i - 1]?.b === "," && J.slice(0, i - 1).every((x) => x.b !== ",") && INTRODUCTEURS.test(J[0].b) && !DETERMINANTS[J[0].b];
      const debut = debutPhrase || apresIntro || /^(?:que|qu'|quand|lorsque|car|mais|si|puisque)$/.test(J[i - 1]?.b ?? "");
      let p = null;
      let k = i;
      let nominal = true;
      if (b === "qui" && i >= 2 && J[i - 1].b in PRONOMS_TONIQUES && /^(?:est|sont|était|étaient|sera|seront|pas|plus|bien)$/.test(J[i - 2].b)) {
        p = PRONOMS_TONIQUES[J[i - 1].b];
        nominal = false;
      } else if (!debut) continue;
      else if (/^(?:il|elle|on|ça|cela)$/.test(b)) [p, nominal] = [2, false];
      else if (/^(?:ils|elles)$/.test(b)) [p, nominal] = [5, false];
      else if (b === "nous" || b === "vous") [p, nominal] = [b === "nous" ? 3 : 4, false];
      else if (b === "tout" && J[i + 1]?.b === "le" && J[i + 2]?.b === "monde") [p, k] = [2, i + 2];
      else if (debutPhrase && J[i + 1]?.b === "et" && [J[i], J[i + 2]].every((x) => /^\p{Lu}\p{Ll}+$/u.test(x?.t ?? "") && natures(x.t).every((d) => /nom propre|prénom|patronyme/.test(d)))) [p, k] = [5, i + 2]; // « Paul et Marie »
      else {
        const g = groupe(i);
        if (!g) continue;
        [p, k] = [g.p, g.fin];
        if (J[k + 1]?.b === "qui") k++; // « les gens qui range »
        // Compléments : « des voisins », « de mon frère », « du lycée ».
        for (let tour = 0; tour < 2 && J[k].b !== "qui"; tour++) {
          let c = null;
          if (/^(?:des|du)$/.test(J[k + 1]?.b ?? "") && nomSeul(J[k + 2])) c = k + 2;
          else if (/^(?:de|d')$/.test(J[k + 1]?.b ?? "")) c = groupe(k + 2)?.fin ?? (nomSeul(J[k + 2]) ? k + 2 : null);
          if (c === null) break;
          k = c;
        }
      }
      k++;
      const premier = k;
      while (J[k] && PRONOMS_DEVANT_VERBE.test(J[k].b)) k++;
      const v = J[k];
      const pronoms = k > premier;
      // « Un jour nous tournions » : « nous » est le vrai sujet.
      if (pronoms && /^(?:nous|vous)$/.test(J[premier].b) && NOMS_TEMPS.test(J[premier - 1].b)) continue;
      if (!v || !minuscule(v) || v.b.length < 3 || /-/.test(v.t)) continue;
      const n = natures(v.t);
      const article = ARTICLES.has(J[k + 1]?.b) && !/^(?:du|des|au|aux)$/.test(J[k + 1].b) && !NOMS_TEMPS.test(J[k + 2]?.b ?? "") && !TEMPS.test(J[k + 2]?.b ?? "");
      // « ranger » est aussi un nom : un article derrière tranche (« ranger sa chambre »).
      if (!n.length || n.some((d) => !/^(?:verbe|participe)/.test(d) && !(article && NOM.test(d) && n.some((x) => /infinitif/.test(x))))) continue;
      if (n.some((d) => conjugue(d) && d.includes(LIB_PERSONNES[p]))) {
        justes.push(v);
        continue;
      }
      const suite = J[k + 1]?.b ?? "";
      const infinitif = n.every((d) => /infinitif/.test(d) || NOM.test(d));
      // « le fait surveiller » : « fait » est ici un verbe ; « autant que la personnalité de X ont » : deux sujets.
      if ((infinitif && /^(?:fait|laissé?)$/.test(J[premier - 1].b)) || /^(?:autant|ainsi|aussi|tant|tels?|telles?)$/.test(J[i - 2]?.b ?? "")) continue;
      const participe = n.every((d) => /^participe/.test(d));
      if (infinitif) {
        if (!/er$/.test(v.b)) continue;
        // « Vous aider est un plaisir », « nous rencontrer serait utile ».
        if ((p === 3 || p === 4) && J.slice(k + 1).some((x, q) => verbePossible(J, k + 1 + q))) continue;
      } else if (participe) {
        // « Le directeur respecté de tous » : sans pronom devant, ce peut être un adjectif.
        const seul = article && !J.slice(k + 1).some((x, q) => verbePossible(J, k + 1 + q));
        if (!/é$/.test(v.b) || !(pronoms || !nominal || seul) || /^(?:par|de|d')$/.test(suite)) continue;
      } else if (!n.every(conjugue)) continue;
      // Sujet placé après : « nous attendait une surprise ».
      else if ((p === 3 || p === 4) && /3ᵉ p/.test(n.join()) && !pronoms && /^(?:un|une|des|le|la|les)$/.test(suite)) continue;
      const formes = formesPersonne(v.t, p);
      if (!formes.length) continue;
      fautes.push({ debut: v.debut, fin: v.fin, type: "conj", regle: "virgule_verbe_sujet", message: `Accord du verbe avec son sujet : ici, il faut la forme pour ${NOMS_PERSONNES[p]} (« ${formes[0]} »).`, suggestions: formes, lien: "" });
    }
    return { fautes, justes };
  }

  /** Accords possibles d'après les lectures retenues par `garde` : « ms », « fp »… */
  function accordsDe(mot, garde) {
    const res = new Set();
    for (const d of natures(mot)) {
      if (!garde.test(d)) continue;
      const gs = /épicène/.test(d) ? ["m", "f"] : /féminin/.test(d) ? ["f"] : /masculin/.test(d) ? ["m"] : ["m", "f"];
      const ns = /invariable/.test(d) ? ["s", "p"] : /pluriel/.test(d) ? ["p"] : /singulier/.test(d) ? ["s"] : ["s", "p"];
      for (const g of gs) for (const n of ns) res.add(g + n);
    }
    return res;
  }

  /** Forme d'un nom ou d'un adjectif accordée en `gn`, cherchée dans le dictionnaire ; sinon null. */
  function formeAccordee(mot, gn, garde) {
    if (/^participe passé/.test(natures(mot)[0] ?? "") || accordsParticipe(mot).size) {
      const p = accorderParticipe(mot, gn);
      if (p) return p;
    }
    const lemmes = [...new Set(analyserMot(mot).filter((x) => garde.test(x.description)).map((x) => x.lemme))];
    // « kilomètre » a aussi « mètre » pour lemme : on part d'abord du mot lui-même.
    if (gn[1] === "p") for (const c of [mot + "s", mot + "x", mot.replace(/al$/, "aux"), mot.replace(/ail$/, "aux")]) if (c !== mot && accordsDe(c, garde).has(gn)) return c;
    for (const l of lemmes) {
      const feminins = [l, l + "e", l.replace(/f$/, "ve"), l.replace(/x$/, "se"), l.replace(/er$/, "ère"), l.replace(/et$/, "ète"), l.replace(/([nlts])$/, "$1$1e"), l.replace(/c$/, "que"), l.replace(/c$/, "che"), l.replace(/eur$/, "euse"), l.replace(/teur$/, "trice"), l.replace(/eau$/, "elle"), l.replace(/g$/, "gue")];
      const pluriels = (x) => [x + "s", x + "x", x.replace(/al$/, "aux"), x.replace(/ail$/, "aux"), x];
      const bases = gn[0] === "f" ? feminins : [l, ...feminins];
      const candidats = gn[1] === "p" ? bases.flatMap(pluriels) : bases;
      for (const c of candidats) {
        if (c !== mot && analyserMot(c).some((x) => x.lemme === l && garde.test(x.description)) && accordsDe(c, garde).has(gn)) return c;
      }
    }
    return null;
  }

  const NOM = /^nom,/;
  const ADJ = /adjectif/;
  const MOIS = /^(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)$/;
  const NOMBRE = /^(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent|cents|mille)$/;
  const DET_PLURIEL = /^(?:les|des|ces|mes|tes|ses|nos|vos|leurs|plusieurs|quelques|certains|certaines|différents|différentes|divers|diverses)$/;
  // Participes qui se rapportent au nom juste avant, jamais au sujet de la phrase.
  const COLLES = /^(?:situé|nommé|appelé|intitulé|dénommé|surnommé|composé|constitué|consacré|dédié|destiné|construit|bâti|fondé|créé|réalisé|publié|édité|écrit|utilisé|basé|doté|formé|dirigé|commandé|présidé|conçu|issu|dépourvu|peuplé|habité|organisé|financé|installé|obtenu|produit|fabriqué|développé|équipé|rédigé|traduit|inspiré|tiré|daté|relié|associé|lié|réservé|délimité|bordé|traversé)(?:e|s|es)?$/;
  // Mots employés sans accord après un nom, ou qui ouvrent un autre groupe.
  const SANS_ACCORD = /^(?:possible|compris|inclus|passé|excepté|ci-joint|demi|nu|même|tel|telle|tels|telles|tout|toute|tous|toutes|seul|seule|autre|autres|premier|première|dernier|dernière|second|seconde|quelque|chaque|standard|maximum|minimum|type|clé|phare|culte|orange|marron|crème|bio|vidéo|photo|radio|pilote|record|surprise|limite|mode|star|vedette|fantôme|miracle|modèle|suivant|prochain|grand|petit|bon|beau|meilleur|haut|bas|fort|plein|vu|dit|dû|étant|né|mort|fin|bis|franc|juste|rococo|littoral)(?:e?s?)$/;
  // « -ant » est d'ordinaire un participe présent, invariable : on ne garde que les vrais adjectifs.
  const ADJECTIFS_ANT = /^(?:important|intéressant|puissant|brillant|inquiétant|étonnant|amusant|charmant|élégant|constant|abondant|passionnant|impressionnant)$/;
  // Noms pris dans une locution : « d'abord située », « une fois arrivé », « par la suite développé ».
  const LOCUTIONS = /^(?:abord|effet|principe|totalité|partie|parties|général|fois|suite|nouveau|fin|bien|mal|peu|plus|moins|part|place|fait|cours|lieu|soi|bout|fond|point|pas|jour|jours|an|ans|année|années|mois|siècle|heure|heures|personne|rien|tous|toutes|tout|toute|côté|côtés|air|reste|plupart|majorité|sorte|type|genre|espèce|ensemble|nombre|groupe|série|quantité|tour|main|vie|temps|mètre|mètres|kilomètres|euros|pied|tête|cas|aise|hui|passé|sujet|origine|saison|réalité|encontre|contraire|instant|moment|matin|soir|nuit|époque|a|as|avions|avoir|être|son|ton|tant)$/;

  function accordsGroupe(texte) {
    const erreurs = [];
    const J = jetonsDe(texte);
    const signaler = (j, forme, regle, message, debut = j.debut) => erreurs.push({ debut, fin: j.fin, type: "gn", regle, message, suggestions: [/^\p{Lu}/u.test(j.t) ? forme[0].toUpperCase() + forme.slice(1) : forme], lien: "" });
    const minuscule = (j) => Boolean(j) && /^\p{Ll}/u.test(j.t);
    const avMot = (k) => J[k]?.t ?? "";
    const accorde = (a, b) => [...a].some((x) => b.has(x));

    for (let i = 1; i < J.length; i++) {
      const j = J[i];
      if (!minuscule(j) || j.b.length < 3) continue;
      // Écriture inclusive ou facultative : « héritier(s) », « créateur·rice·s », « colleur.euse ».
      if (/^(?:\(|[·•./]\p{L})/u.test(texte.slice(j.fin, j.fin + 2))) continue;
      const n = natures(j.t);
      if (!n.length) continue;
      const av = J[i - 1];
      const apres = J[i + 1];

      // 1. Nombre du nom : « les participant », « 30 000 personne », « une quinzaine de bâtiment ».
      const noms = n.filter((d) => NOM.test(d));
      const nomSingulier = noms.length > 0 && noms.every((d) => /singulier/.test(d)) && n.every((d) => NOM.test(d) || /^verbe/.test(d) || (/adjectif|participe/.test(d) && !/pluriel|invariable/.test(d)) || (j.b === "personne" && av.b !== "les"));
      if (nomSingulier && (minuscule(av) || !/^\p{L}/u.test(av.t) || i === 1 || FIN_PHRASE.test(J[i - 2].b)) && !MOIS.test(j.b) && !NOMBRE.test(j.b) && apres?.b !== "et" && !/^-/.test(apres?.t ?? "")) {
        const verbal = n.some(conjugue);
        const infinitif = n.some((d) => /infinitif/.test(d));
        const participe = n.some((d) => /participe/.test(d));
        // « les considérant comme… », « les ayant vus » : pronom devant un participe.
        const enTete = i < 2 || FIN_PHRASE.test(J[i - 2].b) || (PREPOSITIONS.has(J[i - 2].b) && !/^(?:en|sans|de|pour)$/.test(J[i - 2].b));
        if (infinitif || (participe && !(enTete && av.b === "les" && !DETERMINANTS[apres?.b] && apres?.b !== "comme"))) continue;
        // « des baby boomers », « les test matchs » : le premier nom reste au singulier.
        if (apres && /^\p{L}/u.test(apres.t) && !PREPOSITIONS.has(apres.b) && !SUBORDONNANTS.has(apres.b) && (!natures(apres.t).length || (nomPossible(apres.t) && !verbeSur(J, i + 1) && !DETERMINANTS[apres.b] && !AVOIR.has(apres.b) && !FORMES_ETRE.has(apres.b) && !natures(apres.t).some((d) => /adjectif/.test(d))))) continue;
        if (av.b === "divers" && nomPossible(avMot(i - 2))) continue;
        if (/^(?:début|fin|courant|mi|gauche|droite|sec|chose|quart)$/.test(j.b)) continue;
        const adjectival = n.some((d) => ADJ.test(d));
        const avantDet = J[i - 2]?.b ?? "";
        const chiffre = /^\d{1,3}$/.test(av.t) && Number(av.t) !== 1 && !(av.t === "0" || av.t === "00");
        const compte = (!verbal || AVOIR.has(J[i - 2]?.b)) && (chiffre || NOMBRE.test(av.b)) && /^(?:de|les|des|ces|ses|a|ont|avait|avec|environ|quelque|par|compte|comptait|comprend|contient|sont|\d{1,3}|plus)$/.test(avantDet) && !(avantDet === "de" && /^(?:article|page|numéro|ligne|chapitre)$/.test(J[i - 3]?.b ?? ""));
        const groupeNombre = /^(?:de|d')$/.test(av.b) && /^(?:dizaine|douzaine|quinzaine|vingtaine|trentaine|quarantaine|cinquantaine|soixantaine|centaine|dizaines|centaines|milliers|millions|multitude)$/.test(avantDet);
        // « il les porte » : « les » est un pronom devant un verbe.
        const det = DET_PLURIEL.test(av.b) && (!verbal || (av.b !== "les" && !/^(?:certaine?s|plusieurs)$/.test(av.b)) || PREPOSITIONS.has(avantDet));
        if ((det || compte || groupeNombre) && !(adjectival && nomPossible(apres?.t ?? ""))) {
          const g = [...accordsDe(j.t, NOM)][0]?.[0];
          const forme = g && formeAccordee(j.t, g + "p", NOM);
          if (forme) signaler(j, forme, "virgule_accord_nom", `Accord : après « ${av.t} », le nom est au pluriel (« ${forme} »).`);
          continue;
        }
      }

      // 2. « tout personne », « tout idée » → toute.
      if (av.b === "tout" && noms.length && (j.b === "personne" || n.every((d) => /^nom, féminin singulier/.test(d))) && !/^(?:pas|avant|après|malgré|surtout|comme|du|le|un|par-dessus)$/.test(J[i - 2]?.b ?? "") && !/^(?:flamme|soie|laine|terrain|fourrure|beauté|jeunesse|suite|fonction)$/.test(j.b)) {
        signaler(av, "toute", "virgule_accord_nom", `Accord : « ${j.t} » est féminin, on écrit « toute ${j.t} ».`);
        continue;
      }

      // 3. Adjectif ou participe collé au nom.
      // « commercial », « extérieur » sont aussi des noms ; « construit » est aussi un verbe : le nom
      // d'avant ne doit alors pas pouvoir être son sujet (« dans une maison construit en 1900 »).
      const fini = n.some(conjugue);
      const complement = PREPOSITIONS.has(J[i - 3]?.b) || (i > 3 && verbeSur(J, i - 3)) || (FORMES_ETRE.has(J[i - 3]?.b) && DETERMINANTS[J[i - 2]?.b]);
      if (!n.some((d) => ADJ.test(d)) || (fini && !(complement && DETERMINANTS[J[i - 2]?.b] && n.some((d) => /^participe/.test(d)))) || SANS_ACCORD.test(j.b) || !minuscule(av)) continue;
      // « des révoltes militaires appelée… » : on remonte au nom par-dessus un premier adjectif.
      const epithete = i > 2 && natures(av.t).length > 0 && natures(av.t).every((d) => ADJ.test(d) && !NOM.test(d)) && minuscule(J[i - 2]) && natures(J[i - 2].t).some((d) => NOM.test(d)) && accorde(accordsDe(av.t, ADJ), accordsDe(J[i - 2].t, /^nom/));
      const h = epithete ? i - 2 : i - 1;
      const nom = J[h];
      if (!nomPossible(nom.t)) continue;
      const suiteAccordee = Boolean(apres) && natures(apres.t).length > 0 && natures(apres.t).every((d) => ADJ.test(d)) && accorde(accordsDe(apres.t, ADJ), accordsDe(nom.t, /^nom/));
      if (apres && !suiteAccordee && (nomPossible(apres.t) && !PREPOSITIONS.has(apres.b) && !SUBORDONNANTS.has(apres.b) && !verbeSur(J, i + 1) && !AVOIR.has(apres.b) && !FORMES_ETRE.has(apres.b) || apres.b === "-")) continue;
      if (LOCUTIONS.test(nom.b) || PREPOSITIONS.has(j.b) || adverbeSeul(j.t) || AVOIR.has(nom.b) || FORMES_ETRE.has(nom.b)) continue;
      if (/ants?$/.test(j.b) && !ADJECTIFS_ANT.test(j.b)) continue;
      // Un nom sans article (« en ville », « par avion ») forme souvent une locution.
      if (/^(?:en|à|par|sans|avec|pour|sous|sur|d'|de)$/.test(J[h - 1]?.b ?? "")) continue;
      // « les langues anglaise et française » : un adjectif singulier par élément.
      const apres2 = natures(avMot(i + 2)).some((d) => ADJ.test(d)) ? accordsDe(avMot(i + 2), ADJ) : new Set();
      const partage = /^(?:et|ou|,|puis)$/.test(apres?.b ?? "") && [...accordsDe(j.t, ADJ)].some((x) => x[1] === "s") && [...apres2].some((x) => x[1] === "s");
      if (partage || /^[-/]$/.test(apres?.b ?? "") || /^(?:et|ou|,)$/.test(J[h - 1]?.b ?? "")) continue;
      if (/ants?$/.test(j.b) && DETERMINANTS[apres?.b]) continue;
      if (apres?.b === "à" && natures(J[i + 2]?.t ?? "").some((d) => ADJ.test(d))) continue;
      // « le premier musée » : le mot est ici un nom précédé de son adjectif.
      if (n.some((d) => /^participe/.test(d)) && n.some((d) => /^nom/.test(d)) && natures(nom.t).some((d) => ADJ.test(d))) continue;
      // « une robe brun foncé », « des grappes bleu céleste » : couleur composée, invariable.
      if (/^(?:blanc|bleu|brun|châtain|gris|jaune|mauve|noir|rose|rouge|roux|vert|violet|blond)$/.test(j.b) && (natures(avMot(i + 1)).some((d) => ADJ.test(d)) || /^(?:et|de|d'|à)$/.test(apres?.b ?? ""))) continue;
      if (/^(?:vite|soudain|queer|homo|inuit|tutsi|maori|maorie|kanak|rétro|lavallière|puis|(?:multi|anti)\p{L}+)$/u.test(j.b) || apres?.b === "puis") continue;
      // « le 33 tours original », « un dix cors royal »
      if ((/^\p{N}/u.test(avMot(h - 1)) || NOMBRE.test(J[h - 1]?.b ?? "")) && ARTICLES.has(J[h - 2]?.b) && !/^(?:les|des)$/.test(J[h - 2].b)) continue;
      const na = natures(nom.t);
      if (!na.every((d) => /^nom/.test(d)) && !(DETERMINANTS[J[h - 1]?.b] && !na.some((d) => /^nom, adjectif|^adjectif/.test(d)))) continue;
      if (DETERMINANTS[nom.b] || PREPOSITIONS.has(nom.b) || adverbeSeul(nom.t)) continue;
      const lui = accordsDe(j.t, ADJ);
      const nomAvant = accordsDe(nom.t, /^nom/);
      if (!lui.size || !nomAvant.size || accorde(lui, nomAvant)) continue;
      const participe = n.some((d) => /^participe/.test(d));
      const colle = COLLES.test(j.b);
      // Tous les noms du groupe, de droite à gauche.
      let libre = true;
      let coordonne = false;
      let k = h - 1;
      for (; k >= 0; k--) {
        const b = J[k].b;
        if (FIN_PHRASE.test(b)) {
          if (/^[)\]»”"]$/.test(b)) libre = false;
          break;
        }
        if (b === "," || b === "et" || b === "ou" || b === "ni") {
          coordonne = true;
          // Une énumération peut continuer ; après « , » on reste prudent.
          continue;
        }
        if (DETERMINANTS[b] || PREPOSITIONS.has(b) || /^\p{N}/u.test(b) || NOMBRE.test(b)) continue;
        const debut = k === 0 || FIN_PHRASE.test(J[k - 1].b);
        const nk = natures(debut ? b : J[k].t);
        if (verbeSur(J, k) || SUBORDONNANTS.has(b) || CLITIQUES.has(b) || (AVOIR.has(b) || FORMES_ETRE.has(b)) && !ARTICLES.has(J[k - 1]?.b)) break;
        // Un nom propre peut être de n'importe quel genre.
        if (!nk.length || nk.every((d) => /nom propre/.test(d)) || (/^\p{Lu}/u.test(J[k].t) && !debut)) {
          if ([...lui].some((x) => x[1] === "s") || accorde(lui, accordsDe(b, /^nom/))) libre = false;
          continue;
        }
        if (nk.some((d) => /^nom/.test(d)) && accorde(lui, accordsDe(J[k].t, /^nom/))) libre = false;
      }
      if (!libre) continue;
      // « une scène dans une taverne dépeint… » : sans verbe avant lui, c'est lui le verbe.
      if (fini && !J.slice(0, h).some((x, q) => (verbeSur(J, q) || FORMES_ETRE.has(x.b)) && !FIN_PHRASE.test(x.b) && !J.slice(q, i).some((y) => FIN_PHRASE.test(y.b)))) continue;
      // « les internationaux uruguayen Untel, allemand Untel »
      if (/^\p{Lu}/u.test(apres?.t ?? "") && [...lui].every((x) => x[1] === "s") && [...nomAvant].every((x) => x[1] === "p")) continue;
      if (coordonne && [...lui].some((x) => x[1] === "p")) continue;
      // Avant le groupe : un sujet auquel le mot pourrait se rapporter (« il quitte la ville blessé »).
      if (!colle) {
        let sujet = false;
        // Passage coupé (« la surface du bouclier […] ») : le vrai sujet peut être avant.
        if (J.slice(0, h).some((x) => /^[\])]$/.test(x.b))) sujet = true;
        for (let q = k; q >= 0 && !FIN_PHRASE.test(J[q].b); q--) {
          const b = J[q].b;
          if (/^(?:il|ils|je|j'|tu|on|nous|vous|elle|elles|qui|se|s'|lui|l'|le|la|les)$/.test(b) && !(DETERMINANTS[b] && nomPossible(J[q + 1]?.t ?? ""))) sujet = true;
          else if (q > 0 && /^\p{Lu}/u.test(J[q].t)) sujet = true;
          else if (!verbeSur(J, q) && natures(J[q].t).some((d) => /^nom/.test(d)) && accorde(lui, accordsDe(J[q].t, /^nom/))) sujet = true;
        }
        // « l'attente est devenue au fil des siècles omniprésente » : attribut du sujet.
        const attribut = J.slice(0, h).some((x) => FORMES_ETRE.has(x.b) || /^(?:été|deven|devien|rest|sembl|parai|paraî|appar|rend|demeur|trouv|juge|laiss|tien|tenai)/.test(x.b));
        if (sujet && (participe || attribut)) continue;
      }
      // La forme voulue : genre et nombre du nom juste avant ; le déterminant aide si le nom hésite.
      const det = DETERMINANTS[J[h - 1]?.b] ?? "";
      let voulus = [...nomAvant];
      if (det.length === 2) voulus = voulus.filter((x) => x === det);
      else if (det) voulus = voulus.filter((x) => x[1] === det);
      if (det && !voulus.length) continue;
      const memeGenre = voulus.filter((x) => [...lui].some((y) => y[0] === x[0]));
      if (memeGenre.length) voulus = memeGenre;
      if (new Set(voulus).size !== 1) continue;
      const forme = formeAccordee(j.t, voulus[0], ADJ);
      // « un téléphone multifonctions », « du verre cathédrale » : nom employé en apposition.
      if (forme && forme.length < j.t.length && n.some((d) => /^nom/.test(d))) continue;
      if (forme) signaler(j, forme, "virgule_accord_adjectif", `Accord : « ${j.t} » se rapporte à « ${nom.t} » (${LIBELLES[voulus[0]]}).`);
    }

    // 4. « Il a redéfinie cette notion » : le complément est après « avoir », pas d'accord.
    for (let i = 1; i < J.length; i++) {
      if (!AVOIR_TOUS.test(J[i].b)) continue;
      // « nous avons », « vous avez » : ici, le pronom est le sujet.
      const sujet = (J[i].b === "avons" && J[i - 1].b === "nous") || (J[i].b === "avez" && J[i - 1].b === "vous");
      if (!sujet && /^(?:l'|le|la|les|m'|t'|s'|me|te|se|nous|vous|en|n'en|y)$/.test(J[i - 1].b)) continue;
      let p = i + 1;
      while (J[p] && p - i <= 3 && (ADVERBES.has(J[p].b) || adverbeSeul(J[p].t))) p++;
      const pp = J[p];
      const accords = pp && minuscule(pp) ? accordsParticipe(pp.t) : new Set();
      if (!accords.size || accords.has("ms") || !natures(pp.t).every((d) => /^participe passé/.test(d) || conjugue(d))) continue;
      if (!/^(?:le|la|les|l'|un|une|ce|cet|cette|ces|son|sa|ses|leur|leurs|mon|ma|mes|plusieurs|quelques)$/.test(J[p + 1]?.b ?? "")) continue;
      let relatif = false;
      for (let k = i - (sujet ? 2 : 1); k >= 0 && !/^[.;:!?]$/.test(J[k].b); k--) if (/^(?:que|qu'|quel|quelle|quels|quelles|combien|l'|la|les|nous|vous|m'|t')$/.test(J[k].b) && !(DETERMINANTS[J[k].b] && nomPossible(J[k + 1]?.t ?? ""))) relatif = true;
      if (relatif) continue;
      const forme = accorderParticipe(pp.t, "ms");
      if (forme) signaler(pp, forme, "virgule_ppas_sans_accord", "Accord : le complément est placé après « avoir », le participe reste donc au masculin singulier (elle a mangé une pomme).");
    }
    return erreurs;
  }

  // ── Attribut et participe après « être », phrases complexes ─────────────────
  // Complète accordsSujet : relatives (« une série qui était devenu »), « la plupart des
  // mutations sont retrouvés », virgules et « et » avant le sujet. En échange, on se tait dès
  // qu'un autre nom de la phrase pourrait expliquer l'accord écrit.

  const ETRE_3S = /^(?:est|était|fut|sera|serait|soit)$/;
  const ETRE_3P = /^(?:sont|étaient|furent|seront|seraient|soient)$/;
  const AVOIR_3S = /^(?:a|avait|eut|aura|aurait|ait)$/;
  const AVOIR_3P = /^(?:ont|avaient|eurent|auront|auraient|aient)$/;
  const MODAL_3S = /^(?:peut|pouvait|pourra|pourrait|doit|devait|devra|devrait|va|allait|semble|semblait|paraît|paraissait)$/;
  const MODAL_3P = /^(?:peuvent|pouvaient|pourront|pourraient|doivent|devaient|devront|devraient|vont|allaient|semblent|semblaient|paraissent|paraissaient)$/;
  // Verbes pronominaux dont le participe s'accorde toujours avec le sujet.
  const PRONOMINAUX = /^(?:déroul|développ|effondr|inspir|réfugi|engag|install|étend|termin|arrêt|évad|enfu|transform|spécialis|établ|éte|écroul|achev|dégrad|amélior|élarg|répand|impos|détach|séparé|propag|multipli|éloign|rapproch)/;
  const NOMS_TEMPS = /^(?:jours?|ans?|années?|mois|semaines?|siècles?|heures?|minutes?|secondes?|époque|matin|soir|nuit|temps|fois|début|fin|milieu|partir|suite|part|effet|plus)$/;

  const INTENSIFS = /^(?:plus|très|peu|moins|assez|trop|si|aussi|extrêmement|particulièrement)$/;

  function accordsAttribut(texte) {
    const erreurs = [];
    const J = jetonsDe(texte);
    const mot = (k) => J[k]?.b ?? "";
    // Adjectif après un nom (« des mutations consonantiques ») : pas un nom de plus.
    const epithete = (k) => k > 0 && natures(J[k].t).some((d) => ADJ.test(d)) && !DETERMINANTS[mot(k - 1)] && natures(J[k - 1].t).some((d) => /^nom/.test(d));
    /** Sujet inversé après « où », « dont », « ci-dessous » + être + participe ; sinon null. */
    function sujetApres(i) {
      let v = i - 1;
      while (v > 0 && (ADVERBES.has(mot(v)) || /^(?:ici|là|notamment)$/.test(mot(v)) || adverbeSeul(J[v].t))) v--;
      let nombre = ETRE_3S.test(mot(v)) ? "s" : ETRE_3P.test(mot(v)) ? "p" : null;
      if (mot(v) === "été") nombre = AVOIR_3S.test(mot(--v)) ? "s" : AVOIR_3P.test(mot(v)) ? "p" : null;
      if (!nombre || !/^(?:où|dont|ci-dessous|ci-dessus|ci-contre|ci-après|laquelle|lequel|lesquels|lesquelles|auquel|auxquels|duquel)$/.test(mot(v - 1))) return null;
      // « la maison dans laquelle est né le peintre » convient ; « laquelle est devenue la… » non.
      if (/quel/.test(mot(v - 1)) && !/^(?:auquel|auxquels|duquel)$/.test(mot(v - 1)) && !PREPOSITIONS.has(mot(v - 2))) return null;
      if (/^(?:deven|resté|nommé|appelé|élu|considéré|fait)/.test(mot(i))) return null;
      let h = i + 2;
      while (J[h + 1] && ANTEPOSES.test(mot(h)) && nomPossible(J[h + 1].t)) h++;
      if (!J[h] || COLLECTIFS.test(mot(h)) || NOMS_TEMPS.test(mot(h))) return null;
      const det = DETERMINANTS[mot(i + 1)];
      const choix = [...accordsDe(mot(h), /^nom/)].filter((x) => x[1] === nombre && (det.length === 2 ? x === det : det !== "p" || x[1] === "p"));
      return new Set(choix).size === 1 ? { gn: choix[0], nom: J[h].t } : null;
    }
    for (let i = 2; i < J.length; i++) {
      const j = J[i];
      if (!/^\p{Ll}/u.test(j.t) || j.b.length < 3 || j.b === "été") continue;
      const n = natures(j.t);
      if (!n.some((d) => ADJ.test(d))) continue;
      const participe = accordsParticipe(j.t).size > 0;
      if (SANS_ACCORD.test(j.b) || (!participe && (!n.every((d) => ADJ.test(d) || /^nom|participe présent/.test(d)) || (n.some((d) => /^nom|^verbe/.test(d)) && !INTENSIFS.test(mot(i - 1))))) || PREPOSITIONS.has(j.b)) continue;
      // Le mot est aussi un nom (« exposés », « donnée ») : il faut un complément derrière.
      if (n.some((d) => /^nom/.test(d)) && !/^(?:par|dans|sur|en|à|au|aux|avec|lors|depuis)$/.test(mot(i + 1)) && !(participe ? n.every((d) => !/^nom/.test(d) || /masculin singulier/.test(d)) : INTENSIFS.test(mot(i - 1)))) continue;
      // « … où sont regroupés des entreprises », « Ci-dessous est reproduit la liste » : sujet inversé.
      const inverse = participe && DETERMINANTS[mot(i + 1)] ? sujetApres(i) : null;
      if (inverse) {
        const lu = accordsParticipe(j.t);
        const forme = lu.has(inverse.gn) ? null : accorderParticipe(j.t, inverse.gn);
        if (forme && forme !== j.t) erreurs.push({ debut: j.debut, fin: j.fin, type: "ppas", regle: "virgule_accord_attribut", message: `Accord avec « ${inverse.nom} » (${LIBELLES[inverse.gn]}) : le sujet est placé après le verbe être.`, suggestions: [forme], lien: "" });
        continue;
      }
      // Sujet après le verbe (« est imprimée une blague »), locution, couleur composée.
      if (DETERMINANTS[mot(i + 1)] && !/^\d/.test(mot(i + 2))) continue;
      if (/^(?:que|qu'|le|la|les|l'|-)$/.test(mot(i + 1)) || adverbeSeul(j.t)) continue;
      let v = i - 1;
      while (v > 0 && i - v <= 4 && (ADVERBES.has(mot(v)) || /^(?:plus|moins|assez|tout|toute|toutes|tous|régulièrement|notamment|donc|surtout)$/.test(mot(v)) || adverbeSeul(J[v].t))) v--;
      let nombre = null;
      if (ETRE_3S.test(mot(v))) nombre = "s";
      else if (ETRE_3P.test(mot(v))) nombre = "p";
      else if (mot(v) === "été") {
        do v--;
        while (v > 0 && ADVERBES.has(mot(v)));
        nombre = AVOIR_3S.test(mot(v)) ? "s" : AVOIR_3P.test(mot(v)) ? "p" : null;
      } else if (mot(v) === "être") {
        do v--;
        while (v > 0 && (ADVERBES.has(mot(v)) || adverbeSeul(J[v].t)));
        nombre = MODAL_3S.test(mot(v)) ? "s" : MODAL_3P.test(mot(v)) ? "p" : null;
      } else if (/^(?:devient|devenait|deviendra)$/.test(mot(v))) nombre = "s";
      else if (/^(?:deviennent|devenaient|deviendront|semblent|semblaient|paraissent|paraissaient)$/.test(mot(v))) nombre = "p";
      if (!nombre) continue;
      let s = v - 1;
      while (s >= 0 && (/^(?:ne|n'|lui|leur|y)$/.test(mot(s)) || ADVERBES.has(mot(s)) || (/^(?:s'|se)$/.test(mot(s)) && PRONOMINAUX.test(j.b)))) s--;
      if (mot(s) === "en") s--;
      if (s < 1 || /^(?:s'|se|m'|t'|me|te)$/.test(mot(s)) || (j.b === "entendu" && mot(i - 1) === "bien") || /^(?:point|cher|sûr)$/.test(j.b)) continue;
      // « Le gouvernement est partie au traité » : locution « être partie à ».
      if (j.b === "partie" && /^(?:à|au|aux|prenante|intégrante)$/.test(mot(i + 1))) continue;
      const lui = participe ? accordsParticipe(j.t) : accordsDe(j.t, ADJ);
      if (!lui.size) continue;

      // Le sujet : l'antécédent de « qui », ou le groupe juste avant le verbe.
      const relative = mot(s) === "qui";
      if (relative) {
        s--;
        if (mot(s) === ",") s--;
      }
      if (s < 0) continue;
      let debut = s;
      let net = true;
      for (; debut >= 0; debut--) {
        const b = mot(debut);
        if (FIN_PHRASE.test(b) || /^[-,«»"“”()[\]*#•–—]$/.test(b) || b === "et" || b === "ou" || b === "ni" || FRONTIERES.has(b)) break;
        if (/^(?:qui|il|ils|elle|elles|on|je|tu|nous|vous|ce|c'|cela|ça|ceci|comme|lequel|laquelle|chacun|chacune|aucun|rien|tout|celui|celle|ceux|celles)$/.test(b) && !(DETERMINANTS[b] && nomPossible(J[debut + 1]?.t ?? ""))) {
          net = relative;
          break;
        }
        if (DETERMINANTS[b] || PREPOSITIONS.has(b) || /^\p{N}/u.test(b)) continue;
        if (verbeSur(J, debut) || AVOIR.has(b) || FORMES_ETRE.has(b)) {
          net = relative;
          break;
        }
      }
      if (!net) continue;
      debut++;
      if (debut > s) continue;
      let tete = null;
      let gn = null;
      if (relative) {
        // Tous les noms qui précèdent « qui » et ont le bon nombre doivent être du même genre.
        const genres = new Set();
        for (let k = s; k >= debut; k--) {
          if (!natures(J[k].t).some((d) => /^nom/.test(d)) || DETERMINANTS[mot(k)] || PREPOSITIONS.has(mot(k)) || /^\p{Lu}/u.test(J[k].t) || epithete(k)) continue;
          for (const x of accordsDe(J[k].t, /^nom/)) if (x[1] === nombre) {
            genres.add(x[0]);
            tete ??= J[k].t;
          }
        }
        if (genres.size === 1) gn = [...genres][0] + nombre;
      } else {
        let d = debut;
        const partitif = /^(?:certaine?s|plusieurs|beaucoup|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)$/.test(mot(d)) && /^(?:de|des|d')$/.test(mot(d + 1)) ? d + 1 : mot(d) === "la" && /^(?:plupart|majorité)$/.test(mot(d + 1)) && mot(d + 2) === "des" ? d + 2 : -1;
        if (partitif > 0) {
          if (nombre !== "p") continue;
          d = mot(partitif) !== "des" && DETERMINANTS[mot(partitif + 1)] ? partitif + 1 : partitif;
        } else {
          // Complément d'introduction (« En 1954 la troupe… ») : trop incertain.
          if (!DETERMINANTS[mot(d)] || mot(d) === "chaque") continue;
        }
        // « Le cas échéant la régularité… », « Le 2 juillet la statue… » : deux groupes à la suite.
        let deux = false;
        for (let k = d + 2; k <= s; k++) if (/^(?:le|la|les|l'|un|une|ce|cet|cette|ces|son|sa|ses|leur|leurs)$/.test(mot(k)) && !PREPOSITIONS.has(mot(k - 1)) && !DETERMINANTS[mot(k - 1)] && !/^(?:tous|toutes|tout|toute)$/.test(mot(k - 1))) deux = true;
        if (deux) continue;
        let h = d + 1;
        while (h < s && (ANTEPOSES.test(mot(h)) || /^\p{N}/u.test(mot(h)) || (natures(J[h].t).some((x) => ADJ.test(x)) && !natures(J[h].t).some((x) => /^nom/.test(x)))) && nomPossible(J[h + 1].t)) h++;
        if (h > s) continue;
        tete = J[h].t;
        if (NOMS_TEMPS.test(mot(h)) || MOIS.test(mot(h)) || (/^(?:des|du)$/.test(mot(d)) && /^(?:et|ou|ni|,)$/.test(mot(d - 1)))) continue;
        const det = partitif > 0 ? "p" : DETERMINANTS[mot(d)];
        if (!partitif || partitif < 0) if (COLLECTIFS.test(mot(h))) continue;
        const lu = accordsDe(mot(h), /^nom/);
        // « L'Allegro » : nom propre dont le genre n'est pas sûr ; « La Loi » l'est.
        if (/^\p{Lu}/u.test(J[h].t) && det.length !== 2) continue;
        let choix = [...lu].filter((x) => x[1] === nombre && (det.length !== 2 || x === det) && (det !== "p" || x[1] === "p"));
        // Mot absent du dictionnaire (« la varroase ») : l'article donne le genre.
        if (!natures(J[h].t).length && /^\p{Ll}{4,}$/u.test(J[h].t) && det.length === 2 && det[1] === nombre) choix = [det];
        if (new Set(choix).size === 1) gn = choix[0];
      }
      if (!gn || lui.has(gn)) continue;
      // Le nombre est bon mais pas le genre : un autre nom plus haut peut être le vrai sujet.
      let douteux = false;
      // « le paquet et les lancettes seront conservés » : sujets coordonnés, de genres différents.
      const coordonnes = nombre === "p" && /^(?:et|ou|ni|,|que|qu')$/.test(mot(debut - 1));
      for (let k = relative ? s : debut - 1; k >= 0 && !/^[.;:!?*#•]$/.test(mot(k)); k--) {
        if (/^(?:il|ils|elle|elles|on|je|tu|nous|vous|j')$/.test(mot(k)) && k >= debut) douteux = true;
        if (DETERMINANTS[mot(k)] || PREPOSITIONS.has(mot(k)) || NOMS_TEMPS.test(mot(k)) || AVOIR.has(mot(k)) || FORMES_ETRE.has(mot(k)) || J[k].t === tete || epithete(k)) continue;
        const capitale = /^\p{Lu}/u.test(J[k].t) && k > 0 && !FIN_PHRASE.test(mot(k - 1));
        const nk = accordsDe(mot(k), /^nom/);
        if (capitale && !PREPOSITIONS.has(mot(k - 1)) && !/^(?:du|des|au|aux)$/.test(mot(k - 1)) && !/^\p{Lu}/u.test(J[k - 1].t) && !nk.size) douteux = true;
        if ([...nk].some((x) => lui.has(x) || (coordonnes && k < debut && lui.has(x[0] + "p")))) douteux = true;
        // Mot absent du dictionnaire, ou « une des mères qui a été scolarisée ».
        if (/^\p{Ll}/u.test(J[k].t) && !natures(J[k].t).length && !/['’]$/.test(J[k].t)) douteux = true;
        if (relative && /^des$/.test(mot(k - 1)) && /^une?$/.test(mot(k - 2))) douteux = true;
      }
      if (douteux) continue;
      const forme = participe ? accorderParticipe(j.t, gn) : formeAccordee(j.t, gn, ADJ);
      if (!forme || forme === j.t) continue;
      erreurs.push({ debut: j.debut, fin: j.fin, type: "ppas", regle: "virgule_accord_attribut", message: `Accord avec « ${tete} » (${LIBELLES[gn]}) : après le verbe être, le mot s'accorde avec le sujet.`, suggestions: [forme], lien: "" });
    }
    return erreurs;
  }

  const NOM_CONNU = /nom propre|prénom|patronyme|pays|cité|gentilé/;
  // Petits mots des titres et des noms étrangers : « House of Blues », « Angela von Moos ».
  const MOT_ETRANGER = "(?:the|of|and|for|in|to|my|you|a|on|with|is|at|der|die|das|und|von|van|del|di|da|el|san|al)";
  const ETRANGER_AVANT = new RegExp(`(?:^|[^\\p{L}])${MOT_ETRANGER}\\s+$`, "iu");
  const ETRANGER_APRES = new RegExp(`^\\s+(?:${MOT_ETRANGER}|e)(?!\\p{L})`, "iu");
  const plat = (x) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae");

  const simple = (x) => x.replace(/(.)\1/g, "$1");

  /** Une lettre en plus, en moins, changée, ou deux lettres voisines inversées. */
  function aUneLettre(a, b) {
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    let j = 0;
    while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++;
    const x = a.slice(i, a.length - j);
    const y = b.slice(i, b.length - j);
    return Math.max(x.length, y.length) === 1 || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
  }

  /**
   * En pleine phrase, un mot inconnu à majuscule est presque toujours un nom que le dictionnaire
   * n'a pas (« Stoyanov », « Cambridge University Press ») : on ne le signale que s'il ressemble
   * de très près à un nom connu (« Mitterand », « Etats-Unis ») ou, hors d'un titre, à un mot
   * courant (« la Comission »). Réglé sur 2 968 noms justes et 1 368 vraies corrections de
   * Wikipédia (docs/DEVELOPPEMENT.md).
   */
  function nomInconnu(mot, avant, apres, suggestions) {
    if (!/^\p{Lu}/u.test(mot) || !/\p{Ll}/u.test(mot) || !/[\p{L}\p{N},;'’%)»-]\s*$/u.test(avant)) return false;
    const titre =
      (/\p{Lu}\p{L}*[ '’-]$/u.test(avant) && !/(?:^|[.!?]\s+)\p{L}+ $/u.test(avant)) || /^[ '’-]\p{Lu}/u.test(apres) || ETRANGER_AVANT.test(avant) || ETRANGER_APRES.test(apres);
    const nu = plat(mot);
    return !suggestions.some((s) => {
      const memes = plat(s) === nu;
      if (memes && s.slice(1) === mot.slice(1)) return true; // « Etienne », « Ecritures »
      if (!memes && !(mot.length >= 7 && (aUneLettre(nu, plat(s)) || simple(nu) === simple(plat(s))))) return false; // « Méditérannée »
      if (/^\p{Lu}/u.test(s) && natures(s).some((d) => NOM_CONNU.test(d))) return memes || mot.length >= 8 || !titre;
      return !titre && mot.length >= (memes ? 4 : 8);
    });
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

  const ACCENTS = { e: "éèê", a: "àâ", i: "îï", o: "ô", u: "ùû", c: "ç" };

  /**
   * Fautes d'orthographe (et non de frappe) : accents oubliés ou mal choisis (« greve »),
   * « oe » pour « œ », apostrophe oubliée (« lecole »), finale qui sonne pareil (« vous
   * aver », « je vait »), consonne doublée à tort avec une autre faute (« bizzard »).
   */
  function variantes(mot) {
    const majuscule = /^\p{Lu}\p{Ll}/u.test(mot);
    const m = majuscule ? mot[0].toLowerCase() + mot.slice(1) : mot;
    if (!/^\p{Ll}{3,}$/u.test(m)) return [];
    const vus = new Set();
    const essayer = (c) => {
      if (c !== m && !vus.has(c) && correcteur.isValid(c)) vus.add(c);
    };
    if (/oe/.test(m)) essayer(m.replace(/oe/g, "œ"));
    // Accents : une ou deux lettres changées, à partir du mot sans aucun accent.
    const nu = m.normalize("NFD").replace(/\p{M}/gu, "");
    const nus = /oe/.test(nu) ? [nu, nu.replace(/oe/g, "œ")] : [nu];
    for (const base of nus) {
      essayer(base);
      const lettres = [...base];
      const places = lettres.flatMap((l, i) => [...(ACCENTS[l] ?? "")].map((x) => [i, x]));
      const mettre = (liste) => liste.reduce((t, [i, x]) => t.with(i, x), lettres).join("");
      for (const p of places) essayer(mettre([p]));
      if (places.length <= 16) for (const p of places) for (const q of places) if (p[0] < q[0]) essayer(mettre([p, q]));
    }
    // Apostrophe oubliée.
    const el = /^(jusqu|lorsqu|puisqu|quelqu|qu|[ldjmtsnc])([aeiouyhéèêàâîôœ].+)$/u.exec(m);
    if (el) {
      // « lecole » : l'accent manque souvent aussi.
      const restes = correcteur.isValid(el[2]) ? [el[2]] : variantes(el[2]).filter((r) => !r.includes("'") && r.normalize("NFD").replace(/\p{M}/gu, "") === el[2].normalize("NFD").replace(/\p{M}/gu, ""));
      // Le dictionnaire ne connaît que le mot sans son apostrophe : on vérifie ce qui la suit.
      const convient = (d) => {
        if (el[1] === "l" || el[1] === "d") return NOM.test(d) || ADJ.test(d) || (el[1] === "d" && /infinitif/.test(d));
        if (el[1] === "j") return conjugue(d) && /1ʳᵉ p\. sg\./.test(d);
        if (/^[tmsn]$/.test(el[1])) return conjugue(d);
        return false; // « c' », « qu' », « jusqu' » : déjà proposés par le moteur
      };
      for (const r of restes) if (natures(r).some(convient)) vus.add(`${el[1]}'${r}`);
    }
    // Finales qui se prononcent pareil.
    if (/er$/.test(m)) for (const f of ["ez", "é", "és", "ée"]) essayer(m.slice(0, -2) + f);
    if (/[stdxz]$/.test(m)) for (const f of "stdxz") essayer(m.slice(0, -1) + f);
    const simple = m.replace(/([bcdfglmnprstz])\1/u, "$1");
    if (simple !== m) for (const f of ["", "e", "s", "t"]) essayer(simple.replace(/[dstxe]$/u, "") + f);
    return [...vus].filter((c) => !/è$/.test(c)).slice(0, 12).map((c) => (majuscule ? c[0].toUpperCase() + c.slice(1) : c));
  }

  const PERSONNES_SUJET = { je: "1ʳᵉ p. sg.", "j'": "1ʳᵉ p. sg.", tu: "2ᵉ p. sg.", il: "3ᵉ p. sg.", elle: "3ᵉ p. sg.", on: "3ᵉ p. sg.", ça: "3ᵉ p. sg.", ils: "3ᵉ p. pl.", elles: "3ᵉ p. pl." };
  const PRONOMS_COMPLEMENTS = /^(?:ne|n'|me|m'|te|t'|se|s'|le|la|l'|les|lui|leur|y|en|nous|vous)$/;

  /** Suggestions que le mot d'avant réclame : la personne après « je », le nombre après « les ». */
  function favorables(avant, suggestions) {
    const J = jetonsDe(avant.slice(-80));
    let k = J.length - 1;
    if (k < 0 || !/[\s'’]$/.test(avant)) return undefined;
    const b = J[k].b;
    let garder = null;
    let c = k;
    while (c > 0 && PRONOMS_COMPLEMENTS.test(J[c].b)) c--;
    const sujet = PERSONNES_SUJET[J[c].b] ?? (c === k || b === "nous" || b === "vous" ? { nous: "1ʳᵉ p. pl.", vous: "2ᵉ p. pl." }[b] : undefined);
    if (sujet) garder = (d) => conjugue(d) && d.includes(sujet);
    else if (/^(?:ai|as|a|avons|avez|ont|avait|avais|avaient|suis|es|est|sommes|êtes|sont|était|étaient|été)$/.test(b)) garder = (d) => /participe passé|adjectif/.test(d);
    else if (DETERMINANTS[b] || DET_PLURIEL.test(b)) {
      const gn = DETERMINANTS[b] ?? "p";
      garder = (d) => (NOM.test(d) || ADJ.test(d)) && (/invariable/.test(d) || (/s/.test(gn) ? !/pluriel/.test(d) : !/singulier/.test(d))) && !(/^m/.test(gn) && /féminin/.test(d)) && !(/^f/.test(gn) && /masculin/.test(d));
    }
    if (!garder) return undefined;
    const bons = suggestions.filter((s) => natures(s).some(garder));
    return bons.length && bons.length < suggestions.length ? bons : undefined;
  }

  // Abréviations des messages. Avec le réglage « langage familier », elles sont acceptées
  // (src/lib/correction/registre.ts) ; sinon, voici ce qu'elles veulent dire.
  const ABREGES = {
    slt: "salut", bjr: "bonjour", bsr: "bonsoir", cc: "coucou", dsl: "désolé", stp: "s'il te plaît", svp: "s'il vous plaît",
    tkt: "ne t'inquiète pas", tqt: "ne t'inquiète pas", tjrs: "toujours", tjr: "toujours", tjs: "toujours", tjours: "toujours",
    bcp: "beaucoup", bcq: "beaucoup", mtn: "maintenant", mnt: "maintenant", auj: "aujourd'hui", ajd: "aujourd'hui", dem: "demain", dmn: "demain",
    pk: "pourquoi", pq: "pourquoi", prk: "pourquoi", pcq: "parce que", psk: "parce que", pck: "parce que", pcke: "parce que", paske: "parce que",
    qqn: "quelqu'un", qqch: "quelque chose", qqchose: "quelque chose", qd: "quand", kan: "quand", tt: "tout", tte: "toute", tts: "toutes", ts: "tous",
    ds: "dans", ac: "avec", avc: "avec", vs: "vous", ns: "nous", pr: "pour", ki: "qui", ke: "que", koi: "quoi", kel: "quel", kelle: "quelle",
    grv: "grave", vrmt: "vraiment", vmt: "vraiment", jamé: "jamais", sé: "sais", rdv: "rendez-vous", msg: "message", bi1: "bien", rn: "rien",
    jsp: "je ne sais pas", jspr: "j'espère", jpp: "je n'en peux plus", jtm: "je t'aime", jms: "jamais", dacc: "d'accord", dac: "d'accord",
    chui: "je suis", chuis: "je suis", chuit: "je suis", ct: "c'était", cété: "c'était", cetait: "c'était", cetai: "c'était", cest: "c'est", sest: "s'est", ct1: "c'était un",
    ya: "il y a", yavait: "il y avait", yaura: "il y aura", yen: "il y en", keske: "qu'est-ce que", kesk: "qu'est-ce que", eske: "est-ce que", esque: "est-ce que", esk: "est-ce que",
  };
  const APRES_J = { te: "je te", me: "je me", le: "je le", la: "je la", les: "je les", ne: "je ne", lui: "je lui", vous: "je vous", se: "je me" };

  /** Ce que veut dire une abréviation de message (« jspr », « jsuis », « tkt »), ou null. */
  function abreviation(mot) {
    const m = mot.toLowerCase().replace(/’/g, "'");
    const casse = (x) => (/^\p{Lu}/u.test(mot) ? x[0].toUpperCase() + x.slice(1) : x);
    if (Object.hasOwn(ABREGES, m)) return [casse(ABREGES[m])];
    // « jsuis », « jveux », « j'pourrais » → je suis ; « jarrive » → j'arrive.
    const j = /^j'?(\p{Ll}{2,})$/u.exec(m);
    if (!j) return null;
    const reste = j[1];
    if (Object.hasOwn(APRES_J, reste)) return [casse(APRES_J[reste])];
    if (!natures(reste).some((d) => conjugue(d) && /1ʳᵉ p\. sg\./.test(d))) return null;
    return [casse(/^[aeiouyhéèêàâîôœ]/u.test(reste) ? `j'${reste}` : `je ${reste}`)];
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

  // ── Mots à faire vérifier par le modèle de langue (option) ──────────────────
  // Voir src/lib/correction/accords-modele.ts. Un accord est codé sur 4 bits
  // (1 : masc. sing., 2 : fém. sing., 4 : masc. plur., 8 : fém. plur.) ; les traits d'un mot
  // réunissent ses accords comme adjectif (bits 0 à 3) et comme nom (bits 4 à 7). Pour un
  // verbe, les bits 8 à 11 donnent sa forme (1 : 3ᵉ pers. sing., 2 : 3ᵉ pers. plur.,
  // 4 : participe passé, 8 : infinitif).

  const GENRES_NOMBRES = ["ms", "fs", "mp", "fp"];
  const ADJ_OU_PP = /adjectif|participe passé/;
  const MOT_GRAMMATICAL = /grammatical|déterminant|préposition|pronom|conjonction/;
  const TRAITS = new Map();
  const FORMES = new Map();

  function traitsAccord(mot) {
    if (!TRAITS.has(mot)) {
      const n = natures(mot);
      const code = (garde) => {
        const accords = accordsDe(mot, garde);
        return GENRES_NOMBRES.reduce((c, gn, i) => c | (accords.has(gn) ? 1 << i : 0), 0);
      };
      TRAITS.set(mot, !n.length || n.some((d) => MOT_GRAMMATICAL.test(d)) ? 0 : code(ADJ_OU_PP) | (code(NOM) << 4));
    }
    return TRAITS.get(mot);
  }

  /** Autres formes accordées d'un nom, d'un adjectif ou d'un participe (« situé » → située…). */
  function autresFormes(mot) {
    if (FORMES.has(mot)) return FORMES.get(mot);
    const n = natures(mot);
    const formes = new Set();
    if (n.length && !n.some((d) => MOT_GRAMMATICAL.test(d) || /nom propre|adverbe/.test(d))) {
      if (n.some((d) => (ADJ_OU_PP.test(d) && !/^nom/.test(d)) || /nom, adjectif/.test(d))) for (const gn of GENRES_NOMBRES) formes.add(formeAccordee(mot, gn, ADJ_OU_PP));
      if (n.some((d) => /^nom/.test(d))) {
        for (const g of new Set([...accordsDe(mot, /^nom/)].map((x) => x[0]))) for (const nb of "sp") formes.add(formeAccordee(mot, g + nb, /^nom/));
        if (/[sx]$/.test(mot)) for (const c of [mot.slice(0, -1), mot.replace(/aux$/, "al"), mot.replace(/aux$/, "ail")]) if (natures(c).some((d) => /^nom/.test(d) && /singulier/.test(d))) formes.add(c);
      }
      formes.delete(mot);
      formes.delete(null);
    }
    const liste = [...formes].filter((x) => x[0] === mot[0]);
    if (FORMES.size > 20000) FORMES.clear();
    FORMES.set(mot, liste);
    return liste;
  }

  const TRAITS_VERBE = new Map();
  const VOISINS_VERBE = new Map();

  const APRES_DETERMINANT = /(?<![\p{L}\p{N}'’-])(?:les?|la|une?|des|du|aux?|ce|cet|cette|ces|[mts](?:on|a|es)|notre|votre|leurs?|nos|vos)\s+$/iu;

  /** Forme d'un verbe : 3ᵉ personne du singulier ou du pluriel, participe passé, infinitif. */
  function traitsVerbe(mot) {
    if (!TRAITS_VERBE.has(mot)) {
      const n = natures(mot);
      let t = 0;
      if (!n.some((d) => MOT_GRAMMATICAL.test(d))) {
        for (const d of n) {
          if (/^participe passé/.test(d)) t |= 4;
          else if (/^verbe/.test(d)) t |= (/3ᵉ p\. sg/.test(d) ? 1 : 0) | (/3ᵉ p\. pl/.test(d) ? 2 : 0) | (/infinitif/.test(d) ? 8 : 0);
        }
      }
      TRAITS_VERBE.set(mot, t);
    }
    return TRAITS_VERBE.get(mot);
  }

  const TEMPS_NOMBRE = ["ipre", "iimp", "ipsi", "ifut", "conda", "spre", "simp"];
  const sansAccents = (m) => m.normalize("NFD").replace(/\p{M}/gu, "");
  /** Ce qui s'entend : « utiliser » et « utilisé », « sortit » et « sorties » ont la même clé. */
  const cleSonore = (m, premierGroupe) =>
    premierGroupe ? m.replace(/(?:ées|ée|és|é|er|ez)$/, "E") : sansAccents(m).replace(/(?:es|[estx])$/, "").replace(/(?:es|[est])$/, "");

  /**
   * Formes du même verbe que l'on écrit l'une pour l'autre : l'autre nombre au même temps
   * (« propose », « proposent »), ou une forme qui sonne ou s'écrit presque pareil
   * (« utiliser », « utilisé » ; « sortit », « sorti » ; « crée », « créé »).
   */
  function voisinsVerbe(mot) {
    if (VOISINS_VERBE.has(mot)) return VOISINS_VERBE.get(mot);
    const traits = traitsVerbe(mot);
    const formes = new Set();
    const lemmes = traits ? new Set(analyserMot(mot).filter((x) => /^(?:verbe|participe)/.test(x.description)).map((x) => x.lemme)) : [];
    for (const lemme of lemmes) {
      const c = conjuguer(lemme);
      if (!c || c.verbe !== lemme) continue;
      const forme = (cle) => (c.table[cle] || "").replace(/^(?:que? |qu['’])?(?:il |ils )/, "").trim();
      for (const temps of TEMPS_NOMBRE) {
        const [sing, plur] = [forme(temps + "3"), forme(temps + "6")];
        if (mot === sing) formes.add(plur);
        if (mot === plur) formes.add(sing);
      }
      const premierGroupe = /er$/.test(lemme) && lemme !== "aller";
      for (const f of ["infi", "ppas1", "ppas2", "ppas3", "ppas4", "ipre3", "ipsi3"].map(forme)) {
        if (cleSonore(f, premierGroupe) === cleSonore(mot, premierGroupe) || sansAccents(f) === sansAccents(mot)) formes.add(f);
      }
    }
    const liste = [...formes].filter((f) => f && traitsVerbe(f) && !(traitsVerbe(f) & traits));
    if (VOISINS_VERBE.size > 20000) VOISINS_VERBE.clear();
    VOISINS_VERBE.set(mot, liste);
    return liste;
  }

  /**
   * Pour chaque phrase, les mots dont l'accord ou la forme verbale peut être vérifié, avec
   * leurs autres formes. Un même mot peut donner les deux questions.
   */
  function candidatsAccord(phrases) {
    return phrases.map((phrase) =>
      [...phrase.matchAll(/(?<![\p{L}\p{N}-])(?:(?:qu|[ldnjmtsc])['’])?(\p{Ll}\p{L}*)(?![\p{L}\p{N}-])/gu)].flatMap((m) => {
        const mot = m[1];
        const debut = m.index + m[0].length - mot.length;
        const questions = [];
        const accords = mot.length > 3 ? autresFormes(mot) : [];
        if (accords.length) questions.push({ debut, mots: [mot, ...accords], traits: [mot, ...accords].map(traitsAccord) });
        // « le groupe », « cette nuit » : un nom après un déterminant n'est pas un verbe.
        const nom = APRES_DETERMINANT.test(phrase.slice(0, m.index)) && natures(mot).some((d) => /^nom/.test(d));
        const verbes = nom ? [] : voisinsVerbe(mot);
        if (verbes.length) questions.push({ debut, mots: [mot, ...verbes], traits: [mot, ...verbes].map((x) => traitsVerbe(x) << 8) });
        return questions;
      }),
    );
  }

  return { initialiser, definirOptions, analyser, synonymes, conjuguer, analyserMot, candidatsAccord, traitsAccord, traitsVerbe };
})();
