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
    // Homophones tranchés par le verbe de la phrase (et/est, a/à, son/sont, où/ou…).
    for (const e of homophonesVerbe(texte)) if (!erreurs.some((g) => g.debut < e.fin && g.fin > e.debut)) erreurs.push(e);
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
      // reste ambigu avec « la sortie »). Exception : un nom masculin singulier (« vendu »).
      const lectures = natures(jetons[i].t);
      if (lectures.some((d) => /^verbe/.test(d) || (/^nom/.test(d) && !/masculin singulier/.test(d)))) continue;
      // « L'année suivante est nommé un nouveau président » : le sujet suit le verbe.
      if (SUJET_APRES.test(texte.slice(jetons[i].fin)) || (lectures.some((d) => /^nom/.test(d)) && DETERMINANTS[bas(i + 1)] && !/^\d/.test(bas(i + 2)))) continue;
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
          // « , près du lac, » : un complément de lieu, sauf si le sujet suit le verbe
          // (« Le matin, dans la cuisine, est posée une table »).
          const lieu = /^(?:près|loin|dans|sur|sous|devant|derrière|face|chez|au|à|en)$/.test(ouvre) && !DETERMINANTS[bas(i + 1)];
          if (c > 0 && bas(c) === "," && c < j - 1 && (nette || lieu) && /\p{Ll}/u.test(bas(c - 1)) && natures(jetons[c - 1].t).some((d) => /^nom|adjectif/.test(d))) {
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

  // ── Homophones tranchés par le verbe de la phrase ───────────────────────────
  // « Le paracétamol et stable » : la phrase n'a aucun verbe conjugué, « et » doit être
  // « est ». « Détroit termine la saison a la dernière place » : la phrase a déjà son
  // verbe, ce « a » est la préposition « à ». Même idée pour son/sont, ont/on, où/ou et
  // « est » au bout d'une énumération. On ne signale que les cas nets : au moindre doute
  // (subordonnée, relative, mot à la fois nom et verbe), on se tait.

  function jetonsDe(texte) {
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
        const outil = /^(?:le|la|les|un|une|des|à|dans|pour|sur|par|en)$/.test(suivant.b) || (adverbeSeul(suivant.t) && !/^(?:plus|moins|très|si|aussi|trop|tout|bien|assez|fort|peu|beaucoup|tant|autant)$/.test(suivant.b));
        // Devant un participe pluriel, « son » n'est jamais possessif ; devant un outil, il peut
        // être le nom « son » (« Meilleur son pour… ») : pas après un adjectif.
        if (pluriel || (outil && !adjectifAvant)) signaler(J[i], "sont", "virgule_verbe_son", "Confusion : devant un participe, un adjectif ou un complément, c'est le verbe être « sont » (« ils sont »), pas le possessif « son ».");
      }

      // 2. « annonce sont souhait » → son : « sont » devant un nom masculin singulier.
      // Le mot d'avant doit être un verbe ou un adverbe : après un nom, « sont » a un sujet.
      const avantSont = J[i - 1] ? natures(J[i - 1].t) : [];
      const verbeAvant = avantSont.length > 0 && (avantSont.every((d) => /^verbe/.test(d)) || avantSont.every((d) => /adverbe/.test(d)));
      if (J[i].t === "sont" && verbeAvant && !CLITIQUES.has(J[i - 1]?.b)) {
        const nomSing = ns.length > 0 && ns.every((d) => /^nom,/.test(d) && /(?:masculin|épicène) singulier/.test(d));
        const attribut = /^(?:légion|partie|témoin|maître|monnaie|membre|source|fonction|cause|objet|matière|gage|sujet|propriété|nombre|signe|preuve|fruit|lieu|chose|leader|champion|vainqueur|premier|dernier)$/.test(suivant.b);
        if (nomSing && !attribut && !/^(?:de|d'|du|des)$/.test(J[i + 2]?.b ?? "") && /^\p{Ll}/u.test(suivant.t)) {
          signaler(J[i], "son", "virgule_verbe_sont", "Confusion : devant un nom, c'est le possessif « son » (« son genou »), pas le verbe « sont ».");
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
        const avantOk = avant && (na.some((d) => /^nom/.test(d)) || (!na.length && /^\p{Lu}/u.test(avant.t))) && !na.some((d) => /participe/.test(d)) && !(na.every((d) => /adjectif/.test(d)) && !participe);
        // Un fragment entre guillemets (« un petit homme bossu et ratatiné ») n'est pas une phrase.
        const debutSujet = !/^[«"“]$/.test(J[a - 1]?.b ?? "") && ARTICLES.has(J[a].b) || (/^\p{Lu}/u.test(J[a].t) && !natures(J[a].t).length);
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
      if (J[i].t === "où" && !ouvreSujet && !/^(?:d'|là|par|partout|importe|jusqu')$/.test(J[i - 1]?.b ?? "")) {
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
        const zz = PREPOSITIONS.has(suivant.b) || adverbeSeul(suivant.t) ? finPhrase : z;
        // « on ne sait où exactement » : un adverbe seul après « où », c'est l'interrogatif.
        if (z === i + 1 && adverbeSeul(suivant.t)) z = -1;
        if (z >= i + 1 && aucunVerbe(i + 1, zz, -1) && (!infinitif || avantInfinitif) && J[i - 1] && !FIN_PHRASE.test(J[i - 1].b) && J[i - 1].b !== ",") {
          // Le relatif « où » aurait un verbe après lui ; ici, rien : c'est l'alternative « ou ».
          if (!J.slice(i + 1, z + 1).some((x) => /^(?:il|elle|ils|elles|on|je|tu|nous|vous)$/.test(x.b))) {
            signaler(J[i], "ou", "virgule_verbe_ou", "Confusion : aucun verbe ne suit ; pour une alternative, c'est « ou » sans accent (« le maire ou le majordome »).");
          }
        }
      }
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
