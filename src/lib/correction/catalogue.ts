// Catalogue des règles de Virgule : toutes les règles écrites par le projet, quel que
// soit le moteur qui les applique, avec leur fiche du guide, leurs exemples et leur
// précision mesurée. C'est la liste de référence : un test vérifie que chaque règle du
// code y figure, que sa fiche existe, que ses exemples passent et qu'elle a une mesure ;
// `npm run catalogue` en tire docs/REGLES.md.
//
// Les règles de Grammalecte et de LanguageTool n'y sont pas : elles ont leur propre
// documentation. Seules celles écrites pour Virgule (identifiants « virgule_… ») et les
// deux sources statistiques (mémoire des n-grammes, modèle de langue) y figurent.

import type { Famille } from "./signalement.ts";
import { TOUTES_REGLES } from "./regles-virgule.ts";
import MESURES from "./mesures-regles.json" with { type: "json" };

export type Moteur = "regles" | "phrase" | "style" | "statistique" | "modele";

export const MOTEURS: Record<Moteur, { nom: string; fichier: string }> = {
  regles: { nom: "Règles à motif", fichier: "src/lib/correction/regles-virgule.ts, tournures.ts et homophones.ts" },
  phrase: { nom: "Analyse de la phrase (verbe, sujet)", fichier: "static/analyse-grammalecte.js" },
  style: { nom: "Style", fichier: "src/lib/correction/style.ts" },
  statistique: { nom: "Mémoire statistique (option)", fichier: "src/lib/correction/ngrammes.ts" },
  modele: { nom: "Modèle de langue (option)", fichier: "src/lib/correction/homophones-modele.ts, accords-modele.ts, mots-modele.ts et fautes-modele.ts" },
};

/** La fiche dépend du mot signalé (a/à, et/est…) : voir `explication()` dans le guide. */
export const SELON_LE_MOT = "selon-le-mot";

export interface EntreeCatalogue {
  id: string;
  titre: string;
  famille: Famille;
  moteur: Moteur;
  /** Identifiant d'une fiche du guide, ou SELON_LE_MOT. */
  fiche: string;
  /** Exemples : vérifiés par les tests pour les moteurs regles, phrase et style. */
  exemples: { fautes: string[]; justes: string[] };
}

export interface Mesure {
  /** Corpus du dépôt (tests/corpus) : fautes trouvées, dont bien corrigées, et fausses alertes. */
  corpus: { trouvees: number; corrigees: number; fausses: number } | null;
  /** Phrases de Wikipédia (supposées justes) : alertes levées. Une alerte n'est pas forcément fausse. */
  wikipedia: { alertes: number } | null;
  /** Mesure faite à part (sources qui demandent leurs données), en clair. */
  note?: string;
}

export interface MesuresRegles {
  date: string;
  sources: { corpus: { fautes: number; correctes: number }; wikipedia: { phrases: number } | null };
  regles: Record<string, Mesure>;
}

