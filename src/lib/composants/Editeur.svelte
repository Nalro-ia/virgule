<!--
  Zone de texte surlignée.

  Une zone de saisie transparente est posée sur trois « miroirs » qui reproduisent le
  texte au caractère près : l'un surligne en vert les passages modifiés, les deux autres
  soulignent les conseils de style et les fautes. Les quatre couches partagent la même
  police, les mêmes marges et le même défilement.
-->
<script lang="ts">
  import type { Signalement } from "$lib/correction/signalement.ts";
  import type { Plage } from "$lib/correction/differences.ts";

  interface Props {
    texte: string;
    signalements: Signalement[];
    /** Index (dans `signalements`) de la faute dont la fiche est ouverte. */
    active: number | null;
    modifications: Plage[];
    placeholder: string;
    onsaisie: () => void;
    /** Le curseur s'est déplacé (clic ou flèches). */
    oncurseur: (position: number) => void;
    /** Clic droit : le mot visé (ou la sélection), avec sa position et celle de la souris. */
    onmenu?: (m: { debut: number; fin: number; mot: string; x: number; y: number }) => void;
  }

  let { texte = $bindable(), signalements, active, modifications, placeholder, onsaisie, oncurseur, onmenu }: Props = $props();

  let zone: HTMLTextAreaElement;
  let miroirFautes: HTMLDivElement;
  let miroirModifs: HTMLDivElement;
  let miroirStyle: HTMLDivElement;

  /** Espace invisible final : garde la dernière ligne vide à la même hauteur que dans la zone de saisie. */
  const FIN = "​";

  /**
   * Morceaux de texte d'une couche de soulignement. Les conseils de style (souvent une phrase
   * entière) ont leur propre couche : sinon ils masqueraient les fautes qu'ils contiennent.
   */
  function segments(style: boolean) {
    const morceaux: { texte: string; signalement?: Signalement; index?: number }[] = [];
    let pos = 0;
    signalements.forEach((s, i) => {
      if ((s.famille === "style") !== style) return;
      if (s.debut < pos) return; // chevauchement : la première faute l'emporte à l'affichage
      if (s.debut > pos) morceaux.push({ texte: texte.slice(pos, s.debut) });
      morceaux.push({ texte: texte.slice(s.debut, s.fin), signalement: s, index: i });
      pos = s.fin;
    });
    morceaux.push({ texte: texte.slice(pos) + FIN });
    return morceaux;
  }
  const segmentsFautes = $derived(segments(false));
  const segmentsStyle = $derived(segments(true));

  const segmentsModifs = $derived.by(() => {
    const morceaux: { texte: string; modifie: boolean }[] = [];
    let pos = 0;
    for (const p of modifications) {
      if (p.debut < pos || p.fin > texte.length) continue;
      morceaux.push({ texte: texte.slice(pos, p.debut), modifie: false });
      morceaux.push({ texte: texte.slice(p.debut, p.fin), modifie: true });
      pos = p.fin;
    }
    morceaux.push({ texte: texte.slice(pos) + FIN, modifie: false });
    return morceaux;
  });

  function synchroniser() {
    miroirFautes.scrollTop = zone.scrollTop;
    miroirModifs.scrollTop = zone.scrollTop;
    miroirStyle.scrollTop = zone.scrollTop;
  }

  export function focaliser() {
    zone?.focus();
  }

  export function selectionner(debut: number, fin = debut) {
    zone.focus();
    zone.setSelectionRange(debut, fin);
  }

  /** Mot (lettres, apostrophes et traits d'union internes) qui contient la position. */
  function motAutour(pos: number): { debut: number; fin: number } | null {
    const lettre = /[\p{L}\p{N}'’-]/u;
    let a = pos;
    let b = pos;
    while (a > 0 && lettre.test(texte[a - 1])) a--;
    while (b < texte.length && lettre.test(texte[b])) b++;
    while (a < b && /['’-]/.test(texte[a])) a++;
    while (b > a && /['’-]/.test(texte[b - 1])) b--;
    // « l'arbre » : on garde le mot après l'élision.
    const brut = texte.slice(a, b);
    const elision = /^[\p{L}]{1,2}['’]/u.exec(brut);
    if (elision && brut.length > elision[0].length) a += elision[0].length;
    return b > a ? { debut: a, fin: b } : null;
  }

  function surMenu(e: MouseEvent) {
    if (!onmenu) return;
    const { selectionStart: d, selectionEnd: f } = zone;
    const plage = d !== f && !/\s/.test(texte.slice(d, f).trim()) ? { debut: d, fin: f } : motAutour(d);
    if (!plage) return; // pas de mot : menu habituel (couper, copier, coller)
    e.preventDefault();
    // Ouvert au clavier (touche Menu, Maj+F10) : pas de position de souris, menu en haut de la zone.
    const cadre = zone.getBoundingClientRect();
    const auClavier = e.clientX === 0 && e.clientY === 0;
    onmenu({
      ...plage,
      mot: texte.slice(plage.debut, plage.fin).trim(),
      x: auClavier ? cadre.left + 24 : e.clientX,
      y: auClavier ? cadre.top + 24 : e.clientY,
    });
  }

  export function curseur(): number {
    return zone?.selectionStart ?? 0;
  }
</script>

<div class="editeur">
  <div class="surface miroir" bind:this={miroirModifs} aria-hidden="true">
    {#each segmentsModifs as s}{#if s.modifie}<span class="modifie">{s.texte}</span>{:else}{s.texte}{/if}{/each}
  </div>
  <div class="surface miroir" bind:this={miroirStyle} aria-hidden="true">
    {#each segmentsStyle as s}{#if s.signalement}<mark class="f-style" class:actif={s.index === active}>{s.texte}</mark
        >{:else}{s.texte}{/if}{/each}
  </div>
  <div class="surface miroir" bind:this={miroirFautes} aria-hidden="true">
    {#each segmentsFautes as s}{#if s.signalement}<mark class="f-{s.signalement.famille}" class:actif={s.index === active}
          >{s.texte}</mark
        >{:else}{s.texte}{/if}{/each}
  </div>
  <textarea
    class="surface"
    bind:this={zone}
    bind:value={texte}
    oninput={onsaisie}
    onscroll={synchroniser}
    oncontextmenu={surMenu}
    onclick={() => oncurseur(zone.selectionStart)}
    onkeyup={(e) => (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") && oncurseur(zone.selectionStart)}
    spellcheck="false"
    aria-label="Texte à corriger"
    {placeholder}
  ></textarea>
</div>

<style>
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
    font: var(--taille-texte, 16px) / 1.65 var(--police);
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
  textarea {
    background: transparent;
    color: var(--texte);
    caret-color: var(--accent);
    resize: none;
    outline: none;
  }
  textarea::placeholder {
    color: var(--texte-pale);
  }
  .modifie {
    background: var(--modifie);
    border-radius: 3px;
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
    text-decoration: underline dotted var(--f-style) 1px;
  }
  mark.actif {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }
</style>
