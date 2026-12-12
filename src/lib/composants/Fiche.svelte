<!-- Fiche d'une faute : extrait, famille, puis, dépliée, message, suggestions et actions. -->
<script lang="ts">
  import { FAMILLES, LIBELLE_SOURCE, type Signalement } from "$lib/correction/signalement.ts";
  import { explication } from "$lib/explications/guide.ts";

  interface Props {
    signalement: Signalement;
    extrait: string;
    ouverte: boolean;
    id: string;
    onbasculer: () => void;
    onchoisir: (suggestion: string) => void;
    onignorer: () => void;
    onignorerRegle: () => void;
    onajouterMot: () => void;
    /** Explication de l'IA en cours ou reçue pour cette fiche. */
    pourquoi?: { texte: string; enCours: boolean } | null;
    /** Absent : pas d'IA configurée, le bouton « Pourquoi ? » est masqué. */
    onpourquoi?: () => void;
  }

  let {
    signalement: s,
    extrait,
    ouverte,
    id,
    onbasculer,
    onchoisir,
    onignorer,
    onignorerRegle,
    onajouterMot,
    pourquoi = null,
    onpourquoi,
  }: Props = $props();

  const guide = $derived(explication(s, extrait));
  let regleDepliee = $state(false);

  const libelle = $derived(FAMILLES.find((f) => f.cle === s.famille)?.libelle ?? "");

  /** Rend visibles les espaces en début et en fin (une faute d'espace serait sinon invisible). */
  function visible(x: string): string {
    if (x === "") return "(supprimer)";
    return x.replace(/^\s+|\s+$/g, (espaces) => "␣".repeat(espaces.length));
  }
  const motInconnu = $derived(s.regle === "ortho");
</script>

<article {id} class="fiche f-{s.famille}" class:ouverte>
  <button class="tete" onclick={onbasculer} aria-expanded={ouverte}>
    <span class="point" aria-hidden="true"></span>
    <span class="extrait">{visible(extrait)}</span>
    {#if !ouverte && s.suggestions[0] !== undefined}
      <span class="apercu">→ {visible(s.suggestions[0])}</span>
    {/if}
    <span class="categorie">{libelle}</span>
  </button>
  {#if ouverte}
    <div class="detail">
      <p class="message">{s.message}</p>
      {#if guide}
        <button class="lien regle-titre" onclick={() => (regleDepliee = !regleDepliee)} aria-expanded={regleDepliee}>
          {regleDepliee ? "▾" : "▸"} La règle : {guide.titre}
        </button>
        {#if regleDepliee}
          <div class="regle">
            <p>{guide.regle}</p>
            <ul>
              {#each guide.correct as x}<li class="ok">✓ {x}</li>{/each}
              {#each guide.fautif as x}<li class="ko">✗ {x}</li>{/each}
            </ul>
            {#if guide.astuce}<p class="astuce">Astuce : {guide.astuce}</p>{/if}
          </div>
        {/if}
      {/if}
      {#if pourquoi}
        <p class="pourquoi" aria-live="polite">
          {pourquoi.texte || "L'IA réfléchit…"}{#if pourquoi.enCours}<span class="curseur">▍</span>{/if}
        </p>
      {/if}
      {#if s.suggestions.length}
        <div class="suggestions">
          {#each s.suggestions.slice(0, 6) as x, rang}
            <button class="suggestion" class:premiere={rang === 0} onclick={() => onchoisir(x)}>
              {visible(x)}
            </button>
          {/each}
        </div>
      {:else}
        <p class="aucune">Aucune suggestion : corrige directement dans le texte.</p>
      {/if}
      <div class="actions">
        <button class="lien" onclick={onignorer} title="Ignorer cette faute jusqu'au prochain texte">Ignorer</button>
        {#if motInconnu}
          <button class="lien" onclick={onajouterMot} title="Ne plus jamais signaler ce mot">Ajouter au dictionnaire</button>
        {:else}
          <button class="lien" onclick={onignorerRegle} title="Réactivable dans les réglages">Ne plus signaler cette règle</button>
        {/if}
        {#if onpourquoi && !pourquoi?.enCours}
          <button class="lien" onclick={onpourquoi} title="L'IA explique cette faute dans ta phrase">Pourquoi ?</button>
        {/if}
      </div>
      <p class="source">
        {s.sources.map((x) => LIBELLE_SOURCE[x]).join(" + ")} · confiance {s.confiance} · <span title="Identifiant de la règle">{s.regle}</span>
      </p>
    </div>
  {/if}
</article>

<style>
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
    border-radius: 10px;
  }
  .point {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--c);
  }
  .extrait {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 45%;
  }
  .apercu {
    flex: 1;
    min-width: 0;
    color: var(--texte-doux);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .categorie {
    margin-left: auto;
    font-size: 12px;
    color: var(--texte-pale);
    flex: none;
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
  .aucune {
    margin: 0 0 10px;
    font-size: 13px;
    color: var(--texte-pale);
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
  .suggestion.premiere {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-texte);
  }
  .suggestion:hover {
    filter: brightness(1.05);
    transform: translateY(-1px);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
  }
  .regle-titre {
    display: block;
    margin: 0 0 8px;
    font-size: 13px;
  }
  .regle {
    margin: 0 0 10px;
    padding: 8px 10px;
    border-radius: 8px;
    background: var(--fond);
    font-size: 13px;
    line-height: 1.5;
  }
  .regle p {
    margin: 0 0 6px;
  }
  .regle ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .regle .ok {
    color: var(--succes);
  }
  .regle .ko {
    color: var(--f-orthographe);
    text-decoration: line-through;
    text-decoration-thickness: 1px;
  }
  .astuce {
    margin: 6px 0 0 !important;
    color: var(--texte-doux);
    font-style: italic;
  }
  .pourquoi {
    margin: 0 0 10px;
    padding: 8px 10px;
    border-left: 2px solid var(--accent);
    background: var(--accent-doux);
    border-radius: 0 8px 8px 0;
    font-size: 13px;
    line-height: 1.5;
  }
  .curseur {
    animation: clignote 1s steps(2) infinite;
  }
  @keyframes clignote {
    50% {
      opacity: 0;
    }
  }
  .source {
    margin: 8px 0 0;
    font-size: 11px;
    color: var(--texte-pale);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
