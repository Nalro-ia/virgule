<!-- Panneau des réglages : général, correction, IA, dictionnaire, apparence. -->
<script lang="ts">
  import { onMount } from "svelte";
  import { piegeFocus } from "$lib/accessibilite.ts";
  import { configuration, dansTauri, type Accent, type Theme } from "$lib/reglages.svelte.ts";
  import { chargerCatalogue, clePresente, detecterMateriel, enregistrerCle, listerModeles } from "$lib/ia/client.ts";
  import { PALIERS, memoireGraphique, memoireVive, palier, type Catalogue, type Materiel } from "$lib/ia/materiel.ts";
  import ChoixModele from "./ChoixModele.svelte";
  import InstallerDictionnaire from "./InstallerDictionnaire.svelte";
  import { detecterLanguageTool, detecterNgrammes, ouvrirPageLanguageTool, ouvrirPageNgrammes, testerLanguageTool } from "$lib/correction/languagetool.ts";
  import { estConseille as conseille, meilleurInstalle } from "$lib/ia/modeles.ts";
  import { etatModele, supprimerModele, telechargerModele, type InfosModele } from "$lib/correction/modele-client.ts";

  interface Props {
    onfermer: () => void;
    /** Relance l'assistant de premier lancement. */
    onassistant: () => void;
  }
  let { onfermer, onassistant }: Props = $props();

  // Analyse renforcée (LanguageTool) : saisie de l'adresse et test de connexion.
  let adresseLT = $state(configuration.reglages.languagetool.adresse);
  let testLT = $state<{ ok: boolean; message: string } | null>(null);
  // Démarrage automatique : dossier du serveur et ce que Virgule y trouve.
  let dossierLT = $state(configuration.reglages.languagetool.dossier);
  let detectionLT = $state<{ java: string | null; serveur: string | null } | null>(null);
  // Mémoire statistique : dossier des n-grammes trouvé (null : introuvable).
  let dossierNg = $state(configuration.reglages.languagetool.dossier_ngrammes);
  let detectionNg = $state<string | null | undefined>(undefined);
  async function detecterLT() {
    detectionLT = await detecterLanguageTool(dossierLT).catch(() => null);
    if (configuration.reglages.languagetool.ngrammes) detectionNg = await detecterNgrammes(dossierLT, dossierNg).catch(() => null);
  }
  async function enregistrerDossierNg() {
    if (dossierNg !== configuration.reglages.languagetool.dossier_ngrammes)
      await modifier(() => configuration.modifier({ languagetool: { ...configuration.reglages.languagetool, dossier_ngrammes: dossierNg.trim() } }));
    await detecterLT();
  }
  async function enregistrerDossierLT() {
    await detecterLT();
    if (dossierLT !== configuration.reglages.languagetool.dossier)
      await modifier(() => configuration.modifier({ languagetool: { ...configuration.reglages.languagetool, dossier: dossierLT.trim() } }));
  }
  $effect(() => {
    const lt = configuration.reglages.languagetool;
    if (section === "correction" && (lt.demarrage_auto || lt.ngrammes)) void detecterLT();
  });

  // Modèle de langue : état du téléchargement.
  let infosModele = $state<InfosModele | null>(null);
  let avanceModele = $state<number | null>(null);
  let erreurModele = $state("");
  $effect(() => {
    if (section === "correction") void etatModele().then((i) => (infosModele = i), () => (infosModele = null));
  });
  async function installerModele() {
    erreurModele = "";
    avanceModele = 0;
    const premiereFois = !infosModele?.installe;
    try {
      await telechargerModele((p) => (avanceModele = p));
      infosModele = await etatModele();
      if (premiereFois && !configuration.reglages.modele_homophones) await modifier(() => configuration.modifier({ modele_homophones: true }));
    } catch (e) {
      erreurModele = e instanceof Error ? e.message : String(e);
    } finally {
      avanceModele = null;
    }
  }
  async function retirerModele() {
    await modifier(() => configuration.modifier({ modele_homophones: false }));
    await supprimerModele().catch((e) => (erreurModele = String(e)));
    infosModele = await etatModele();
  }

  async function testerLT() {
    testLT = { ok: true, message: "Test en cours…" };
    try {
      const version = await testerLanguageTool(adresseLT);
      testLT = { ok: true, message: `Connexion réussie : LanguageTool ${version}.` };
      await configuration.modifier({ languagetool: { ...configuration.reglages.languagetool, adresse: adresseLT } });
    } catch (e) {
      testLT = { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
  }

  type Section = "general" | "correction" | "ia" | "dictionnaire" | "apparence";
  const SECTIONS: { cle: Section; libelle: string }[] = [
    { cle: "general", libelle: "Général" },
    { cle: "correction", libelle: "Correction" },
    { cle: "ia", libelle: "IA" },
    { cle: "dictionnaire", libelle: "Dictionnaire" },
    { cle: "apparence", libelle: "Apparence" },
  ];
  const THEMES: { cle: Theme; libelle: string }[] = [
    { cle: "systeme", libelle: "Comme Windows" },
    { cle: "clair", libelle: "Clair" },
    { cle: "sombre", libelle: "Sombre" },
  ];
  const ACCENTS: { cle: Accent; libelle: string }[] = [
    { cle: "indigo", libelle: "Indigo" },
    { cle: "bleu", libelle: "Bleu" },
    { cle: "vert", libelle: "Vert" },
    { cle: "rose", libelle: "Rose" },
    { cle: "orange", libelle: "Orange" },
  ];
  const TAILLES = [14, 16, 18, 20, 22];
  const LIBERATION: { minutes: number; libelle: string }[] = [
    { minutes: 0, libelle: "Jamais" },
    { minutes: 5, libelle: "Après 5 minutes" },
    { minutes: 10, libelle: "Après 10 minutes" },
    { minutes: 30, libelle: "Après 30 minutes" },
  ];

  let section = $state<Section>("general");
  let modeles = $state<string[]>([]);
  let etatModeles = $state<"" | "recherche" | "ok" | "erreur">("");
  let erreurModeles = $state("");
  let nouvelleCle = $state("");
  let cleEnregistree = $state(false);
  let materiel = $state<Materiel | null>(null);
  let catalogue = $state<Catalogue | null>(null);
  let erreur = $state("");
  let enregistrement = $state("");
  let captureRaccourci = $state(false);
  let nouveauMot = $state("");
  let filtreMots = $state("");

  const r = $derived(configuration.reglages);
  const ria = $derived(r.ia);
  const modeleActuel = $derived(ria.fournisseur === "ollama" ? ria.modele_ollama : ria.modele_openai);
  const adresseActuelle = $derived(ria.fournisseur === "ollama" ? ria.adresse_ollama : ria.adresse_openai);


  async function chercherModeles() {
    etatModeles = "recherche";
    erreurModeles = "";
    try {
      modeles = await listerModeles(ria.fournisseur, adresseActuelle);
      etatModeles = "ok";
      // Premier passage : on choisit d'office un modèle conseillé s'il est installé.
      if (!modeleActuel && ria.fournisseur === "ollama") {
        const choix = meilleurInstalle(modeles);
        if (choix) await modifier(() => configuration.modifierIa({ modele_ollama: choix }), `Modèle choisi : ${choix}.`);
      }
    } catch (e) {
      modeles = [];
      etatModeles = "erreur";
      erreurModeles = e instanceof Error ? e.message : String(e);
    }
  }

  function choisirModele(modele: string) {
    return modifier(() => configuration.modifierIa(ria.fournisseur === "ollama" ? { modele_ollama: modele } : { modele_openai: modele }));
  }

  async function changerFournisseur(fournisseur: "ollama" | "openai") {
    await modifier(() => configuration.modifierIa({ fournisseur }));
    modeles = [];
    etatModeles = "";
    if (fournisseur === "openai") cleEnregistree = await clePresente("openai");
    chercherModeles();
  }

  async function sauverCle(cle: string) {
    await modifier(() => enregistrerCle("openai", cle), cle ? "Clé rangée dans le coffre de Windows." : "Clé supprimée.");
    nouvelleCle = "";
    cleEnregistree = await clePresente("openai");
    if (cle) chercherModeles();
  }

  async function redetecter() {
    materiel = await detecterMateriel().catch(() => null);
  }

  onMount(async () => {
    cleEnregistree = await clePresente("openai");
    [materiel, catalogue] = await Promise.all([detecterMateriel().catch(() => null), chargerCatalogue().catch(() => null)]);
  });

  // Section IA ouverte : la liste des modèles installés est rafraîchie.
  $effect(() => {
    if (section === "ia" && etatModeles === "") chercherModeles();
  });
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
<div class="panneau" role="dialog" aria-modal="true" aria-labelledby="titre-reglages" tabindex="-1" use:piegeFocus>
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
          <h3>Démarrage</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.demarrage_auto}
              disabled={!dansTauri}
              onchange={(e) => modifier(() => configuration.modifier({ demarrage_auto: e.currentTarget.checked }))}
            />
            Lancer Virgule à l'ouverture de session Windows
          </label>
          <p class="aide">Virgule démarre caché : seule son icône apparaît près de l'horloge, et le raccourci est prêt.</p>
        </section>
        <section>
          <h3>Extension navigateur</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.extension_navigateur}
              disabled={!dansTauri}
              onchange={(e) => modifier(() => configuration.modifier({ extension_navigateur: e.currentTarget.checked }))}
            />
            Corriger aussi dans Chrome et Edge, avec l'extension Virgule
          </label>
          <p class="aide">
            L'extension passe le texte à Virgule, sur ton ordinateur, et à rien d'autre : aucun serveur, aucun port
            réseau ouvert. Décocher retire Virgule des navigateurs.
          </p>
        </section>
        <section>
          <h3>Mises à jour</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.verifier_mises_a_jour}
              onchange={(e) => modifier(() => configuration.modifier({ verifier_mises_a_jour: e.currentTarget.checked }))}
            />
            Vérifier au démarrage si une nouvelle version existe
          </label>
          <p class="aide">Seule la liste des versions est consultée ; rien d'autre n'est envoyé. Aucune télémétrie.</p>
        </section>
        <section>
          <h3>Assistant de démarrage</h3>
          <p class="aide">Présentation, raccourci, détection du matériel et choix de l'IA.</p>
          <button class="bouton secondaire" onclick={onassistant}>Relancer l'assistant</button>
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
        <section>
          <h3>À propos</h3>
          <p class="aide">
            <strong>Virgule</strong>, créé par Orlan (Nalro-IA). Logiciel libre sous licence GPL v3 ou ultérieure, avec
            des conditions supplémentaires : la mention d'auteur doit être conservée, et une version modifiée doit être
            présentée comme différente de Virgule.
          </p>
          <p class="aide">
            Analyse grammaticale : Grammalecte, d'Olivier R. (GPL v3).<br />
            Définitions : contributeurs du Wiktionnaire ; fréquences : Lexique 4, de B. New et C. Pallier (CC BY-SA 4.0).<br />
            Code source : github.com/Nalro-IA/virgule
          </p>
        </section>
      {:else if section === "correction"}
        <section>
          <h3>Langage familier</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.langage_familier}
              onchange={(e) => modifier(() => configuration.modifier({ langage_familier: e.currentTarget.checked }))}
            />
            Accepter « j'ai pas », « t'as vu » et les abréviations des messages (tkt, bcp, mdr…)
          </label>
          <p class="aide">Pour discuter entre proches. À laisser éteint pour un courriel ou un devoir ; les vraies fautes restent signalées.</p>
        </section>
        <section>
          <h3>Typographie stricte</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.typographie_stricte}
              onchange={(e) => modifier(() => configuration.modifier({ typographie_stricte: e.currentTarget.checked }))}
            />
            Signaler aussi l'apostrophe droite ('), les espaces insécables, la virgule devant « mais » et l'écriture des heures (18 h 30)
          </label>
          <p class="aide">Utile pour un texte destiné à l'impression ; inutile dans un message courant.</p>
        </section>
        <section>
          <h3>Homophones, accords et verbes (modèle de langue)</h3>
          {#if infosModele?.installe}
            <label class="case">
              <input
                type="checkbox"
                checked={r.modele_homophones}
                onchange={(e) => modifier(() => configuration.modifier({ modele_homophones: e.currentTarget.checked }))}
              />
              Trancher les homophones (et/est, a/à, ces/ses…) et vérifier les accords, les verbes et les mots pris pour un autre avec le modèle
            </label>
            {#if infosModele.ancien && avanceModele === null}
              <p class="aide">Un modèle plus sûr est disponible : entraîné sur des fautes, il en trouve davantage. {r.verifier_mises_a_jour && r.modele_homophones ? "Virgule le télécharge seul après son démarrage ; l'ancien sert en attendant." : ""}</p>
              <button class="bouton secondaire" onclick={installerModele}>
                Mettre à jour le modèle ({Math.round(infosModele.taille_octets / 1_000_000)} Mo)
              </button>
            {/if}
            {#if avanceModele === null}<button class="lien" onclick={retirerModele}>Supprimer le modèle du disque</button>{/if}
          {/if}
          {#if avanceModele !== null}
            <p class="aide" role="status">Téléchargement… {Math.round(avanceModele * 100)} %</p>
            <progress max="1" value={avanceModele}></progress>
          {:else if !infosModele?.installe}
            <button class="bouton secondaire" disabled={!dansTauri} onclick={installerModele}>
              Télécharger le modèle ({infosModele ? Math.round(infosModele.taille_octets / 1_000_000) : 131} Mo)
            </button>
          {/if}
          {#if erreurModele}<p class="aide erreur">{erreurModele}</p>{/if}
          <p class="aide">
            Facultatif. Un modèle entraîné pour Virgule à partir de CamemBERT (Inria) lit la phrase et dit quelle orthographe y convient : « Le paracétamol
            et stable » → « est », « de deux manière » → « manières », « les ouvriers, venus de loin, travaille » → « travaillent ». Il ne réécrit rien et tourne sur ce PC, sans Internet
            une fois téléchargé. Il double presque la détection des homophones. Ce qu'il est seul à voir
            (un accord, un verbe, un mot pris pour un autre comme « élus directement pas l'assemblée » → « par », un « ne » oublié) est signalé
            « à vérifier », jamais corrigé d'office ; sur un long texte, ces remarques s'affichent au fur et à mesure.
          </p>
        </section>
        <section>
          <h3>Style</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.style.repetitions}
              onchange={(e) => modifier(() => configuration.modifier({ style: { ...r.style, repetitions: e.currentTarget.checked } }))}
            />
            Signaler les répétitions proches
          </label>
          <label class="case">
            Signaler les phrases de plus de
            <select
              value={r.style.phrase_longue}
              onchange={(e) => modifier(() => configuration.modifier({ style: { ...r.style, phrase_longue: Number(e.currentTarget.value) } }))}
              aria-label="Seuil des phrases longues"
            >
              <option value={0}>— (désactivé)</option>
              {#each [20, 25, 30, 35, 40] as n}<option value={n}>{n} mots</option>{/each}
            </select>
          </label>
        </section>
        <section>
          <h3>Analyse renforcée (LanguageTool)</h3>
          <label class="case">
            <input
              type="checkbox"
              checked={r.languagetool.actif}
              onchange={(e) => modifier(() => configuration.modifier({ languagetool: { ...r.languagetool, actif: e.currentTarget.checked } }))}
            />
            Ajouter les signalements d'un serveur LanguageTool installé sur cet ordinateur
          </label>
          <div class="ligne">
            <input type="text" bind:value={adresseLT} aria-label="Adresse du serveur LanguageTool" spellcheck="false" />
            <button class="bouton secondaire" onclick={testerLT}>Tester</button>
          </div>
          {#if testLT}<p class="aide" class:erreur={!testLT.ok}>{testLT.message}</p>{/if}
          <label class="case">
            <input
              type="checkbox"
              checked={r.languagetool.demarrage_auto}
              disabled={!dansTauri}
              onchange={(e) =>
                modifier(() => configuration.modifier({ languagetool: { ...r.languagetool, demarrage_auto: e.currentTarget.checked } }))}
            />
            Lancer le serveur automatiquement (et l'arrêter en quittant Virgule)
          </label>
          {#if r.languagetool.demarrage_auto || r.languagetool.ngrammes}
            <div class="ligne">
              <input
                type="text"
                bind:value={dossierLT}
                onchange={enregistrerDossierLT}
                placeholder="Dossier de LanguageTool, par exemple C:\LanguageTool"
                aria-label="Dossier de LanguageTool"
                spellcheck="false"
              />
              <button class="bouton secondaire" onclick={enregistrerDossierLT}>Vérifier</button>
            </div>
            {#if detectionLT}
              <p class="aide" class:erreur={!detectionLT.java}>
                {detectionLT.java ? `Java trouvé : ${detectionLT.java}` : "Java introuvable : installe Java 17 ou plus récent (par exemple Eclipse Temurin)."}
              </p>
              <p class="aide" class:erreur={!detectionLT.serveur}>
                {detectionLT.serveur
                  ? `Serveur trouvé : ${detectionLT.serveur}`
                  : "languagetool-server.jar introuvable dans ce dossier. Indique le dossier décompressé de LanguageTool."}
              </p>
            {/if}
            {#if r.languagetool.demarrage_auto}
              <p class="aide">Le serveur met une dizaine de secondes à démarrer et utilise environ 1 Go de mémoire.</p>
            {/if}
          {/if}
          <label class="case">
            <input
              type="checkbox"
              checked={r.languagetool.ngrammes}
              disabled={!dansTauri}
              onchange={(e) => modifier(() => configuration.modifier({ languagetool: { ...r.languagetool, ngrammes: e.currentTarget.checked } }))}
            />
            Mémoire statistique : comparer chaque passage à des milliards de mots de français correct
          </label>
          {#if r.languagetool.ngrammes}
            {#if detectionNg}
              <p class="aide">N-grammes trouvés : {detectionNg}</p>
            {:else if detectionNg === null}
              <p class="aide erreur">
                N-grammes introuvables. Télécharge « ngrams-fr » (1,8 Go, 3,2 Go une fois décompressé) et décompresse-le dans
                le dossier de LanguageTool, ou indique son dossier :
              </p>
              <div class="ligne">
                <input
                  type="text"
                  bind:value={dossierNg}
                  onchange={enregistrerDossierNg}
                  placeholder="Dossier des n-grammes, par exemple C:\LanguageTool\ngrams-fr"
                  aria-label="Dossier des n-grammes"
                  spellcheck="false"
                />
                <button class="bouton secondaire" onclick={enregistrerDossierNg}>Vérifier</button>
              </div>
              <button class="lien" onclick={() => ouvrirPageNgrammes()}>Page de téléchargement des n-grammes</button>
            {/if}
            <p class="aide">
              Repère les mots qui existent mais sont mal employés (a/à, ses/ces, singulier/pluriel) en comparant leur contexte
              aux n-grammes de LanguageTool. Demande Java ; l'analyse prend environ une seconde de plus.
            </p>
          {/if}
          <p class="aide">
            Facultatif. LanguageTool demande Java et environ 250 Mo. Télécharge le serveur depuis la page officielle et
            décompresse-le ; Virgule peut le lancer pour toi, ou lance-le toi-même sur le port 8081. Seule une adresse locale
            est acceptée : ton texte ne quitte pas l'ordinateur.
            <button class="lien" onclick={() => ouvrirPageLanguageTool()}>Page officielle de LanguageTool</button>
          </p>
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
      {:else if section === "ia"}
        <section>
          <h3>Fournisseur</h3>
          <div class="choix" role="radiogroup" aria-label="Fournisseur">
            <button role="radio" aria-checked={ria.fournisseur === "ollama"} class:choisi={ria.fournisseur === "ollama"} onclick={() => changerFournisseur("ollama")}
              >Ollama (sur ce PC)</button
            >
            <button role="radio" aria-checked={ria.fournisseur === "openai"} class:choisi={ria.fournisseur === "openai"} onclick={() => changerFournisseur("openai")}
              >Service compatible OpenAI</button
            >
          </div>
          <p class="aide">
            {#if ria.fournisseur === "ollama"}
              Le texte ne quitte pas ton ordinateur. Ollama doit être lancé.
            {:else}
              LM Studio, serveur llama.cpp, ou un service en ligne (Mistral, OpenAI, OpenRouter…).
            {/if}
          </p>
        </section>

        {#if ria.fournisseur === "openai"}
          <section>
            <h3>Service</h3>
            <div class="grille">
              <label for="nom-service">Nom</label>
              <input id="nom-service" type="text" value={ria.nom_openai} onchange={(e) => modifier(() => configuration.modifierIa({ nom_openai: e.currentTarget.value }))} />
              <label for="adresse-service">Adresse</label>
              <input
                id="adresse-service"
                type="text"
                value={ria.adresse_openai}
                placeholder="https://api.mistral.ai/v1"
                onchange={(e) => modifier(() => configuration.modifierIa({ adresse_openai: e.currentTarget.value }))}
              />
            </div>
            <label class="case">
              <input type="checkbox" checked={ria.openai_local} onchange={(e) => modifier(() => configuration.modifierIa({ openai_local: e.currentTarget.checked }))} />
              Ce service tourne sur mon ordinateur
            </label>
            <p class="aide">Décoché, Virgule demande confirmation avant d'envoyer un texte qui ressemble à un mot de passe ou à une clé.</p>
          </section>
          <section>
            <h3>Clé d'API</h3>
            <p class="aide">
              {cleEnregistree ? "Une clé est enregistrée." : "Aucune clé (inutile pour un service local)."} Elle est rangée dans le coffre de Windows,
              jamais dans un fichier, et Virgule ne l'affiche plus.
            </p>
            <form class="ligne" onsubmit={(e) => { e.preventDefault(); sauverCle(nouvelleCle.trim()); }}>
              <input type="password" bind:value={nouvelleCle} placeholder={cleEnregistree ? "Remplacer la clé" : "Coller la clé"} autocomplete="off" aria-label="Clé d'API" disabled={!dansTauri} />
              <button class="bouton secondaire" type="submit" disabled={!nouvelleCle.trim()}>Enregistrer</button>
              {#if cleEnregistree}<button class="lien" type="button" onclick={() => sauverCle("")}>Supprimer</button>{/if}
            </form>
          </section>
        {:else}
          <section>
            <h3>Adresse d'Ollama</h3>
            <input
              type="text"
              value={ria.adresse_ollama}
              onchange={(e) => modifier(() => configuration.modifierIa({ adresse_ollama: e.currentTarget.value }))}
              aria-label="Adresse d'Ollama"
            />
          </section>
        {/if}

        <section>
          <h3>Modèle</h3>
          <div class="ligne">
            {#if modeles.length}
              <select value={modeleActuel} onchange={(e) => choisirModele(e.currentTarget.value)} aria-label="Modèle">
                {#if !modeles.includes(modeleActuel)}<option value={modeleActuel}>{modeleActuel || "Choisir…"}</option>{/if}
                {#each modeles as m}<option value={m}>{m}{conseille(m) ? " (conseillé)" : ""}</option>{/each}
              </select>
            {:else}
              <input type="text" value={modeleActuel} placeholder="nom du modèle" onchange={(e) => choisirModele(e.currentTarget.value.trim())} aria-label="Modèle" />
            {/if}
            <button class="bouton secondaire" onclick={chercherModeles} disabled={etatModeles === "recherche"}>
              {etatModeles === "recherche" ? "Connexion…" : "Tester la connexion"}
            </button>
          </div>
          {#if etatModeles === "ok"}
            <p class="aide ok">Connexion réussie : {modeles.length} modèle{modeles.length > 1 ? "s" : ""} disponible{modeles.length > 1 ? "s" : ""}.</p>
          {:else if etatModeles === "erreur"}
            <p class="erreur">{erreurModeles}</p>
          {/if}
        </section>
        {#if ria.fournisseur === "ollama"}
          <section>
            <h3>Ton ordinateur</h3>
            {#if materiel}
              {@const p = palier(materiel)}
              <p class="aide">
                {materiel.cartes.map((c) => c.nom).join(", ") || "Aucune carte graphique dédiée"}
                {memoireGraphique(materiel) ? ` · ${memoireGraphique(materiel)} Go de mémoire graphique` : ""} · {memoireVive(materiel).toFixed(0)} Go de mémoire vive.
                <b>{PALIERS[p].titre}</b> : {PALIERS[p].description.toLowerCase()}
              </p>
              <button class="lien" onclick={redetecter}>Détecter à nouveau</button>
            {:else}
              <p class="aide">La détection du matériel n'est disponible que dans l'application installée.</p>
            {/if}
          </section>
          {#if catalogue && etatModeles === "ok"}
            <section>
              <h3>Modèles conseillés</h3>
              <ChoixModele
                {catalogue}
                {materiel}
                installes={modeles}
                adresse={ria.adresse_ollama}
                actuel={ria.modele_ollama}
                onchoisir={choisirModele}
                ontelecharge={chercherModeles}
              />
            </section>
          {/if}
        {/if}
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
        <section>
          <h3>Dictionnaire de définitions</h3>
          <InstallerDictionnaire gestion />
          <p class="aide">Sources : Wiktionnaire et Lexique 4 (licence CC BY-SA 4.0).</p>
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
        <section>
          <h3>Couleur d'accent</h3>
          <div class="choix" role="radiogroup" aria-label="Couleur d'accent">
            {#each ACCENTS as a}
              <button
                role="radio"
                aria-checked={r.accent === a.cle}
                class:choisi={r.accent === a.cle}
                onclick={() => modifier(() => configuration.modifier({ accent: a.cle }))}
                ><span class="pastille-accent" data-accent={a.cle} aria-hidden="true"></span>{a.libelle}</button
              >
            {/each}
          </div>
        </section>
        <section>
          <h3>Taille du texte</h3>
          <p class="aide">Taille du texte à corriger.</p>
          <select
            value={r.taille_texte}
            onchange={(e) => modifier(() => configuration.modifier({ taille_texte: Number(e.currentTarget.value) }))}
            aria-label="Taille du texte"
          >
            {#each TAILLES as t}<option value={t}>{t} px{t === 16 ? " (par défaut)" : ""}</option>{/each}
          </select>
        </section>
      {/if}

      <p class="retour" role="status">
        {#if erreur}<span class="erreur">{erreur}</span>{:else}{enregistrement}{/if}
      </p>
    </div>
  </div>
</div>

<style>
  .pastille-accent {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    margin-right: 6px;
    vertical-align: middle;
  }
  .pastille-accent[data-accent="indigo"] {
    background: light-dark(#4f46e5, #7c74ff);
  }
  .pastille-accent[data-accent="bleu"] {
    background: light-dark(#1d6fd8, #4f9cff);
  }
  .pastille-accent[data-accent="vert"] {
    background: light-dark(#15803d, #34c46a);
  }
  .pastille-accent[data-accent="rose"] {
    background: light-dark(#c0266d, #f0609f);
  }
  .pastille-accent[data-accent="orange"] {
    background: light-dark(#b45309, #f59e3b);
  }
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
  input[type="password"],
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
  .grille {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 12px;
    align-items: center;
    margin-bottom: 10px;
  }
  .grille label {
    font-size: 13px;
    color: var(--texte-doux);
  }
  .aide.ok {
    color: var(--succes);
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
