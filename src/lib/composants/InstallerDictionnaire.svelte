<!-- Téléchargement ou suppression du dictionnaire hors ligne (Outils et Réglages). -->
<script lang="ts">
  import type { InfosModele } from "$lib/correction/modele-client.ts";
  import { etatDictionnaire, supprimerDictionnaire, telechargerDictionnaire } from "$lib/dictionnaire/dictionnaire-client.ts";
  import { dansTauri } from "$lib/reglages.svelte.ts";

  interface Props {
    /** Vrai quand le dictionnaire est prêt ; `null` tant qu'on ne sait pas. */
    installe?: boolean | null;
    /** Propose aussi de le supprimer. */
    gestion?: boolean;
  }
  let { installe = $bindable(null), gestion = false }: Props = $props();

  let infos = $state<InfosModele | null>(null);
  let avance = $state<number | null>(null);
  let erreur = $state("");

  async function actualiser() {
    infos = await etatDictionnaire().catch(() => null);
    installe = infos?.installe ?? false;
  }
  $effect(() => {
    void actualiser();
  });

  async function installer() {
    erreur = "";
    avance = 0;
    try {
      await telechargerDictionnaire((p) => (avance = p));
    } catch (e) {
      erreur = e instanceof Error ? e.message : String(e);
    } finally {
      avance = null;
      await actualiser();
    }
  }

  async function supprimer() {
    erreur = "";
    await supprimerDictionnaire().catch((e) => (erreur = String(e)));
    await actualiser();
  }
</script>

{#if avance !== null}
  <p role="status">Téléchargement… {Math.round(avance * 100)} %</p>
  <progress max="1" value={avance}></progress>
{:else if infos && !infos.installe}
  <p>358 000 mots avec définitions, exemples, étymologie et prononciation. Une fois téléchargé, il marche sans Internet.</p>
  <button class="bouton secondaire" disabled={!dansTauri} onclick={installer}>
    Télécharger le dictionnaire{infos.taille_octets ? ` (${Math.round(infos.taille_octets / 1_000_000)} Mo)` : ""}
  </button>
{:else if infos && gestion}
  <p>Dictionnaire installé : clic droit sur un mot, puis « Définition ».</p>
  <button class="lien" onclick={supprimer}>Supprimer le dictionnaire du disque</button>
{/if}
{#if erreur}<p class="erreur" role="alert">{erreur}</p>{/if}

<style>
  p {
    margin: 4px 0 8px;
    font-size: 13px;
    color: var(--texte-doux);
  }
  .erreur {
    color: var(--rouge, #c0392b);
  }
  progress {
    width: 100%;
  }
</style>
