<!-- Panneau des réglages : général, correction, dictionnaire, apparence. -->
<script lang="ts">
  import { configuration, dansTauri, type Theme } from "$lib/reglages.svelte.ts";

  interface Props {
    onfermer: () => void;
  }
  let { onfermer }: Props = $props();

  type Section = "general" | "correction" | "dictionnaire" | "apparence";
  const SECTIONS: { cle: Section; libelle: string }[] = [
    { cle: "general", libelle: "Général" },
    { cle: "correction", libelle: "Correction" },
    { cle: "dictionnaire", libelle: "Dictionnaire" },
    { cle: "apparence", libelle: "Apparence" },
  ];
  const THEMES: { cle: Theme; libelle: string }[] = [
    { cle: "systeme", libelle: "Comme Windows" },
    { cle: "clair", libelle: "Clair" },
    { cle: "sombre", libelle: "Sombre" },
  ];
  const LIBERATION: { minutes: number; libelle: string }[] = [
    { minutes: 0, libelle: "Jamais" },
    { minutes: 5, libelle: "Après 5 minutes" },
    { minutes: 10, libelle: "Après 10 minutes" },
    { minutes: 30, libelle: "Après 30 minutes" },
  ];

  let section = $state<Section>("general");
  let erreur = $state("");
  let enregistrement = $state("");
  let captureRaccourci = $state(false);
  let nouveauMot = $state("");
  let filtreMots = $state("");

  const r = $derived(configuration.reglages);
  const motsAffiches = $derived(
    configuration.dictionnaire.filter((m) => m.toLowerCase().includes(filtreMots.trim().toLowerCase())),
  );

  async function modifier(action: () => Promise<void>, message = "Enregistré.") {
    erreur = "";
    try {
      await action();
      enregistrement = message;
      setTimeout(() => (enregistrement = ""), 2000);
    } catch (e) {
      erreur = String(e);
    }
  }

  /** Nom d'une touche au format attendu par la partie Rust (« R », « 5 », « F9 », « Space »). */
  function nomTouche(e: KeyboardEvent): string | null {
    if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
    if (/^Digit[0-9]$/.test(e.code)) return e.code.slice(5);
    if (/^F([1-9]|1[0-2])$/.test(e.code)) return e.code;
    if (e.code === "Space") return "Space";
    return null;
  }

  function capturer(e: KeyboardEvent) {
    if (!captureRaccourci) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      captureRaccourci = false;
      return;
    }
    const touche = nomTouche(e);
    if (!touche) return; // modificateur seul : on attend la touche principale
    if (!e.ctrlKey && !e.altKey) {
      erreur = "Le raccourci doit contenir Ctrl ou Alt.";
      return;
    }
    const libelle = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", touche].filter(Boolean).join("+");
    captureRaccourci = false;
    modifier(() => configuration.modifier({ raccourci: libelle }), `Raccourci enregistré : ${libelle}.`);
  }

  function ajouterMot(e: SubmitEvent) {
    e.preventDefault();
    const mot = nouveauMot.trim();
    if (!mot) return;
    nouveauMot = "";
    modifier(() => configuration.ajouterMot(mot), `« ${mot} » ajouté.`);
  }

  function clavier(e: KeyboardEvent) {
    if (captureRaccourci) capturer(e);
    else if (e.key === "Escape") {
      e.stopPropagation();
      onfermer();
    }
  }
</script>

<svelte:window onkeydowncapture={clavier} />

