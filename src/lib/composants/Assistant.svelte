<!--
  Assistant de premier lancement (cahier des charges, 6.3) : présentation, raccourci,
  détection du matériel, choix de l'IA (installation guidée d'Ollama et du modèle).
  Peut être relancé depuis les réglages.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { piegeFocus } from "$lib/accessibilite.ts";
  import { configuration, dansTauri } from "$lib/reglages.svelte.ts";
  import { chargerCatalogue, detecterMateriel, listerModeles, ouvrirPageOllama } from "$lib/ia/client.ts";
  import { PALIERS, memoireGraphique, memoireVive, palier, type Catalogue, type Materiel } from "$lib/ia/materiel.ts";
  import ChoixModele from "./ChoixModele.svelte";

  interface Props {
    onterminer: () => void;
  }
  let { onterminer }: Props = $props();

  const ETAPES = ["Bienvenue", "Raccourci", "Ordinateur", "IA", "Prêt"] as const;
  let etape = $state(0);
  let materiel = $state<Materiel | null>(null);
  let catalogue = $state<Catalogue | null>(null);
  let detection = $state<"en-cours" | "faite">("en-cours");
  /** État d'Ollama : absent du disque, installé mais arrêté, ou qui répond. */
  let ollama = $state<"verification" | "absent" | "arrete" | "pret">("verification");
  let installes = $state<string[]>([]);

  const ria = $derived(configuration.reglages.ia);
  const lePalier = $derived(materiel ? palier(materiel) : null);

  async function verifierOllama() {
    ollama = "verification";
    try {
      installes = await listerModeles("ollama", ria.adresse_ollama);
      ollama = "pret";
    } catch {
      installes = [];
      ollama = materiel && !materiel.ollama_installe ? "absent" : "arrete";
    }
  }

  async function choisir(nom: string) {
    await configuration.modifierIa({ fournisseur: "ollama", modele_ollama: nom });
  }

  async function terminer() {
    await configuration.modifier({ assistant_vu: true });
    onterminer();
  }

  function clavier(e: KeyboardEvent) {
    // L'assistant capte le clavier : les raccourcis de la fenêtre principale attendent.
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      terminer();
    }
  }

  onMount(async () => {
    [materiel, catalogue] = await Promise.all([detecterMateriel().catch(() => null), chargerCatalogue()]);
    detection = "faite";
    await verifierOllama();
  });
</script>

<svelte:window onkeydowncapture={clavier} />

