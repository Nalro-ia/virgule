<!--
  Revue des modifications proposées par l'IA : chacune peut être gardée ou annulée,
  et les références (chiffres, dates, liens…) disparues sont signalées.
-->
<script lang="ts">
  import type { Modification } from "$lib/correction/differences.ts";

  interface Props {
    titre: string;
    liste: Modification[];
    retenues: ReadonlySet<number>;
    /** Modifications qui ressemblent à une reformulation (annulées d'office). */
    douteuses?: ReadonlySet<number>;
    perdues: string[];
    onbasculer: (index: number) => void;
    ontoutGarder: () => void;
    ontoutAnnuler: () => void;
  }
  let { titre, liste, retenues, douteuses = new Set(), perdues, onbasculer, ontoutGarder, ontoutAnnuler }: Props = $props();

  const nbGardees = $derived(liste.filter((_, i) => retenues.has(i)).length);

  /** Passage affiché : espaces de bord retirés ; un passage vide ou blanc est symbolisé. */
  function visible(x: string): string {
    if (!x.trim()) return x ? "␣" : "∅";
    return x.trim();
  }
</script>

<section class="revue" aria-label="Modifications de l'IA">
  <header>
    <div>
      <h3>{titre}</h3>
      <p>{nbGardees} sur {liste.length} modification{liste.length > 1 ? "s" : ""} gardée{nbGardees > 1 ? "s" : ""}</p>
    </div>
    <div class="boutons">
      <button class="lien" onclick={ontoutAnnuler}>Tout annuler</button>
      <button class="bouton principal petit" onclick={ontoutGarder}>Terminer</button>
    </div>
  </header>

  {#if perdues.length}
    <p class="alerte" role="alert">
      Attention : {perdues.length > 1 ? "ces éléments ont disparu ou changé" : "cet élément a disparu ou changé"} :
      <b>{perdues.join(", ")}</b>. Vérifie avant de garder.
    </p>
  {/if}

  {#if douteuses.size}
    <p class="note">
      {douteuses.size > 1 ? `${douteuses.size} modifications changent` : "Une modification change"} plus qu'une faute
      (mot supprimé ou remplacé, nombre, temps du verbe, singulier ou pluriel) : {douteuses.size > 1 ? "elles sont annulées" : "elle est annulée"}. Clique pour garder.
    </p>
  {/if}

  <ul>
    {#each liste as m, i}
      <li class:annulee={!retenues.has(i)}>
        <button onclick={() => onbasculer(i)} aria-pressed={retenues.has(i)} title={retenues.has(i) ? "Annuler cette modification" : "Garder cette modification"}>
          <span class="passages" class:long={m.avant.length + m.apres.length > 40}>
            <span class="avant">{visible(m.avant)}</span>
            <span class="fleche" aria-hidden="true">→</span>
            <span class="apres">{visible(m.apres)}</span>
          </span>
          <span class="etat" class:douteuse={douteuses.has(i)}>{retenues.has(i) ? "gardée" : douteuses.has(i) ? "à vérifier" : "annulée"}</span>
        </button>
      </li>
    {/each}
  </ul>
</section>

<style>
  .revue {
    margin: 0 8px 10px 14px;
    padding: 12px;
    border: 1px solid color-mix(in srgb, var(--succes) 35%, var(--bord));
    border-radius: 12px;
    background: color-mix(in srgb, var(--succes) 6%, var(--surface));
    display: flex;
    flex-direction: column;
    gap: 10px;
    max-height: 55%;
    min-height: 0;
    animation: apparition 0.2s ease-out;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  h3 {
    margin: 0;
    font-size: 13.5px;
  }
  header p {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--texte-doux);
  }
  .boutons {
    white-space: nowrap;
    flex: none;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .petit {
    padding: 6px 14px;
    font-size: 13px;
  }
  .alerte {
    margin: 0;
    padding: 8px 10px;
    border-radius: 8px;
    font-size: 12.5px;
    line-height: 1.45;
    background: color-mix(in srgb, var(--f-typographie) 14%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--f-typographie) 35%, transparent);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  li button {
    width: 100%;
    display: flex;
    align-items: baseline;
    gap: 8px;
    text-align: left;
    border: 1px solid var(--bord);
    background: var(--surface);
    border-radius: 8px;
    padding: 6px 10px;
    transition: opacity 0.15s;
  }
  .avant {
    color: var(--texte-doux);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--f-orthographe) 60%, transparent);
  }
  .passages {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  /* Passage long : avant et après l'un sous l'autre. */
  .passages.long {
    flex-direction: column;
    gap: 2px;
  }
  .passages.long .fleche {
    display: none;
  }
  .apres {
    font-weight: 600;
    color: var(--succes);
  }
  .avant,
  .apres {
    overflow-wrap: anywhere;
  }
  .fleche {
    color: var(--texte-pale);
  }
  .etat {
    font-size: 11px;
    color: var(--texte-pale);
    flex: none;
  }
  .etat.douteuse {
    color: var(--f-typographie);
    font-weight: 600;
  }
  .note {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--texte-doux);
  }
  .annulee button {
    opacity: 0.55;
  }
  .annulee .avant {
    text-decoration: none;
    color: var(--texte);
    font-weight: 600;
  }
  .annulee .apres {
    text-decoration: line-through;
    color: var(--texte-pale);
    font-weight: 400;
  }
</style>