<div class="voile" role="presentation" onclick={onfermer}></div>
<div class="panneau" role="dialog" aria-modal="true" aria-labelledby="titre-reglages">
  <header>
    <h2 id="titre-reglages">Réglages</h2>
    <button class="icone" onclick={onfermer} aria-label="Fermer les réglages">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"
        ><path d="M5 5l10 10M15 5L5 15" /></svg
      >
    </button>
  </header>

  <div class="corps">
    <nav aria-label="Sections des réglages">
      {#each SECTIONS as s}
        <button class:actif={section === s.cle} onclick={() => (section = s.cle)}>{s.libelle}</button>
      {/each}
    </nav>

    <div class="contenu">
      {#if section === "general"}
        <section>
          <h3>Raccourci</h3>
          <p class="aide">Sélectionne un texte dans n'importe quelle application, puis appuie sur ce raccourci.</p>
          <div class="ligne">
            <kbd class:attente={captureRaccourci}>{captureRaccourci ? "Appuie sur la combinaison…" : r.raccourci}</kbd>
            <button class="bouton secondaire" onclick={() => ((captureRaccourci = !captureRaccourci), (erreur = ""))} disabled={!dansTauri}>
              {captureRaccourci ? "Annuler" : "Modifier"}
            </button>
          </div>
          <p class="aide">Ctrl+C et Ctrl+V restent ceux de Windows : Virgule les utilise seulement pour copier ta sélection et coller le résultat.</p>
        </section>
        <section>
          <h3>Mémoire</h3>
          <p class="aide">
            Fenêtre fermée, Virgule peut libérer la mémoire du moteur de correction (environ 100 Mo). Il se recharge en une
            seconde à la prochaine utilisation.
          </p>
          <select
            value={r.liberation_memoire_minutes}
            onchange={(e) => modifier(() => configuration.modifier({ liberation_memoire_minutes: Number(e.currentTarget.value) }))}
            aria-label="Libérer la mémoire"
          >
            {#each LIBERATION as l}<option value={l.minutes}>{l.libelle}</option>{/each}
          </select>
        </section>
      {:else if section === "correction"}
        <section>
          <h3>Typographie stricte</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.typographie_stricte}
              onchange={(e) => modifier(() => configuration.modifier({ typographie_stricte: e.currentTarget.checked }))}
            />
            Signaler aussi l'apostrophe droite (') et les espaces insécables manquantes
          </label>
          <p class="aide">Utile pour un texte destiné à l'impression ; inutile dans un message courant.</p>
        </section>
        <section>
          <h3>Règles désactivées</h3>
          {#if r.regles_ignorees.length}
            <ul class="liste">
              {#each r.regles_ignorees as regle}
                <li>
                  <code>{regle}</code>
                  <button class="lien" onclick={() => modifier(() => configuration.reactiverRegle(regle), "Règle réactivée.")}>Réactiver</button>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="aide">Aucune. Dans une fiche, « Ne plus signaler cette règle » l'ajoute ici.</p>
          {/if}
        </section>
      {:else if section === "dictionnaire"}
        <section>
          <h3>Dictionnaire personnel</h3>
          <p class="aide">
            Mots acceptés tels quels (noms propres, termes de métier…). Un mot écrit en minuscules est aussi accepté avec une
            majuscule initiale.
          </p>
          <form class="ligne" onsubmit={ajouterMot}>
            <input type="text" bind:value={nouveauMot} placeholder="Nouveau mot" aria-label="Nouveau mot" />
            <button class="bouton secondaire" type="submit" disabled={!nouveauMot.trim()}>Ajouter</button>
          </form>
          {#if configuration.dictionnaire.length > 8}
            <input class="recherche" type="search" bind:value={filtreMots} placeholder="Rechercher…" aria-label="Rechercher un mot" />
          {/if}
          {#if configuration.dictionnaire.length}
            <ul class="liste">
              {#each motsAffiches as mot (mot)}
                <li>
                  <span>{mot}</span>
                  <button class="lien" onclick={() => modifier(() => configuration.retirerMot(mot), `« ${mot} » retiré.`)}>Retirer</button>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="aide">Vide pour l'instant.</p>
          {/if}
        </section>
      {:else}
        <section>
          <h3>Thème</h3>
          <div class="choix" role="radiogroup" aria-label="Thème">
            {#each THEMES as t}
              <button
                role="radio"
                aria-checked={r.theme === t.cle}
                class:choisi={r.theme === t.cle}
                onclick={() => modifier(() => configuration.modifier({ theme: t.cle }))}>{t.libelle}</button
              >
            {/each}
          </div>
        </section>
      {/if}

      <p class="retour" role="status">
        {#if erreur}<span class="erreur">{erreur}</span>{:else}{enregistrement}{/if}
      </p>
    </div>
  </div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    background: var(--voile);
    animation: fondu 0.15s ease-out;
    z-index: 10;
  }
  @keyframes fondu {
    from {
      opacity: 0;
    }
  }
  .panneau {
    position: fixed;
    inset: 50% auto auto 50%;
    transform: translate(-50%, -50%);
    width: min(720px, calc(100vw - 40px));
    height: min(520px, calc(100vh - 40px));
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: 18px;
    box-shadow: var(--ombre-forte);
    z-index: 11;
    animation: apparition 0.18s ease-out;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 18px 12px 22px;
    border-bottom: 1px solid var(--bord);
  }
  h2 {
    margin: 0;
    font-size: 17px;
  }
  .corps {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 170px 1fr;
  }
  nav {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px;
    border-right: 1px solid var(--bord);
  }
  nav button {
    text-align: left;
    border: 0;
    background: none;
    padding: 8px 12px;
    border-radius: 8px;
    color: var(--texte-doux);
    font-weight: 500;
  }
  nav button.actif {
    background: var(--accent-doux);
    color: var(--accent);
  }
  .contenu {
    overflow-y: auto;
    padding: 6px 22px 12px;
    display: flex;
    flex-direction: column;
  }
  section {
    padding: 12px 0;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 14px;
  }
  .aide {
    margin: 4px 0 10px;
    color: var(--texte-doux);
    font-size: 13px;
    line-height: 1.5;
  }
  .ligne {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  kbd {
    font: 600 14px var(--police);
    padding: 8px 14px;
    border: 1px solid var(--bord);
    border-bottom-width: 3px;
    border-radius: 9px;
    background: var(--surface-2);
    min-width: 140px;
    text-align: center;
  }
  kbd.attente {
    color: var(--accent);
    border-color: var(--accent);
  }
  input[type="text"],
  input[type="search"],
  select {
    font: inherit;
    color: inherit;
    background: var(--surface-2);
    border: 1px solid var(--bord);
    border-radius: 9px;
    padding: 8px 12px;
  }
  input[type="text"] {
    flex: 1;
  }
  .recherche {
    width: 100%;
    margin-top: 10px;
  }
  .case {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    line-height: 1.4;
  }
  .case input {
    margin-top: 3px;
    accent-color: var(--accent);
  }
  .liste {
    list-style: none;
    margin: 10px 0 0;
    padding: 0;
    border: 1px solid var(--bord);
    border-radius: 10px;
    max-height: 220px;
    overflow-y: auto;
  }
  .liste li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 7px 12px;
  }
  .liste li + li {
    border-top: 1px solid var(--bord);
  }
  code {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .choix {
    display: inline-flex;
    gap: 4px;
    padding: 3px;
    border: 1px solid var(--bord);
    border-radius: 11px;
    background: var(--surface-2);
  }
  .choix button {
    border: 0;
    background: none;
    padding: 7px 14px;
    border-radius: 8px;
    color: var(--texte-doux);
  }
  .choix button.choisi {
    background: var(--surface);
    color: var(--accent);
    box-shadow: var(--ombre);
    font-weight: 600;
  }
  .retour {
    margin: auto 0 0;
    min-height: 20px;
    font-size: 13px;
    color: var(--succes);
  }
  .erreur {
    color: var(--f-orthographe);
  }
</style>