<div class="voile" role="presentation"></div>
<div class="panneau" role="dialog" aria-modal="true" aria-labelledby="titre-assistant" tabindex="-1" use:piegeFocus>
  <ol class="etapes" aria-label="Étapes">
    {#each ETAPES as nom, i}
      <li class:faite={i < etape} class:courante={i === etape} aria-current={i === etape ? "step" : undefined}>{nom}</li>
    {/each}
  </ol>

  <div class="contenu">
    {#if etape === 0}
      <img class="logo" src="/logo.svg" alt="" />
      <h2 id="titre-assistant">Bienvenue dans Virgule</h2>
      <p>Virgule corrige l'orthographe, la grammaire et la conjugaison de tes textes, dans n'importe quelle application.</p>
      <ul class="points">
        <li><b>La correction locale</b> fonctionne tout de suite, sans Internet.</li>
        <li><b>Une IA</b>, sur ton ordinateur ou en ligne, peut relire et reformuler tes textes.</li>
        <li><b>Rien n'est envoyé</b> sans que tu l'aies choisi. Aucune télémétrie.</li>
      </ul>
    {:else if etape === 1}
      <h2 id="titre-assistant">Ton raccourci</h2>
      <p>Sélectionne un texte dans n'importe quelle application, puis appuie sur :</p>
      <kbd class="grand">{configuration.reglages.raccourci}</kbd>
      <p>La fenêtre de Virgule s'ouvre avec ton texte. Une fois corrigé, <b>Remplacer</b> (Ctrl+Entrée) le remet à sa place.</p>
      <p class="aide">Virgule reste discret près de l'horloge. Le raccourci se change dans les réglages (Ctrl+,).</p>
    {:else if etape === 2}
      <h2 id="titre-assistant">Ton ordinateur</h2>
      {#if detection === "en-cours"}
        <p class="aide">Détection en cours…</p>
      {:else if !materiel}
        <p>La détection du matériel n'est disponible que dans l'application installée.</p>
      {:else}
        <dl class="materiel">
          <dt>Carte graphique</dt>
          <dd>
            {#if materiel.cartes.length}
              {#each materiel.cartes as c}<div>{c.nom}{c.memoire ? ` · ${(c.memoire / 1024 ** 3).toFixed(0)} Go` : ""}</div>{/each}
            {:else}
              aucune carte dédiée
            {/if}
          </dd>
          <dt>Mémoire vive</dt>
          <dd>{memoireVive(materiel).toFixed(0)} Go</dd>
          <dt>Ollama</dt>
          <dd>{materiel.ollama_installe ? "installé" : "pas installé"}</dd>
        </dl>
        {#if lePalier !== null}
          <div class="palier">
            <b>{PALIERS[lePalier].titre}</b>
            <span>{PALIERS[lePalier].description}</span>
            {#if lePalier > 0 && memoireGraphique(materiel) === 0}
              <span class="aide">Sans carte graphique dédiée, l'IA tournera sur le processeur : elle sera lente.</span>
            {/if}
          </div>
        {/if}
      {/if}
    {:else if etape === 3}
      <h2 id="titre-assistant">L'IA</h2>
      {#if lePalier === 0}
        <p>Cet ordinateur n'a pas de quoi faire tourner une IA locale confortablement. La correction locale reste complète.</p>
        <p class="aide">Tu pourras brancher un service en ligne (Mistral, OpenAI…) dans Réglages → IA.</p>
      {:else if ollama === "verification"}
        <p class="aide">Recherche d'Ollama…</p>
      {:else if ollama === "absent"}
        <p>
          L'IA locale passe par <b>Ollama</b>, un logiciel libre et gratuit qui fait tourner les modèles sur ton ordinateur.
          Il n'est pas encore installé.
        </p>
        <ol class="consignes">
          <li><button class="bouton principal" onclick={() => ouvrirPageOllama("telechargement")}>Télécharger Ollama</button> (site officiel ollama.com)</li>
          <li>Lance l'installeur téléchargé, puis reviens ici.</li>
          <li><button class="bouton secondaire" onclick={verifierOllama}>Vérifier à nouveau</button></li>
        </ol>
      {:else if ollama === "arrete"}
        <p>Ollama est installé mais ne répond pas. Lance-le depuis le menu Démarrer (son icône apparaît près de l'horloge).</p>
        <button class="bouton secondaire" onclick={verifierOllama}>Vérifier à nouveau</button>
      {:else if catalogue}
        <p>Choisis un modèle. Le modèle <b>conseillé</b> est le meilleur de notre évaluation qui tient dans ton ordinateur.</p>
        <div class="defilant">
          <ChoixModele
            {catalogue}
            {materiel}
            {installes}
            adresse={ria.adresse_ollama}
            actuel={ria.modele_ollama}
            onchoisir={choisir}
            ontelecharge={verifierOllama}
          />
        </div>
      {/if}
    {:else}
      <h2 id="titre-assistant">C'est prêt</h2>
      <ul class="points">
        <li><kbd>{configuration.reglages.raccourci}</kbd> corriger un texte sélectionné</li>
        <li><kbd>Ctrl+E</kbd> corriger l'évident</li>
        {#if ria.modele_ollama || ria.modele_openai}
          <li><kbd>Ctrl+Maj+E</kbd> tout corriger avec l'IA ({ria.fournisseur === "ollama" ? ria.modele_ollama : ria.modele_openai})</li>
        {/if}
        <li><kbd>Ctrl+Entrée</kbd> remplacer le texte d'origine</li>
      </ul>
      <p class="aide">Cet assistant peut être relancé depuis Réglages → Général.</p>
    {/if}
  </div>

  <footer>
    {#if etape < ETAPES.length - 1}
      <button class="lien" onclick={terminer}>Passer</button>
    {:else}
      <span></span>
    {/if}
    <div class="boutons">
      {#if etape > 0}<button class="bouton secondaire" onclick={() => etape--}>Précédent</button>{/if}
      {#if etape < ETAPES.length - 1}
        <button class="bouton principal" onclick={() => etape++}>{etape === 3 && !ria.modele_ollama && lePalier !== 0 ? "Plus tard" : "Suivant"}</button>
      {:else}
        <button class="bouton principal" onclick={terminer}>Commencer</button>
      {/if}
    </div>
  </footer>
</div>

<style>
  .voile {
    position: fixed;
    inset: 0;
    background: var(--voile);
    z-index: 20;
  }
  .panneau {
    position: fixed;
    inset: 50% auto auto 50%;
    transform: translate(-50%, -50%);
    width: min(640px, calc(100vw - 40px));
    height: min(560px, calc(100vh - 40px));
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: 18px;
    box-shadow: var(--ombre-forte);
    z-index: 21;
    animation: apparition 0.2s ease-out;
  }
  .etapes {
    display: flex;
    gap: 6px;
    list-style: none;
    margin: 0;
    padding: 16px 22px 0;
  }
  .etapes li {
    flex: 1;
    font-size: 11.5px;
    color: var(--texte-pale);
    padding-top: 8px;
    border-top: 3px solid var(--bord);
  }
  .etapes li.faite {
    border-color: color-mix(in srgb, var(--accent) 50%, var(--bord));
  }
  .etapes li.courante {
    border-color: var(--accent);
    color: var(--accent);
    font-weight: 600;
  }
  .contenu {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 18px 26px 8px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .contenu p {
    margin: 0;
    line-height: 1.55;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 21px;
    letter-spacing: -0.01em;
  }
  .logo {
    width: 56px;
    height: 56px;
    border-radius: 14px;
    box-shadow: 0 6px 18px rgba(99, 102, 241, 0.35);
  }
  .points {
    margin: 4px 0 0;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    line-height: 1.5;
  }
  .consignes {
    margin: 4px 0 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  kbd {
    font-family: inherit;
    font-size: 12.5px;
    padding: 2px 8px;
    border: 1px solid var(--bord);
    border-bottom-width: 2px;
    border-radius: 6px;
    background: var(--surface-2);
  }
  kbd.grand {
    align-self: flex-start;
    font-size: 20px;
    font-weight: 600;
    padding: 8px 18px;
    margin: 6px 0;
  }
  .aide {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .materiel {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 18px;
    margin: 0;
  }
  dt {
    color: var(--texte-doux);
  }
  dd {
    margin: 0;
    font-weight: 500;
  }
  .palier {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--accent-doux);
    border: 1px solid color-mix(in srgb, var(--accent) 25%, transparent);
    margin-top: 6px;
  }
  .defilant {
    min-height: 0;
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 22px 16px;
    border-top: 1px solid var(--bord);
  }
  .boutons {
    display: flex;
    gap: 8px;
  }
</style>
