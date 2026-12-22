<!-- Volet Outils : dictionnaire, conjugueur, synonymes, analyse d'un mot, statistiques du texte. -->
<script lang="ts">
  import type { Conjugaison, FormesConjugaison, SourceGrammalecte } from "$lib/correction/grammalecte.ts";
  import { definir } from "$lib/dictionnaire/dictionnaire-client.ts";
  import { frequence, nature, type Article } from "$lib/dictionnaire/dictionnaire.ts";
  import { statistiques } from "$lib/correction/style.ts";
  import InstallerDictionnaire from "./InstallerDictionnaire.svelte";

  export type Outil = "definition" | "conjugaison" | "synonymes" | "mot" | "statistiques";

  interface Props {
    grammalecte: SourceGrammalecte;
    texte: string;
    outil: Outil;
    /** Mot à examiner (venu du clic droit ou saisi). */
    mot: string;
    /** Présent quand le mot vient du texte : un synonyme peut le remplacer. */
    onremplacer?: (nouveau: string) => void;
  }

  let { grammalecte, texte, outil = $bindable(), mot = $bindable(), onremplacer }: Props = $props();

  const OUTILS: { cle: Outil; libelle: string }[] = [
    { cle: "definition", libelle: "Définition" },
    { cle: "conjugaison", libelle: "Conjugaison" },
    { cle: "synonymes", libelle: "Synonymes" },
    { cle: "mot", libelle: "Analyse" },
    { cle: "statistiques", libelle: "Statistiques" },
  ];

  let formes = $state<FormesConjugaison>({});
  let conjugaison = $state<Conjugaison | null>(null);
  let synonymes = $state<[string, string[]][]>([]);
  let analyse = $state<{ lemme: string; description: string }[]>([]);
  let articles = $state<Article[]>([]);
  /** Dictionnaire hors ligne téléchargé ? `null` tant qu'on ne sait pas. */
  let dictionnaireInstalle = $state<boolean | null>(null);
  let chargement = $state(false);
  let erreur = $state("");

  const stats = $derived(statistiques(texte));

  $effect(() => {
    const m = mot.trim();
    const o = outil;
    const f = { ...formes };
    const installe = dictionnaireInstalle;
    if (o === "statistiques") return;
    erreur = "";
    if (!m) {
      conjugaison = null;
      synonymes = [];
      analyse = [];
      articles = [];
      return;
    }
    if (o === "definition" && !installe) return;
    // Une réponse lente ne doit pas remplacer celle d'un mot tapé après.
    let perime = false;
    chargement = true;
    const minuterie = setTimeout(async () => {
      try {
        if (o === "definition") {
          const lemmes = (await grammalecte.analyserMot(m)).map((a) => a.lemme);
          const trouves = await definir(m, lemmes);
          if (!perime) articles = trouves;
        } else if (o === "conjugaison") conjugaison = await grammalecte.conjuguer(m, f);
        else if (o === "synonymes") synonymes = await grammalecte.synonymes(m.toLowerCase());
        else analyse = await grammalecte.analyserMot(m);
      } catch (e) {
        erreur = String(e);
      } finally {
        chargement = false;
      }
    }, 150);
    return () => {
      perime = true;
      clearTimeout(minuterie);
    };
  });

  /** Groupes de temps du tableau de Grammalecte : [titre, clé du sous-titre, préfixe des formes]. */
  const GROUPES: { titre: string; temps: [string, string][] }[] = [
    { titre: "Indicatif", temps: [["t_ipre", "ipre"], ["t_iimp", "iimp"], ["t_ipsi", "ipsi"], ["t_ifut", "ifut"]] },
    { titre: "Subjonctif", temps: [["t_spre", "spre"], ["t_simp", "simp"]] },
    { titre: "Conditionnel", temps: [["t_conda", "conda"], ["t_condb", "condb"]] },
  ];
  const formesDe = (t: Record<string, string>, p: string, n = 6) =>
    Array.from({ length: n }, (_, i) => t[`${p}${i + 1}`]).filter((x) => x);

  const minutes = (m: number) => (m < 1 ? "moins d'une minute" : `${Math.round(m)} min`);
</script>

