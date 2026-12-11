<!--
  Fenêtre principale de Virgule : texte à gauche, fautes à droite, actions en bas.
  La logique de correction est dans src/lib/correction (testée sans fenêtre) ; cette
  page relie l'interface, la partie Rust et le moteur.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { listen } from "@tauri-apps/api/event";

  import Editeur from "$lib/composants/Editeur.svelte";
  import Fiche from "$lib/composants/Fiche.svelte";
  import Reglages from "$lib/composants/Reglages.svelte";
  import { configuration, dansTauri } from "$lib/reglages.svelte.ts";
  import { SourceGrammalecte } from "$lib/correction/grammalecte.ts";
  import { FAMILLES, fusionner, type Famille, type Signalement } from "$lib/correction/signalement.ts";
  import { appliquer, evidentes } from "$lib/correction/corrections.ts";
  import { cleOccurrence, filtrer } from "$lib/correction/filtres.ts";
  import { plagesModifiees } from "$lib/correction/differences.ts";
  import { Historique } from "$lib/correction/historique.ts";

  const MAX_FICHES = 80;
  const DELAI_ANALYSE_MS = 250;
  const MAX_PASSES_EVIDENT = 5;

  const grammalecte = new SourceGrammalecte();
  const historique = new Historique();

  type EtatMoteur = "chargement" | "pret" | "veille" | "erreur";

  let texte = $state("");
  let origine = $state("");
  let signalements = $state<Signalement[]>([]);
  let occurrencesIgnorees = $state(new Set<string>());
  let filtre = $state<Famille | null>(null);
  /** Fiche dépliée, repérée par sa faute (position et règle) : elle se referme d'elle-même si le texte change. */
  let activeCle = $state<string | null>(null);
  let etatMoteur = $state<EtatMoteur>("chargement");
  let dureeAnalyse = $state(0);
  let version = $state("");
  let enPause = $state(false);
  let reglagesOuverts = $state(false);
  let bandeau = $state<{ nature: "info" | "alerte"; message: string } | null>(null);
  let annonce = $state("");
  /** Incrémenté à chaque changement de l'historique, pour rafraîchir les boutons Annuler et Rétablir. */
  let versionHistorique = $state(0);

  let editeur: Editeur;
  let minuterieAnalyse: ReturnType<typeof setTimeout> | undefined;
  let minuterieAnnonce: ReturnType<typeof setTimeout> | undefined;
  let minuterieLiberation: ReturnType<typeof setTimeout> | undefined;
  /** Texte au début de la frappe en cours, mémorisé dans l'historique à la première touche. */
  let texteAvantFrappe = "";
  let frappeEnCours = false;

  const raccourci = $derived(configuration.reglages.raccourci);
  const cleFiche = (s: Signalement) => `${s.debut}:${s.fin}:${s.regle}`;
  const visibles = $derived(
    filtrer(signalements, texte, {
      dictionnaire: configuration.motsConnus,
      reglesIgnorees: configuration.reglesIgnorees,
      occurrencesIgnorees,
    }),
  );
  const filtrees = $derived(filtre ? visibles.filter((s) => s.famille === filtre) : visibles);
  const nbEvidentes = $derived(evidentes(visibles).length);
  const compte = $derived(
    Object.fromEntries(FAMILLES.map((f) => [f.cle, visibles.filter((s) => s.famille === f.cle).length])),
  );
  const modifie = $derived(origine !== "" && texte !== origine);
  const modifications = $derived(plagesModifiees(origine, texte));
  const active = $derived(activeCle === null ? null : visibles.findIndex((s) => cleFiche(s) === activeCle));
  const peutAnnuler = $derived.by(() => {
    void versionHistorique; // l'historique n'est pas réactif : ce compteur signale ses changements
    return historique.peutAnnuler || frappeEnCours;
  });
  const peutRetablir = $derived.by(() => {
    void versionHistorique;
    return historique.peutRetablir;
  });

  // Thème : appliqué à <html>, voir src/app.css.
  $effect(() => {
    document.documentElement.dataset.theme = configuration.reglages.theme;
  });

  // Typographie stricte : les options du moteur changent, le texte est réanalysé.
  $effect(() => {
    const typographieStricte = configuration.reglages.typographie_stricte;
    grammalecte.definirReglages({ typographieStricte }).then(() => analyser());
  });

  function annoncer(message: string) {
    annonce = message;
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(() => (annonce = ""), 4000);
  }

  async function analyser() {
    const instantane = texte;
    if (!instantane.trim()) {
      signalements = [];
      return;
    }
    if (!grammalecte.chargee) etatMoteur = "chargement";
    try {
      const r = await grammalecte.analyser(instantane);
      etatMoteur = "pret";
      if (instantane !== texte) return; // texte modifié entre-temps : une autre analyse suit
      // Une seule source pour l'instant ; les règles Virgule et l'IA s'ajouteront ici.
      signalements = fusionner([r.signalements]);
      if (r.nouveaux) dureeAnalyse = r.duree;
      if (filtre && compte[filtre] === 0) filtre = null;
    } catch (e) {
      if (String(e).includes("Moteur arrêté")) return; // libéré pendant l'analyse
      etatMoteur = "erreur";
      bandeau = { nature: "alerte", message: `Le moteur de correction a rencontré une erreur : ${e}` };
    }
  }

  function surSaisie() {
    if (!frappeEnCours) {
      historique.memoriser({ texte: texteAvantFrappe, curseur: editeur.curseur() });
      frappeEnCours = true;
      versionHistorique++;
    }
    clearTimeout(minuterieAnalyse);
    minuterieAnalyse = setTimeout(() => {
      frappeEnCours = false;
      texteAvantFrappe = texte;
      analyser();
    }, DELAI_ANALYSE_MS);
  }

  /** Remplace le texte par programme (correction, annulation) et le réanalyse. */
  async function changerTexte(nouveau: string, curseur?: number, memoriser = true) {
    if (memoriser) historique.memoriser({ texte, curseur: editeur.curseur() });
    clearTimeout(minuterieAnalyse);
    frappeEnCours = false;
    texte = nouveau;
    texteAvantFrappe = nouveau;
    versionHistorique++;
    await tick();
    if (curseur !== undefined) editeur.selectionner(curseur);
    await analyser();
  }

  async function ouvrirTexte(nouveau: string) {
    texte = nouveau;
    origine = nouveau;
    texteAvantFrappe = nouveau;
    occurrencesIgnorees = new Set();
    filtre = null;
    activeCle = null;
    signalements = [];
    historique.vider();
    versionHistorique++;
    await tick();
    editeur?.focaliser();
    await analyser();
  }

  /** Texte tapé à la main : l'état d'avant la première correction sert d'original. */
  function fixerOrigine() {
    if (!origine) origine = texte;
  }

  async function choisir(s: Signalement, suggestion: string) {
    activeCle = null;
    fixerOrigine();
    await changerTexte(appliquer(texte, [{ debut: s.debut, fin: s.fin, par: suggestion }]), s.debut + suggestion.length);
  }

  function ignorer(s: Signalement) {
    occurrencesIgnorees = new Set([...occurrencesIgnorees, cleOccurrence(s, texte)]);
    activeCle = null;
  }

  async function ignorerRegle(s: Signalement) {
    activeCle = null;
    await configuration.ignorerRegle(s.regle);
    annoncer("Règle désactivée (réactivable dans les réglages).");
  }

  async function ajouterMot(s: Signalement) {
    const mot = texte.slice(s.debut, s.fin);
    activeCle = null;
    await configuration.ajouterMot(mot);
    annoncer(`« ${mot} » ajouté au dictionnaire.`);
  }

  async function corrigerEvident() {
    let total = 0;
    if (nbEvidentes) fixerOrigine();
    historique.memoriser({ texte, curseur: editeur.curseur() });
    // Plusieurs passes : une correction peut en révéler une autre.
    for (let passe = 0; passe < MAX_PASSES_EVIDENT; passe++) {
      const lot = evidentes(visibles);
      if (!lot.length) break;
      total += lot.length;
      await changerTexte(
        appliquer(texte, lot.map((s) => ({ debut: s.debut, fin: s.fin, par: s.suggestions[0] }))),
        undefined,
        false,
      );
    }
    annoncer(total ? `${total} correction${total > 1 ? "s" : ""} appliquée${total > 1 ? "s" : ""}.` : "Rien d'évident à corriger.");
  }

  async function annuler() {
    if (frappeEnCours) {
      clearTimeout(minuterieAnalyse);
      frappeEnCours = false;
    }
    const etat = historique.annuler({ texte, curseur: editeur.curseur() });
    if (etat) await changerTexte(etat.texte, etat.curseur, false);
  }

  async function retablir() {
    const etat = historique.retablir({ texte, curseur: editeur.curseur() });
    if (etat) await changerTexte(etat.texte, etat.curseur, false);
  }

  async function revenirOrigine() {
    await changerTexte(origine);
    annoncer("Texte d'origine rétabli.");
  }

  async function effacer() {
    await changerTexte("");
    origine = "";
    editeur.focaliser();
  }

  async function copier() {
    try {
      if (dansTauri) await invoke("copier", { texte });
      else await navigator.clipboard.writeText(texte);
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

  async function basculerPause() {
    if (dansTauri) enPause = await invoke<boolean>("mettre_en_pause");
  }

  function basculerFiche(i: number) {
    const s = visibles[i];
    activeCle = active === i ? null : cleFiche(s);
    if (activeCle !== null && s) editeur.selectionner(s.debut, s.fin);
  }

  /** Le curseur dans le texte désigne la fiche de la faute qu'il touche. */
  function suivreCurseur(position: number) {
    const i = visibles.findIndex((s) => position >= s.debut && position <= s.fin);
    if (i < 0) return;
    if (filtre && visibles[i].famille !== filtre) filtre = null;
    activeCle = cleFiche(visibles[i]);
    document.getElementById(`fiche-${i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /** Fenêtre fermée depuis un moment : le moteur est arrêté pour rendre sa mémoire. */
  function planifierLiberation() {
    clearTimeout(minuterieLiberation);
    const minutes = configuration.reglages.liberation_memoire_minutes;
    if (!minutes) return;
    minuterieLiberation = setTimeout(() => {
      grammalecte.liberer();
      etatMoteur = "veille";
    }, minutes * 60_000);
  }

  function clavier(e: KeyboardEvent) {
    if (reglagesOuverts) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const touche = e.key.toLowerCase();
    if (ctrl && e.key === "Enter") {
      e.preventDefault();
      if (texte && dansTauri) remplacer();
    } else if (ctrl && touche === "e") {
      e.preventDefault();
      corrigerEvident();
    } else if (ctrl && touche === "z" && !e.shiftKey) {
      e.preventDefault();
      annuler();
    } else if (ctrl && (touche === "y" || (touche === "z" && e.shiftKey))) {
      e.preventDefault();
      retablir();
    } else if (ctrl && e.key === ",") {
      e.preventDefault();
      reglagesOuverts = true;
    } else if (e.key === "Escape" && dansTauri) {
      invoke("masquer");
    }
  }

  onMount(() => {
    const debranchements: (() => void)[] = [];
    const ecouter = async <T,>(nom: string, action: (charge: T) => void) => {
      if (dansTauri) debranchements.push(await listen<T>(nom, (ev) => action(ev.payload)));
    };

    (async () => {
      await configuration.charger();
      if (dansTauri) {
        const i = await invoke<{ erreur_raccourci: string | null; version: string; en_pause: boolean }>("infos");
        version = i.version;
        enPause = i.en_pause;
        bandeau = i.erreur_raccourci
          ? { nature: "alerte", message: `${i.erreur_raccourci} Choisis-en un autre dans les réglages.` }
          : { nature: "info", message: `Virgule reste actif en arrière-plan. Sélectionne un texte dans n'importe quelle application, puis ${raccourci}.` };
      } else {
        bandeau = { nature: "info", message: "Mode navigateur : colle ou écris un texte pour l'analyser." };
      }

      await ecouter<{ texte: string | null; terminal: boolean }>("capture", ({ texte: capture, terminal }) => {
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
      });
      await ecouter("fenetre-masquee", planifierLiberation);
      await ecouter("fenetre-montree", () => {
        clearTimeout(minuterieLiberation);
        if (!grammalecte.chargee) grammalecte.demarrer().then(() => (etatMoteur = "pret"));
      });
      await ecouter("ouvrir-reglages", () => (reglagesOuverts = true));
      await ecouter<boolean>("pause", (p) => (enPause = p));
    })();

    grammalecte
      .demarrer()
      .then(() => {
        etatMoteur = "pret";
        analyser();
      })
      .catch((e) => {
        etatMoteur = "erreur";
        bandeau = { nature: "alerte", message: `Le moteur de correction n'a pas pu démarrer : ${e}` };
      });

    return () => debranchements.forEach((d) => d());
  });
