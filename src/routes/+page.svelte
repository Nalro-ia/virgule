<!--
  Fenêtre principale de Virgule : texte à gauche, fautes à droite, actions en bas.
  La logique de correction est dans src/lib/correction (testée sans fenêtre) ; cette
  page relie l'interface, la partie Rust et le moteur.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { listen } from "@tauri-apps/api/event";

  import Editeur from "$lib/composants/Editeur.svelte";
  import Fiche from "$lib/composants/Fiche.svelte";
  import Reglages from "$lib/composants/Reglages.svelte";
  import RevueIA from "$lib/composants/RevueIA.svelte";
  import Assistant from "$lib/composants/Assistant.svelte";
  import MiseAJour from "$lib/composants/MiseAJour.svelte";
  import Outils, { type Outil } from "$lib/composants/Outils.svelte";
  import { configuration, dansTauri } from "$lib/reglages.svelte.ts";
  import { SourceGrammalecte } from "$lib/correction/grammalecte.ts";
  import { FAMILLES, fusionner, type Famille, type Signalement } from "$lib/correction/signalement.ts";
  import { appliquer, decaler, evidentes, hesitations, type Passage } from "$lib/correction/corrections.ts";
  import { cleOccurrence, filtrer } from "$lib/correction/filtres.ts";
  import { appliquerModifications, modifications as listerModifications, plagesModifiees, type Modification } from "$lib/correction/differences.ts";
  import { Historique } from "$lib/correction/historique.ts";
  import { analyserStyle } from "$lib/correction/style.ts";
  import { analyserReglesVirgule } from "$lib/correction/regles-virgule.ts";
  import { accorderSynonyme } from "$lib/correction/accord.ts";
  import { SourceLanguageTool, testerLanguageTool } from "$lib/correction/languagetool.ts";
  import { libererModele, mettreAJourModele, sourceAccords, sourceFautes, sourceModele, sourceMots } from "$lib/correction/modele-client.ts";
  import {
    CONSIGNE_EXPLICATION,
    LANGUES,
    TONS,
    consigne,
    demandeExplication,
    estTraduction,
    langueCible,
    libelleAction,
    nomLangue,
    phraseAutour,
    temperature,
    type Action,
  } from "$lib/ia/consignes.ts";
  import { TAILLE_BLOC, assembler, decouper, nettoyerReponse } from "$lib/ia/texte.ts";
  import { langueDuTexte, referencesPerdues, modificationsDouteuses, secretApparent } from "$lib/ia/garde-fous.ts";
  import { annuler as annulerEnvoi, connexion, envoyer, listerModeles, modeleCharge } from "$lib/ia/client.ts";
  import { meilleurInstalle } from "$lib/ia/modeles.ts";
  import { menuClavier } from "$lib/accessibilite.ts";

  const MAX_FICHES = 80;
  const DELAI_ANALYSE_MS = 250;
  /** Attente la plus longue des vérifications lentes avant chaque passe de « Corriger l'évident ». */
  const ATTENTE_EVIDENT_MS = 2000;
  const DELAI_ATTENTE_MS = 200;
  const MAX_PASSES_EVIDENT = 5;

  const grammalecte = new SourceGrammalecte();
  const languagetool = new SourceLanguageTool();
  const modele = sourceModele();
  const motsModele = sourceMots();
  const REGLES_FAUTES = ["modele_fautes", "modele_gestes", "modele_ne"];
  const fautesModele = sourceFautes((mot) => grammalecte.analyserMot(mot));
  const accords = sourceAccords((phrases) => grammalecte.candidatsAccord(phrases));
  /** État du module LanguageTool facultatif. */
  let etatLT = $state<"inactif" | "attente" | "pret" | "erreur">("inactif");
  let erreurLTSignalee = false;
  let erreurModeleSignalee = false;
  const historique = new Historique();

  type EtatMoteur = "chargement" | "pret" | "veille" | "erreur";

  let texte = $state("");
  let origine = $state("");
  let signalements = $state<Signalement[]>([]);
  let occurrencesIgnorees = $state(new Set<string>());
  let filtre = $state<Famille | null>(null);
  /** Fiche dépliée, repérée par sa faute (position et règle) : elle se referme d'elle-même si le texte change. */
  let activeCle = $state<string | null>(null);
  let etatMoteur = $state<EtatMoteur>("chargement");
  let dureeAnalyse = $state(0);
  /** Ce que l'analyse attend encore : on n'annonce « aucune faute » qu'une fois tout terminé. */
  let enAttente = $state<"rien" | "moteur" | "verification">("rien");
  let minuterieAttente: ReturnType<typeof setTimeout> | undefined;
  let numeroAnalyse = 0;
  /** Se termine quand LanguageTool et le modèle de langue ont répondu (ou échoué). */
  let sourcesLentes: Promise<unknown> = Promise.resolve();
  let version = $state("");
  let enPause = $state(false);
  let reglagesOuverts = $state(false);
  let bandeau = $state<{ nature: "info" | "alerte"; message: string; action?: { libelle: string; faire: () => void } } | null>(null);
  /** Demande d'IA en cours : action, bloc traité, aperçu de la réponse. */
  let ia = $state<{ action: Action; id: number; bloc: number; blocs: number; recu: string; chargement: boolean } | null>(null);
  let assistantOuvert = $state(false);
  /** Vrai quand le texte vient d'une autre application (raccourci) : « Remplacer » sait où le remettre. */
  let sourceConnue = $state(false);
  let iaAnnulee = false;
  /** Revue des modifications de l'IA : texte d'avant, modifications, celles qui sont gardées. */
  let revue = $state<{
    titre: string;
    avant: string;
    liste: Modification[];
    retenues: Set<number>;
    /** Relecture : modifications qui ressemblent à une reformulation, annulées d'office. */
    douteuses: Set<number>;
    perdues: string[];
  } | null>(null);
  let menuReformuler = $state(false);
  let menuTraduire = $state(false);
  /** Traduction affichée dans le volet de droite, avec le texte d'avant pour y revenir. */
  let traduction = $state<{ titre: string; avant: string; perdues: string[] } | null>(null);
  /** Langue du texte quand ce n'est pas le français : pas de correction française. */
  let texteEtranger = $state<"en" | "es" | "de" | "it" | null>(null);
  let annonce = $state("");
  /** Incrémenté à chaque changement de l'historique, pour rafraîchir les boutons Annuler et Rétablir. */
  let versionHistorique = $state(0);

  let editeur: Editeur;
  let minuterieAnalyse: ReturnType<typeof setTimeout> | undefined;
  let minuterieAnnonce: ReturnType<typeof setTimeout> | undefined;
  let minuterieLiberation: ReturnType<typeof setTimeout> | undefined;
  /** Texte au début de la frappe en cours, mémorisé dans l'historique à la première touche. */
  let texteAvantFrappe = "";
  let frappeEnCours = false;
  /** Vrai quand la fenêtre est cachée (Virgule reste dans la zone de notification). */
  let fenetreCachee = false;

  const raccourci = $derived(configuration.reglages.raccourci);
  const cleFiche = (s: Signalement) => `${s.debut}:${s.fin}:${s.regle}`;
  const visibles = $derived(
    filtrer(signalements, texte, {
      dictionnaire: configuration.motsConnus,
      reglesIgnorees: configuration.reglesIgnorees,
      occurrencesIgnorees,
    }),
  );
  // Liste affichée : les conseils de style (répétitions, phrases longues) viennent après les fautes.
  const filtrees = $derived(
    filtre
      ? visibles.filter((s) => s.famille === filtre)
      : [...visibles.filter((s) => s.famille !== "style"), ...visibles.filter((s) => s.famille === "style")],
  );
  const nbEvidentes = $derived(evidentes(visibles).length);
  const compte = $derived(
    Object.fromEntries(FAMILLES.map((f) => [f.cle, visibles.filter((s) => s.famille === f.cle).length])),
  );
  const modifie = $derived(origine !== "" && texte !== origine);
  const modifications = $derived(plagesModifiees(origine, texte));
  const registre = $derived({
    familier: configuration.reglages.langage_familier,
    typographieStricte: configuration.reglages.typographie_stricte,
  });
  const active = $derived(activeCle === null ? null : visibles.findIndex((s) => cleFiche(s) === activeCle));
  const peutAnnuler = $derived.by(() => {
    void versionHistorique; // l'historique n'est pas réactif : ce compteur signale ses changements
    return historique.peutAnnuler || frappeEnCours;
  });
  const peutRetablir = $derived.by(() => {
    void versionHistorique;
    return historique.peutRetablir;
  });

  // Thème : appliqué à <html>, voir src/app.css.
  $effect(() => {
    document.documentElement.dataset.theme = configuration.reglages.theme;
  });
  // Couleur d'accent et taille du texte : appliquées à <html>, voir src/app.css.
  $effect(() => {
    document.documentElement.dataset.accent = configuration.reglages.accent;
    document.documentElement.style.setProperty("--taille-texte", `${configuration.reglages.taille_texte}px`);
  });

  // Typographie stricte : les options du moteur changent, le texte est réanalysé.
  $effect(() => {
    const typographieStricte = configuration.reglages.typographie_stricte;
    grammalecte.definirReglages({ typographieStricte }).then(() => analyser());
  });

  // État de LanguageTool affiché dès l'ouverture, sans attendre une analyse : le serveur
  // peut être en démarrage (lancé par Virgule), le test attend qu'il réponde.
  let essaiLT = 0;
  $effect(() => {
    const { actif, adresse } = configuration.reglages.languagetool;
    const essai = ++essaiLT;
    if (!actif || !dansTauri) {
      etatLT = "inactif";
      return;
    }
    etatLT = "attente";
    testerLanguageTool(adresse).then(
      () => essai === essaiLT && (etatLT = "pret"),
      () => essai === essaiLT && (etatLT = "erreur"),
    );
  });

  // Réglages de style, de registre ou de LanguageTool modifiés : nouvelle analyse (les sources gardent
  // leurs résultats en cache).
  let styleConnu = "";
  $effect(() => {
    const style = JSON.stringify([configuration.reglages.style, configuration.reglages.languagetool, configuration.reglages.modele_homophones, configuration.reglages.langage_familier]);
    if (styleConnu && style !== styleConnu) {
      erreurLTSignalee = false;
      erreurModeleSignalee = false;
      analyser();
    }
    styleConnu = style;
  });

  function annoncer(message: string) {
    annonce = message;
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(() => (annonce = ""), 4000);
  }

  /** Affiche l'attente après un court délai, pour ne pas clignoter à chaque lettre. */
  function attendre(quoi: typeof enAttente) {
    clearTimeout(minuterieAttente);
    if (quoi === "rien" || enAttente !== "rien") enAttente = quoi;
    else minuterieAttente = setTimeout(() => (enAttente = quoi), DELAI_ATTENTE_MS);
  }

  async function analyser() {
    const numero = ++numeroAnalyse;
    sourcesLentes = Promise.resolve();
    attendre("moteur");
    const lentes: Promise<unknown>[] = [];
    try {
      await analyserSources(lentes);
    } finally {
      if (numero === numeroAnalyse) {
        sourcesLentes = Promise.allSettled(lentes);
        attendre(lentes.length ? "verification" : "rien");
        sourcesLentes.then(() => numero === numeroAnalyse && attendre("rien"));
      }
    }
  }

  /** Lance toutes les sources ; les plus lentes sont ajoutées à `lentes` sans être attendues. */
  async function analyserSources(lentes: Promise<unknown>[]) {
    const instantane = texte;
    if (!instantane.trim()) {
      signalements = [];
      texteEtranger = null;
      return;
    }
    // Texte dans une autre langue (traduction, texte collé) : les moteurs français
    // ne signaleraient que de fausses fautes.
    const langue = langueDuTexte(instantane);
    texteEtranger = langue && langue !== "fr" ? langue : null;
    if (texteEtranger) {
      signalements = [];
      return;
    }
    if (!grammalecte.chargee) etatMoteur = "chargement";
    try {
      const r = await grammalecte.analyser(instantane);
      etatMoteur = "pret";
      if (instantane !== texte) return; // texte modifié entre-temps : une autre analyse suit
      const regles = analyserReglesVirgule(instantane, configuration.reglesIgnorees);
      const style = analyserStyle(instantane, configuration.reglages.style);
      // Ordre des sources : il départage les règles à confiance égale (Grammalecte d'abord).
      signalements = fusionner([r.signalements, regles, style], instantane, registre);
      if (r.nouveaux) dureeAnalyse = r.duree;
      // Sources plus lentes (LanguageTool, modèle de langue) : leurs signalements
      // s'ajoutent quand ils arrivent.
      let deLT: Signalement[] = [];
      let duModele: Signalement[] = [];
      const refondre = () => {
        if (instantane !== texte) return;
        signalements = fusionner([r.signalements, regles, deLT, duModele, style], instantane, registre);
      };
      if (configuration.reglages.modele_homophones && dansTauri) {
        const garder = (m: Signalement[]) => m.filter((s) => !configuration.reglesIgnorees.has(s.regle));
        lentes.push(modele
          .analyser(instantane)
          .then(async (tranches) => {
            duModele = garder(tranches);
            refondre();
            const etonnants = configuration.reglesIgnorees.has("modele_mots") ? [] : await motsModele.analyser(instantane, () => instantane !== texte);
            const homophones = [...tranches, ...etonnants];
            if (!REGLES_FAUTES.every((r) => configuration.reglesIgnorees.has(r))) homophones.push(...(await fautesModele.analyser(instantane, () => instantane !== texte)));
            duModele = garder(homophones);
            refondre();
            if (configuration.reglesIgnorees.has("modele_accords") && configuration.reglesIgnorees.has("modele_verbes")) return;
            // Les accords demandent plus de calcul : ils arrivent au fur et à mesure.
            const montrer = (a: Signalement[]) => {
              duModele = garder([...homophones, ...a]);
              refondre();
            };
            montrer(await accords.analyser(instantane, { avance: montrer, perime: () => instantane !== texte }));
          })
          .catch((e) => {
            if (String(e).includes("Moteur arrêté")) return; // libéré pendant l'analyse
            if (!erreurModeleSignalee) {
              erreurModeleSignalee = true;
              bandeau = {
                nature: "alerte",
                message: `Modèle de langue indisponible : ${e instanceof Error ? e.message : e}`,
                action: { libelle: "Réglages", faire: () => (reglagesOuverts = true) },
              };
            }
          }));
      }
      const lt = configuration.reglages.languagetool;
      if (lt.actif) {
        // LanguageTool est plus lent : ses signalements s'ajoutent quand ils arrivent.
        if (etatLT !== "pret") etatLT = "attente";
        lentes.push(languagetool
          .analyser(instantane, lt, configuration.reglages.typographie_stricte)
          .then((lts) => {
            etatLT = "pret";
            erreurLTSignalee = false;
            deLT = lts.filter((s) => !configuration.reglesIgnorees.has(s.regle));
            refondre();
          })
          .catch((e) => {
            etatLT = "erreur";
            if (!erreurLTSignalee) {
              erreurLTSignalee = true;
              bandeau = {
                nature: "alerte",
                message: `Analyse renforcée indisponible : ${e instanceof Error ? e.message : e}`,
                action: { libelle: "Réglages", faire: () => (reglagesOuverts = true) },
              };
            }
          }));
      } else etatLT = "inactif";
      if (filtre && compte[filtre] === 0) filtre = null;
    } catch (e) {
      if (String(e).includes("Moteur arrêté")) return; // libéré pendant l'analyse
      etatMoteur = "erreur";
      bandeau = { nature: "alerte", message: `Le moteur de correction a rencontré une erreur : ${e}` };
    }
  }

  function surSaisie() {
    if (revue) revue = null; // le texte est retouché à la main : la revue est terminée
    if (!frappeEnCours) {
      historique.memoriser({ texte: texteAvantFrappe, curseur: editeur.curseur() });
      frappeEnCours = true;
      versionHistorique++;
    }
    clearTimeout(minuterieAnalyse);
    minuterieAnalyse = setTimeout(() => {
      frappeEnCours = false;
      texteAvantFrappe = texte;
      analyser();
    }, DELAI_ANALYSE_MS);
  }

  /** Remplace le texte par programme (correction, annulation) et le réanalyse. */
  async function changerTexte(nouveau: string, curseur?: number, memoriser = true) {
    if (memoriser) historique.memoriser({ texte, curseur: editeur.curseur() });
    clearTimeout(minuterieAnalyse);
    frappeEnCours = false;
    texte = nouveau;
    texteAvantFrappe = nouveau;
    versionHistorique++;
    await tick();
    if (curseur !== undefined) editeur.selectionner(curseur);
    await analyser();
  }

  async function ouvrirTexte(nouveau: string) {
    texte = nouveau;
    origine = nouveau;
    texteAvantFrappe = nouveau;
    occurrencesIgnorees = new Set();
    filtre = null;
    activeCle = null;
    signalements = [];
    traduction = null;
    historique.vider();
    versionHistorique++;
    await tick();
    editeur?.focaliser();
    await analyser();
  }

  /** Texte tapé à la main : l'état d'avant la première correction sert d'original. */
  function fixerOrigine() {
    if (!origine) origine = texte;
  }

  async function choisir(s: Signalement, suggestion: string) {
    activeCle = null;
    fixerOrigine();
    await changerTexte(appliquer(texte, [{ debut: s.debut, fin: s.fin, par: suggestion }]), s.debut + suggestion.length);
  }

  function ignorer(s: Signalement) {
    occurrencesIgnorees = new Set([...occurrencesIgnorees, cleOccurrence(s, texte)]);
    activeCle = null;
  }

  async function ignorerRegle(s: Signalement) {
    activeCle = null;
    await configuration.ignorerRegle(s.regle);
    annoncer("Règle désactivée (réactivable dans les réglages).");
  }

  async function ajouterMot(s: Signalement) {
    const mot = texte.slice(s.debut, s.fin);
    activeCle = null;
    await configuration.ajouterMot(mot);
    annoncer(`« ${mot} » ajouté au dictionnaire.`);
  }

  async function corrigerEvident() {
    let total = 0;
    if (nbEvidentes) fixerOrigine();
    historique.memoriser({ texte, curseur: editeur.curseur() });
    // Plusieurs passes : une correction peut en révéler une autre. Un passage où les sources
    // ont hésité une fois reste à l'utilisateur, même si une passe suivante n'hésite plus.
    let douteux: Passage[] = [];
    for (let passe = 0; passe < MAX_PASSES_EVIDENT; passe++) {
      const attendu = texte;
      await Promise.race([sourcesLentes, new Promise((r) => setTimeout(r, ATTENTE_EVIDENT_MS))]);
      if (texte !== attendu) break; // l'utilisateur a repris la main
      douteux = [...douteux, ...hesitations(visibles)];
      const lot = evidentes(visibles).filter((s) => !douteux.some((p) => p.debut < s.fin && p.fin > s.debut));
      if (!lot.length) break;
      total += lot.length;
      const corrections = lot.map((s) => ({ debut: s.debut, fin: s.fin, par: s.suggestions[0] }));
      douteux = decaler(douteux, corrections);
      await changerTexte(appliquer(texte, corrections), undefined, false);
    }
    annoncer(total ? `${total} correction${total > 1 ? "s" : ""} appliquée${total > 1 ? "s" : ""}.` : "Rien d'évident à corriger.");
  }

  // ── IA ──────────────────────────────────────────────────────────────────────

  const connexionIa = $derived(connexion(configuration.reglages.ia));

  /**
   * Vérifie les garde-fous puis lance l'action ; `forcer` passe la confirmation d'envoi en ligne,
   * `malgreFautes` le rappel de corriger avant de traduire.
   */
  async function lancerIA(action: Action, forcer = false, malgreFautes = false) {
    menuReformuler = false;
    menuTraduire = false;
    if (ia || !texte.trim()) return;
    let c = connexionIa;
    if (!c.modele && c.fournisseur === "ollama") {
      // Premier usage : on prend d'office le meilleur modèle conseillé installé.
      const choix = meilleurInstalle(await listerModeles("ollama", c.adresse).catch(() => []));
      if (choix) {
        await configuration.modifierIa({ modele_ollama: choix });
        c = connexion(configuration.reglages.ia);
        annoncer(`Modèle d'IA choisi : ${choix} (modifiable dans les réglages).`);
      }
    }
    if (!c.modele) {
      bandeau = { nature: "alerte", message: "Aucun modèle d'IA choisi.", action: { libelle: "Choisir un modèle", faire: () => (reglagesOuverts = true) } };
      return;
    }
    const langue = langueDuTexte(texte);
    if (action === "relecture" && langue && langue !== "fr") {
      bandeau = { nature: "info", message: `Ce texte semble être en ${nomLangue(langue)} : pas de relecture française.` };
      return;
    }
    if (estTraduction(action) && langue === langueCible(action)) {
      bandeau = { nature: "info", message: `Ce texte semble déjà être en ${nomLangue(langue)}.` };
      return;
    }
    const fautes = visibles.filter((s) => s.famille !== "style").length;
    if (estTraduction(action) && !texteEtranger && fautes && !malgreFautes) {
      // Une faute qui change le sens peut passer dans la traduction : mieux vaut corriger avant.
      bandeau = {
        nature: "alerte",
        message: `Ton texte a encore ${fautes} faute${fautes > 1 ? "s" : ""} : corrige-${fautes > 1 ? "les" : "la"} d'abord pour une meilleure traduction.`,
        action: { libelle: "Traduire quand même", faire: () => lancerIA(action, forcer, true) },
      };
      return;
    }
    const secret = c.local ? null : secretApparent(texte);
    if (secret && !forcer) {
      bandeau = {
        nature: "alerte",
        message: `Le texte semble contenir ${secret}. Il partirait vers ${c.nom}, un service en ligne.`,
        action: { libelle: "Envoyer quand même", faire: () => lancerIA(action, true, malgreFautes) },
      };
      return;
    }
    bandeau = null;
    revue = null;
    traduction = null;
    activeCle = null;
    fixerOrigine();

    const avant = texte;
    const blocs = decouper(avant, TAILLE_BLOC, action === "relecture");
    const textes: string[] = [];
    iaAnnulee = false;
    // Modèle pas encore en mémoire : Ollama doit d'abord le charger (plusieurs secondes).
    const chargement = c.fournisseur === "ollama" && !(await modeleCharge(c.adresse, c.modele));
    try {
      // Un bloc après l'autre : un modèle local traite de toute façon une demande à la fois.
      for (let i = 0; i < blocs.length; i++) {
        if (!blocs[i].texte) {
          textes.push("");
          continue;
        }
        const envoi = envoyer(c, consigne(action), blocs[i].texte, temperature(action), (recu) => {
          if (ia) Object.assign(ia, { recu, chargement: false });
        });
        ia = { action, id: envoi.id, bloc: i + 1, blocs: blocs.length, recu: "", chargement: chargement && i === 0 };
        const reponse = await envoi.reponse;
        if (iaAnnulee) return;
        textes.push(nettoyerReponse(reponse, blocs[i].texte));
      }
    } catch (e) {
      bandeau = { nature: "alerte", message: e instanceof Error ? e.message : String(e) };
      return;
    } finally {
      ia = null;
    }
    if (texte !== avant) {
      bandeau = { nature: "info", message: "Le texte a changé pendant la demande : résultat de l'IA abandonné." };
      return;
    }
    const apres = assembler(blocs, textes);
    if (estTraduction(action)) {
      // Une traduction change tout le texte : pas de revue mot à mot, le texte d'avant reste à portée.
      if (apres.trim() === avant.trim()) {
        annoncer("Le texte n'a pas été traduit.");
        return;
      }
      traduction = { titre: libelleAction(action), avant, perdues: referencesPerdues(avant, apres, true) };
      await changerTexte(apres);
      annoncer(`${libelleAction(action)} terminée.`);
      return;
    }
    const liste = listerModifications(avant, apres);
    if (!liste.length) {
      annoncer(action === "relecture" ? "L'IA n'a trouvé aucune faute." : "L'IA n'a rien changé.");
      return;
    }
    const douteuses = action === "relecture" ? modificationsDouteuses(avant, liste) : new Set<number>();
    const retenues = new Set(liste.flatMap((_, i) => (douteuses.has(i) ? [] : [i])));
    revue = { titre: libelleAction(action), avant, liste, retenues, douteuses, perdues: referencesPerdues(avant, apres) };
    await changerTexte(douteuses.size ? appliquerModifications(avant, liste, retenues) : apres);
  }

  /** Onglet affiché à droite du texte. */
  let mode = $state<"correction" | "outils">("correction");
  let outil = $state<Outil>("conjugaison");
  let motOutil = $state("");
  /** Mot du texte examiné dans les outils : un synonyme peut le remplacer. */
  let plageOutil = $state<{ debut: number; fin: number; mot: string } | null>(null);
  let menuMot = $state<{ debut: number; fin: number; mot: string; x: number; y: number } | null>(null);

  function ouvrirOutil(o: Outil) {
    if (!menuMot) return;
    const { debut, fin, mot } = menuMot;
    plageOutil = { debut, fin, mot };
    motOutil = mot;
    outil = o;
    mode = "outils";
    menuMot = null;
  }

  async function remplacerMot(nouveau: string) {
    const p = plageOutil;
    if (!p || texte.slice(p.debut, p.fin) !== p.mot) {
      plageOutil = null;
      annoncer("Le texte a changé : refais un clic droit sur le mot.");
      return;
    }
    // Accord au pluriel si le mot remplacé l'était (« meubles » → « mobiliers »).
    const natures = (await grammalecte.analyserMot(p.mot)).map((a) => a.description);
    const { forme: choisi, avertissement } = await accorderSynonyme(
      nouveau,
      natures,
      async (f) => (await grammalecte.analyserMot(f)).length > 0,
    );
    // Majuscule initiale conservée.
    const remplace = /^\p{Lu}/u.test(p.mot) ? choisi.charAt(0).toUpperCase() + choisi.slice(1) : choisi;
    await changerTexte(texte.slice(0, p.debut) + remplace + texte.slice(p.fin), p.debut + remplace.length);
    plageOutil = { debut: p.debut, fin: p.debut + remplace.length, mot: remplace };
    annoncer(`« ${p.mot} » remplacé par « ${remplace} »${avertissement ? ` ; ${avertissement}` : "."}`);
  }

  /** « Pourquoi ? » : explication de l'IA pour une fiche (une seule à la fois). */
  let pourquoi = $state<{ cle: string; id: number; texte: string; enCours: boolean } | null>(null);
  const clePourquoi = (s: Signalement) => `${s.debut}:${s.fin}:${s.regle}`;

  async function expliquer(s: Signalement) {
    const c = connexionIa;
    if (!c.modele) {
      bandeau = { nature: "alerte", message: "Aucun modèle d'IA choisi.", action: { libelle: "Choisir un modèle", faire: () => (reglagesOuverts = true) } };
      return;
    }
    if (pourquoi?.enCours) annulerEnvoi(pourquoi.id);
    const extrait = texte.slice(s.debut, s.fin);
    const phrase = phraseAutour(texte, s.debut, s.fin);
    if (!c.local && secretApparent(phrase)) {
      bandeau = { nature: "alerte", message: `La phrase semble contenir une donnée sensible : elle n'est pas envoyée à ${c.nom}.` };
      return;
    }
    const cle = clePourquoi(s);
    const envoi = envoyer(c, CONSIGNE_EXPLICATION, demandeExplication(phrase, extrait, s.suggestions, s.message), 0.2, (recu) => {
      if (pourquoi?.id === envoi.id) pourquoi.texte = recu;
    });
    pourquoi = { cle, id: envoi.id, texte: "", enCours: true };
    try {
      const reponse = await envoi.reponse;
      if (pourquoi?.id === envoi.id) pourquoi = { ...pourquoi, texte: reponse.trim(), enCours: false };
    } catch (e) {
      if (pourquoi?.id === envoi.id) pourquoi = { ...pourquoi, texte: `L'IA n'a pas pu répondre : ${e instanceof Error ? e.message : e}`, enCours: false };
    }
  }

  function arreterIA() {
    if (!ia) return;
    iaAnnulee = true;
    annulerEnvoi(ia.id);
    ia = null;
    annoncer("Demande à l'IA annulée.");
  }

  async function basculerModification(index: number) {
    if (!revue) return;
    const retenues = new Set(revue.retenues);
    if (retenues.has(index)) retenues.delete(index);
    else retenues.add(index);
    revue.retenues = retenues;
    await changerTexte(appliquerModifications(revue.avant, revue.liste, retenues), undefined, false);
  }

  async function annulerRevue() {
    if (!revue) return;
    const avant = revue.avant;
    revue = null;
    await changerTexte(avant, undefined, false);
    annoncer("Modifications de l'IA annulées.");
  }

  async function annuler() {
    revue = null;
    traduction = null;
    if (frappeEnCours) {
      clearTimeout(minuterieAnalyse);
      frappeEnCours = false;
    }
    const etat = historique.annuler({ texte, curseur: editeur.curseur() });
    if (etat) await changerTexte(etat.texte, etat.curseur, false);
  }

  async function retablir() {
    const etat = historique.retablir({ texte, curseur: editeur.curseur() });
    if (etat) await changerTexte(etat.texte, etat.curseur, false);
  }

  async function annulerTraduction() {
    if (!traduction) return;
    const avant = traduction.avant;
    traduction = null;
    await changerTexte(avant);
    annoncer("Texte d'origine rétabli.");
  }

  async function revenirOrigine() {
    traduction = null;
    await changerTexte(origine);
    annoncer("Texte d'origine rétabli.");
  }

  async function effacer() {
    traduction = null;
    await changerTexte("");
    origine = "";
    editeur.focaliser();
  }

  async function copier() {
    try {
      if (dansTauri) await invoke("copier", { texte });
      else await navigator.clipboard.writeText(texte);
      annoncer("Texte copié dans le presse-papiers.");
    } catch (e) {
      bandeau = { nature: "alerte", message: String(e) };
    }
  }

  async function remplacer() {
    try {
      await invoke("remplacer", { texte });
    } catch (e) {
      bandeau = { nature: "alerte", message: String(e) };
    }
  }

  async function basculerPause() {
    if (dansTauri) enPause = await invoke<boolean>("mettre_en_pause");
  }

  function basculerFiche(i: number) {
    const s = visibles[i];
    activeCle = active === i ? null : cleFiche(s);
    if (activeCle !== null && s) editeur.selectionner(s.debut, s.fin);
  }

  /** Le curseur dans le texte désigne la fiche de la faute qu'il touche. */
  function suivreCurseur(position: number) {
    const i = visibles.findIndex((s) => position >= s.debut && position <= s.fin);
    if (i < 0) return;
    if (filtre && visibles[i].famille !== filtre) filtre = null;
    activeCle = cleFiche(visibles[i]);
    document.getElementById(`fiche-${i}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  /**
   * Analyse demandée par l'extension navigateur : mêmes moteurs et mêmes filtres que la
   * fenêtre (dictionnaire personnel, règles désactivées), sans les conseils de style.
   * LanguageTool est attendu quelques secondes au plus.
   */
  async function analyserPourExtension(texteRecu: string): Promise<{ signalements: Signalement[] } | { erreur: string }> {
    const langue = langueDuTexte(texteRecu);
    if (langue && langue !== "fr") return { signalements: [] };
    const r = await grammalecte.analyser(texteRecu);
    const regles = analyserReglesVirgule(texteRecu, configuration.reglesIgnorees);
    const listes = [r.signalements, regles];
    const lt = configuration.reglages.languagetool;
    if (lt.actif) {
      const delai = new Promise<Signalement[]>((ok) => setTimeout(() => ok([]), 8000));
      listes.push(await Promise.race([languagetool.analyser(texteRecu, lt, configuration.reglages.typographie_stricte).catch(() => []), delai]));
    }
    if (configuration.reglages.modele_homophones && dansTauri) {
      const delai = new Promise<Signalement[]>((ok) => setTimeout(() => ok([]), 8000));
      listes.push(await Promise.race([modele.analyser(texteRecu).catch(() => []), delai]));
      // Mots étonnants, puis accords : au plus 2,5 secondes ; ce qui est fait est gardé, la suite viendra à la prochaine demande.
      const limite = Date.now() + 2500;
      if (!configuration.reglesIgnorees.has("modele_mots")) {
        listes.push(await motsModele.analyser(texteRecu, () => Date.now() > limite).catch(() => []));
      }
      if (!REGLES_FAUTES.every((r) => configuration.reglesIgnorees.has(r))) {
        listes.push(await fautesModele.analyser(texteRecu, () => Date.now() > limite).catch(() => []));
      }
      if (!configuration.reglesIgnorees.has("modele_accords") || !configuration.reglesIgnorees.has("modele_verbes")) {
        listes.push(await accords.analyser(texteRecu, { perime: () => Date.now() > limite }).catch(() => []));
      }
    }
    const signalements = filtrer(fusionner(listes, texteRecu, registre), texteRecu, {
      dictionnaire: configuration.motsConnus,
      reglesIgnorees: configuration.reglesIgnorees,
      occurrencesIgnorees: new Set(),
    }).filter((s) => s.famille !== "style");
    if (fenetreCachee) planifierLiberation(); // moteur relancé pour l'extension : il se rendormira
    return { signalements };
  }

  /** Fenêtre fermée depuis un moment : le moteur est arrêté pour rendre sa mémoire. */
  function planifierLiberation() {
    clearTimeout(minuterieLiberation);
    const minutes = configuration.reglages.liberation_memoire_minutes;
    if (!minutes) return;
    minuterieLiberation = setTimeout(() => {
      grammalecte.liberer();
      void libererModele();
      etatMoteur = "veille";
    }, minutes * 60_000);
  }

  function clavier(e: KeyboardEvent) {
    if (reglagesOuverts || assistantOuvert) return;
    if (e.key === "Escape" && menuMot) {
      e.preventDefault();
      menuMot = null;
      return;
    }
    if (e.key === "Escape" && (ia || menuReformuler || menuTraduire)) {
      e.preventDefault();
      if (menuReformuler || menuTraduire) menuReformuler = menuTraduire = false;
      else arreterIA();
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    const touche = e.key.toLowerCase();
    if (ctrl && e.key === "Enter") {
      e.preventDefault();
      if (texte && dansTauri && sourceConnue) remplacer();
    } else if (ctrl && e.shiftKey && touche === "e") {
      e.preventDefault();
      lancerIA("relecture");
    } else if (ctrl && touche === "e") {
      e.preventDefault();
      corrigerEvident();
    } else if (ctrl && touche === "z" && !e.shiftKey) {
      e.preventDefault();
      annuler();
    } else if (ctrl && (touche === "y" || (touche === "z" && e.shiftKey))) {
      e.preventDefault();
      retablir();
    } else if (ctrl && e.key === ",") {
      e.preventDefault();
      reglagesOuverts = true;
    } else if (e.key === "Escape" && dansTauri) {
      invoke("masquer");
    }
  }

  // Mises à jour signées : annoncées par une carte (MiseAJour.svelte), rien ne s'installe sans accord.
  let miseAJour = $state<{ version: string; notes: string | null } | null>(null);
  async function verifierMiseAJour() {
    try {
      miseAJour = await invoke<{ version: string; notes: string | null } | null>("maj_verifier");
    } catch {
      // Hors ligne, ou aucune version publiée : rien à signaler.
    }
  }

  onMount(() => {
    const debranchements: (() => void)[] = [];
    const ecouter = async <T,>(nom: string, action: (charge: T) => void) => {
      if (dansTauri) debranchements.push(await listen<T>(nom, (ev) => action(ev.payload)));
    };

    (async () => {
      await configuration.charger();
      if (!configuration.reglages.assistant_vu) assistantOuvert = true;
      if (dansTauri && configuration.reglages.verifier_mises_a_jour) setTimeout(verifierMiseAJour, 3000);
      // En cas d'échec (pas d'Internet…), l'ancien modèle continue et on réessaie au prochain démarrage.
      if (dansTauri && configuration.reglages.verifier_mises_a_jour && configuration.reglages.modele_homophones)
        setTimeout(() => void mettreAJourModele().catch(() => {}), 10_000);
      if (dansTauri) {
        const i = await invoke<{ erreur_raccourci: string | null; version: string; en_pause: boolean }>("infos");
        version = i.version;
        enPause = i.en_pause;
        bandeau = i.erreur_raccourci
          ? { nature: "alerte", message: `${i.erreur_raccourci} Choisis-en un autre dans les réglages.` }
          : { nature: "info", message: `Virgule reste actif en arrière-plan. Sélectionne un texte dans n'importe quelle application, puis ${raccourci}.` };
      } else {
        bandeau = { nature: "info", message: "Mode navigateur : colle ou écris un texte pour l'analyser." };
      }

      await ecouter<{ texte: string | null; terminal: boolean }>("capture", ({ texte: capture, terminal }) => {
        sourceConnue = true;
        if (capture) {
          bandeau = null;
          ouvrirTexte(capture);
        } else {
          ouvrirTexte("");
          bandeau = {
            nature: "info",
            message: terminal
              ? "Dans un terminal, Virgule ne copie rien (Ctrl+C y interromprait la commande). Copie le texte, puis colle-le ici."
              : "Aucun texte sélectionné : colle ou écris ton texte ici.",
          };
        }
      });
      await ecouter("fenetre-masquee", () => {
        fenetreCachee = true;
        planifierLiberation();
      });
      await ecouter("fenetre-montree", () => {
        fenetreCachee = false;
        clearTimeout(minuterieLiberation);
        if (!grammalecte.chargee) grammalecte.demarrer().then(() => (etatMoteur = "pret"));
      });
      await ecouter("ouvrir-reglages", () => (reglagesOuverts = true));
      await ecouter<boolean>("pause", (p) => (enPause = p));
      await ecouter<{ id: number; texte: string }>("extension-analyse", async ({ id, texte: recu }) => {
        let resultat: unknown;
        try {
          resultat = await analyserPourExtension(recu);
        } catch (e) {
          resultat = { erreur: "analyse-impossible", detail: String(e) };
        }
        await invoke("extension_repondre", { id, resultat });
      });
    })();

    grammalecte
      .demarrer()
      .then(() => {
        etatMoteur = "pret";
        analyser();
      })
      .catch((e) => {
        etatMoteur = "erreur";
        bandeau = { nature: "alerte", message: `Le moteur de correction n'a pas pu démarrer : ${e}` };
      });

    return () => debranchements.forEach((d) => d());
  });