/** Règles de l'analyse de la phrase (static/analyse-grammalecte.js), appliquées dans le moteur Grammalecte. */
const REGLES_PHRASE: EntreeCatalogue[] = [
  {
    id: "virgule_verbe_et",
    titre: "« et » pour « est » quand la phrase n'a pas d'autre verbe",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "et-est",
    exemples: {
      fautes: ["Le paracétamol et stable dans l'eau, mais sa stabilité diminue.", "Celle-ci et cependant retirée en 2016.", "Le gouvernement qui y et instauré est une monarchie.", "Le plafond de la chapelle et entièrement peint à la main."],
      justes: ["Le chat noir et blanc.", "Une maison simple et toujours propre.", "Mika Häkkinen et Gerhard Berger sont quatrième et cinquième.", "Le comte et général originaire du Wurtemberg."],
    },
  },
  {
    id: "virgule_verbe_est",
    titre: "« est » pour « et » quand la proposition a déjà son verbe",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "et-est",
    exemples: {
      fautes: ["Plusieurs pays, notamment les États-Unis, les Pays-Bas, l'Allemagne est le Royaume-Uni.", "Le secteur du bâtiment connaît une croissance forte est régulière.", "Le principe du jeu est simple est prenant."],
      justes: ["Cela explique pourquoi l'araméen est par la suite la langue administrative.", "La façade est du château date du XVe siècle.", "Le livre qu'il a écrit est bon.", "Ce met est une spécialité locale."],
    },
  },
  {
    id: "virgule_verbe_son",
    titre: "« son » pour « sont » devant un participe",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "son-sont",
    exemples: {
      fautes: ["Les deux sarcophages son photographiés et ouverts sur place."],
      justes: ["Le son de la cloche.", "Meilleur son pour la saison.", "Il aime son pays et son temps."],
    },
  },
  {
    id: "virgule_verbe_sont",
    titre: "« sont » pour « son » devant un nom",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "son-sont",
    exemples: { fautes: ["Il ne pouvait endommager davantage sont genou."], justes: ["Ils sont partis hier.", "Les livres sont rangés."] },
  },
  {
    id: "virgule_verbe_ont",
    titre: "« ont » pour « on » devant un verbe conjugué",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: { fautes: ["La ville ne compte aucune exploitation, mais ont dénombre 250 agriculteurs."], justes: ["Ils ont dénombré 250 agriculteurs.", "On dénombre 250 agriculteurs."] },
  },
  {
    id: "virgule_verbe_a",
    titre: "« a » pour « à » quand la phrase a déjà son verbe",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "a-a",
    exemples: {
      fautes: ["Détroit termine la saison de manière catastrophique a la dernière place."],
      justes: ["Il a la grippe.", "Pierre, qui aime le vin, a une cave.", "Le livre que j'ai lu a une couverture rouge."],
    },
  },
  {
    id: "virgule_verbe_a_ete",
    titre: "« à » pour « a » devant un participe (à été, elle à aimé)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "a-a",
    exemples: { fautes: ["Elle à toujours aimé la mer.", "La série de Boston à en effet été interrompue en 1967."], justes: ["Elle à Paris, lui à Lyon.", "Il songe à sans cesse voyager.", "La série de Boston a en effet été interrompue en 1967.", "Il pense à l'été prochain."] },
  },
  {
    id: "virgule_verbe_ou",
    titre: "« où » pour « ou » quand aucun verbe ne suit",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ou-ou",
    exemples: {
      fautes: ["Les édits doivent être appliqués par le maire où majordome du palais.", "Il hésite entre le train où la voiture."],
      justes: ["La ville où il habite est belle.", "Un lieu où dormir.", "On ne sait où exactement.", "Par exemple une chaise symbolisera pour un petit chien une place où s'asseoir.", "Elle n'est pas pressée d'aller à Bath où son père et sa sœur ont décidé de vivre."],
    },
  },
  {
    id: "virgule_ces_ses",
    titre: "« ces » pour « ses » dans les tournures figées (ses chances, à ses débuts)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Le joueur augmentera ces chances de succès.", "En 2024, le jeu est encore à ces débuts, avec une petite équipe."],
      justes: ["Il pense à ces débuts difficiles du cinéma muet.", "Ces chances sont minces.", "On trouvera les formules définissant ces distances."],
    },
  },
  {
    id: "virgule_ses_ces",
    titre: "« ses » pour « ces » dans les tournures figées (un de ces jours, ces derniers)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: { fautes: ["On se reverra un de ses jours."], justes: ["Ses derniers jours furent calmes.", "Il a pris un de ses jours de congé.", "Il a rangé ses affaires."] },
  },
  {
    id: "virgule_accord_sujet",
    titre: "Accord du participe avec un sujet éloigné du verbe être",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-etre",
    exemples: {
      fautes: [
        "La même année, une nouvelle équipe de hockey est implanté à Montréal.",
        "En 1664, un sixième autel, consacré aux trois rois, est consacrée sur le jubé.",
        "Une prudence accrue doit être exercé chez les patients.",
        "La grange de mon voisin, près du bois, est vendu.",
      ],
      justes: [
        "Alexis et son épouse sont alors emprisonnés.",
        "Le matin, dans la cour, est posée une échelle.",
        "Le portrait ainsi que les lettres du nom sont réalisés à la peinture.",
        "Une centaine d'étalons était concernée.",
        "Dans la péninsule, l'infime fraction du continent occupée par des plantes a été multipliée par 14.",
        "La découverte de Io et des autres satellites est publiée par l'astronome.",
      ],
    },
  },
];

