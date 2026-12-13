// Script de correction, injecté dans les pages où l'utilisateur a activé Virgule.
//
// Il ne lit que la zone de texte où l'on écrit (champ `textarea`), au moment où l'on y
// écrit, et ne l'envoie qu'au service de fond de l'extension, qui la passe à Virgule.
// Les fautes sont soulignées par un calque transparent posé sur la zone : la page et son
// texte ne sont jamais modifiés.

(() => {
  if (window.__virgule) return; // déjà injecté (« cette fois » puis « toujours »)
  window.__virgule = true;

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
    "boxSizing", "width", "height", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopStyle",
    "borderRightStyle", "borderBottomStyle", "borderLeftStyle", "fontFamily", "fontSize", "fontWeight",
    "fontStyle", "fontVariant", "fontStretch", "lineHeight", "letterSpacing", "wordSpacing", "textIndent",
    "textTransform", "textAlign", "direction", "tabSize", "whiteSpace", "overflowWrap", "wordBreak",
  ];

  // Tout ce que Virgule affiche vit dans une racine fermée : la page ne peut ni le lire
  // ni le déformer avec ses propres styles.
  const hote = document.createElement("virgule-calque");
  hote.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;z-index:2147483646;pointer-events:none;";
  const racine = hote.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = `
    .miroir { position: absolute; overflow: hidden; color: transparent; pointer-events: none;
      border-color: transparent !important; background: transparent !important; margin: 0; }
    .miroir mark { background: transparent; color: transparent; text-decoration: underline wavy;
      text-decoration-thickness: 1.5px; text-underline-offset: 3px; text-decoration-skip-ink: none; }
    .pastille { position: absolute; font: 600 11px/1 "Segoe UI", system-ui, sans-serif; padding: 3px 7px;
      border-radius: 10px; background: #5b5bd6; color: #fff; box-shadow: 0 1px 3px #0003; white-space: nowrap; }
    .pastille.ok { background: #2f9e5b; }
    .pastille.erreur { background: #6b6b78; }
  `;
  racine.append(style);
  document.documentElement.append(hote);

  /** Zones suivies : élément → { miroir, pastille, texte, numero }. */
  const zones = new Map();

  function suivre(zone) {
    if (zones.has(zone)) return zones.get(zone);
    const miroir = document.createElement("div");
    miroir.className = "miroir";
    const pastille = document.createElement("div");
    pastille.className = "pastille";
    pastille.hidden = true;
    racine.append(miroir, pastille);
    const etat = { miroir, pastille, texte: null, numero: 0, minuterie: 0, signalements: [] };
    zones.set(zone, etat);
    zone.addEventListener("input", () => planifier(zone));
    zone.addEventListener("scroll", () => placer(zone));
    new ResizeObserver(() => placer(zone)).observe(zone);
    return etat;
  }

  function placer(zone) {
    const etat = zones.get(zone);
    if (!etat) return;
    if (!zone.isConnected) {
      etat.miroir.remove();
      etat.pastille.remove();
      zones.delete(zone);
      return;
    }
    const calcule = getComputedStyle(zone);
    const r = zone.getBoundingClientRect();
    const m = etat.miroir.style;
    for (const p of STYLES) m[p] = calcule[p];
    m.whiteSpace = "pre-wrap";
    m.left = `${r.left + scrollX}px`;
    m.top = `${r.top + scrollY}px`;
    m.width = `${r.width}px`;
    m.height = `${r.height}px`;
    m.boxSizing = "border-box";
    // La barre de défilement de la zone réduit la largeur du texte : le calque, qui n'en a
    // pas, garde la même largeur utile.
    const barre = zone.offsetWidth - zone.clientWidth - parseFloat(calcule.borderLeftWidth) - parseFloat(calcule.borderRightWidth);
    if (barre > 0) m.paddingRight = `${parseFloat(calcule.paddingRight) + barre}px`;
    m.display = r.width && r.height ? "block" : "none";
    etat.miroir.scrollTop = zone.scrollTop;
    etat.miroir.scrollLeft = zone.scrollLeft;
    const p = etat.pastille.style;
    p.left = `${r.right + scrollX - 8}px`;
    p.top = `${r.bottom + scrollY - 8}px`;
    p.transform = "translate(-100%, -100%)";
  }

  /** Dessine les soulignements ; renvoie le nombre de fautes soulignées. */
  function dessiner(zone) {
    const etat = zones.get(zone);
    const texte = zone.value;
    const morceaux = [];
    let pos = 0;
    // Signalements triés, sans chevauchement (le premier l'emporte).
    for (const s of [...etat.signalements].sort((a, b) => a.debut - b.debut)) {
      if (s.debut < pos || s.fin > texte.length) continue;
      morceaux.push(document.createTextNode(texte.slice(pos, s.debut)));
      const marque = document.createElement("mark");
      marque.textContent = texte.slice(s.debut, s.fin);
      marque.style.textDecorationColor = COULEURS[s.famille] ?? COULEURS.orthographe;
      morceaux.push(marque);
      pos = s.fin;
    }
    // Espace final : une dernière ligne vide garde sa hauteur, comme dans la zone.
    morceaux.push(document.createTextNode(texte.slice(pos) + "​"));
    etat.miroir.replaceChildren(...morceaux);
    placer(zone);
    return morceaux.filter((m) => m.nodeName === "MARK").length;
  }

  function pastille(zone, texte, nature) {
    const p = zones.get(zone).pastille;
    p.textContent = texte;
    p.className = `pastille ${nature}`;
    p.hidden = !texte;
  }

  function planifier(zone) {
    const etat = zones.get(zone);
    clearTimeout(etat.minuterie);
    // Le texte vient de changer : les anciens soulignements ne tombent plus juste.
    etat.signalements = [];
    dessiner(zone);
    etat.minuterie = setTimeout(() => analyser(zone), DELAI_MS);
  }

  async function analyser(zone) {
    const etat = zones.get(zone);
    if (!etat) return;
    const texte = zone.value;
    if (texte === etat.texte) return;
    etat.texte = texte;
    if (!texte.trim()) {
      pastille(zone, "", "");
      return;
    }
    const numero = ++etat.numero;
    let reponse;
    try {
      reponse = await chrome.runtime.sendMessage({ type: "analyse", texte });
    } catch {
      return; // extension rechargée ou désactivée : la page garde son texte tel quel
    }
    if (numero !== etat.numero || zone.value !== texte) return; // texte modifié entre-temps
    if (reponse?.erreur) {
      etat.texte = null; // on réessaiera à la prochaine frappe
      pastille(zone, `Virgule : ${MESSAGES[reponse.erreur] ?? "indisponible"}`, "erreur");
      return;
    }
    etat.signalements = reponse?.signalements ?? [];
    const n = dessiner(zone);
    pastille(zone, n ? `${n} faute${n > 1 ? "s" : ""}` : "✓", n ? "" : "ok");
  }

  function convient(el) {
    return el instanceof HTMLTextAreaElement && !el.readOnly && !el.disabled;
  }

  document.addEventListener(
    "focusin",
    (e) => {
      const el = e.target;
      if (!convient(el)) return;
      suivre(el);
      placer(el);
      if (el.value.trim()) analyser(el);
    },
    true,
  );
  // La page défile ou change de taille : les calques suivent leur zone.
  const replacer = () => zones.forEach((_, z) => placer(z));
  addEventListener("scroll", replacer, { capture: true, passive: true });
  addEventListener("resize", replacer, { passive: true });

  // Injecté alors qu'on écrit déjà dans une zone : on la prend tout de suite.
  if (convient(document.activeElement)) {
    suivre(document.activeElement);
    analyser(document.activeElement);
  }
})();
