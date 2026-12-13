// Script de correction, injecté dans les pages où l'utilisateur a activé Virgule.
//
// Il ne lit que la zone où l'on écrit, au moment où l'on y écrit, et ne l'envoie qu'au
// service de fond de l'extension, qui la passe à Virgule. Deux sortes de zones :
//
// - les champs `textarea` : les fautes sont soulignées par un calque transparent posé
//   dessus (la page n'est pas modifiée) ;
// - les éditeurs riches (`contenteditable` : Gmail, Outlook, LinkedIn…) : les fautes sont
//   surlignées par l'API de surlignage du navigateur (CSS Custom Highlight), qui ne touche
//   pas non plus au contenu de la page.
//
// Un clic sur une faute ouvre une bulle : explication, corrections en un clic, « Ignorer ».
// Une correction passe par `insertText`, comme une frappe : la page la voit et Ctrl+Z
// l'annule.

(() => {
  if (window.__virgule) return; // déjà injecté (« cette fois » puis « toujours »)
  window.__virgule = true;
  const { siteExclu, champSensible } = globalThis.virguleExclusions ?? {};
  // Sans les règles d'exclusion, ou sur un site de banque ou de paiement : on ne lit rien.
  if (!champSensible || siteExclu(location.hostname)) return;

  const DELAI_MS = 700;
  const COULEURS = {
    orthographe: "#e5484d",
    grammaire: "#3e63dd",
    conjugaison: "#8e4ec6",
    typographie: "#d97706",
  };
  const MESSAGES = {
    "virgule-ferme": "Ouvre Virgule pour corriger",
    desactivee: "Active l'extension dans Virgule",
    "non-installe": "Active l'extension dans Virgule",
    "trop-long": "Texte trop long",
    "delai-depasse": "Virgule ne répond pas",
  };
  /** Propriétés recopiées sur le calque pour que le texte tombe exactement au même endroit. */
  const STYLES = [
    "boxSizing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopStyle",
    "borderRightStyle", "borderBottomStyle", "borderLeftStyle", "fontFamily", "fontSize", "fontWeight",
    "fontStyle", "fontVariant", "fontStretch", "lineHeight", "letterSpacing", "wordSpacing", "textIndent",
    "textTransform", "textAlign", "direction", "tabSize", "overflowWrap", "wordBreak",
  ];
  /** Éléments qui commencent une nouvelle ligne dans un éditeur riche. */
  const BLOCS = new Set([
    "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DD", "DIV", "DL", "DT", "FIGCAPTION", "FIGURE", "FOOTER",
    "H1", "H2", "H3", "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P", "PRE", "SECTION",
    "TABLE", "TD", "TH", "TR", "UL",
  ]);

  // ── Ce que Virgule affiche : dans une racine fermée, hors d'atteinte de la page ──────

  // Une version précédente de l'extension peut encore tourner dans la page (extension
  // rechargée ou mise à jour sans recharger la page) : on lui demande de s'arrêter et on
  // retire ses calques, sinon deux pastilles se superposent.
  document.dispatchEvent(new CustomEvent("virgule-arret"));
  for (const ancien of document.querySelectorAll("virgule-calque")) ancien.remove();

  const hote = document.createElement("virgule-calque");
  // Le calque est un « popover » : le navigateur l'affiche au premier plan, au-dessus de tout
  // ce que la page empile (fenêtres de publication, voiles), quel que soit leur z-index.
  hote.popover = "manual";
  hote.style.cssText =
    "position:fixed;inset:auto;top:0;left:0;width:0;height:0;margin:0;padding:0;border:0;" +
    "overflow:visible;background:transparent;color:inherit;z-index:2147483646;pointer-events:none;";
  const racine = hote.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    .miroir { position: absolute; overflow: hidden; color: transparent; pointer-events: none;
      white-space: pre-wrap; border-color: transparent !important; background: transparent !important; margin: 0; }
    .miroir mark { background: transparent; color: transparent; text-decoration: underline wavy;
      text-decoration-thickness: 1.5px; text-underline-offset: 3px; text-decoration-skip-ink: none; }
    .pastille { position: absolute; font: 600 11px/1 "Segoe UI", system-ui, sans-serif; padding: 3px 7px;
      border-radius: 10px; background: #5b5bd6; color: #fff; box-shadow: 0 1px 3px #0003; white-space: nowrap;
      transform: translate(-100%, -100%); }
    .pastille.ok { background: #2f9e5b; }
    .pastille.erreur { background: #6b6b78; }
    .bulle { position: absolute; pointer-events: auto; max-width: 320px; min-width: 200px; box-sizing: border-box;
      padding: 10px 12px; border-radius: 10px; background: #fff; color: #1c1c22; border: 1px solid #e2e2ea;
      box-shadow: 0 6px 24px #0002; font: 13.5px/1.45 "Segoe UI", system-ui, sans-serif; text-align: left; }
    .bulle .famille { font-size: 11.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .04em; }
    .bulle .message { margin: 4px 0 8px; }
    .bulle .choix { display: flex; flex-wrap: wrap; gap: 6px; }
    .bulle button { font: inherit; cursor: pointer; border-radius: 7px; }
    .bulle .suggestion { padding: 4px 10px; border: 0; background: #5b5bd6; color: #fff; font-weight: 600; }
    .bulle .suggestion:hover { background: #4747c2; }
    .bulle .bas { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
    .bulle .lien { padding: 2px 0; border: 0; background: none; color: #6b6b78; text-decoration: underline; }
    .bulle .marque { color: #a0a0ad; font-size: 11.5px; }
    .bulle button:focus-visible { outline: 2px solid #5b5bd6; outline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      .bulle { background: #1b1b22; color: #ececf1; border-color: #33333d; }
    }
  `;
  racine.append(style);
  document.documentElement.append(hote);
  auPremierPlan();

  /** Remet le calque au-dessus de tout, y compris ce que la page a ouvert depuis. */
  function auPremierPlan() {
    try {
      if (hote.matches(":popover-open")) hote.hidePopover();
      hote.showPopover();
    } catch {
      // navigateur sans popover : le z-index fait ce qu'il peut
    }
  }

  /** Coin haut-gauche du calque à l'écran : les positions se calculent depuis lui. */
  function origine() {
    const o = hote.getBoundingClientRect();
    return { x: o.left, y: o.top };
  }

  /**
   * Une fenêtre modale (`<dialog>` ouvert en modal, `popover`) passe au premier plan, au-dessus
   * de toute la page, et rend le reste inerte : le calque doit vivre dedans pour rester
   * visible et cliquable. Hors de ces fenêtres, il revient sur la page.
   */
  function rattacher(el) {
    if (arrete) return;
    let haut = null;
    try {
      haut = el.closest("dialog:modal, :popover-open");
    } catch {
      // navigateur sans ces sélecteurs : on garde la page
    }
    const parent = haut ?? document.documentElement;
    if (hote.parentNode === parent) return;
    parent.append(hote); // déplacé, le popover se referme : on le rouvre
    auPremierPlan();
    zones.forEach((_, z) => placer(z)); // l'origine a changé
  }

  // Surlignage des éditeurs riches : une feuille de style adoptée (aucun élément ajouté
  // à la page) et un surlignage par famille de fautes.
  const surlignages = {};
  if (globalThis.CSS?.highlights && globalThis.Highlight) {
    const feuille = new CSSStyleSheet();
    feuille.replaceSync(
      Object.entries(COULEURS)
        .map(([f, c]) => `::highlight(virgule-${f}) { text-decoration: underline wavy ${c}; text-decoration-thickness: 1.5px; text-decoration-skip-ink: none; }`)
        .join("\n"),
    );
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, feuille];
    for (const f of Object.keys(COULEURS)) {
      surlignages[f] = new Highlight();
      CSS.highlights.set(`virgule-${f}`, surlignages[f]);
    }
  }

  /** Fautes ignorées pendant la visite de la page : « règle|mot ». */
  const ignorees = new Set();
  const cle = (s, texte) => `${s.regle}|${texte.slice(s.debut, s.fin)}`;

  /** Signalements à montrer : non ignorés, sans chevauchement (le premier l'emporte). */
  function aMontrer(signalements, texte) {
    const retenus = [];
    let pos = 0;
    for (const s of [...signalements].sort((a, b) => a.debut - b.debut)) {
      if (s.debut < pos || s.fin > texte.length || ignorees.has(cle(s, texte))) continue;
      retenus.push(s);
      pos = s.fin;
    }
    return retenus;
  }

  /**
   * Le texte vient de changer (frappe, correction) : on garde les fautes que la modification
   * n'a pas touchées, décalées à leur nouvelle place, au lieu de tout effacer en attendant la
   * prochaine analyse. Une faute qui touche la partie modifiée disparaît.
   */
  function decaler(signalements, avant, apres) {
    if (avant == null) return [];
    const max = Math.min(avant.length, apres.length);
    let debut = 0;
    while (debut < max && avant[debut] === apres[debut]) debut++;
    let fin = 0;
    while (fin < max - debut && avant[avant.length - 1 - fin] === apres[apres.length - 1 - fin]) fin++;
    const finAvant = avant.length - fin;
    const ecart = apres.length - avant.length;
    return signalements
      .filter((x) => x.fin < debut || x.debut > finAvant)
      .map((x) => (x.debut > finAvant ? { ...x, debut: x.debut + ecart, fin: x.fin + ecart } : x));
  }

  // ── Arrêt ─────────────────────────────────────────────────────────────────────

  let arrete = false;
  /** Retire tout ce que cette copie du script affiche ; elle ne réagit plus à rien. */
  function arreter() {
    if (arrete) return;
    arrete = true;
    for (const etat of zones.values()) {
      clearTimeout(etat.minuterie);
      etat.zone.oublier();
    }
    zones.clear();
    bulle = null;
    hote.remove();
  }
  /** Vrai si cette copie doit se taire : arrêtée, ou coupée de l'extension (rechargée). */
  function enSommeil() {
    if (!arrete && !chrome.runtime?.id) arreter();
    return arrete;
  }
  document.addEventListener("virgule-arret", arreter, { once: true });

  // ── Les deux sortes de zones ───────────────────────────────────────────────────

  /** Champ `textarea`, souligné par un calque miroir. */
  class ZoneTexte {
    constructor(el) {
      this.el = el;
      this.miroir = document.createElement("div");
      this.miroir.className = "miroir";
      racine.append(this.miroir);
      this.marques = []; // { s, el }
      el.addEventListener("scroll", () => this.placer());
    }
    texte() {
      return this.el.value;
    }
    curseur() {
      return this.el.selectionStart === this.el.selectionEnd ? this.el.selectionStart : null;
    }
    dessiner(signalements) {
      const texte = this.texte();
      const morceaux = [];
      this.marques = [];
      let pos = 0;
      for (const s of signalements) {
        morceaux.push(document.createTextNode(texte.slice(pos, s.debut)));
        const marque = document.createElement("mark");
        marque.textContent = texte.slice(s.debut, s.fin);
        marque.style.textDecorationColor = COULEURS[s.famille] ?? COULEURS.orthographe;
        morceaux.push(marque);
        this.marques.push({ s, el: marque });
        pos = s.fin;
      }
      // Espace final : une dernière ligne vide garde sa hauteur, comme dans la zone.
      morceaux.push(document.createTextNode(texte.slice(pos) + "​"));
      this.miroir.replaceChildren(...morceaux);
      this.placer();
    }
    rectangle(s) {
      return this.marques.find((m) => m.s === s)?.el.getClientRects()[0] ?? null;
    }
    remplacer(s, attendu, nouveau) {
      if (this.el.value.slice(s.debut, s.fin) !== attendu) return false;
      this.el.focus();
      this.el.setSelectionRange(s.debut, s.fin);
      if (!document.execCommand("insertText", false, nouveau)) {
        this.el.setRangeText(nouveau, s.debut, s.fin, "end");
        this.el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: nouveau }));
      }
      return true;
    }
    placer() {
      const calcule = getComputedStyle(this.el);
      const r = this.el.getBoundingClientRect();
      const m = this.miroir.style;
      for (const p of STYLES) m[p] = calcule[p];
      const o = origine();
      m.left = `${r.left - o.x}px`;
      m.top = `${r.top - o.y}px`;
      m.width = `${r.width}px`;
      m.height = `${r.height}px`;
      m.boxSizing = "border-box";
      m.display = r.width && r.height ? "block" : "none";
      // La barre de défilement de la zone réduit la largeur du texte : le calque, qui n'en a
      // pas, garde la même largeur utile.
      const barre = this.el.offsetWidth - this.el.clientWidth - parseFloat(calcule.borderLeftWidth) - parseFloat(calcule.borderRightWidth);
      if (barre > 0) m.paddingRight = `${parseFloat(calcule.paddingRight) + barre}px`;
      this.miroir.scrollTop = this.el.scrollTop;
      this.miroir.scrollLeft = this.el.scrollLeft;
    }
    oublier() {
      this.miroir.remove();
    }
  }

  /** Éditeur riche (`contenteditable`), surligné sans modifier la page. */
  class ZoneRiche {
    constructor(el) {
      this.el = el;
      this.plages = []; // { s, plage }
      this.lecture = { texte: "", noeuds: [] };
    }
    /** Texte de l'éditeur et position de chaque nœud de texte dans ce texte. */
    lire() {
      let texte = "";
      const noeuds = [];
      const ligne = () => {
        if (texte && !texte.endsWith("\n")) texte += "\n";
      };
      const parcourir = (el) => {
        for (const n of el.childNodes) {
          if (n.nodeType === Node.TEXT_NODE) {
            noeuds.push({ noeud: n, debut: texte.length });
            texte += n.data;
          } else if (n.nodeType === Node.ELEMENT_NODE) {
            if (n.nodeName === "BR") texte += "\n";
            else if (n.nodeName === "SCRIPT" || n.nodeName === "STYLE" || n.getAttribute("contenteditable") === "false") continue;
            else if (BLOCS.has(n.nodeName)) {
              ligne();
              parcourir(n);
              ligne();
            } else parcourir(n);
          }
        }
      };
      parcourir(this.el);
      this.lecture = { texte, noeuds };
      return this.lecture;
    }
    texte() {
      return this.lire().texte;
    }
    /** Position (nœud, décalage) d'un caractère du texte. */
    point(position, fin) {
      for (const { noeud, debut } of this.lecture.noeuds) {
        const finNoeud = debut + noeud.data.length;
        if (position >= debut && (fin ? position <= finNoeud : position < finNoeud)) return [noeud, position - debut];
      }
      return null;
    }
    plage(s) {
      const a = this.point(s.debut, false);
      const b = this.point(s.fin, true);
      if (!a || !b) return null;
      const plage = new Range();
      plage.setStart(...a);
      plage.setEnd(...b);
      return plage;
    }
    curseur() {
      const sel = getSelection();
      if (!sel?.isCollapsed || sel.anchorNode?.nodeType !== Node.TEXT_NODE) return null;
      const n = this.lecture.noeuds.find((x) => x.noeud === sel.anchorNode);
      return n ? n.debut + sel.anchorOffset : null;
    }
    dessiner(signalements) {
      this.effacer();
      for (const s of signalements) {
        const plage = this.plage(s);
        if (!plage) continue;
        this.plages.push({ s, plage });
        surlignages[s.famille in surlignages ? s.famille : "orthographe"]?.add(plage);
      }
    }
    effacer() {
      for (const { s, plage } of this.plages) surlignages[s.famille in surlignages ? s.famille : "orthographe"]?.delete(plage);
      this.plages = [];
    }
    rectangle(s) {
      return this.plages.find((p) => p.s === s)?.plage.getClientRects()[0] ?? null;
    }
    remplacer(s, attendu, nouveau) {
      // Le texte a pu bouger depuis l'analyse : on relit et on vérifie avant de toucher.
      const { texte } = this.lire();
      if (texte.slice(s.debut, s.fin) !== attendu) return false;
      const plage = this.plage(s);
      if (!plage) return false;
      this.el.focus();
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(plage);
      return document.execCommand("insertText", false, nouveau);
    }
    placer() {}
    oublier() {
      this.effacer();
    }
  }

  // ── Suivi des zones ───────────────────────────────────────────────────────────

  /** Zones suivies : élément → état. */
  const zones = new Map();

  function suivre(el) {
    if (zones.has(el)) return zones.get(el);
    const zone = el instanceof HTMLTextAreaElement ? new ZoneTexte(el) : new ZoneRiche(el);
    const pastille = document.createElement("div");
    pastille.className = "pastille";
    pastille.hidden = true;
    racine.append(pastille);
    const etat = { zone, pastille, texte: null, base: null, numero: 0, minuterie: 0, signalements: [], montres: [] };
    zones.set(el, etat);
    el.addEventListener("input", () => planifier(el));
    el.addEventListener("click", () => ouvrirBulleAuCurseur(el));
    new ResizeObserver(() => placer(el)).observe(el);
    return etat;
  }

  function placer(el) {
    const etat = zones.get(el);
    if (!etat) return;
    if (!el.isConnected) {
      etat.zone.oublier();
      etat.pastille.remove();
      zones.delete(el);
      return;
    }
    etat.zone.placer();
    const r = el.getBoundingClientRect();
    const o = origine();
    etat.pastille.style.left = `${r.right - o.x - 8}px`;
    etat.pastille.style.top = `${r.bottom - o.y - 8}px`;
  }

  function montrer(el) {
    const etat = zones.get(el);
    const texte = etat.zone.texte();
    etat.montres = aMontrer(etat.signalements, texte);
    etat.zone.dessiner(etat.montres);
    placer(el);
    if (etat.texte === null) return;
    const n = etat.montres.length;
    pastille(el, n ? `${n} faute${n > 1 ? "s" : ""}` : "✓", n ? "" : "ok");
  }

  function pastille(el, texte, nature) {
    const p = zones.get(el).pastille;
    p.textContent = texte;
    p.className = `pastille ${nature}`;
    p.hidden = !texte;
  }

  function planifier(el) {
    if (enSommeil()) return;
    const etat = zones.get(el);
    clearTimeout(etat.minuterie);
    fermerBulle();
    // Les autres fautes restent soulignées, à leur nouvelle place, jusqu'à la prochaine analyse.
    const texte = etat.zone.texte();
    etat.signalements = decaler(etat.signalements, etat.base, texte);
    etat.base = texte;
    etat.decale = true; // à revérifier, même si le texte redevient celui déjà analysé (Ctrl+Z)
    montrer(el);
    etat.minuterie = setTimeout(() => analyser(el), DELAI_MS);
  }

  async function analyser(el) {
    const etat = zones.get(el);
    if (!etat) return;
    const texte = etat.zone.texte();
    if (texte === etat.texte && !etat.decale) return;
    etat.decale = false;
    etat.texte = texte;
    if (!texte.trim()) {
      pastille(el, "", "");
      return;
    }
    const numero = ++etat.numero;
    let reponse;
    try {
      reponse = await chrome.runtime.sendMessage({ type: "analyse", texte });
    } catch {
      return; // extension rechargée ou désactivée : la page garde son texte tel quel
    }
    if (numero !== etat.numero || etat.zone.texte() !== texte) return; // texte modifié entre-temps
    if (reponse?.erreur) {
      etat.texte = null; // on réessaiera à la prochaine frappe
      pastille(el, `Virgule : ${MESSAGES[reponse.erreur] ?? "indisponible"}`, "erreur");
      return;
    }
    etat.signalements = reponse?.signalements ?? [];
    etat.base = texte;
    montrer(el);
  }

  // ── La bulle de correction ─────────────────────────────────────────────────────

  let bulle = null;

  function fermerBulle() {
    bulle?.remove();
    bulle = null;
    bulleDe = null;
  }

  function ouvrirBulleAuCurseur(el) {
    if (enSommeil()) return;
    const etat = zones.get(el);
    if (!etat) return;
    const position = etat.zone.curseur();
    const s = position === null ? null : etat.montres.find((x) => position >= x.debut && position <= x.fin);
    if (s) ouvrirBulle(el, s);
    else fermerBulle();
  }

  function bouton(classe, texte, action) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = classe;
    b.textContent = texte;
    b.addEventListener("click", action);
    return b;
  }

  function ouvrirBulle(el, s) {
    fermerBulle();
    const etat = zones.get(el);
    const texte = etat.base ?? "";
    const fautif = texte.slice(s.debut, s.fin);
    if (!etat.zone.rectangle(s)) return;
    rattacher(el);
    auPremierPlan();

    bulle = document.createElement("div");
    bulle.className = "bulle";
    bulle.setAttribute("role", "dialog");
    bulle.setAttribute("aria-label", `Correction Virgule : ${fautif}`);
    // Cliquer dans la bulle ne doit pas retirer le curseur de la zone de texte.
    bulle.addEventListener("mousedown", (e) => e.preventDefault());

    const famille = document.createElement("div");
    famille.className = "famille";
    famille.textContent = s.famille;
    famille.style.color = COULEURS[s.famille] ?? COULEURS.orthographe;
    const message = document.createElement("div");
    message.className = "message";
    message.textContent = s.message;
    bulle.append(famille, message);

    const suggestions = (s.suggestions ?? []).filter((x) => x && x !== fautif).slice(0, 4);
    if (suggestions.length) {
      const choix = document.createElement("div");
      choix.className = "choix";
      for (const sug of suggestions) {
        choix.append(
          bouton("suggestion", sug, () => {
            fermerBulle();
            if (!etat.zone.remplacer(s, fautif, sug)) analyser(el);
          }),
        );
      }
      bulle.append(choix);
    }

    const bas = document.createElement("div");
    bas.className = "bas";
    const marque = document.createElement("span");
    marque.className = "marque";
    marque.textContent = "Virgule";
    bas.append(
      bouton("lien", "Ignorer", () => {
        ignorees.add(cle(s, texte));
        fermerBulle();
        montrer(el);
      }),
      marque,
    );
    bulle.append(bas);
    racine.append(bulle);
    bulleDe = { el, s };
    placerBulle();
  }

  /** Faute de la bulle ouverte, pour la replacer quand la page défile. */
  let bulleDe = null;

  /** Place la bulle sous sa faute, sans sortir de l'écran ; la ferme si la faute a disparu. */
  function placerBulle() {
    if (!bulle || !bulleDe) return;
    const r = zones.get(bulleDe.el)?.zone.rectangle(bulleDe.s);
    if (!r || r.bottom < 0 || r.top > innerHeight) {
      fermerBulle();
      return;
    }
    const largeur = bulle.offsetWidth;
    const gauche = Math.max(8, Math.min(r.left, innerWidth - largeur - 8));
    let haut = r.bottom + 6;
    if (haut + bulle.offsetHeight > innerHeight - 8) haut = r.top - bulle.offsetHeight - 6;
    const o = origine();
    bulle.style.left = `${gauche - o.x}px`;
    bulle.style.top = `${haut - o.y}px`;
  }

  // ── Écoute de la page ──────────────────────────────────────────────────────────

  /** Description d'un champ pour `champSensible` (exclusions.js). */
  function decrire(el) {
    const etiquettes = [...(el.labels ?? [])].map((l) => l.textContent);
    const liee = el.getAttribute("aria-labelledby");
    if (liee) for (const id of liee.split(/\s+/)) etiquettes.push(document.getElementById(id)?.textContent ?? "");
    return {
      type: el.getAttribute("type"),
      autocomplete: el.getAttribute("autocomplete"),
      nom: el.getAttribute("name"),
      id: el.id,
      aide: [el.getAttribute("placeholder"), el.getAttribute("aria-label"), el.getAttribute("title")].filter(Boolean).join(" "),
      etiquette: etiquettes.join(" "),
      formulaireAvecMotDePasse: !!el.closest("form")?.querySelector('input[type="password"]'),
    };
  }

  /** Élément où l'on peut écrire et que Virgule corrige, ou `null` (champ sensible compris). */
  function zoneDe(el) {
    let zone = null;
    if (el instanceof HTMLTextAreaElement) zone = el.readOnly || el.disabled ? null : el;
    else if (el instanceof HTMLElement && el.isContentEditable) {
      // Racine de l'éditeur : le plus haut parent encore modifiable.
      zone = el;
      while (zone.parentElement?.isContentEditable) zone = zone.parentElement;
    }
    return zone && !champSensible(decrire(zone)) ? zone : null;
  }

  document.addEventListener(
    "focusin",
    (e) => {
      if (enSommeil()) return;
      const el = zoneDe(e.target);
      if (!el) return;
      rattacher(el);
      suivre(el);
      placer(el);
      if (zones.get(el).zone.texte().trim()) analyser(el);
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && bulle) {
        e.stopPropagation();
        fermerBulle();
      }
    },
    true,
  );
  document.addEventListener(
    "mousedown",
    (e) => {
      // La racine est fermée : vu de la page, un clic dans la bulle vient de l'hôte (seule
      // la bulle y reçoit les clics).
      if (bulle && !e.composedPath().includes(hote)) fermerBulle();
    },
    true,
  );
  // La page défile ou change de taille : les calques et la bulle suivent leur zone. Certains
  // éditeurs (LinkedIn…) font défiler leur cadre au moindre clic : la bulle ne se ferme que
  // si sa faute sort de l'écran.
  const replacer = () => {
    zones.forEach((_, el) => placer(el));
    placerBulle();
  };
  addEventListener("scroll", replacer, { capture: true, passive: true });
  addEventListener("resize", replacer, { passive: true });

  // Injecté alors qu'on écrit déjà dans une zone : on la prend tout de suite.
  const active = zoneDe(document.activeElement);
  if (active) {
    rattacher(active);
    suivre(active);
    analyser(active);
  }
})();