REGLES_PHRASE.push(
  {
    id: "virgule_verbe_sest",
    titre: "« s'est » pour « ses » devant un nom pluriel",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: { fautes: ["Elle a oublié ses clés et s'est lunettes."], justes: ["Elle s'est lavée.", "Il s'est levé tôt."] },
  },
  {
    id: "virgule_subjonctif",
    titre: "Subjonctif oublié (il est temps que tu partes)",
    famille: "conjugaison",
    moteur: "phrase",
    fiche: "subjonctif",
    exemples: {
      fautes: ["Il est temps que tu pars.", "Je suis content que tu es là.", "J'ai peur qu'il vient.", "Le roi exigea que l'on punit le coupable."],
      justes: ["Il est temps que tu partes.", "Il est probable que tu viens demain.", "Je suis content parce que tu es là.", "C'est important ce que tu fais."],
    },
  },
  {
    id: "virgule_ma_m_a",
    titre: "« elle ma dit » pour « elle m'a dit »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "sa-ca",
    exemples: {
      fautes: ["Elle ma dit qu'elle viendrait.", "Il ta donné son numéro."],
      justes: ["Elle m'a dit oui.", "C'est ma maison.", "Il voit ma dite collègue."],
    },
  },
  {
    id: "virgule_lettre_seule",
    titre: "Lettres seules des messages (« c trop bien », « g faim », « on c pas vu »)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["C trop bien.", "G faim.", "On c pas vu depuis longtemps.", "Je c pas."],
      justes: ["Le plan C est prêt.", "La vitamine C, un allié.", "C est un langage de programmation.", "Prends 5 g un peu avant.", "Il a eu un C bien mérité.", "Voici A l'aire, C un coefficient et D la distance."],
    },
  },
  {
    id: "virgule_verbe_sujet",
    titre: "Le verbe et son sujet (« le chat des voisins mangent », « c'est eux qui range »)",
    famille: "conjugaison",
    moteur: "phrase",
    fiche: "conj-sujet",
    exemples: {
      fautes: ["Le chat des voisins mangent le poisson.", "Ce sont eux qui range la salle.", "Les enfants lui parle souvent.", "Le directeur le rangé souvent.", "Le produit ne corresponds pas à la description."],
      justes: ["Le chien et le chat des voisins mangent.", "C'est moi qui finis le travail.", "Vous aider est un plaisir.", "Un jour nous tournions une scène.", "Le directeur nommé la semaine dernière est parti.", "Une quinzaine de personnes sont venues.", "Les idées telles que la matière ne sont que des abstractions.", "Nous attendait une surprise."],
    },
  },
  {
    id: "virgule_tas",
    titre: "« T'a vu ? » pour « T'as vu ? »",
    famille: "conjugaison",
    moteur: "phrase",
    fiche: "conj-sujet",
    exemples: {
      fautes: ["T'a vu le dernier épisode ?", "T'a pas compris."],
      justes: ["T'a-t-il répondu ?", "T'as vu ?"],
    },
  },
  {
    id: "virgule_tu_et",
    titre: "« tu et » pour « tu es »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "et-est",
    exemples: {
      fautes: ["Tu et pas venue.", "Tu et en retard."],
      justes: ["Tu es venue.", "Tu et moi, quelle équipe !"],
    },
  },
  {
    id: "virgule_je_sais",
    titre: "« je ne c'est pas » pour « je ne sais pas »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Je ne c'est pas comment faire."],
      justes: ["Je ne sais pas comment faire.", "Je dis que c'est bon."],
    },
  },
  {
    id: "virgule_mon_m_ont",
    titre: "« mes parents mon dit » pour « m'ont dit »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: {
      fautes: ["Mes parents mon dit non."],
      justes: ["Mes parents, mon frère et moi partons.", "Mes parents m'ont dit non."],
    },
  },
  {
    id: "virgule_ppas_nous",
    titre: "« il nous a invité » : accord avec « nous »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["Elle nous a invité à dîner."],
      justes: ["Il nous a appelé un taxi.", "Elle nous a invités.", "Il nous a parlé hier."],
    },
  },
  {
    id: "virgule_tout",
    titre: "« tout la maison », « tous les maisons »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Il a nettoyé tout la maison.", "Il a vu toutes les camions."],
      justes: ["Ils viennent tous le lundi.", "Tout la gêne en ce moment.", "On exportait avant tout la porcelaine.", "Nous sommes tous des fleurs.", "La mobilisation de tous est utile.", "Elle est toute la journée dehors."],
    },
  },
  {
    id: "virgule_adjectifs_et",
    titre: "Deux adjectifs reliés par « et » (« une voiture blanche et cher »)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Il a une voiture blanche et cher.", "Il a des camions blancs et neuve."],
      justes: ["Les langues française et anglaise.", "Une robe blanche et orange.", "Ils sont construits autour d'une cour centrale et composés de deux ailes."],
    },
  },
  {
    id: "virgule_pronom_adjectif",
    titre: "« elle est trop petit » : adjectif après un pronom",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["J'aime la voiture, mais elle est trop gris.", "Ils sont trop grise."],
      justes: ["Elle est trop grise.", "Il est vraiment content."],
    },
  },
  {
    id: "virgule_ppas_reprise",
    titre: "« mes camions, je les ai ouverte »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["Mes jardins, je les ai ouvertes hier.", "Mes voitures, je les ai réparés hier."],
      justes: ["Ma sœur, je l'ai vue partir.", "Mes voitures, je les ai réparées hier."],
    },
  },
  {
    id: "virgule_ppas_pronominal",
    titre: "« les voisines se sont trompé »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-etre",
    exemples: {
      fautes: ["Les voisines se sont trompé ce matin.", "La fille s'est perdu ce matin."],
      justes: ["Les filles se sont cassé le bras.", "Les voisines se sont parlé hier.", "Les voisines se sont lavé les mains."],
    },
  },
  {
    id: "virgule_ppas_qui",
    titre: "« les voitures qui sont réparé »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-etre",
    exemples: {
      fautes: ["C'est la voiture qui est réparés depuis hier.", "Ce sont les camions qui sont ouverte depuis hier."],
      justes: ["Le père de la fille qui est parti hier.", "Un des garçons qui est venu hier."],
    },
  },
  {
    id: "virgule_nom_suivi",
    titre: "« il parle du camion vendue hier »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Il parle du camion vendue hier par Paul.", "Je trouve la maison trop important."],
      justes: ["La maison du voisin vendue hier est grande.", "Une fille du village trop curieuse.", "Une fois arrivés sur place, ils mangent.", "Le principal musée du pays est fermé."],
    },
  },
  {
    id: "virgule_infinitif_attendu",
    titre: "« facile à préparé », « je vais tout recopié »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-infinitif",
    exemples: {
      fautes: ["Vous pouvez commencer à préparé le dossier.", "Je vais tout recopié au propre.", "Tu pourrais m'aider à installez le wifi ?"],
      justes: ["Le film est quant à lui considéré comme un classique.", "Il profite du vide du pouvoir engendré par la crise.", "Le chien à couché dehors.", "Vous allez vous amuser."],
    },
  },
  {
    id: "virgule_ppas_sans_cod",
    titre: "« mamie a adorée les photos »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["Mamie a adorée les photos.", "Mon mari a visitée la ville."],
      justes: ["Les photos que mamie a adorées sont là.", "Elle les a rangées."],
    },
  },
  {
    id: "virgule_nom_singulier",
    titre: "« tout le mondes », « la formations »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Salut tout le mondes.", "Ils ont commencé la formations.", "Où se trouve le boutons d'export ?"],
      justes: ["Il a lu les Mille et une nuits.", "Le bus passe devant la maison.", "Il le mets à sa place."],
    },
  },
  {
    id: "virgule_mai_dan",
    titre: "« mai » pour « mais », « dan » pour « dans »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Un peu stressant, mai ça va.", "Je veux bien venir, mai ma mère refuse.", "Il est rangé dan le placard."],
      justes: ["Il part en mai, je crois.", "Le 8 mai, on ne travaille pas."],
    },
  },
  {
    id: "virgule_touts",
    titre: "« touts », « supers contents »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Merci à touts les participants.", "Les débats sont supers intéressants."],
      justes: ["Tout va bien.", "Ils sont super contents."],
    },
  },
  {
    id: "virgule_ma_participe",
    titre: "« Léa ma prêté un stylo », « je rends m'a lettre »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: {
      fautes: ["Léa ma prêté un stylo.", "Ça ma vraiment aidé.", "Je dois rendre m'a lettre."],
      justes: ["Ma sœur est là.", "Elle m'a prêté un stylo."],
    },
  },
  {
    id: "virgule_son_sont",
    titre: "« les personnages son bien écrits »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: {
      fautes: ["Les personnages son bien écrits.", "Les photos sons magnifiques."],
      justes: ["Les ingénieurs du son à la manœuvre.", "Il a oublié son téléphone.", "Il aime son très cher ami."],
    },
  },
  {
    id: "virgule_ce_se",
    titre: "« on ce rejoint », « j'adore se groupe »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["On ce rejoint devant la gare."],
      justes: ["On se rejoint devant la gare.", "J'adore ce groupe."],
    },
  },
  {
    id: "virgule_mes_mais",
    titre: "« répondre à mais questions »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Il a répondu à mais questions.", "Mais voisins font du bruit.", "Je sais que tu es fatigué, mes reste encore un peu."],
      justes: ["Il a répondu à mes questions.", "Il est fatigué, mais il reste."],
    },
  },
  {
    id: "virgule_a_locution_2",
    titre: "« bravo a l'équipe », « quant a moi »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "a-a",
    exemples: {
      fautes: ["Bravo a l'équipe."],
      justes: ["Le groupe sort un disque double face A.", "Bravo à l'équipe."],
    },
  },
  {
    id: "virgule_quant_quand",
    titre: "« quant tu veux », « qu'en j'aurai fini »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Je te tiens au courant quant j'aurai fini.", "Passe qu'en tu veux."],
      justes: ["Quant à lui, il reste.", "Il ne vient qu'en été."],
    },
  },
  {
    id: "virgule_sest_cest",
    titre: "« s'est une bonne idée »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["S'est l'heure de partir.", "Je suis d'accord avec toi, s'est une bonne idée."],
      justes: ["Il s'est trompé.", "Le phénomène « rétro » s'est étendu."],
    },
  },
  {
    id: "virgule_nombre_pluriel",
    titre: "« 10 minute », « les photo », « beaucoup de chose »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["J'arrive dans 10 minute.", "Il a appris beaucoup de chose.", "Elle regarde les photo."],
      justes: ["J'arrive dans 1 minute.", "Il est venu trois fois.", "Il a beaucoup de courage.", "Des appareils photo."],
    },
  },
  {
    id: "virgule_etre_infinitif",
    titre: "« je suis trop fatiguer »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-etre",
    exemples: {
      fautes: ["Je suis trop fatiguer pour sortir."],
      justes: ["Je suis trop fatigué.", "C'est bien manger qui compte."],
    },
  },
  {
    id: "virgule_locutions",
    titre: "« ça faite longtemps », « la mise à jours », « en retards »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Ça faite longtemps.", "La mise à jours est prête.", "Il est toujours en retards."],
      justes: ["La ligne roule en trains de type D.", "Tout est à jour."],
    },
  },
  {
    id: "virgule_ses_cest_2",
    titre: "« ces bon », « ses n'importe quoi », « elle ces trompée »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Ces vraiment trop gentil.", "Franchement, ses n'importe quoi.", "Elle ces vite rendu compte du problème."],
      justes: ["Ces très bons amis sont partis.", "Il aime ses enfants, ses trois petits chats et ses amis.", "Ces gentils garçons sont là."],
    },
  },
  {
    id: "virgule_se_sont",
    titre: "« elles c'est perdues » pour « se sont »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Elles c'est perdues en route.", "Ils c'est trompés de date.", "Il dit qu'elle c'est trompée."],
      justes: ["Elles se sont perdues en route.", "Elle, c'est perdu d'avance.", "Pour elle c'est fini."],
    },
  },
  {
    id: "virgule_de_le_infinitif",
    titre: "« de le conservé » pour « conserver »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-infinitif",
    exemples: {
      fautes: ["Merci de le conservé."],
      justes: ["Merci de le conserver.", "Il parle du blessé."],
    },
  },
  {
    id: "virgule_rez_de_chaussee",
    titre: "« rez de chaussé »",
    famille: "orthographe",
    moteur: "phrase",
    fiche: "orthographe",
    exemples: {
      fautes: ["Il habite au rez de chaussé.", "Le rez-de-chaussé est inondé."],
      justes: ["Il habite au rez-de-chaussée."],
    },
  },
  {
    id: "virgule_lettre_oubliee",
    titre: "« à l'heur », « Suit à votre lettre », « ver 20h »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "formes-fautives",
    exemples: {
      fautes: ["Il est arrivé à l'heur.", "Suit à votre annonce, je postule.", "On se voit ver 20 h."],
      justes: ["Il la suit de près.", "Il suit la rue."],
    },
  },
  {
    id: "virgule_lettre_en_trop",
    titre: "« Bonjours », « devants le jury », « demains »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "formes-fautives",
    exemples: {
      fautes: ["Bonjours, je cherche un livre.", "Il attend devants le jury.", "On se voit demains."],
      justes: ["Il pense aux lendemains.", "Il a pris les devants."],
    },
  },
  {
    id: "virgule_pret_pres_2",
    titre: "« je suis déjà près, on y va »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "paronymes",
    exemples: {
      fautes: ["Je suis déjà près, on y va.", "Il a loué une maison prêt de la mer."],
      justes: ["Il est tout près.", "Un prêt de la banque.", "Il est prêt, on y va."],
    },
  },
  {
    id: "virgule_la_l_as",
    titre: "« tu la reçu » pour « tu l'as reçu »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "sa-ca",
    exemples: {
      fautes: ["Je t'ai envoyé le fichier, tu la reçu ?", "Tu la fini, ton livre ?"],
      justes: ["Tu l'as reçu ?", "Tu la vois ?", "Tu la finis demain."],
    },
  },
  {
    id: "virgule_ses_cest",
    titre: "« ses dommage », « ces trop bien » pour « c'est »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Cette appli consomme trop, ses dommage.", "Ces trop bien ce que tu as fait !", "On ne dort plus, ses insupportable."],
      justes: ["C'est dommage.", "Ces derniers jours sont longs.", "Ses plus belles photos sont là.", "Ces très beaux arbres."],
    },
  },
  {
    id: "virgule_ses_sest",
    titre: "« elle ses trompée » pour « s'est »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ces-ses-cest",
    exemples: {
      fautes: ["Elle ses vite rendu compte que le colis était perdu."],
      justes: ["Elle s'est rendu compte.", "Elle range ses affaires."],
    },
  },
  {
    id: "virgule_il_on",
    titre: "« il on dit » pour « ils ont dit »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: {
      fautes: ["Il on dit qu'il pleuvrait demain.", "Il on oublié le pain."],
      justes: ["Ils ont dit oui.", "Chez lui on dit oui.", "Il a dit qu'on verrait."],
    },
  },
  {
    id: "virgule_majuscule_phrase",
    titre: "Majuscule oubliée après « ! », « ? » ou un point",
    famille: "typographie",
    moteur: "phrase",
    fiche: "espaces",
    exemples: {
      fautes: ["Comment ça va ? j'espère que tu vas bien.", "Regarde là-haut ! il y a un oiseau.", "Il est né en 2020. il va bien."],
      justes: ["Viens ! dit-elle.", "Ah ! quel dommage.", "Tu viens ? demanda Paul.", "Où ? quand ? comment ?", "Yahoo! est une société américaine.", "Comment ça va ? J'espère que tu vas bien."],
    },
  },
  {
    id: "virgule_sa_ca",
    titre: "« sa fait » pour « ça fait »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "sa-ca",
    exemples: {
      fautes: ["Sa fait trois fois que je demande.", "Je crois que sa va aller."],
      justes: ["Ça fait longtemps.", "Sa voiture est belle.", "Sa marche est lente."],
    },
  },
  {
    id: "virgule_on_ont",
    titre: "« les guides nous on expliqué » pour « ont »",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "on-ont",
    exemples: {
      fautes: ["Les guides nous on expliqué l'histoire.", "Mes parents leur on donné la clé."],
      justes: ["Les guides nous ont expliqué l'histoire.", "Les jours où on est fatigué.", "Les amis, on y va."],
    },
  },
  {
    id: "virgule_avoir_infinitif",
    titre: "Infinitif après « avoir » et un adverbe (a tout ranger)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-infinitif",
    exemples: {
      fautes: ["On a tout ranger dans le garage.", "Tu sais où sont ranger les factures ?"],
      justes: ["On a tout rangé.", "Il y a tout à ranger.", "Il a bien mangé."],
    },
  },
  {
    id: "virgule_ppas_que",
    titre: "Accord du participe avec le complément placé avant (la lettre que tu m'as envoyée)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["La lettre que tu m'as envoyé est arrivée.", "Sa candidature, le jury l'a retenu sans hésiter.", "Je les ai vu hier."],
      justes: ["La maison qu'il a fait construire est belle.", "L'idée que mon frère a volé une montre me choque.", "La nuit, le loup l'a mangé.", "Je les ai vu partir hier."],
    },
  },
  {
    id: "virgule_ppas_infinitif",
    titre: "Accord du participe devant un infinitif (les acteurs que j'ai vus jouer)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["Les fleurs que j'ai vu éclore sentent bon.", "Les arbres que l'on a vus abattre étaient malades."],
      justes: ["Les fleurs que j'ai vues éclore sentent bon.", "Les arbres que j'ai vu abattre étaient malades.", "Les chansons que j'ai entendu chanter sont belles."],
    },
  },
  {
    id: "virgule_ne_sujet",
    titre: "« ne » oublié après un nom sujet (mon frère n'aime pas)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "negation",
    exemples: { fautes: ["Mon frère aime pas le poisson."], justes: ["Mon frère n'aime pas le poisson.", "Le soldat avance pas à pas.", "Le facteur est passé, pas le livreur."] },
  },
  {
    id: "virgule_accord_nom",
    titre: "Pluriel du nom après « les », « des », « deux »… et « toute » devant un nom féminin",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Les participant au conseil sont venus.", "Elle a 100 balle dans le chargeur.", "Une quinzaine de bâtiment de guerre partent.", "Il désigne tout personne qui travaille."],
      justes: ["Je les porte souvent.", "Il écoute les baby boomers.", "Avant tout personne ne doit crier.", "Il les bat en les dominant nettement."],
    },
  },
  {
    id: "virgule_accord_adjectif",
    titre: "Accord de l'adjectif ou du participe avec le nom juste avant (une ville située)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "gn",
    exemples: {
      fautes: ["Il s'est caché dans une maison construit en 1900.", "Contrairement à d'autres jeux conçu par ce studio, il est gratuit."],
      justes: ["Un système de fichiers distribué est lent.", "Il quitte la ville accompagné de son frère.", "Les langues anglaise et française.", "Il porte des chaussures orange."],
    },
  },
  {
    id: "virgule_accord_attribut",
    titre: "Accord après « être » dans une phrase complexe (une série qui était devenue)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-etre",
    exemples: {
      fautes: ["C'est une langue rare, qui est parlé par mille personnes.", "La plupart des mutations sont retrouvés dans le sang.", "La Loi sur la clarté est adopté par le Parlement."],
      justes: ["Les filles et le garçon sont arrivés hier.", "La femme de l'homme qui est tombé hier.", "Le gouvernement est partie au traité."],
    },
  },
  {
    id: "virgule_ppas_sans_accord",
    titre: "Participe accordé à tort avec « avoir » (il a redéfini cette notion)",
    famille: "grammaire",
    moteur: "phrase",
    fiche: "ppas-avoir",
    exemples: {
      fautes: ["Le juriste Hans Kelsen a redéfinie cette notion.", "Mes camarades et moi avons choisis un poème."],
      justes: ["Il a redéfini cette notion.", "Les robes qu'elle a cousues la veille sont belles."],
    },
  },
);

