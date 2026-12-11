<script lang="ts">
  import { onMount, tick } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { listen } from "@tauri-apps/api/event";
  import { Moteur, evidentes, appliquer, type Erreur, type Famille } from "$lib/moteur";

  const FAMILLES: { cle: Famille; libelle: string }[] = [
    { cle: "orthographe", libelle: "Orthographe" },
    { cle: "grammaire", libelle: "Grammaire" },
    { cle: "conjugaison", libelle: "Conjugaison" },
    { cle: "typographie", libelle: "Typographie" },
    { cle: "style", libelle: "Style" },
  ];
  const MAX_FICHES = 80;
  const DELAI_ANALYSE_MS = 250;

  const moteur = new Moteur();

  let texte = $state("");
  let origine = $state("");
  let erreurs = $state<Erreur[]>([]);
  let ignorees = $state(new Set<string>());
  let filtre = $state<Famille | null>(null);
  /** Fiche dépliée, repérée par sa faute (position et règle) : elle disparaît d'elle-même si le texte change. */
  let activeCle = $state<string | null>(null);
  let pret = $state(false);
  let analyseEnCours = $state(false);
  let dureeAnalyse = $state(0);
  let raccourci = $state("");
  let version = $state("");
  let bandeau = $state<{ nature: "info" | "alerte" | "succes"; message: string } | null>(null);
  let annonce = $state("");

  let zone: HTMLTextAreaElement;
  let miroir: HTMLDivElement;
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  let minuterieAnnonce: ReturnType<typeof setTimeout> | undefined;

  const cleIgnore = (e: Erreur) => `${e.regle}|${texte.slice(e.debut, e.fin)}`;
  const cleFiche = (e: Erreur) => `${e.debut}:${e.fin}:${e.regle}`;
  const visibles = $derived(erreurs.filter((e) => !ignorees.has(cleIgnore(e))));
  const filtrees = $derived(filtre ? visibles.filter((e) => e.famille === filtre) : visibles);
  const nbEvidentes = $derived(evidentes(visibles).length);
  const compte = $derived(
    Object.fromEntries(FAMILLES.map((f) => [f.cle, visibles.filter((e) => e.famille === f.cle).length])),
  );
  const modifie = $derived(origine !== "" && texte !== origine);
  const active = $derived(activeCle === null ? null : visibles.findIndex((e) => cleFiche(e) === activeCle));

  /** Découpe le texte en segments pour le miroir surligné (sans chevauchements). */
  const segments = $derived.by(() => {
    const morceaux: { texte: string; erreur?: Erreur; index?: number }[] = [];
    let pos = 0;
    visibles.forEach((e, i) => {
      if (e.debut < pos) return;
      if (e.debut > pos) morceaux.push({ texte: texte.slice(pos, e.debut) });
      morceaux.push({ texte: texte.slice(e.debut, e.fin), erreur: e, index: i });
      pos = e.fin;
    });
    morceaux.push({ texte: texte.slice(pos) + "​" });
    return morceaux;
  });

  function annoncer(message: string) {
    annonce = message;
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(() => (annonce = ""), 4000);
  }

  async function analyser() {
    if (!pret) return;
    analyseEnCours = true;
    const instantane = texte;
    const r = await moteur.analyser(instantane);
    if (instantane !== texte) return; // texte modifié entre-temps : une autre analyse suit
    erreurs = r.erreurs;
    if (r.nouveaux) dureeAnalyse = r.duree;
    analyseEnCours = false;
    if (filtre && compte[filtre] === 0) filtre = null;
  }

  function planifierAnalyse() {
    clearTimeout(minuterie);
    minuterie = setTimeout(analyser, DELAI_ANALYSE_MS);
  }

  function surSaisie() {
    planifierAnalyse();
  }

  function synchroniserDefilement() {
    miroir.scrollTop = zone.scrollTop;
  }

  async function ouvrirTexte(nouveau: string) {
    texte = nouveau;
    origine = nouveau;
    ignorees = new Set();
    filtre = null;
    activeCle = null;
    erreurs = [];
    await tick();
    zone?.focus();
    await analyser();
  }

  async function remplacerTexte(nouveau: string, curseur?: number) {
    texte = nouveau;
    await tick();
    if (curseur !== undefined) zone.setSelectionRange(curseur, curseur);
    await analyser();
  }

  async function choisir(e: Erreur, suggestion: string) {
    activeCle = null;
    await remplacerTexte(appliquer(texte, [{ debut: e.debut, fin: e.fin, par: suggestion }]), e.debut + suggestion.length);
  }

  function ignorer(e: Erreur) {
    ignorees = new Set([...ignorees, cleIgnore(e)]);
    activeCle = null;
  }

  async function corrigerEvident() {
    let total = 0;
    // Plusieurs passes : une correction peut en révéler une autre.
    for (let passe = 0; passe < 5; passe++) {
      const lot = evidentes(visibles);
      if (!lot.length) break;
      total += lot.length;
      await remplacerTexte(appliquer(texte, lot.map((e) => ({ debut: e.debut, fin: e.fin, par: e.suggestions[0] }))));
    }
    annoncer(total ? `${total} correction${total > 1 ? "s" : ""} appliquée${total > 1 ? "s" : ""}.` : "Rien d'évident à corriger.");
  }

  function retablir() {
    ouvrirTexte(origine);
    annoncer("Texte d'origine rétabli.");
  }

  function effacer() {
    texte = "";
    origine = "";
    erreurs = [];
    activeCle = null;
    zone.focus();
  }

  async function copier() {
    try {
      await invoke("copier", { texte });
      annoncer("Texte copié dans le presse-papiers.");
    } catch (e) {
      bandeau = { nature: "alerte", message: String(e) };
    }
  }

  async function remplacer() {
    try {
      await invoke("remplacer", { texte });
    } catch (e) {
      bandeau = { nature: "alerte", message: String(e) };
    }
  }

  function activer(i: number) {
    const e = visibles[i];
    activeCle = active === i ? null : cleFiche(e);
    if (activeCle !== null && e) {
      zone.focus();
      zone.setSelectionRange(e.debut, e.fin);
    }
  }

  /** Le curseur dans le texte désigne la fiche de la faute qu'il touche. */
  function suivreCurseur() {
    const pos = zone.selectionStart;
    const i = visibles.findIndex((e) => pos >= e.debut && pos <= e.fin);
    if (i >= 0) {
      if (filtre && visibles[i].famille !== filtre) filtre = null;
      activeCle = cleFiche(visibles[i]);
      document.getElementById(`fiche-${i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function clavier(e: KeyboardEvent) {
    if (e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      if (texte) remplacer();
    } else if (e.ctrlKey && (e.key === "e" || e.key === "E")) {
      e.preventDefault();
      corrigerEvident();
    } else if (e.key === "Escape") {
      invoke("masquer");
    }
  }

  onMount(() => {
    const debranchements: (() => void)[] = [];
    (async () => {
      try {
        const i = await invoke<{ raccourci: string; erreur_raccourci: string | null; version: string }>("infos");
        raccourci = i.raccourci;
        version = i.version;
        bandeau = i.erreur_raccourci
          ? { nature: "alerte", message: i.erreur_raccourci }
          : { nature: "info", message: `Virgule reste actif en arrière-plan. Sélectionne un texte dans n'importe quelle application, puis ${i.raccourci}.` };
      } catch {
        // Hors de Tauri (navigateur seul) : l'interface reste utilisable pour les essais.
        bandeau = { nature: "info", message: "Mode navigateur : colle un texte pour l'analyser." };
      }
      debranchements.push(
        await listen<{ texte: string | null; terminal: boolean }>("capture", (ev) => {
          const { texte: capture, terminal } = ev.payload;
          if (capture) {
            bandeau = null;
            ouvrirTexte(capture);
          } else {
            ouvrirTexte("");
            bandeau = {
              nature: "info",
              message: terminal
                ? "Dans un terminal, Virgule ne copie rien (Ctrl+C y interromprait la commande). Copie le texte, puis colle-le ici."
                : "Aucun texte sélectionné : colle ou écris ton texte ici.",
            };
          }
        }).catch(() => () => {}),
      );
    })();
    moteur.initialiser().then(() => {
      pret = true;
      analyser();
    });
    return () => debranchements.forEach((d) => d());
  });
