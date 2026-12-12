<!--
  Liste des modèles du catalogue adaptés à la machine : installé ou à télécharger,
  vitesse estimée, qualité mesurée. Sert dans l'assistant et dans les réglages.
-->
<script lang="ts">
  import { annuler, telechargerModele } from "$lib/ia/client.ts";
  import {
    LIBELLES_VITESSE,
    formaterOctets,
    memeModele,
    modeleConseille,
    vitesse,
    type Catalogue,
    type Materiel,
    type ModeleCatalogue,
  } from "$lib/ia/materiel.ts";

  interface Props {
    catalogue: Catalogue;
    /** `null` : matériel inconnu (navigateur) ; tous les modèles sont montrés. */
    materiel: Materiel | null;
    installes: string[];
    adresse: string;
    actuel: string;
    onchoisir: (nom: string) => void;
    /** Appelé après un téléchargement réussi, pour rafraîchir la liste des modèles installés. */
    ontelecharge: () => void;
  }
  let { catalogue, materiel, installes, adresse, actuel, onchoisir, ontelecharge }: Props = $props();

  let telechargement = $state<{ nom: string; id: number; statut: string; fait: number; total: number } | null>(null);
  let erreur = $state("");
  let tout = $state(false);

  const conseille = $derived(materiel ? modeleConseille(catalogue, materiel) : null);
  const liste = $derived(
    catalogue.modeles
      .map((m) => ({ modele: m, vitesse: materiel ? vitesse(m, materiel) : null }))
      .filter((x) => tout || !materiel || x.vitesse !== null),
  );
  const installe = (m: ModeleCatalogue) => installes.find((i) => memeModele(i, m.nom));

  async function telecharger(m: ModeleCatalogue) {
    erreur = "";
    const envoi = telechargerModele(adresse, m.nom, (a) => {
      if (telechargement) Object.assign(telechargement, { statut: a.statut, fait: a.fait, total: a.total });
    });
    telechargement = { nom: m.nom, id: envoi.id, statut: "Préparation…", fait: 0, total: 0 };
    try {
      await envoi.reponse;
      const fini = telechargement?.nom === m.nom;
      telechargement = null;
      if (fini) {
        ontelecharge();
        onchoisir(m.nom);
      }
    } catch (e) {
      telechargement = null;
      erreur = e instanceof Error ? e.message : String(e);
    }
  }

  function arreter() {
    if (!telechargement) return;
    annuler(telechargement.id);
    telechargement = null;
  }

  /** Statuts d'Ollama traduits. */
  function statut(s: string): string {
    if (s.startsWith("pulling manifest")) return "Préparation…";
    if (s.startsWith("pulling")) return "Téléchargement…";
    if (s.startsWith("verifying")) return "Vérification…";
    if (s.startsWith("writing") || s.startsWith("success")) return "Installation…";
    return s;
  }
</script>

<ul class="modeles">
  {#each liste as { modele: m, vitesse: v } (m.nom)}
    {@const deja = installe(m)}
    {@const choisi = !!deja && memeModele(deja, actuel)}
    <li class:conseille={conseille?.nom === m.nom} class:choisi>
      <div class="entete">
        <b>{m.libelle}</b>
        {#if conseille?.nom === m.nom}<span class="badge">Conseillé</span>{/if}
        {#if v}<span class="vitesse v-{v}">{LIBELLES_VITESSE[v]}</span>{/if}
      </div>
      <p class="description">{m.description}</p>
      <p class="details">
        {m.taille.toString().replace(".", ",")} Go · licence {m.licence}
        {#if m.qualite}· corrige {Math.round(m.qualite.corrigees * 100)} %, abîme {Math.round(m.qualite.abimees * 100)} %{:else}· pas encore évalué{/if}
      </p>
      {#if telechargement?.nom === m.nom}
        <div class="progression" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={telechargement.total ? Math.round((telechargement.fait / telechargement.total) * 100) : 0}>
          <div class="barre" style:width="{telechargement.total ? (telechargement.fait / telechargement.total) * 100 : 3}%"></div>
        </div>
        <p class="details">
          {statut(telechargement.statut)}
          {#if telechargement.total}{formaterOctets(telechargement.fait)} sur {formaterOctets(telechargement.total)}{/if}
          <button class="lien" onclick={arreter}>Arrêter</button>
        </p>
      {:else}
        <div class="actions">
          {#if choisi}
            <span class="utilise">✓ Utilisé</span>
          {:else if deja}
            <button class="bouton secondaire petit" onclick={() => onchoisir(deja)}>Utiliser</button>
          {:else}
            <button class="bouton secondaire petit" onclick={() => telecharger(m)} disabled={!!telechargement}>Télécharger ({m.taille.toString().replace(".", ",")} Go)</button>
          {/if}
        </div>
      {/if}
    </li>
  {/each}
</ul>
{#if erreur}<p class="erreur">{erreur}</p>{/if}
{#if materiel && catalogue.modeles.length > liste.length}
  <button class="lien" onclick={() => (tout = true)}>Voir aussi les modèles trop gros pour cet ordinateur</button>
{/if}

<style>
  .modeles {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  li {
    border: 1px solid var(--bord);
    border-radius: 10px;
    padding: 10px 12px;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 2px 12px;
  }
  li.conseille {
    border-color: color-mix(in srgb, var(--accent) 50%, var(--bord));
    background: var(--accent-doux);
  }
  li.choisi {
    border-color: color-mix(in srgb, var(--succes) 50%, var(--bord));
  }
  .entete {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .badge {
    font-size: 11px;
    font-weight: 600;
    color: white;
    background: var(--accent);
    padding: 1px 8px;
    border-radius: 999px;
  }
  .vitesse {
    font-size: 11.5px;
    padding: 1px 8px;
    border-radius: 999px;
    border: 1px solid var(--bord);
    color: var(--texte-doux);
  }
  .v-rapide {
    color: var(--succes);
  }
  .v-lente {
    color: var(--f-typographie);
  }
  .description,
  .details {
    grid-column: 1;
    margin: 0;
    font-size: 12.5px;
    color: var(--texte-doux);
  }
  .details {
    font-size: 12px;
    color: var(--texte-pale);
  }
  .actions {
    grid-column: 2;
    grid-row: 1 / span 3;
    align-self: center;
  }
  .petit {
    padding: 5px 12px;
    font-size: 12.5px;
  }
  .utilise {
    font-size: 12.5px;
    color: var(--succes);
    font-weight: 600;
  }
  .progression {
    grid-column: 1 / -1;
    height: 6px;
    border-radius: 3px;
    background: var(--surface-2);
    overflow: hidden;
    margin-top: 6px;
  }
  .barre {
    height: 100%;
    background: var(--accent);
    transition: width 0.3s;
  }
  .erreur {
    color: var(--f-orthographe);
    font-size: 12.5px;
  }
</style>