<div class="outils">
  <div class="choix" role="tablist" aria-label="Outils">
    {#each OUTILS as o}
      <button role="tab" class:actif={outil === o.cle} aria-selected={outil === o.cle} onclick={() => (outil = o.cle)}>{o.libelle}</button>
    {/each}
  </div>

  {#if outil !== "statistiques"}
    <input
      class="champ"
      type="search"
      bind:value={mot}
      placeholder={outil === "conjugaison" ? "Un verbe : aller, finissons, prit…" : "Un mot"}
      aria-label="Mot à examiner"
      spellcheck="false"
    />
  {/if}

  <div class="contenu">
    {#if erreur}
      <p class="vide">{erreur}</p>
    {:else if outil === "definition"}
      {#if !dictionnaireInstalle}
        <InstallerDictionnaire bind:installe={dictionnaireInstalle} />
      {:else if articles.length && mot.trim()}
        {#each articles as a, i (i)}
          <article>
            <h3 class="verbe">{a.m}{#if a.p}<span class="prononciation">[{a.p}]</span>{/if}</h3>
            <p class="info">{nature(a)}{frequence(a.f) ? ` · mot ${frequence(a.f)}` : ""}</p>
            <ol class="sens">
              {#each a.s as s}
                <li>
                  {#each s.t ?? [] as t}<span class="marque">{t}</span>{" "}{/each}{s.d}
                  {#if s.x}<div class="exemple">« {s.x[0]} »{s.x[1] ? ` — ${s.x[1]}` : ""}</div>{/if}
                </li>
              {/each}
            </ol>
            {#each [["Synonymes", a.y], ["Contraires", a.a]] as const as [titre, liste]}
              {#if liste}
                <p class="lies"><b>{titre} :</b> {#each liste as v, j}{j ? ", " : ""}<button class="lien" onclick={() => (mot = v)}>{v}</button>{/each}</p>
              {/if}
            {/each}
            {#if a.e}<p class="lies"><b>Origine :</b> {a.e}</p>{/if}
          </article>
        {/each}
        <p class="info">
          Wiktionnaire et Lexique 4, licence CC BY-SA 4.0. Page d'origine : fr.wiktionary.org/wiki/{articles[0].m.replace(/ /g, "_")}
        </p>
      {:else if mot.trim() && !chargement}
        <p class="vide">« {mot.trim()} » n'est pas dans le dictionnaire.</p>
      {:else if !mot.trim()}
        <p class="vide">Écris un mot, ou fais un clic droit sur un mot du texte.</p>
      {/if}
    {:else if outil === "conjugaison"}
      <div class="formes">
        <label><input type="checkbox" bind:checked={formes.negatif} /> négatif</label>
        <label><input type="checkbox" bind:checked={formes.composes} /> temps composés</label>
        <label><input type="checkbox" bind:checked={formes.interrogatif} /> interrogatif</label>
        <label><input type="checkbox" bind:checked={formes.feminin} /> féminin</label>
        {#if conjugaison?.pronominalPossible}
          <label><input type="checkbox" bind:checked={formes.pronominal} /> pronominal</label>
        {/if}
      </div>
      {#if conjugaison}
        {@const t = conjugaison.table}
        <h3 class="verbe">{t.infi}</h3>
        <p class="info">{conjugaison.info}</p>
        {#if conjugaison.autres.length}
          <p class="info">
            Aussi :
            {#each conjugaison.autres as v}<button class="lien" onclick={() => (mot = v)}>{v}</button>{" "}{/each}
          </p>
        {/if}
        <p class="info">Participe présent : <b>{t.ppre}</b> · Participe passé : <b>{[t.ppas1, t.ppas2, t.ppas3, t.ppas4].filter((x) => x).join(", ")}</b></p>
        {#each GROUPES as g}
          <h4>{g.titre}</h4>
          <div class="grille">
            {#each g.temps.filter(([titre]) => t[titre]) as [titre, p]}
              <div class="temps">
                <h5>{t[titre]}</h5>
                {#each formesDe(t, p) as f}<div>{f}</div>{/each}
              </div>
            {/each}
          </div>
        {/each}
        {#if t.t_impe}
          <h4>Impératif</h4>
          <div class="grille">
            <div class="temps"><h5>{t.t_impe}</h5>{#each formesDe(t, "impe", 3) as f}<div>{f}</div>{/each}</div>
          </div>
        {/if}
      {:else if mot.trim() && !chargement}
        <p class="vide">« {mot.trim()} » n'est pas un verbe connu.</p>
      {:else if !mot.trim()}
        <p class="vide">Écris un verbe, à l'infinitif ou conjugué. Astuce : clic droit sur un mot du texte.</p>
      {/if}
    {:else if outil === "synonymes"}
      {#if synonymes.length}
        {#each synonymes as [nature, liste]}
          <h4>{nature.replace(/[()]/g, "")}</h4>
          <div class="nuage">
            {#each liste.slice(0, 60) as s}
              <button
                class="syn"
                onclick={() => (onremplacer ? onremplacer(s) : (mot = s))}
                title={onremplacer ? "Remplacer dans le texte" : "Voir les synonymes de ce mot"}>{s}</button
              >
            {/each}
          </div>
        {/each}
        {#if onremplacer}<p class="info">Clique un synonyme pour remplacer le mot dans le texte.</p>{/if}
      {:else if mot.trim() && !chargement}
        <p class="vide">Aucun synonyme connu pour « {mot.trim()} ».</p>
      {:else if !mot.trim()}
        <p class="vide">Écris un mot, ou fais un clic droit sur un mot du texte.</p>
      {/if}
    {:else if outil === "mot"}
      {#if analyse.length}
        <ul class="analyse">
          {#each analyse as a}
            <li><b>{a.lemme}</b> — {a.description}</li>
          {/each}
        </ul>
      {:else if mot.trim() && !chargement}
        <p class="vide">« {mot.trim()} » est inconnu du dictionnaire.</p>
      {:else if !mot.trim()}
        <p class="vide">Écris un mot pour connaître sa nature, son genre et son nombre.</p>
      {/if}
    {:else}
      <dl class="stats">
        <div><dt>Mots</dt><dd>{stats.mots}</dd></div>
        <div><dt>Caractères</dt><dd>{stats.caracteres}</dd></div>
        <div><dt>Phrases</dt><dd>{stats.phrases}</dd></div>
        <div><dt>Paragraphes</dt><dd>{stats.paragraphes}</dd></div>
        <div><dt>Mots par phrase</dt><dd>{stats.motsParPhrase}</dd></div>
        <div><dt>Temps de lecture</dt><dd>{stats.mots ? minutes(stats.lecture) : "—"}</dd></div>
      </dl>
      <div class="lisibilite">
        <div class="jauge"><span style="width: {stats.lisibilite}%"></span></div>
        <p>Lisibilité : <b>{stats.mots ? `${stats.lisibilite}/100, ${stats.niveau}` : "—"}</b></p>
        <p class="info">Indice de Kandel et Moles, adaptation française de Flesch : il tient compte de la longueur des phrases et des mots.</p>
      </div>
    {/if}
  </div>
</div>

<style>
  .outils {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
    flex: 1;
    padding: 0 16px 16px;
  }
  .choix {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }
  .choix button {
    border: 1px solid var(--bord);
    background: none;
    border-radius: 8px;
    padding: 4px 10px;
    font-size: 13px;
    color: var(--texte-doux);
  }
  .choix button.actif {
    background: var(--accent-doux);
    color: var(--accent);
    border-color: color-mix(in srgb, var(--accent) 35%, transparent);
    font-weight: 600;
  }
  .champ {
    border: 1px solid var(--bord);
    background: var(--fond);
    color: inherit;
    border-radius: 8px;
    padding: 7px 10px;
    font: inherit;
  }
  .contenu {
    overflow: auto;
    min-height: 0;
    flex: 1;
    font-size: 13px;
  }
  .vide,
  .info {
    color: var(--texte-pale);
    margin: 4px 0;
  }
  .formes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    color: var(--texte-doux);
  }
  .verbe {
    margin: 10px 0 0;
    font-size: 18px;
  }
  .prononciation {
    margin-left: 8px;
    font-size: 13px;
    font-weight: 400;
    color: var(--texte-pale);
  }
  article + article {
    border-top: 1px solid var(--bord);
    margin-top: 12px;
  }
  .sens {
    margin: 6px 0;
    padding-left: 22px;
    line-height: 1.5;
  }
  .sens li {
    margin-bottom: 6px;
  }
  .marque {
    border: 1px solid var(--bord);
    border-radius: 4px;
    padding: 0 4px;
    font-size: 11px;
    color: var(--texte-doux);
  }
  .exemple {
    color: var(--texte-pale);
    font-style: italic;
  }
  .lies {
    margin: 4px 0;
    color: var(--texte-doux);
    line-height: 1.5;
  }
  h4 {
    margin: 12px 0 6px;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--texte-pale);
  }
  .grille {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 8px;
  }
  .temps {
    border: 1px solid var(--bord);
    border-radius: 8px;
    padding: 6px 8px;
    line-height: 1.55;
  }
  h5 {
    margin: 0 0 2px;
    font-size: 12px;
    color: var(--accent);
  }
  .nuage {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .syn {
    border: 1px solid var(--bord);
    background: var(--surface);
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 13px;
  }
  .syn:hover {
    border-color: var(--accent);
    color: var(--accent);
  }
  .analyse {
    padding-left: 18px;
    line-height: 1.7;
  }
  .stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin: 0;
  }
  .stats div {
    border: 1px solid var(--bord);
    border-radius: 8px;
    padding: 8px 10px;
  }
  dt {
    font-size: 12px;
    color: var(--texte-pale);
  }
  dd {
    margin: 2px 0 0;
    font-size: 18px;
    font-weight: 600;
  }
  .lisibilite {
    margin-top: 14px;
  }
  .jauge {
    height: 8px;
    border-radius: 4px;
    background: var(--bord);
    overflow: hidden;
  }
  .jauge span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.3s;
  }
</style>