</script>

<svelte:window onkeydown={clavier} />

<div class="app">
  <header>
    <div class="marque">
      <div class="logo" aria-hidden="true">,</div>
      <span class="nom">Virgule</span>
    </div>
    <nav>
      <button class="onglet actif">Correction</button>
      <button class="onglet" disabled title="Bientôt">Outils</button>
      <button class="onglet" disabled title="Bientôt">IA</button>
    </nav>
    <div class="etat-entete">
      {#if !pret}
        <span class="puce chargement">Chargement du moteur…</span>
      {:else if !texte.trim()}
        <span class="puce">Texte vide</span>
      {:else if visibles.length === 0}
        <span class="puce ok">Aucune faute</span>
      {:else}
        <span class="puce">{visibles.length} à vérifier{nbEvidentes ? ` · ${nbEvidentes} évidente${nbEvidentes > 1 ? "s" : ""}` : ""}</span>
      {/if}
    </div>
  </header>

  {#if bandeau}
    <div class="bandeau {bandeau.nature}" role="status">
      <span>{bandeau.message}</span>
      <button class="fermer" onclick={() => (bandeau = null)} aria-label="Fermer le message">×</button>
    </div>
  {/if}

  <main>
    <section class="volet texte">
      <div class="titre-volet">
        <h2>Texte</h2>
        <div class="liens">
          <button class="lien" onclick={retablir} disabled={!modifie}>Rétablir l'original</button>
          <button class="lien" onclick={effacer} disabled={!texte}>Tout effacer</button>
        </div>
      </div>
      <div class="editeur">
        <div class="surface miroir" bind:this={miroir} aria-hidden="true">
          {#each segments as s}
            {#if s.erreur}
              <mark class="f-{s.erreur.famille}" class:actif={s.index === active}>{s.texte}</mark>
            {:else}
              {s.texte}
            {/if}
          {/each}
        </div>
        <textarea
          class="surface"
          bind:this={zone}
          bind:value={texte}
          oninput={surSaisie}
          onscroll={synchroniserDefilement}
          onclick={suivreCurseur}
          onkeyup={(e) => e.key.startsWith("Arrow") && suivreCurseur()}
          spellcheck="false"
          placeholder="Sélectionne un texte dans une application et appuie sur {raccourci || 'le raccourci'}, ou écris directement ici."
        ></textarea>
      </div>
    </section>

    <section class="volet fautes">
      <div class="titre-volet">
        <h2>À corriger</h2>
      </div>
      <div class="pastilles">
        {#each FAMILLES as f}
          {#if compte[f.cle]}
            <button
              class="pastille f-{f.cle}"
              class:choisie={filtre === f.cle}
              onclick={() => (filtre = filtre === f.cle ? null : f.cle)}
              title={filtre === f.cle ? "Tout afficher" : `N'afficher que : ${f.libelle}`}
            >
              <span class="point"></span>{f.libelle}<b>{compte[f.cle]}</b>
            </button>
          {/if}
        {/each}
      </div>
      <div class="liste">
        {#if !texte.trim()}
          <p class="vide">Les fautes détectées s'afficheront ici.</p>
        {:else if pret && visibles.length === 0}
          <div class="vide ok">
            <div class="coche">✓</div>
            <p>Aucune faute détectée.</p>
          </div>
        {:else}
          {#each filtrees.slice(0, MAX_FICHES) as e (e.debut + e.regle)}
            {@const i = visibles.indexOf(e)}
            <article id="fiche-{i}" class="fiche f-{e.famille}" class:ouverte={active === i}>
              <button class="tete" onclick={() => activer(i)}>
                <span class="point"></span>
                <span class="extrait">{texte.slice(e.debut, e.fin) || "␣"}</span>
                <span class="categorie">{FAMILLES.find((f) => f.cle === e.famille)?.libelle}</span>
              </button>
              {#if active === i}
                <div class="detail">
                  <p class="message">{e.message}</p>
                  {#if e.suggestions.length}
                    <div class="suggestions">
                      {#each e.suggestions.slice(0, 6) as s}
                        <button class="suggestion" class:unique={e.suggestions.length === 1} onclick={() => choisir(e, s)}>
                          {s || "(supprimer)"}
                        </button>
                      {/each}
                    </div>
                  {/if}
                  <div class="actions-fiche">
                    <button class="lien" onclick={() => ignorer(e)}>Ignorer</button>
                    <span class="source">{e.source} · {e.regle}</span>
                  </div>
                </div>
              {/if}
            </article>
          {/each}
          {#if filtrees.length > MAX_FICHES}
            <p class="vide">… et {filtrees.length - MAX_FICHES} autres.</p>
          {/if}
        {/if}
      </div>
    </section>
  </main>

  <footer class="actions">
    <div class="groupe">
      <button class="bouton secondaire" onclick={corrigerEvident} disabled={!nbEvidentes} title="Ctrl+E">
        Corriger l'évident
      </button>
      <button class="bouton secondaire" disabled title="Arrive avec l'IA">Tout corriger</button>
      <button class="bouton secondaire" disabled title="Arrive avec l'IA">Reformuler ▾</button>
    </div>
    <div class="groupe">
      <button class="bouton secondaire" onclick={copier} disabled={!texte}>Copier</button>
      <button class="bouton principal" onclick={remplacer} disabled={!texte} title="Ctrl+Entrée">Remplacer</button>
    </div>
  </footer>

  <div class="ligne-etat">
    <span>
      {#if pret}
        Grammalecte {moteur.version} · chargé en {Math.round(moteur.dureeChargement)} ms
        {#if dureeAnalyse}· dernière analyse {dureeAnalyse.toFixed(0)} ms{/if}
      {:else}
        Chargement de Grammalecte…
      {/if}
      {#if annonce}<span class="annonce">· {annonce}</span>{/if}
    </span>
    <span>{raccourci ? `Raccourci : ${raccourci}` : ""}{version ? ` · v${version}` : ""}</span>
  </div>
</div>

<style>
  :global(:root) {
    --fond: #f4f6fb;
    --surface: #ffffff;
    --surface-2: #f8f9fd;
    --bord: #e3e7f0;
    --texte: #1b2134;
    --texte-doux: #5d667d;
    --texte-pale: #98a0b3;
    --accent: #4f46e5;
    --accent-doux: #eef0ff;
    --accent-texte: #ffffff;
    --ombre: 0 1px 2px rgba(20, 25, 45, 0.04), 0 4px 16px rgba(20, 25, 45, 0.06);
    --rayon: 14px;
    --f-orthographe: #e5484d;
    --f-grammaire: #3e63dd;
    --f-conjugaison: #8e4ec6;
    --f-typographie: #d97706;
    --f-style: #12a594;
    --police: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root) {
      --fond: #0f121a;
      --surface: #171b26;
      --surface-2: #1c2130;
      --bord: #2a3042;
      --texte: #e7eaf3;
      --texte-doux: #a3abc0;
      --texte-pale: #6b7389;
      --accent: #7c74ff;
      --accent-doux: #25264a;
      --ombre: 0 1px 2px rgba(0, 0, 0, 0.3), 0 6px 20px rgba(0, 0, 0, 0.25);
      --f-orthographe: #ff6b70;
      --f-grammaire: #6f8dff;
      --f-conjugaison: #b78af0;
      --f-typographie: #f0a43a;
      --f-style: #3cc7b4;
      color-scheme: dark;
    }
  }
  :global(*) {
    box-sizing: border-box;
  }
  :global(html, body) {
    margin: 0;
    height: 100%;
    background: var(--fond);
    color: var(--texte);
    font-family: var(--police);
    font-size: 14px;
    -webkit-font-smoothing: antialiased;
  }
  @media (prefers-reduced-motion: reduce) {
    :global(*) {
      transition: none !important;
      animation: none !important;
    }
  }

  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  button:disabled {
    cursor: default;
  }
  button:focus-visible,
  textarea:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    gap: 12px;
    padding: 14px 18px 0;
  }

  /* En-tête */
  header {
    display: flex;
    align-items: center;
    gap: 28px;
  }
  .marque {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .logo {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: linear-gradient(135deg, #6366f1, #8b5cf6 60%, #d946ef);
    color: white;
    font: 800 30px/26px Georgia, serif;
    display: grid;
    place-items: center;
    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.35);
  }
  .nom {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
  }
  nav {
    display: flex;
    gap: 4px;
    background: var(--surface);
    border: 1px solid var(--bord);
    padding: 3px;
    border-radius: 11px;
  }
  .onglet {
    border: 0;
    background: transparent;
    padding: 6px 14px;
    border-radius: 8px;
    color: var(--texte-doux);
    font-weight: 500;
  }
  .onglet.actif {
    background: var(--accent-doux);
    color: var(--accent);
  }
  .onglet:disabled {
    color: var(--texte-pale);
  }
  .etat-entete {
    margin-left: auto;
  }
  .puce {
    font-size: 13px;
    color: var(--texte-doux);
    background: var(--surface);
    border: 1px solid var(--bord);
    padding: 5px 12px;
    border-radius: 999px;
  }
  .puce.ok {
    color: var(--f-style);
  }
  .puce.chargement {
    animation: pulsation 1.2s ease-in-out infinite;
  }
  @keyframes pulsation {
    50% {
      opacity: 0.5;
    }
  }

  /* Bandeau */
  .bandeau {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--accent-doux);
    color: var(--texte);
    border: 1px solid color-mix(in srgb, var(--accent) 20%, transparent);
    animation: apparition 0.2s ease-out;
  }
  .bandeau.alerte {
    background: color-mix(in srgb, var(--f-typographie) 14%, var(--surface));
    border-color: color-mix(in srgb, var(--f-typographie) 35%, transparent);
  }
  .bandeau span {
    flex: 1;
  }
  .fermer {
    border: 0;
    background: transparent;
    font-size: 18px;
    line-height: 1;
    color: var(--texte-doux);
  }
  @keyframes apparition {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }

  /* Volets */
  main {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 14px;
    min-height: 0;
  }
  .volet {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: var(--rayon);
    box-shadow: var(--ombre);
    overflow: hidden;
  }
  .titre-volet {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px 10px;
  }
  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--texte-doux);
  }
  .liens {
    display: flex;
    gap: 14px;
  }
  .lien {
    border: 0;
    background: none;
    padding: 0;
    font-size: 13px;
    color: var(--accent);
  }
  .lien:disabled {
    color: var(--texte-pale);
  }
  .lien:not(:disabled):hover {
    text-decoration: underline;
  }

  /* Éditeur : une zone de saisie transparente posée sur un miroir surligné */
  .editeur {
    position: relative;
    flex: 1;
    min-height: 0;
    margin: 0 6px 6px;
    border-radius: 10px;
    background: var(--surface-2);
  }
  .surface {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 14px 16px;
    border: 0;
    font: 16px/1.65 var(--police);
    letter-spacing: normal;
    white-space: pre-wrap;
    overflow-wrap: break-word;
    word-break: normal;
    overflow-y: auto;
    scrollbar-gutter: stable;
    tab-size: 4;
  }
  .miroir {
    overflow-y: hidden;
    color: transparent;
    pointer-events: none;
  }
  textarea.surface {
    background: transparent;
    color: var(--texte);
    caret-color: var(--accent);
    resize: none;
    outline: none;
  }
  textarea::placeholder {
    color: var(--texte-pale);
  }
  mark {
    color: transparent;
    background: transparent;
    border-radius: 3px;
    text-decoration-thickness: 2px;
    text-underline-offset: 4px;
    text-decoration-skip-ink: none;
    transition: background-color 0.15s;
  }
  mark.f-orthographe {
    text-decoration: underline wavy var(--f-orthographe) 1.5px;
  }
  mark.f-grammaire {
    text-decoration: underline solid var(--f-grammaire) 2px;
  }
  mark.f-conjugaison {
    text-decoration: underline double var(--f-conjugaison) 2px;
  }
  mark.f-typographie {
    text-decoration: underline dotted var(--f-typographie) 2px;
  }
  mark.f-style {
    text-decoration: underline dashed var(--f-style) 1.5px;
  }
  mark.actif {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }

  /* Volet des fautes */
  .pastilles {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 14px 10px;
  }
  .pastilles:empty {
    display: none;
  }
  .pastille {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--bord);
    background: var(--surface);
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12.5px;
    color: var(--texte-doux);
    transition: all 0.15s;
  }
  .pastille b {
    color: var(--texte);
  }
  .pastille.choisie {
    border-color: currentColor;
    background: var(--surface-2);
  }
  .point {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--c);
  }
  .f-orthographe {
    --c: var(--f-orthographe);
  }
  .f-grammaire {
    --c: var(--f-grammaire);
  }
  .f-conjugaison {
    --c: var(--f-conjugaison);
  }
  .f-typographie {
    --c: var(--f-typographie);
  }
  .f-style {
    --c: var(--f-style);
  }
  .pastille.choisie {
    color: var(--c);
  }
  .liste {
    flex: 1;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 0 8px 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .vide {
    color: var(--texte-pale);
    margin: 8px 2px;
  }
  .vide.ok {
    display: grid;
    place-items: center;
    margin-top: 40px;
    color: var(--texte-doux);
  }
  .coche {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 22px;
    color: white;
    background: var(--f-style);
    box-shadow: 0 6px 16px color-mix(in srgb, var(--f-style) 40%, transparent);
  }
  .fiche {
    border: 1px solid var(--bord);
    border-left: 3px solid var(--c);
    border-radius: 10px;
    background: var(--surface);
    transition: box-shadow 0.15s, border-color 0.15s;
  }
  .fiche.ouverte {
    box-shadow: var(--ombre);
    border-color: color-mix(in srgb, var(--c) 45%, var(--bord));
    border-left-color: var(--c);
  }
  .tete {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    border: 0;
    background: none;
    padding: 9px 12px;
    text-align: left;
  }
  .extrait {
    font-weight: 600;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .categorie {
    font-size: 12px;
    color: var(--texte-pale);
  }
  .detail {
    padding: 0 12px 12px 29px;
    animation: apparition 0.15s ease-out;
  }
  .message {
    margin: 0 0 10px;
    color: var(--texte-doux);
    line-height: 1.5;
  }
  .suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }
  .suggestion {
    border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent);
    background: var(--accent-doux);
    color: var(--accent);
    font-weight: 600;
    padding: 5px 12px;
    border-radius: 8px;
    transition: transform 0.1s, filter 0.15s;
  }
  .suggestion.unique {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-texte);
  }
  .suggestion:hover {
    filter: brightness(1.05);
    transform: translateY(-1px);
  }
  .actions-fiche {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .source {
    font-size: 11px;
    color: var(--texte-pale);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Boutons d'action */
  .actions {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .groupe {
    display: flex;
    gap: 8px;
  }
  .bouton {
    border-radius: 10px;
    padding: 9px 18px;
    font-weight: 600;
    border: 1px solid var(--bord);
    transition: all 0.15s;
  }
  .bouton.secondaire {
    background: var(--surface);
    color: var(--texte);
  }
  .bouton.secondaire:not(:disabled):hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .bouton.principal {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-texte);
    padding: 9px 26px;
    box-shadow: 0 4px 12px color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .bouton.principal:not(:disabled):hover {
    filter: brightness(1.08);
  }
  .bouton:disabled {
    opacity: 0.45;
    box-shadow: none;
  }

  .ligne-etat {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: var(--texte-pale);
    padding: 6px 2px 10px;
  }
  .annonce {
    color: var(--f-style);
  }
</style>