const AUTRES: EntreeCatalogue[] = [
  {
    id: "virgule_repetition",
    titre: "Répétition proche d'un mot plein",
    famille: "style",
    moteur: "style",
    fiche: "repetition",
    exemples: { fautes: ["Le jardin est beau. Dans le jardin, il y a des fleurs."], justes: ["Il est là et il est content et il est parti.", "Le jardin.\n\nLe jardin."] },
  },
  {
    id: "virgule_phrase_longue",
    titre: "Phrase trop longue (seuil réglable, désactivé par défaut)",
    famille: "style",
    moteur: "style",
    fiche: "phrase-longue",
    exemples: {
      fautes: ["Celle-ci est un peu plus longue que la précédente, vraiment, et elle continue encore longtemps sans jamais vraiment s'arrêter ni reprendre son souffle avant la fin."],
      justes: ["Court."],
    },
  },
  {
    id: "ngrammes",
    titre: "Mot moins fréquent qu'une variante proche dans le même contexte",
    famille: "grammaire",
    moteur: "statistique",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Il est partit hier soir."], justes: ["Il est parti hier soir."] },
  },
  {
    id: "modele_homophones",
    titre: "Homophone que le modèle de langue juge improbable dans la phrase",
    famille: "grammaire",
    moteur: "modele",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Le fleuve compte quatorze barrages, dont trois au Canada est onze aux États-Unis.", "Cela prend des mois, voir des années."], justes: ["Le fleuve compte quatorze barrages, dont trois au Canada et onze aux États-Unis.", "Cela prend des mois, voire des années."] },
  },
  {
    id: "modele_mots",
    titre: "Mot qui étonne le modèle de langue, à une lettre d'un mot bien plus probable",
    famille: "orthographe",
    moteur: "modele",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Cette page est considérée comme nue ébauche.", "Les conseillers sont élus directement pas l'assemblée."], justes: ["Cette page est considérée comme une ébauche."] },
  },
  {
    id: "modele_fautes",
    titre: "Mot que le modèle de langue juge fautif, à une ou deux lettres du mot attendu",
    famille: "orthographe",
    moteur: "modele",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Le marcher sanctionne le possesseur du bien.", "Elle a était prévenue par son frère."], justes: ["Le marché sanctionne le possesseur du bien."] },
  },
  {
    id: "modele_gestes",
    titre: "Trait d'union, apostrophe, espace ou petit mot que le modèle de langue attend",
    famille: "grammaire",
    moteur: "modele",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Il est décidé à venger sa belle sœur."], justes: ["Il est décidé à venger sa belle-sœur."] },
  },
  {
    id: "modele_ne",
    titre: "« ne » oublié, vu par le modèle de langue",
    famille: "grammaire",
    moteur: "modele",
    fiche: "negation",
    exemples: { fautes: ["Il y a plus de réseau depuis ce matin.", "Il m'a dit de pas m'inquiéter."], justes: ["Il n'y a plus de réseau depuis ce matin.", "Il m'a dit de ne pas m'inquiéter."] },
  },
  {
    id: "modele_accords",
    titre: "Accord que le modèle de langue juge improbable dans la phrase",
    famille: "grammaire",
    moteur: "modele",
    fiche: "gn",
    exemples: { fautes: ["Ce problème peut se résoudre de deux manière.", "Le romancier, né à Lyon et décédée à Paris, a écrit vingt livres."], justes: ["Ce problème peut se résoudre de deux manières."] },
  },
  {
    id: "modele_verbes",
    titre: "Forme du verbe que le modèle de langue juge improbable dans la phrase",
    famille: "conjugaison",
    moteur: "modele",
    fiche: SELON_LE_MOT,
    exemples: { fautes: ["Les ouvriers, venus de loin, travaille la nuit.", "Le groupe sortit en 1995 son premier disque, enregistrer à Londres."], justes: ["Les ouvriers, venus de loin, travaillent la nuit."] },
  },
];

export const CATALOGUE: EntreeCatalogue[] = [
  ...TOUTES_REGLES.map((r): EntreeCatalogue => ({ id: r.id, titre: r.titre, famille: r.famille, moteur: "regles", fiche: r.fiche, exemples: r.exemples })),
  ...REGLES_PHRASE,
  ...AUTRES,
];

const PAR_ID = new Map(CATALOGUE.map((e) => [e.id, e]));

export function entree(id: string): EntreeCatalogue | undefined {
  return PAR_ID.get(id);
}

export const MESURES_REGLES = MESURES as MesuresRegles;
