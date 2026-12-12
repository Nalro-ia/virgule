<!--
  Carte d'annonce d'une mise à jour (src-tauri/src/mises_a_jour.rs) : rien ne s'installe
  sans accord. L'installeur est téléchargé, sa signature vérifiée, puis Virgule redémarre.
-->
<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { piegeFocus } from "$lib/accessibilite.ts";

  interface Props {
    version: string;
    versionActuelle: string;
    notes: string | null;
    onfermer: () => void;
  }
  let { version, versionActuelle, notes, onfermer }: Props = $props();

  let etat = $state<"proposee" | "installation" | "erreur">("proposee");
  let erreur = $state("");

  async function installer() {
    etat = "installation";
    try {
      await invoke("maj_installer"); // Virgule redémarre : la suite n'est atteinte qu'en cas d'échec.
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
      etat = "erreur";
    }
  }

  function clavier(e: KeyboardEvent) {
    if (e.key === "Escape" && etat !== "installation") {
      e.preventDefault();
      e.stopPropagation();
      onfermer();
    }
  }
</script>

<svelte:window onkeydowncapture={clavier} />

<div class="voile" role="presentation">
  <div class="carte" role="dialog" aria-modal="true" aria-labelledby="titre-maj" aria-describedby="texte-maj" tabindex="-1" use:piegeFocus>
    <div class="icone" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
        ><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14" /></svg
      >
    </div>
    <h2 id="titre-maj">Nouvelle version disponible</h2>

    {#if etat === "proposee"}
      <p id="texte-maj">
        <strong>Virgule {version}</strong> est prête{versionActuelle ? ` (tu as la ${versionActuelle})` : ""}.
      </p>
      {#if notes}<p class="notes">{notes}</p>{/if}
      <p class="aide">Le fichier est vérifié avant l'installation. Virgule redémarre ensuite tout seul.</p>
      <div class="actions">
        <button class="bouton secondaire" onclick={onfermer}>Plus tard</button>
        <button class="bouton principal" onclick={installer}>Installer et relancer</button>
      </div>
    {:else if etat === "installation"}
      <p id="texte-maj" role="status">Téléchargement et vérification de Virgule {version}…</p>
      <div class="barre" aria-hidden="true"><span></span></div>
    {:else}
      <p id="texte-maj" role="alert">La mise à jour n'a pas pu s'installer : {erreur}</p>
      <div class="actions">
        <button class="bouton secondaire" onclick={onfermer}>Fermer</button>
        <button class="bouton principal" onclick={installer}>Réessayer</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    background: var(--voile);
    z-index: 30;
  }
  .carte {
    width: min(400px, 100%);
    padding: 26px 26px 22px;
    text-align: center;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: 18px;
    box-shadow: var(--ombre-forte);
    animation: apparition 0.2s ease-out;
  }
  .carte:focus {
    outline: none;
  }
  .icone {
    width: 46px;
    height: 46px;
    margin: 0 auto 12px;
    display: grid;
    place-items: center;
    border-radius: 14px;
    color: var(--accent-texte);
    background: var(--accent);
  }
  .icone svg {
    width: 24px;
    height: 24px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 18px;
  }
  p {
    margin: 0 0 10px;
    line-height: 1.5;
  }
  .notes,
  .aide {
    color: var(--texte-doux);
    font-size: 13px;
  }
  .actions {
    display: flex;
    justify-content: center;
    gap: 10px;
    margin-top: 18px;
  }
  .barre {
    height: 6px;
    margin: 16px 0 4px;
    border-radius: 3px;
    overflow: hidden;
    background: var(--bord);
  }
  .barre span {
    display: block;
    width: 40%;
    height: 100%;
    border-radius: 3px;
    background: var(--accent);
    animation: defile 1.2s ease-in-out infinite;
  }
  @keyframes defile {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .barre span {
      animation: none;
      width: 100%;
    }
  }
</style>
