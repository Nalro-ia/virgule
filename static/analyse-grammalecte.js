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
    // Accord du participe avec un sujet éloigné, quand Grammalecte n'a rien vu à cet endroit.
    for (const e of accordsSujet(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
    return erreurs.sort((a, b) => a.debut - b.debut || a.fin - b.fin);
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
    les: "p", des: "p", ces: "p", mes: "p", tes: "p", ses: "p", nos: "p", vos: "p", leurs: "p", plusieurs: "p",
  };
  const FRONTIERES = new Set("mais dont où que qu' lorsque lorsqu' quand si car puis puisque puisqu'".split(" "));
  const ETRE_PLURIEL = /^(?:sont|étaient|furent|seront|seraient|soient|ont|avaient|eurent|auront|auraient|aient|peuvent|pouvaient|pourront|pourraient|doivent|devaient|devront|devraient|vont|allaient|semblent|semblaient|paraissent)$/;
  const INTRODUCTEURS = /^(?:en|dans|à|au|aux|après|avant|lors|depuis|pendant|durant|selon|malgré|dès|vers|sous|sur|par|pour|avec|chez|entre|près|cependant|pourtant|toutefois|ainsi|enfin|ensuite|alors|puis|néanmoins|finalement|aujourd'hui|désormais|par|de|d'|du|des|le|la|l'|les|\d.*)$/;
  const COLLECTIFS = /^(?:plupart|partie|part|majorité|minorité|moitié|totalité|ensemble|nombre|total|série|foule|groupe|centaines?|dizaines?|douzaines?|vingtaines?|trentaines?|quarantaines?|cinquantaines?|soixantaines?|milliers?|millions?|milliards?|quantité|multitude|infinité|reste|tiers|quart|pourcentage|proportion|poignée|masse|grande?|plus|moins|personne|famille|couple|paire)$/;

  const ANTEPOSES = /^(?:(?:premi|derni)(?:er|ère)s?|\p{L}+ièmes?|nouve(?:au|l|lle)(?:s|x)?|grand(?:e|s|es)?|petit(?:e|s|es)?|seul(?:e|s|es)?|même(?:s)?|autres?|ancien(?:ne|s|nes)?|jeunes?|vie(?:ux|il|ille|illes)|bon(?:ne|s|nes)?|mauvais(?:e|es)?|be(?:au|l|lle|aux|lles)|haut(?:e|s|es)?|prochain(?:e|s|es)?|gros(?:se|ses)?|long(?:ue|s|ues)?|vrai(?:e|s|es)?|véritables?|principa(?:l|le|ux|les)|seconde?s?|faux|fausses?|large?s?|simples?|unique)$/u;

  function natures(mot) {
    return analyserMot(mot).map((x) => x.description);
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
    const candidats = [base, base + "e", base + "s", base + "es", mot.replace(/e?s$/, "") + (gn[0] === "f" ? "e" : "") + (gn[1] === "p" ? "s" : "")];
    for (const c of candidats) if (c && c !== mot && accordsParticipe(c).has(gn)) return c;
    return null;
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
      if (!/[ée]s?$|[iu]e?s?$|[st]e?s?$/.test(p) || p === "été") continue;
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
      const accords = accordsParticipe(jetons[i].t);
      if (!accords.size) continue;
      // Ce mot doit être seulement un participe ou un adjectif (pas un nom : « est sorti »
      // reste ambigu avec « la sortie »).
      if (natures(jetons[i].t).some((d) => /^(?:nom|verbe)/.test(d))) continue;
      // 2. Le groupe sujet, de droite à gauche : noms, adjectifs, déterminants, prépositions.
      let j = v - 1;
      while (j >= 0 && ADVERBES.has(bas(j)) && bas(j) !== "pas") j--;
      const fin = j;
      let debut = -1;
      let ok = true;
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
          if (c > 0 && bas(c) === "," && c < j - 1 && nette && /\p{Ll}/u.test(bas(c - 1)) && natures(jetons[c - 1].t).some((d) => /^nom|adjectif/.test(d))) {
            j = c;
            continue;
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
      if (!det) continue;
      let h = d + 1;
      // Adjectifs placés avant le nom (« une nouvelle équipe », « la première partie »).
      while (h < fin && ANTEPOSES.test(bas(h)) && natures(jetons[h + 1]?.t ?? "").some((x) => /^nom/.test(x))) h++;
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
      const bonne = accorderParticipe(jetons[i].t, voulu);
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