</script>

<svelte:window onkeydown={clavier} />

<div class="app">
  <header>
    <div class="marque">
      <img class="logo" src="/logo.svg" alt="" />
      <span class="nom">Virgule</span>
    </div>
    <nav aria-label="Modes">
      <button class="onglet actif" aria-current="page">Correction</button>
      <button class="onglet" disabled title="Arrive à l'étape 4">Outils</button>
      <button class="onglet" disabled title="Arrive à l'étape 2">IA</button>
    </nav>
    <div class="droite">
      {#if etatMoteur === "chargement"}
        <span class="puce chargement">Chargement du moteur…</span>
      {:else if !texte.trim()}
        <span class="puce">Texte vide</span>
      {:else if visibles.length === 0}
        <span class="puce ok">Aucune faute</span>
      {:else}
        <span class="puce">{visibles.length} à vérifier{nbEvidentes ? ` · ${nbEvidentes} évidente${nbEvidentes > 1 ? "s" : ""}` : ""}</span>
      {/if}
      {#if dansTauri}
        <button
          class="icone"
          class:enpause={enPause}
          onclick={basculerPause}
          aria-pressed={enPause}
          title={enPause ? "Reprendre (le raccourci est en pause)" : "Mettre le raccourci en pause"}
          aria-label={enPause ? "Reprendre" : "Mettre en pause"}
        >
          {#if enPause}
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M6 4.5v11l9-5.5z" /></svg>
          {:else}
            <svg viewBox="0 0 20 20" fill="currentColor"><rect x="5" y="4" width="3.5" height="12" rx="1" /><rect x="11.5" y="4" width="3.5" height="12" rx="1" /></svg>
          {/if}
        </button>
      {/if}
      <button class="icone" onclick={() => (reglagesOuverts = true)} title="Réglages (Ctrl+,)" aria-label="Réglages">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="10" cy="10" r="2.6" />
          <path
            d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"
          />
        </svg>
      </button>
    </div>
  </header>

  {#if enPause}
    <div class="bandeau alerte" role="status">
      <span>Raccourci en pause : {raccourci} est rendu aux autres applications.</span>
      <button class="lien" onclick={basculerPause}>Reprendre</button>
    </div>
  {:else if bandeau}
    <div class="bandeau {bandeau.nature}" role="status">
      <span>{bandeau.message}</span>
      <button class="fermer" onclick={() => (bandeau = null)} aria-label="Fermer le message">×</button>
    </div>
  {/if}

  <main>
    <section class="volet">
      <div class="titre-volet">
        <h2>Texte</h2>
        <div class="liens">
          <button class="mini" onclick={annuler} disabled={!peutAnnuler} title="Annuler (Ctrl+Z)" aria-label="Annuler">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              ><path d="M7 5L3.5 8.5 7 12" /><path d="M4 8.5h7.5a4.5 4.5 0 010 9H9" /></svg
            >
          </button>
          <button class="mini" onclick={retablir} disabled={!peutRetablir} title="Rétablir (Ctrl+Y)" aria-label="Rétablir">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              ><path d="M13 5l3.5 3.5L13 12" /><path d="M16 8.5H8.5a4.5 4.5 0 000 9H11" /></svg
            >
          </button>
          <button class="lien" onclick={revenirOrigine} disabled={!modifie}>Revenir à l'original</button>
          <button class="lien" onclick={effacer} disabled={!texte}>Tout effacer</button>
        </div>
      </div>
      <Editeur
        bind:this={editeur}
        bind:texte
        signalements={visibles}
        {active}
        {modifications}
        placeholder="Sélectionne un texte dans une application et appuie sur {raccourci}, ou écris directement ici."
        onsaisie={surSaisie}
        oncurseur={suivreCurseur}
      />
    </section>

    <section class="volet fautes">
      <div class="titre-volet">
        <h2>À corriger</h2>
        {#if modifications.length}
          <span class="legende"><span class="echantillon"></span>modifié</span>
        {/if}
      </div>
      <div class="pastilles">
        {#each FAMILLES as f}
          {#if compte[f.cle]}
            <button
              class="pastille f-{f.cle}"
              class:choisie={filtre === f.cle}
              onclick={() => (filtre = filtre === f.cle ? null : f.cle)}
              aria-pressed={filtre === f.cle}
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
        {:else if etatMoteur === "pret" && visibles.length === 0}
          <div class="vide ok">
            <div class="coche">✓</div>
            <p>Aucune faute détectée.</p>
          </div>
        {:else}
          {#each filtrees.slice(0, MAX_FICHES) as s (cleFiche(s))}
            {@const i = visibles.indexOf(s)}
            <Fiche
              id="fiche-{i}"
              signalement={s}
              extrait={texte.slice(s.debut, s.fin)}
              ouverte={active === i}
              onbasculer={() => basculerFiche(i)}
              onchoisir={(x) => choisir(s, x)}
              onignorer={() => ignorer(s)}
              onignorerRegle={() => ignorerRegle(s)}
              onajouterMot={() => ajouterMot(s)}
            />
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
      <button class="bouton secondaire" onclick={corrigerEvident} disabled={!nbEvidentes} title="Ctrl+E">Corriger l'évident</button>
      <button class="bouton secondaire" disabled title="Arrive avec l'IA (étape 2)">Tout corriger</button>
      <button class="bouton secondaire" disabled title="Arrive avec l'IA (étape 2)">Reformuler ▾</button>
    </div>
    <div class="groupe">
      <button class="bouton secondaire" onclick={copier} disabled={!texte}>Copier</button>
      {#if dansTauri}
        <button class="bouton principal" onclick={remplacer} disabled={!texte} title="Ctrl+Entrée">Remplacer</button>
      {/if}
    </div>
  </footer>

  <div class="ligne-etat">
    <span>
      {#if etatMoteur === "pret"}
        Grammalecte {grammalecte.version} · chargé en {Math.round(grammalecte.dureeChargement)} ms
        {#if dureeAnalyse}· dernière analyse {dureeAnalyse.toFixed(0)} ms{/if}
      {:else if etatMoteur === "veille"}
        Moteur en veille (mémoire libérée) · il se recharge à la prochaine analyse
      {:else if etatMoteur === "erreur"}
        Moteur indisponible
      {:else}
        Chargement de Grammalecte…
      {/if}
      {#if configuration.dictionnaire.length}· {configuration.dictionnaire.length} mot{configuration.dictionnaire.length > 1 ? "s" : ""} perso{/if}
      <span class="annonce" role="status">{annonce ? `· ${annonce}` : ""}</span>
    </span>
    <span>{dansTauri ? `Raccourci : ${raccourci}` : "Mode navigateur"}{version ? ` · v${version}` : ""}</span>
  </div>
</div>

{#if reglagesOuverts}
  <Reglages onfermer={() => (reglagesOuverts = false)} />
{/if}

<style>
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
    border-radius: 9px;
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
  .droite {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .puce {
    font-size: 13px;
    color: var(--texte-doux);
    background: var(--surface);
    border: 1px solid var(--bord);
    padding: 5px 12px;
    border-radius: 999px;
    margin-right: 4px;
  }
  .puce.ok {
    color: var(--succes);
  }
  .puce.chargement {
    animation: pulsation 1.2s ease-in-out infinite;
  }
  @keyframes pulsation {
    50% {
      opacity: 0.5;
    }
  }
  .icone.enpause {
    color: var(--f-typographie);
    border-color: var(--f-typographie);
  }

  /* Bandeau */
  .bandeau {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--accent-doux);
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
    padding: 10px 16px 8px;
    min-height: 44px;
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
    align-items: center;
    gap: 14px;
  }
  .mini {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    margin-right: -10px;
    border: 0;
    border-radius: 7px;
    background: none;
    color: var(--texte-doux);
  }
  .mini:not(:disabled):hover {
    background: var(--surface-2);
    color: var(--accent);
  }
  .mini:disabled {
    color: var(--texte-pale);
    opacity: 0.6;
  }
  .mini svg {
    width: 17px;
    height: 17px;
  }
  .mini + .lien {
    margin-left: 12px;
  }
  .legende {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--texte-pale);
  }
  .echantillon {
    width: 14px;
    height: 10px;
    border-radius: 3px;
    background: var(--modifie);
    border: 1px solid color-mix(in srgb, var(--succes) 40%, transparent);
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
    border-color: var(--c);
    color: var(--c);
    background: var(--surface-2);
  }
  .point {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--c);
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
    background: var(--succes);
    box-shadow: 0 6px 16px color-mix(in srgb, var(--succes) 40%, transparent);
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

  .ligne-etat {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    font-size: 12px;
    color: var(--texte-pale);
    padding: 6px 2px 10px;
  }
  .annonce {
    color: var(--succes);
  }
</style>