</script>

<svelte:window onkeydown={clavier} />

<div class="app">
  <header>
    <div class="marque">
      <img class="logo" src="/logo.svg" alt="" />
      <h1 class="nom">Virgule</h1>
    </div>
    <nav aria-label="Modes">
      <button class="onglet" class:actif={mode === "correction"} aria-current={mode === "correction" ? "page" : undefined} onclick={() => (mode = "correction")}>Correction</button>
      <button class="onglet" class:actif={mode === "outils"} aria-current={mode === "outils" ? "page" : undefined} onclick={() => (mode = "outils")} title="Définition, conjugaison, synonymes, analyse, statistiques">Outils</button>
      <button class="onglet" disabled title="Discussion avec l'IA : arrive plus tard">IA</button>
    </nav>
    <div class="droite">
      {#if etatMoteur === "chargement"}
        <span class="puce chargement">Chargement du moteur…</span>
      {:else if !texte.trim()}
        <span class="puce">Texte vide</span>
      {:else if visibles.length === 0}
        <span class="puce ok">Aucune faute</span>
      {:else}
        <span class="puce">{visibles.length} à vérifier{nbEvidentes ? ` · ${nbEvidentes} évidente${nbEvidentes > 1 ? "s" : ""}` : ""}</span>
      {/if}
      {#if dansTauri}
        <button
          class="icone"
          class:enpause={enPause}
          onclick={basculerPause}
          aria-pressed={enPause}
          title={enPause ? "Reprendre (le raccourci est en pause)" : "Mettre le raccourci en pause"}
          aria-label={enPause ? "Reprendre" : "Mettre en pause"}
        >
          {#if enPause}
            <svg viewBox="0 0 20 20" fill="currentColor"><path d="M6 4.5v11l9-5.5z" /></svg>
          {:else}
            <svg viewBox="0 0 20 20" fill="currentColor"><rect x="5" y="4" width="3.5" height="12" rx="1" /><rect x="11.5" y="4" width="3.5" height="12" rx="1" /></svg>
          {/if}
        </button>
      {/if}
      <button class="icone" onclick={() => (reglagesOuverts = true)} title="Réglages (Ctrl+,)" aria-label="Réglages">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="10" cy="10" r="2.6" />
          <path
            d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4"
          />
        </svg>
      </button>
    </div>
  </header>

  {#if enPause}
    <div class="bandeau alerte" role="status">
      <span>Raccourci en pause : {raccourci} est rendu aux autres applications.</span>
      <button class="lien" onclick={basculerPause}>Reprendre</button>
    </div>
  {:else if bandeau}
    <div class="bandeau {bandeau.nature}" role="status">
      <span>{bandeau.message}</span>
      {#if bandeau.action}
        {@const action = bandeau.action}
        <button class="lien" onclick={() => { const faire = action.faire; bandeau = null; faire(); }}>{action.libelle}</button>
      {/if}
      <button class="fermer" onclick={() => (bandeau = null)} aria-label="Fermer le message">×</button>
    </div>
  {/if}

  <main>
    <section class="volet">
      <div class="titre-volet">
        <h2>Texte</h2>
        <div class="liens">
          <button class="mini" onclick={annuler} disabled={!peutAnnuler} title="Annuler (Ctrl+Z)" aria-label="Annuler">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              ><path d="M7 5L3.5 8.5 7 12" /><path d="M4 8.5h7.5a4.5 4.5 0 010 9H9" /></svg
            >
          </button>
          <button class="mini" onclick={retablir} disabled={!peutRetablir} title="Rétablir (Ctrl+Y)" aria-label="Rétablir">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"
              ><path d="M13 5l3.5 3.5L13 12" /><path d="M16 8.5H8.5a4.5 4.5 0 000 9H11" /></svg
            >
          </button>
          <button class="lien" onclick={revenirOrigine} disabled={!modifie}>Revenir à l'original</button>
          <button class="lien" onclick={effacer} disabled={!texte}>Tout effacer</button>
        </div>
      </div>
      <Editeur
        bind:this={editeur}
        bind:texte
        signalements={visibles}
        {active}
        {modifications}
        placeholder="Sélectionne un texte dans une application et appuie sur {raccourci}, ou écris directement ici."
        onsaisie={surSaisie}
        oncurseur={suivreCurseur}
        onmenu={(m) => (menuMot = m)}
      />
    </section>

    {#if mode === "outils"}
      <section class="volet fautes">
        <div class="titre-volet"><h2>Outils</h2></div>
        <Outils
          {grammalecte}
          {texte}
          bind:outil
          bind:mot={motOutil}
          onremplacer={plageOutil && plageOutil.mot === motOutil ? remplacerMot : undefined}
        />
      </section>
    {:else}
    <section class="volet fautes">
      <div class="titre-volet">
        <h2>À corriger</h2>
        {#if modifications.length}
          <span class="legende"><span class="echantillon"></span>modifié</span>
        {/if}
      </div>
      {#if ia}
        <div class="ia-en-cours" role="status">
          <div class="ia-titre">
            <span class="ia-point"></span>
            <b>{libelleAction(ia.action)}</b>
            <span class="ia-detail">{connexionIa.modele}{ia.blocs > 1 ? ` · bloc ${ia.bloc}/${ia.blocs}` : ""}</span>
            <button class="lien" onclick={arreterIA}>Arrêter</button>
          </div>
          <p class="ia-apercu">
            {#if ia.recu}{ia.recu.slice(-280)}{:else if ia.chargement}Chargement de {connexionIa.modele} en mémoire : quelques secondes au premier usage…{:else}Le modèle réfléchit…{/if}
          </p>
        </div>
      {:else if revue}
        <RevueIA
          titre={revue.titre}
          liste={revue.liste}
          retenues={revue.retenues}
          douteuses={revue.douteuses}
          perdues={revue.perdues}
          onbasculer={basculerModification}
          ontoutGarder={() => (revue = null)}
          ontoutAnnuler={annulerRevue}
        />
      {:else if traduction}
        <section class="traduction" aria-label="Traduction">
          <div class="traduction-tete">
            <h3>{traduction.titre}</h3>
            <div class="traduction-boutons">
              <button class="lien" onclick={annulerTraduction}>Texte d'origine</button>
              <button class="bouton principal petit" onclick={() => (traduction = null)}>Terminer</button>
            </div>
          </div>
          <p>Le texte est remplacé par sa traduction, faite sur ton ordinateur. Relis-la avant de l'envoyer.</p>
          {#if traduction.perdues.length}
            <p class="alerte" role="alert">
              À vérifier : {traduction.perdues.length > 1 ? "ces éléments ont disparu ou changé" : "cet élément a disparu ou changé"} :
              <b>{traduction.perdues.join(", ")}</b>.
            </p>
          {/if}
        </section>
      {/if}
      <div class="pastilles">
        {#each FAMILLES as f}
          {#if compte[f.cle]}
            <button
              class="pastille f-{f.cle}"
              class:choisie={filtre === f.cle}
              onclick={() => (filtre = filtre === f.cle ? null : f.cle)}
              aria-pressed={filtre === f.cle}
              title={filtre === f.cle ? "Tout afficher" : `N'afficher que : ${f.libelle}`}
            >
              <span class="point"></span>{f.libelle}<b>{compte[f.cle]}</b>
            </button>
          {/if}
        {/each}
      </div>
      <div class="liste">
        {#if !texte.trim()}
          <p class="vide">Les fautes détectées s'afficheront ici.</p>
        {:else if texteEtranger}
          <p class="vide">Texte en {nomLangue(texteEtranger)} : la correction française ne s'applique pas.</p>
        {:else if visibles.length === 0 && enAttente !== "rien"}
          <p class="vide" role="status">{enAttente === "moteur" ? "Analyse en cours…" : "Rien pour l'instant, dernières vérifications…"}</p>
        {:else if etatMoteur === "pret" && visibles.length === 0}
          <div class="vide ok">
            <div class="coche">✓</div>
            <p>Aucune faute détectée.</p>
          </div>
        {:else}
          {#each filtrees.slice(0, MAX_FICHES) as s (cleFiche(s))}
            {@const i = visibles.indexOf(s)}
            <Fiche
              id="fiche-{i}"
              signalement={s}
              extrait={texte.slice(s.debut, s.fin)}
              ouverte={active === i}
              onbasculer={() => basculerFiche(i)}
              onchoisir={(x) => choisir(s, x)}
              onignorer={() => ignorer(s)}
              onignorerRegle={() => ignorerRegle(s)}
              onajouterMot={() => ajouterMot(s)}
              pourquoi={pourquoi?.cle === clePourquoi(s) ? pourquoi : null}
              onpourquoi={connexionIa.modele || connexionIa.fournisseur === "ollama" ? () => expliquer(s) : undefined}
            />
          {/each}
          {#if filtrees.length > MAX_FICHES}
            <p class="vide">… et {filtrees.length - MAX_FICHES} autres.</p>
          {/if}
        {/if}
      </div>
    </section>
    {/if}
  </main>

  {#if menuMot}
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div class="voile-menu" onclick={() => (menuMot = null)} oncontextmenu={(e) => { e.preventDefault(); menuMot = null; }}></div>
    <div class="menu-mot" role="menu" aria-label="Outils pour « {menuMot.mot} »" use:menuClavier style="left: {menuMot.x}px; top: {menuMot.y}px">
      <div class="menu-titre">{menuMot.mot}</div>
      <button role="menuitem" onclick={() => ouvrirOutil("definition")}>Définition</button>
      <button role="menuitem" onclick={() => ouvrirOutil("synonymes")}>Synonymes</button>
      <button role="menuitem" onclick={() => ouvrirOutil("conjugaison")}>Conjuguer</button>
      <button role="menuitem" onclick={() => ouvrirOutil("mot")}>Analyser le mot</button>
    </div>
  {/if}

  <footer class="actions">
    <div class="groupe">
      <button class="bouton secondaire" onclick={corrigerEvident} disabled={!nbEvidentes} title="Ctrl+E" aria-keyshortcuts="Control+E">Corriger l'évident</button>
      <button
        class="bouton secondaire"
        onclick={() => lancerIA("relecture")}
        disabled={!texte.trim() || !!ia}
        title="Relecture complète par l'IA, sans reformuler (Ctrl+Maj+E)"
        aria-keyshortcuts="Control+Shift+E">Tout corriger</button
      >
      <div class="menu-conteneur">
        <button
          class="bouton secondaire"
          onclick={() => {
            menuReformuler = !menuReformuler;
            menuTraduire = false;
          }}
          disabled={!texte.trim() || !!ia}
          aria-expanded={menuReformuler}
          aria-haspopup="menu">Reformuler ▾</button
        >
        {#if menuReformuler}
          <div class="menu" role="menu" aria-label="Reformuler" use:menuClavier>
            {#each TONS as t}
              <button role="menuitem" onclick={() => lancerIA(t.cle)}>{t.libelle}</button>
            {/each}
          </div>
        {/if}
      </div>
      <div class="menu-conteneur">
        <button
          class="bouton secondaire"
          onclick={() => {
            menuTraduire = !menuTraduire;
            menuReformuler = false;
          }}
          disabled={!texte.trim() || !!ia}
          title="Traduction par l'IA, sur ton ordinateur"
          aria-expanded={menuTraduire}
          aria-haspopup="menu">Traduire ▾</button
        >
        {#if menuTraduire}
          <div class="menu" role="menu" aria-label="Traduire" use:menuClavier>
            {#each LANGUES as l}
              <button role="menuitem" onclick={() => lancerIA(`vers-${l.cle}`)}>En {l.nom}</button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
    <div class="groupe">
      <button class="bouton secondaire" onclick={copier} disabled={!texte}>Copier</button>
      {#if dansTauri}
        <button
          class="bouton principal"
          onclick={remplacer}
          disabled={!texte || !sourceConnue}
          title={sourceConnue
            ? "Remet le texte corrigé à sa place d'origine (Ctrl+Entrée)"
            : `Le texte n'a pas été pris dans une autre application : utilise « Copier ». Pour « Remplacer », sélectionne un texte ailleurs puis ${raccourci}.`}>Remplacer</button
        >
      {/if}
    </div>
  </footer>

  <div class="ligne-etat">
    <span>
      {#if etatMoteur === "pret"}
        Grammalecte {grammalecte.version} · chargé en {Math.round(grammalecte.dureeChargement)} ms
        {#if dureeAnalyse}· dernière analyse {dureeAnalyse.toFixed(0)} ms{/if}
      {:else if etatMoteur === "veille"}
        Moteur en veille (mémoire libérée) · il se recharge à la prochaine analyse
      {:else if etatMoteur === "erreur"}
        Moteur indisponible
      {:else}
        Chargement de Grammalecte…
      {/if}
      {#if etatLT !== "inactif"}· LanguageTool {etatLT === "pret" ? "actif" : etatLT === "attente" ? "en démarrage…" : "injoignable"}{/if}
      · IA : {connexionIa.modele ? `${connexionIa.nom} (${connexionIa.modele})` : "aucun modèle"}
      {#if configuration.dictionnaire.length}· {configuration.dictionnaire.length} mot{configuration.dictionnaire.length > 1 ? "s" : ""} perso{/if}
      <span class="annonce" role="status">{annonce ? `· ${annonce}` : ""}</span>
    </span>
    <span>{dansTauri ? `Raccourci : ${raccourci}` : "Mode navigateur"}{version ? ` · v${version}` : ""}</span>
  </div>
</div>

{#if reglagesOuverts}
  <Reglages
    onfermer={() => (reglagesOuverts = false)}
    onassistant={() => {
      reglagesOuverts = false;
      assistantOuvert = true;
    }}
  />
{/if}

{#if assistantOuvert}
  <Assistant onterminer={() => (assistantOuvert = false)} />
{:else if miseAJour && !reglagesOuverts}
  <MiseAJour version={miseAJour.version} versionActuelle={version} notes={miseAJour.notes} onfermer={() => (miseAJour = null)} />
{/if}

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    gap: 12px;
    padding: 14px 18px 0;
  }

  /* En-tête */
  header {
    display: flex;
    align-items: center;
    gap: 28px;
  }
  .marque {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .logo {
    width: 34px;
    height: 34px;
    border-radius: 9px;
    box-shadow: 0 4px 12px rgba(99, 102, 241, 0.35);
  }
  .nom {
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.02em;
    margin: 0;
  }
  nav {
    display: flex;
    gap: 4px;
    background: var(--surface);
    border: 1px solid var(--bord);
    padding: 3px;
    border-radius: 11px;
  }
  .onglet {
    border: 0;
    background: transparent;
    padding: 6px 14px;
    border-radius: 8px;
    color: var(--texte-doux);
    font-weight: 500;
  }
  .onglet.actif {
    background: var(--accent-doux);
    color: var(--accent);
  }
  .voile-menu {
    position: fixed;
    inset: 0;
    z-index: 40;
  }
  .menu-mot {
    position: fixed;
    z-index: 41;
    min-width: 170px;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: 10px;
    box-shadow: var(--ombre);
    padding: 4px;
    display: flex;
    flex-direction: column;
    animation: apparition 0.1s ease-out;
  }
  .menu-titre {
    padding: 5px 10px;
    font-size: 12px;
    color: var(--texte-pale);
    border-bottom: 1px solid var(--bord);
    margin-bottom: 3px;
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .menu-mot button {
    border: 0;
    background: none;
    text-align: left;
    padding: 6px 10px;
    border-radius: 6px;
  }
  .menu-mot button:hover,
  .menu-mot button:focus-visible {
    background: var(--accent-doux);
    color: var(--accent);
  }
  .onglet:disabled {
    color: var(--texte-pale);
  }
  .droite {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .puce {
    font-size: 13px;
    color: var(--texte-doux);
    background: var(--surface);
    border: 1px solid var(--bord);
    padding: 5px 12px;
    border-radius: 999px;
    margin-right: 4px;
  }
  .puce.ok {
    color: var(--succes);
  }
  .puce.chargement {
    animation: pulsation 1.2s ease-in-out infinite;
  }
  @keyframes pulsation {
    50% {
      opacity: 0.5;
    }
  }
  .icone.enpause {
    color: var(--f-typographie);
    border-color: var(--f-typographie);
  }

  /* Bandeau */
  .bandeau {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--accent-doux);
    border: 1px solid color-mix(in srgb, var(--accent) 20%, transparent);
    animation: apparition 0.2s ease-out;
  }
  .bandeau.alerte {
    background: color-mix(in srgb, var(--f-typographie) 14%, var(--surface));
    border-color: color-mix(in srgb, var(--f-typographie) 35%, transparent);
  }
  .bandeau span {
    flex: 1;
  }
  .fermer {
    border: 0;
    background: transparent;
    font-size: 18px;
    line-height: 1;
    color: var(--texte-doux);
  }

  /* Volets */
  main {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 14px;
    min-height: 0;
  }
  .volet {
    display: flex;
    flex-direction: column;
    min-height: 0;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: var(--rayon);
    box-shadow: var(--ombre);
    overflow: hidden;
  }
  .titre-volet {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px 8px;
    min-height: 44px;
  }
  h2 {
    margin: 0;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--texte-doux);
  }
  .liens {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .mini {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    margin-right: -10px;
    border: 0;
    border-radius: 7px;
    background: none;
    color: var(--texte-doux);
  }
  .mini:not(:disabled):hover {
    background: var(--surface-2);
    color: var(--accent);
  }
  .mini:disabled {
    color: var(--texte-pale);
    opacity: 0.6;
  }
  .mini svg {
    width: 17px;
    height: 17px;
  }
  .mini + .lien {
    margin-left: 12px;
  }
  .legende {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--texte-pale);
  }
  .echantillon {
    width: 14px;
    height: 10px;
    border-radius: 3px;
    background: var(--modifie);
    border: 1px solid color-mix(in srgb, var(--succes) 40%, transparent);
  }

  /* Volet des fautes */
  .pastilles {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 14px 10px;
  }
  .pastilles:empty {
    display: none;
  }
  .pastille {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 1px solid var(--bord);
    background: var(--surface);
    padding: 4px 10px;
    border-radius: 999px;
    font-size: 12.5px;
    color: var(--texte-doux);
    transition: all 0.15s;
  }
  .pastille b {
    color: var(--texte);
  }
  .pastille.choisie {
    border-color: var(--c);
    color: var(--c);
    background: var(--surface-2);
  }
  .point {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--c);
  }
  .liste {
    flex: 1;
    overflow-y: auto;
    scrollbar-gutter: stable;
    padding: 0 8px 10px 14px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .vide {
    color: var(--texte-pale);
    margin: 8px 2px;
  }
  .vide.ok {
    display: grid;
    place-items: center;
    margin-top: 40px;
    color: var(--texte-doux);
  }
  .coche {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-size: 22px;
    color: white;
    background: var(--succes);
    box-shadow: 0 6px 16px color-mix(in srgb, var(--succes) 40%, transparent);
  }

  /* Boutons d'action */
  .actions {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .groupe {
    display: flex;
    gap: 8px;
  }

  /* IA */
  .ia-en-cours {
    margin: 0 8px 10px 14px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--bord));
    background: var(--accent-doux);
    animation: apparition 0.2s ease-out;
  }
  .ia-titre {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
  }
  .ia-detail {
    flex: 1;
    color: var(--texte-doux);
    font-size: 12px;
  }
  .ia-point {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    animation: pulsation 1s ease-in-out infinite;
  }
  .ia-apercu {
    margin: 8px 0 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--texte-doux);
    white-space: pre-wrap;
    max-height: 7.5em;
    overflow: hidden;
  }
  .menu-conteneur {
    position: relative;
  }
  .traduction {
    margin: 0 8px 10px 14px;
    padding: 12px;
    border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--bord));
    border-radius: 12px;
    background: var(--accent-doux);
    display: flex;
    flex-direction: column;
    gap: 8px;
    animation: apparition 0.2s ease-out;
  }
  .traduction-tete {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .traduction h3 {
    margin: 0;
    font-size: 14px;
  }
  .traduction p {
    margin: 0;
    font-size: 12.5px;
    line-height: 1.45;
    color: var(--texte-doux);
  }
  .traduction-boutons {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .traduction .petit {
    padding: 6px 14px;
    font-size: 13px;
  }
  .traduction .alerte {
    padding: 8px 10px;
    border-radius: 8px;
    background: color-mix(in srgb, var(--f-typographie) 14%, var(--surface));
    border: 1px solid color-mix(in srgb, var(--f-typographie) 35%, transparent);
  }
  .menu {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 0;
    min-width: 180px;
    padding: 4px;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--bord);
    border-radius: 10px;
    box-shadow: var(--ombre);
    z-index: 10;
    animation: apparition 0.15s ease-out;
  }
  .menu button {
    border: 0;
    background: none;
    text-align: left;
    padding: 7px 10px;
    border-radius: 7px;
  }
  .menu button:hover {
    background: var(--accent-doux);
    color: var(--accent);
  }

  .ligne-etat {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    font-size: 12px;
    color: var(--texte-pale);
    padding: 6px 2px 10px;
  }
  .annonce {
    color: var(--succes);
  }
</style>
