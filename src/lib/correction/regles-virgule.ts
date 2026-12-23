// Règles Virgule : règles écrites par le projet pour des fautes courantes que
// Grammalecte laisse passer (cahier des charges, 4.2). Chaque règle est une expression
// régulière au contexte étroit, pour ne pas créer de fausses alertes ; le groupe nommé
// « f » marque le passage fautif. Les tests (tests/unitaires/regles-virgule.test.ts)
// donnent pour chaque règle des phrases fautives ET des phrases justes proches.

import type { Confiance, Famille, Signalement } from "./signalement.ts";
import { REGLES_HOMOPHONES } from "./homophones.ts";
import { chercheur } from "./listes.ts";
import { REGLES_TOURNURES } from "./tournures.ts";

export interface RegleVirgule {
  id: string;
  /** Titre court pour le catalogue (docs/REGLES.md). */
  titre: string;
  /** Fiche du guide qui l'explique (src/lib/explications/guide.ts). */
  fiche: string;
  famille: Famille;
  /** Expression avec le drapeau `d` ; le groupe nommé `f` délimite la faute (sinon : tout). */
  motif: RegExp;
  message: string;
  /** Suggestions à partir du passage fautif et des groupes de l'expression. */
  suggerer: (faute: string, groupes: Record<string, string | undefined>) => string[];
  confiance: Confiance;
  /** Exemples pour les tests : [fautif, juste]. */
  exemples: { fautes: string[]; justes: string[] };
}

/** Reporte la majuscule initiale du passage d'origine sur la suggestion. */
export function memeCasse(origine: string, suggestion: string): string {
  if (/^\p{Lu}/u.test(origine) && suggestion) return suggestion.charAt(0).toUpperCase() + suggestion.slice(1);
  return suggestion;
}

const L = "[\\p{L}]"; // une lettre
const FIN_MOT = "(?![\\p{L}\\p{N}'’-])";
const DEBUT_MOT = "(?<![\\p{L}\\p{N}'’-])";
const ETRE = "(?:sont|étaient|seraient|soient|furent|est|était|serait|soit|fut|sommes|étions|serions|êtes|étiez|seriez|suis|étais|serais|es)";

/** Verbes dont le conditionnel est une politesse ou un souhait, même avec « demain ». */
const NON_FUTUR = "(?!(?:aime|voud|pour|dev|préfére|souhaite|di|fau|sau)rais)";

/** Participes passés des verbes pronominaux dont le pronom est complément indirect : toujours invariables. */
const INVARIABLES = "parlé|téléphoné|souri|nui|plu|déplu|complu|menti|ressemblé|succédé|suffi|répondu|survécu|succombé";

export const REGLES_VIRGULE: RegleVirgule[] = [
  {
    id: "virgule_ce_serait",
    titre: "« Se serait » pour « ce serait »",
    fiche: "ce-se",
    famille: "grammaire",
    motif: new RegExp(
      `(?:^|(?<=[.!?…]\\s+|\\n))(?<f>Se) (?:serait|sera|serai|fut|fût|était) (?:bien|mieux|dommage|bon|possible|normal|vrai|faux|un|une|le|la|trop|plus|génial|super|parfait|simple|difficile|facile|important|utile|inutile|nécessaire|gentil|sympa|drôle|incroyable|impossible|pas|vraiment|sûrement|peut-être)${FIN_MOT}`,
      "dgu",
    ),
    message: "Confusion : ici, on veut dire « cela serait ». Écris « ce » (démonstratif), et non « se » (pronom d'un verbe pronominal).",
    suggerer: (f) => [memeCasse(f, "ce")],
    confiance: "haute",
    exemples: {
      fautes: ["Se serait bien de se revoir.", "Merci. Se sera difficile."],
      justes: ["Ce serait bien.", "Il se serait trompé.", "Se serait-il trompé ?"],
    },
  },
  {
    id: "virgule_ou_relatif",
    titre: "« ou » pour « où » (lieu, moment, question)",
    fiche: "ou-ou",
    famille: "grammaire",
    motif: new RegExp(
      `(?:${DEBUT_MOT}(?:sais|sait|savons|savez|savent|savoir|su|savais|savait|demande|demandes|demandait|demandent|ignore|ignores|ignorait|dis-moi|dites-moi|montre-moi|devine|regarde|voir|voilà|c'est là|là|partout|par|(?:le|la|l'|l’|du|au|ce|cet|cette|chaque|même) (?:endroit|moment|instant|époque|pays|ville|maison|quartier|jour|soir|matin|nuit|semaine|mois|heure|minute|seconde|fois|an|année|période))(?: (?:pas|plus|bien|trop|vraiment|même|jamais))? (?<f>ou)(?= (?:je|j'|tu|il|elle|on|nous|vous|ils|elles|se|s'|ça|cela|tout|aller|trouver|est|sont|était|va|vont|vas|allez|habite|habites|habitent|vit|vivent|mettre|ranger|chercher)${FIN_MOT})(?! [^\\s]+ (?:ne|n'|pas)${FIN_MOT})|(?<=[dD]['’])(?<g>ou)(?= ))`,
      "dgiu",
    ),
    message: "Confusion : pour indiquer le lieu ou le moment, écris « où » avec un accent. « Ou » sans accent marque un choix (ou bien).",
    suggerer: (f) => [memeCasse(f, "où")],
    confiance: "haute",
    exemples: {
      fautes: ["Dis-moi ou tu vas.", "Je ne sais pas ou il est.", "Le pays ou ils vivent.", "D'ou viens-tu ?", "La nuit ou tout a basculé.", "La fois ou il est venu."],
      justes: ["Dis-moi où tu vas.", "Du thé ou du café ?", "Je viens de Paris ou de Lyon.", "Tu sais ou tu ne sais pas ?", "D'où viens-tu ?", "Une fois ou deux.", "La nuit ou le jour.", "Je paie pour un mois ou je m'abonne.", "Commande de dernière minute ou vous pouvez réserver."],
    },
  },
  {
    id: "virgule_a_tous",
    titre: "« a » pour « à » après une salutation",
    fiche: "a-a",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?:bonjour|bonsoir|salut|merci|bienvenue|bravo|courage|félicitations|santé|gloire) (?<f>a) (?:tous|toutes|toi|vous|chacun|chacune|tout le monde)${FIN_MOT}`, "dgiu"),
    message: "Confusion : après une salutation, « à » est une préposition (bonjour à tous). « a » sans accent est le verbe avoir.",
    suggerer: () => ["à"],
    confiance: "haute",
    exemples: { fautes: ["Bonjour a tous et bienvenue.", "Merci a vous !"], justes: ["Bonjour à tous.", "Il a tous les droits."] },
  },
  {
    id: "virgule_a_locution",
    titre: "« a » pour « à » dans une locution (à cause de, à vélo…)",
    fiche: "a-a",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<![Yy] )(?<f>a) (?:cause d|partir d|travers${FIN_MOT}|propos d|peu près|condition qu|condition d|l'heure actuelle|plusieurs reprises|proximité d|l['’]exception d|l['’]instar d|côté d|la fois${FIN_MOT}|nouveau${FIN_MOT}|savoir${FIN_MOT}|l['’]époque${FIN_MOT}|(?:elle|lui) seule?${FIN_MOT}|(?:eux|elles) seul(?:e)?s${FIN_MOT}|mi-chemin|mi-temps|l['’]inverse d|l['’]image d|l['’]aube d|l['’]issue d|l['’]encontre d)|(?<=(?:[Dd]e |[Ee]ntre )\\d{1,3}(?:[,.]\\d+)? )(?<h>a)(?= \\d)|(?<=\\d )(?<i>a)(?= \\d+(?:[,.]\\d+)? ?%)|(?<=(?:va|vais|vas|allons|allez|vont|aller|venu|venue|venus|venues|venir|viens|vient|parti|partie|partis|parties|rentré|rentrée|rentrer|revenu|revenue|y) )(?<g>a) (?:vélo|cheval|pied|genoux)`, "dgu"),
    message: "Confusion : dans cette locution, « à » est une préposition et prend un accent.",
    suggerer: () => ["à"],
    confiance: "haute",
    exemples: {
      fautes: ["Il est venu a cause de toi.", "Il y va a vélo.", "Un village situé a proximité de Lyon.", "Tous, a l'exception de Paul.", "De 30 a 40 % de l'énergie.", "La coprolalie a elle seule ne suffit pas.", "Il est revenu a l'époque."],
      justes: ["Il est venu à cause de toi.", "Il a l'aide de sa mère.", "Il a l'occasion de venir.", "Elle a peine à le croire.", "Un raisonnement a priori.", "Le groupe fondé en 1990 a 30 membres.", "Les jeux de 1989 a 13 disciplines.", "Lorsqu'il y a proximité d'un restaurant.", "Le train a traversé la ville.", "Il a pied dans la piscine.", "Il a tout de suite compris.", "Il a moins que toi.", "Il a vélo et voiture."],
    },
  },
  {
    id: "virgule_a_date",
    titre: "« a » pour « à » devant une date ou une heure",
    fiche: "a-a",
    famille: "grammaire",
    // « déplacé a jeudi », « rendez-vous a midi » : devant un jour, un mois ou une heure,
    // après un participe passé ou un mot de rendez-vous, c'est la préposition « à ».
    motif: new RegExp(
      `(?<=(?:(?:déplacé|reporté|repoussé|décalé|avancé|fixé|programmé|planifié|fermé|ouvert|prévu|remis|repris|convoqué|attendu|invité)(?:e|s|es)?|rendez-vous|rdv|réunion|rentrée) )(?<f>a) (?=(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|midi|minuit|janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|\\d{1,2} ?h|\\d{1,2} heures?)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : devant une date ou une heure, « à » est une préposition et prend un accent (« reporté à jeudi »).",
    suggerer: (f) => [memeCasse(f, "à")],
    confiance: "moyenne",
    exemples: {
      fautes: ["La réunion est déplacée a jeudi.", "Le rendez-vous a midi est annulé.", "C'est reporté a 14h.", "Le magasin est fermé a minuit."],
      justes: ["La réunion est déplacée à jeudi.", "Il a jeudi de libre.", "Elle a midi et demi pour manger.", "La société a lundi une réunion.", "Le café a midi un monde fou.", "Le comité a examiné le dossier."],
    },
  },
  {
    id: "virgule_participe_pronominal",
    titre: "Participe invariable : ils se sont parlé",
    fiche: "ppas-pronominal",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?:se |s'|nous nous |vous vous |me |m'|te |t')${ETRE} (?<f>(?:${INVARIABLES})(?:e|s|es))${FIN_MOT}`,
      "dgiu",
    ),
    message:
      "Accord : avec ce verbe, le pronom (se, nous, vous…) est complément indirect (parler à quelqu'un, plaire à quelqu'un) ; le participe passé reste invariable.",
    suggerer: (f) => [f.replace(/(e|s|es)$/u, "")],
    confiance: "haute",
    exemples: {
      fautes: ["Ils se sont parlés hier.", "Elles se sont téléphonées.", "Nous nous sommes menties."],
      justes: ["Ils se sont parlé hier.", "Elles se sont téléphoné.", "Elles se sont dites prêtes.", "Ils se sont demandés en mariage."],
    },
  },
  {
    id: "virgule_permis_de",
    titre: "« s'est permise de » pour « s'est permis de »",
    fiche: "ppas-pronominal",
    famille: "conjugaison",
    motif: new RegExp(`${DEBUT_MOT}(?:se |s'|nous nous |vous vous |me |m'|te |t')${ETRE} (?<f>permise|permises)(?= (?:de|d')|$| d')`, "dgiu"),
    message: "Accord : « se permettre de » : le pronom est complément indirect (permettre à soi) ; le participe passé « permis » reste invariable.",
    suggerer: () => ["permis"],
    confiance: "haute",
    exemples: {
      fautes: ["Elle s'est permise de partir.", "Nous nous sommes permises de venir."],
      justes: ["Elle s'est permis de partir.", "La pêche est permise ici."],
    },
  },
  {
    id: "virgule_en_rappeler_de",
    titre: "« s'en rappeler de » pour « se rappeler »",
    fiche: "constructions",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>(?<p>m|t|s|nous|vous)(?:'| )en (?<v>rappel${L}*) de)${FIN_MOT}`, "dgiu"),
    message: "Construction fautive : « se rappeler » se construit sans « de », et « en » fait doublon. Dis « je me rappelle cette histoire » ou « je m'en souviens ».",
    suggerer: (_f, g) => {
      const pronom = { m: "me", t: "te", s: "se", nous: "nous", vous: "vous" }[(g.p ?? "").toLowerCase()] ?? "me";
      return [`${pronom} ${g.v}`];
    },
    confiance: "moyenne",
    exemples: { fautes: ["Je m'en rappelle de cette histoire."], justes: ["Je m'en rappelle.", "Je me rappelle cette histoire."] },
  },
  {
    id: "virgule_pallier_a",
    titre: "« pallier à » pour « pallier »",
    fiche: "constructions",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<v>pallie|pallies|pallient|pallier|pallions|palliez|palliait|palliaient|pallié|palliée|pallieront|palliera|pallierait) (?<f>(?:à|au|aux) )`, "dgiu"),
    message: "Construction : « pallier » est transitif direct (on pallie un manque), sans « à ».",
    suggerer: (f) => ({ "à ": [""], "au ": ["le "], "aux ": ["les "] })[f.toLowerCase()] ?? [""],
    confiance: "haute",
    exemples: { fautes: ["Il faut pallier à ce problème.", "Cela pallie au manque."], justes: ["Il faut pallier ce problème."] },
  },
  {
    id: "virgule_pleonasme",
    titre: "Pléonasmes courants (monter en haut…)",
    fiche: "pleonasme",
    famille: "style",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>(?:mont${L}*) en haut|(?:descend${L}*) en bas|(?:sort${L}*) dehors|(?:entr${L}*) dedans|(?:recul${L}*) en arrière|(?:répét${L}*|repet${L}*) (?:à nouveau|encore une fois)|(?:collabor${L}*) ensemble)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Pléonasme : le second mot répète une idée déjà contenue dans le verbe. On peut le retirer.",
    suggerer: (f) => [f.split(" ")[0]],
    confiance: "moyenne",
    exemples: {
      fautes: ["Il faut monter en haut de la tour.", "Il faut sortir dehors."],
      justes: ["Il faut monter au sommet.", "Il sort ses plantes."],
    },
  },
  {
    id: "virgule_conditionnel_politesse",
    titre: "« je voudrai » pour « je voudrais » (politesse)",
    fiche: "conditionnel-politesse",
    famille: "conjugaison",
    motif: new RegExp(`(?<!(?:[Dd]emain|bientôt|prochain|prochaine|plus tard|ce soir|cet été|cet hiver|à l'avenir)[^.!?\\n]*)${DEBUT_MOT}(?:[Jj]e |[Jj]['’])(?<f>voudrai|aimerai|souhaiterai) (?:un|une|des|du|de la|le|la|les|bien|beaucoup|vous|te|savoir|connaître|que|qu')${FIN_MOT}`, "dgu"),
    message: "Pour une demande polie, on emploie le conditionnel (je voudrais, j'aimerais), qui se termine par -ais. « Je voudrai » est un futur.",
    suggerer: (f) => [`${f}s`],
    confiance: "moyenne",
    exemples: { fautes: ["Je voudrai un café, s'il vous plaît.", "J'aimerai un renseignement."], justes: ["Je voudrais un café.", "Demain, je voudrai partir tôt.", "Demain, je souhaiterai un joyeux anniversaire à Paul."] },
  },
  {
    id: "virgule_chez_le",
    titre: "« au coiffeur » pour « chez le coiffeur »",
    fiche: "chez-a",
    famille: "grammaire",
    motif: new RegExp(
      `${DEBUT_MOT}(?:vais|vas|va|allons|allez|vont|aller|allé|allée|allés|allées|irai|iras|ira|irons|irez|iront|irais|irait|passe|passer|passé|rendez-vous|retourne|retourner) (?<f>au) (?:coiffeur|médecin|docteur|dentiste|boulanger|boucher|garagiste|notaire|pharmacien|plombier|vétérinaire|kiné|kinésithérapeute|psychologue|psy|cordonnier|fleuriste)${FIN_MOT}`,
      "dgiu",
    ),
    message: "On va « chez » une personne, et « à » un lieu : chez le coiffeur, mais au salon de coiffure.",
    suggerer: () => ["chez le"],
    confiance: "moyenne",
    exemples: { fautes: ["Je vais au coiffeur demain."], justes: ["Je vais chez le coiffeur.", "Je vais au salon."] },
  },
  {
    id: "virgule_faute_de",
    titre: "« la faute à » pour « la faute de »",
    fiche: "constructions",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}la faute (?<f>à|au|aux) (?=\\p{L})`, "dgiu"),
    message: "En langue soignée : « la faute de quelqu'un » (c'est la faute de Paul), et non « la faute à ».",
    suggerer: (f) => [{ à: "de", au: "du", aux: "des" }[f.toLowerCase()] ?? "de"],
    confiance: "basse",
    exemples: { fautes: ["C'est la faute à Paul."], justes: ["C'est la faute de Paul."] },
  },
  {
    id: "virgule_pour_pas_que",
    titre: "« pour pas que » pour « pour que… ne… pas »",
    fiche: "constructions",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>pour pas qu)`, "dgiu"),
    message: "En langue soignée : « pour que… ne… pas » (pour que tu ne partes pas), et non « pour pas que ».",
    suggerer: () => [],
    confiance: "basse",
    exemples: { fautes: ["Pour pas que tu partes."], justes: ["Pour que tu ne partes pas."] },
  },
  {
    id: "virgule_mots_rares",
    titre: "Mot rare pris pour un mot courant (encor → encore)",
    fiche: "orthographe",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?:(?<f>encor)(?! et toujours)|(?<=(?:très|si|trop|plus|aussi|fait|bien) )(?<g>bau))${FIN_MOT}`, "dgiu"),
    message: "Ce mot existe (forme poétique ou terme de marine), mais ici il s'agit sans doute d'une faute de frappe.",
    suggerer: (f) => [f.toLowerCase() === "bau" ? "beau" : memeCasse(f, "encore")],
    confiance: "moyenne",
    exemples: { fautes: ["Je n'ai pas encor reçu le colis.", "Il fait très bau aujourd'hui."], justes: ["Je n'ai pas encore reçu le colis."] },
  },
  {
    id: "virgule_a_mouvement",
    titre: "« a » pour « à » après un verbe de mouvement",
    fiche: "a-a",
    famille: "grammaire",
    // « parti a la plage » : après un verbe de mouvement, « a » ne peut pas être le verbe avoir.
    motif: new RegExp(
      `${DEBUT_MOT}(?:parti|allé|arrivé|venu|revenu|retourné|rentré|monté|descendu|aller|partir|venir|revenir|retourner|rentrer|arriver)(?:e|s|es)? (?<f>a) (?=(?:(?:la|l'|l’) ?(?:plage|maison|gare|mer|montagne|campagne|piscine|banque|poste|mairie|école|fac|boulangerie|pharmacie|bibliothèque|réunion|fête|messe|soirée|aéroport|hôpital|église|cantine|salle|station|frontière|caisse|crèche|clinique|préfecture|boutique|librairie|patinoire|plage|ferme|forêt|rivière)|\\p{Lu}\\p{Ll}+)${FIN_MOT})`,
      "dgu",
    ),
    message: "Confusion : après un verbe de mouvement, « à » est une préposition et prend un accent (« parti à la plage »).",
    suggerer: () => ["à"],
    confiance: "haute",
    exemples: {
      fautes: ["Il est parti a la plage.", "Elle est allée a Paris.", "Il faut rentrer a la maison."],
      justes: ["Il est parti à la plage.", "Le train arrivé a du retard.", "Celui qui est venu a sa place.", "Celui qui est arrivé a la clé."],
    },
  },
  {
    id: "virgule_ni_ny",
    titre: "« n'y » pour « ni » dans ni… ni…",
    fiche: "ni-ny",
    famille: "grammaire",
    // « n'y » suivi d'un nom (pas d'un verbe) après une négation en « ni » : c'est le second « ni ».
    motif: new RegExp(
      `${DEBUT_MOT}(?:n['’]\\p{L}+|ne \\p{L}+)(?: \\p{L}+)? ni [^,.;!?\\n]{1,40}? (?<f>n['’]y)(?= \\p{L}+(?:\\s*[,.;!?]|\\s*$| (?:dans|sur|ni|au|aux|à|pour|en|ou)${FIN_MOT}))`,
      "dgiu",
    ),
    message: "Confusion : dans « ni… ni… », le second « ni » s'écrit sans apostrophe (il n'y a ni sel ni poivre).",
    suggerer: () => ["ni"],
    confiance: "haute",
    exemples: {
      fautes: ["Il n'y a ni sel n'y poivre.", "Ce plat n'a ni sel n'y poivre, rien."],
      justes: ["Il n'y a ni sel ni poivre.", "Il n'y va pas et n'y pense plus.", "Il ne mange ni ne boit et n'y pense plus."],
    },
  },
  {
    id: "virgule_et_est",
    titre: "« et » pour « est » après un pronom sujet",
    fiche: "et-est",
    famille: "grammaire",
    // « elle et repartie » : entre un pronom sujet et un participe passé, il faut le verbe être.
    motif: new RegExp(
      `${DEBUT_MOT}(?:[Ii]l|[Ee]lle|[Oo]n|[Cc]e|[Cc]'|qui) (?<f>et) (?=(?:[a-zàâçéèêëîïôûù]+(?:ée|ées|és|ie|ies|ue|ues|ite|ites|ise|ises)|parti|sorti|venu|revenu|devenu|allé|arrivé|tombé|resté|né|mort|fini|perdu)${FIN_MOT})(?!(?:amie|amies|vie|pluie|sortie|partie|année|journée|soirée|idée|équipe|entrée|personne|famille|que|quelque|quelques|chaque|presque|lorsque|puisque)${FIN_MOT})`,
      "dgu",
    ),
    message: "Confusion : ici, c'est le verbe être (« elle est repartie »), et non « et » qui relie deux mots.",
    suggerer: () => ["est"],
    confiance: "moyenne",
    exemples: {
      fautes: ["Elle et repartie aussitôt.", "Il et arrivé en retard."],
      justes: ["Elle est repartie.", "Elle et sa sœur sont venues.", "Elle et son amie sont là.", "Lui et elle et Marie.", "Tu t'apitoies sur elle et que tu pries."],
    },
  },
  {
    id: "virgule_pronominal_pluriel",
    titre: "Accord du pronominal : ils se sont battus",
    fiche: "ppas-pronominal",
    famille: "conjugaison",
    // « ils se sont battu pour… » : sujet pluriel, pronom complément direct, pas de COD
    // après le participe : il s'accorde.
    motif: new RegExp(
      `${DEBUT_MOT}(?<s>\\p{L}+) (?:se|nous|vous) (?:sont|sommes|êtes|étaient|étions|étiez|seront|seraient|soient)(?: (?:bien|mal|très bien|déjà|vite|enfin|toujours|beaucoup))? (?<f>(?!(?:${INVARIABLES})${FIN_MOT})[a-zàâçéèêëîïôûù]+(?:é|i|u))${FIN_MOT}(?=\\s*(?:[.,;:!?]|$|\\n|pour|à|au|aux|de|du|des|avec|contre|dans|en|sur|depuis|hier|aujourd'hui|ensemble|malgré|sans|chez|après|avant|ici|là|lors|quand|parce|car|mais|et|ou))`,
      "dgu",
    ),
    message: "Accord : avec un verbe pronominal dont le pronom est complément direct (se battre, se passer…), le participe passé s'accorde avec le sujet, ici au pluriel.",
    suggerer: (f, g) => (/^elles$/iu.test(g.s ?? "") ? [`${f}es`, `${f}s`] : [`${f}s`, `${f}es`]),
    confiance: "moyenne",
    exemples: {
      fautes: ["Ils se sont battu pour ce poste.", "Les vacances se sont bien passé malgré la pluie.", "Elles se sont rencontré à Paris."],
      justes: ["Ils se sont battus pour ce poste.", "Les vacances se sont bien passées.", "Ils se sont parlé hier.", "Ils se sont lavé les mains.", "Ils se sont dit des choses gentilles.", "Ils se sont succédé."],
    },
  },
  {
    id: "virgule_pronominal_corps",
    titre: "Pronominal suivi du complément : elle s'est coupé le doigt",
    fiche: "ppas-pronominal",
    famille: "conjugaison",
    // « elle s'est coupée le doigt » : le complément direct (le doigt) vient après :
    // le participe ne s'accorde pas avec le sujet.
    motif: new RegExp(
      `${DEBUT_MOT}(?:se |s'|s’|me |m'|m’|te |t'|t’|nous |vous )${ETRE} (?<f>[a-zàâçéèêëîïôûù]+(?:ée|ées|és|ue|ues|us|ie|ies|ise|ises|ite|ites)) (?=(?:le|la|les|l'|l’) (?:doigt|doigts|main|mains|bras|jambe|jambes|pied|pieds|cheville|poignet|genou|genoux|cou|tête|visage|yeux|ongles|cheveux|dents|dos|lèvre|lèvres|épaule|figure)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Accord : le complément direct (le doigt, les mains…) est placé après le participe passé ; celui-ci ne s'accorde donc pas avec le sujet.",
    suggerer: (f) => [f.replace(/ées?$|és$/u, "é").replace(/ues?$|us$/u, "u").replace(/ies?$/u, "i").replace(/ises?$/u, "is").replace(/ites?$/u, "it")],
    confiance: "haute",
    exemples: {
      fautes: ["Elle s'est coupée le doigt.", "Elles se sont lavées les mains.", "Elle s'est faite les ongles."],
      justes: ["Elle s'est coupé le doigt.", "Elle s'est coupée en cuisinant.", "Elles se sont lavées."],
    },
  },
  {
    id: "virgule_prisent",
    titre: "« prisent » pour « prises »",
    fiche: "ppas-etre",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?:[Ll]es|[Dd]es|[Cc]es|[Mm]es|[Tt]es|[Ss]es|[Nn]os|[Vv]os|[Ll]eurs) \\p{L}+s (?<f>(?:com|per|sou|re|pro|ad|é)?(?:pri|mi)sent)(?=\\s*(?:[.,;:!?]|$|hier|aujourd'hui|lors|par|en|depuis|récemment|ce matin|cette semaine|dans|pour|sont|seront|ont|étaient|avaient)${FIN_MOT})`,
      "dgu",
    ),
    message: "Confusion : ici, c'est le participe passé (des décisions prises), et non le verbe « priser » ou « miser » au présent.",
    suggerer: (f) => [f.replace(/sent$/u, "ses")],
    confiance: "moyenne",
    exemples: { fautes: ["Les décisions prisent hier.", "Les mesures misent en place."], justes: ["Les décisions prises hier.", "Les amateurs prisent ce vin."] },
  },
  {
    id: "virgule_ete_infinitif",
    titre: "Infinitif après « été » (a été envoyer)",
    fiche: "ppas-infinitif",
    famille: "conjugaison",
    // « le dossier a été envoyer » : après « été » (voix passive), un participe passé.
    // « J'ai été chercher le pain » (familier pour « je suis allé chercher ») n'est pas visé.
    motif: new RegExp(
      `${DEBUT_MOT}(?<!(?:[Cc]e qui|[Cc]ela|[Çç]a) )(?<![Çç]['’])(?:a|ont|avait|avaient|aura|auront|aurait|auraient|eût) été (?<f>(?!(?:chercher|manger|acheter|récupérer|trouver|visiter|déjeuner|dîner|nager|jouer|danser|promener|travailler|voter|marcher|skier|camper|chasser|pêcher|premier|dernier|entier|léger|cher|fier|amer|hier|régulier|singulier|particulier|familier|étranger|ouvrier|policier|banquier|boulanger|pompier|conseiller|officier|chevalier|berger|danger|boucher|super|hiver)${FIN_MOT})[a-zàâçéèêëîïôûù]+er)${FIN_MOT}`,
      "dgu",
    ),
    message: "Après « été », il faut le participe passé (en -é), pas l'infinitif (en -er) : « le dossier a été envoyé ».",
    suggerer: (f) => [f.replace(/er$/u, "é"), f.replace(/er$/u, "ée"), f.replace(/er$/u, "és")],
    confiance: "haute",
    exemples: { fautes: ["Le dossier a été envoyer au client.", "Les colis ont été livrer hier."], justes: ["Le dossier a été envoyé.", "Il a été chercher le pain.", "Il a été premier.", "Ce qui aurait été accuser les échevins."] },
  },
  {
    id: "virgule_et_moi_sommes",
    titre: "Accord avec « … et moi sommes »",
    fiche: "ppas-etre",
    famille: "conjugaison",
    motif: new RegExp(`${DEBUT_MOT}et (?:moi|nous) sommes (?:(?:bien|déjà|enfin|tous|toutes) )?(?<f>[a-zàâçéèêëîïôûù]+(?:é|i|u))${FIN_MOT}`, "dgu"),
    message: "Accord : « … et moi » forment un sujet pluriel (nous) ; avec « être », le participe passé se met au pluriel.",
    suggerer: (f) => [`${f}s`, `${f}es`],
    confiance: "haute",
    exemples: { fautes: ["Mes amis et moi sommes allé au concert.", "Toi et moi sommes parti tôt."], justes: ["Mes amis et moi sommes allés au concert.", "Toi et moi sommes amis."] },
  },
  {
    id: "virgule_toutes_feminin",
    titre: "« tout » pour « toutes » devant un adjectif féminin",
    fiche: "tout",
    famille: "grammaire",
    // « elles sont tout contentes » : devant un adjectif féminin qui commence par une
    // consonne, « tout » s'accorde (toutes contentes) ; devant une voyelle il reste « tout ».
    motif: new RegExp(
      `${DEBUT_MOT}(?:sont|étaient|seront|seraient|restent|restaient|semblent|semblaient|paraissent|deviennent|sortent|arrivent|rentrent) (?<f>tout) (?=[bcdfgjklmnpqrstvwxz][a-zàâçéèêëîïôûù]*(?:ées|ies|ues|ives|euses|ères|ennes|elles|ettes|antes|entes|andes|ondes|ites|ouces)${FIN_MOT})`,
      "dgu",
    ),
    message: "Accord : devant un adjectif féminin qui commence par une consonne, « tout » s'accorde : « elles sont toutes contentes ».",
    suggerer: () => ["toutes"],
    confiance: "haute",
    exemples: { fautes: ["Les filles sont tout contentes.", "Elles sont tout petites."], justes: ["Elles sont toutes contentes.", "Elles sont tout étonnées.", "Ils sont tout tristes.", "Ils sont tout contents."] },
  },
  {
    id: "virgule_barbarismes",
    titre: "Formes inventées (vous faisez, ils croivent…)",
    fiche: "formes-fautives",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>faisez|disez|(?<=vous )contredites|envoyer(?:ai|as|a|ons|ez|ont|ais|ait|ions|iez|aient)|renvoyer(?:ai|as|a|ons|ez|ont|ais|ait|ions|iez|aient)|résoud|absoud|dissoud|croivent|croyent|voyent|courirai|courirais|mourirai|mourirait|acquéra|acquérai|acquérait|\\p{L}+e-s['’]en|connection|connections|vigilents?|vigilentes?|appèle|appèles|appèlent|jète|jètes|jètent)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Forme fautive : ce verbe ou ce mot ne s'écrit pas ainsi.",
    suggerer: (f) => {
      const m = f.toLowerCase();
      const table: Record<string, string> = {
        faisez: "faites",
        disez: "dites",
        contredites: "contredisez",
        résoud: "résout",
        absoud: "absout",
        dissoud: "dissout",
        croivent: "croient",
        croyent: "croient",
        voyent: "voient",
        courirai: "courrai",
        courirais: "courrais",
        mourirai: "mourrai",
        mourirait: "mourrait",
        acquéra: "acquerra",
        acquérai: "acquerrai",
        acquérait: "acquerrait",
        connection: "connexion",
        connections: "connexions",
        vigilent: "vigilant",
        appèle: "appelle",
        appèles: "appelles",
        appèlent: "appellent",
        jète: "jette",
        jètes: "jettes",
        jètent: "jettent",
        vigilents: "vigilants",
        vigilente: "vigilante",
        vigilentes: "vigilantes",
      };
      let r = table[m];
      if (!r && /^(re)?envoyer/u.test(m)) r = m.replace(/envoyer/u, "enverr");
      if (!r && /e-s['’]en$/u.test(m)) r = m.replace(/e-s['’]en$/u, "es-en");
      return r ? [memeCasse(f, r)] : [];
    },
    confiance: "haute",
    exemples: {
      fautes: ["Vous faisez trop de bruit.", "Nous envoyerons le colis.", "Il résoud le problème.", "Mange-s'en un peu.", "La connection est lente."],
      justes: ["Vous faites trop de bruit.", "Nous enverrons le colis.", "Il résout le problème.", "Manges-en un peu.", "Je vais envoyer le colis."],
    },
  },
  {
    id: "virgule_plus_tot",
    titre: "« plutôt » pour « plus tôt »",
    fiche: "plutot",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>plutôt) que (?=(?:prévu|d'habitude|d’habitude|d'ordinaire|d’ordinaire|d'habitude|la dernière fois|l'an dernier|l’an dernier|l'année dernière|la veille)${FIN_MOT})`, "dgiu"),
    message: "Confusion : « plus tôt » (contraire de « plus tard ») s'écrit en deux mots. « Plutôt » marque une préférence (plutôt du thé que du café).",
    suggerer: (f) => [memeCasse(f, "plus tôt")],
    confiance: "moyenne",
    exemples: {
      fautes: ["Nous sommes partis plutôt que prévu.", "Il est arrivé plutôt que d'habitude."],
      justes: ["Nous sommes partis plus tôt que prévu.", "Je prendrai plutôt du thé.", "Plutôt que de partir, il est resté.", "Rome plutôt que vous."],
    },
  },
  {
    id: "virgule_voix",
    titre: "« voie » pour « voix »",
    fiche: "voie-voix",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?:(?:perdu|perd|perdre|baissé|baisse|baisser|élevé|élève|élever|haussé|hausse|hausser|éclairci|éclaircir|mué) (?:sa|la|ma|ta|leur|votre|notre) (?<f>voie)|à (?<f2>voie) (?:basse|haute|grave)|(?<f3>voie) off)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Confusion : la « voix » est le son qu'on émet ; la « voie » est une route, un chemin.",
    suggerer: (f) => [memeCasse(f, "voix")],
    confiance: "haute",
    exemples: {
      fautes: ["Il a perdu sa voie après le concert.", "Parle à voie basse.", "Le commentaire en voie off."],
      justes: ["Il a perdu sa voix.", "Ils ont pris la voie rapide.", "Il a retrouvé la voie du succès."],
    },
  },
  {
    id: "virgule_voie",
    titre: "« voix » pour « voie »",
    fiche: "voie-voix",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>voix) (?=(?:d['’]accès|de sortie|de garage|ferrée|ferrées|navigable|sans issue|lactée|publique|cyclable|de circulation|d['’]eau)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : la « voie » est une route, un chemin ; la « voix » est le son qu'on émet.",
    suggerer: (f) => [memeCasse(f, "voie")],
    confiance: "haute",
    exemples: {
      fautes: ["C'est la seule voix d'accès au refuge.", "La voix ferrée longe la rivière."],
      justes: ["C'est la seule voie d'accès.", "Sa voix rapide trahissait son stress."],
    },
  },
  {
    id: "virgule_quen_a",
    titre: "« qu'en à » pour « quant à »",
    fiche: "quand-quant",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?<f>qu['’]en) (?=à ${L})`, "dgiu"),
    message: "Confusion : « quant à » (en ce qui concerne) s'écrit avec un t.",
    suggerer: (f) => [memeCasse(f, "quant")],
    confiance: "haute",
    exemples: {
      fautes: ["Qu'en à nos prévisions, elles restent prudentes.", "Et qu'en à toi, tu restes ici."],
      justes: ["Quant à nos prévisions, elles restent prudentes.", "Qu'en penses-tu ?", "Qu'en a-t-il dit ?"],
    },
  },
  {
    id: "virgule_combien_ppas",
    titre: "Accord après « combien de » (as-tu lues)",
    fiche: "ppas-avoir",
    famille: "grammaire",
    motif: new RegExp(
      `(?<![àÀ] |[Pp]our |[Aa]vec |[Cc]hez |[Dd]e |[Ss]ur )${DEBUT_MOT}combien (?:de |d['’])(?!(?:fois|temps|heures|minutes|secondes|jours|ans|années|mois|semaines|euros|kilos|degrés)${FIN_MOT})\\p{L}+s (?:as-tu|a-t-il|a-t-elle|a-t-on|avez-vous|avons-nous|ont-ils|ont-elles) (?<f>(?!(?:dormi|couru|marché|vécu|pesé|coûté|valu|duré|nagé|roulé|attendu|voyagé)${FIN_MOT})[a-zàâçéèêëîïôûù]+(?:é|i|u|t))${FIN_MOT}(?!\\s+(?!hier${FIN_MOT})\\p{L}+(?:er|ir|re)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Accord : avec « combien de » placé avant le verbe avoir, le participe passé s'accorde avec ce nom (combien de pages as-tu lues).",
    suggerer: (f) => [f + "s", f + "es"],
    confiance: "moyenne",
    exemples: {
      fautes: ["Combien de pages as-tu lu hier ?", "Combien de livres avez-vous acheté ?"],
      justes: ["Combien de pages as-tu lues ?", "Combien de fois as-tu vu ce film ?", "Combien d'heures as-tu dormi ?", "Combien de gâteaux as-tu fait cuire ?", "À combien de femmes as-tu parlé ?"],
    },
  },
  {
    id: "virgule_concordance",
    titre: "Concordance des temps (s'il viendra → viendrait)",
    fiche: "concordance",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?:(?:[mtl]['’]|lui |leur |nous |vous ))?(?:pensais|pensait|pensions|pensiez|pensaient|croyais|croyait|croyions|croyiez|croyaient|espérais|espérait|espérions|espériez|espéraient|imaginais|imaginait|supposais|supposait|demandais|demandait|demandions|demandiez|demandaient|(?:avais|avait|avions|aviez|avaient) (?:dit|promis|assuré|annoncé|affirmé|expliqué|écrit|juré|certifié|garanti|confirmé|répété|indiqué|signalé|prévenu|laissé entendre)|s['’]est demandé|se sont demandé)(?: \\p{L}+ment)? (?:que |qu['’]|si |s['’])(?:je |j['’]|tu |il |ils |elle |elles |on |nous |vous |(?:le|la|les|ce|cet|cette|ces|mon|ma|mes|son|sa|ses|leur|leurs) \\p{L}+ |l['’]\\p{L}+ )(?:(?<f>\\p{L}{2,}(?:rai|ras|ra|rons|rez|ront))|(?<f2>ai|as|a|avons|avez|ont)(?= (?:déjà |bien |vraiment |tout )?\\p{L}+(?:é|i|u|is|it|ert|int)${FIN_MOT}))${FIN_MOT}`,
      "dgiu",
    ),
    message: "Concordance des temps : après un verbe au passé, le futur devient conditionnel (il viendrait) et le passé composé devient plus-que-parfait (tu avais compris).",
    suggerer: (f) => {
      const aux: Record<string, string> = { ai: "avais", as: "avais", a: "avait", avons: "avions", avez: "aviez", ont: "avaient" };
      if (aux[f.toLowerCase()]) return [aux[f.toLowerCase()]];
      return [f.replace(/rai$/u, "rais").replace(/ras$/u, "rais").replace(/ra$/u, "rait").replace(/rons$/u, "rions").replace(/rez$/u, "riez").replace(/ront$/u, "raient")];
    },
    confiance: "moyenne",
    exemples: {
      fautes: ["Nous nous demandions s'il viendra.", "Je pensais que tu as compris.", "Tu m'avais dit que tu as déjà réglé la facture.", "Nous espérions qu'ils réussiront.", "Il s'est demandé si le train partira."],
      justes: ["Nous nous demandions s'il viendrait.", "Je pensais que tu avais compris.", "Je pense qu'il viendra.", "Il a dit qu'il viendra demain.", "Je pensais que tu étais là."],
    },
  },
  {
    id: "virgule_ne_oublie",
    titre: "« ne » oublié dans la négation",
    fiche: "negation",
    famille: "grammaire",
    motif: new RegExp(
      `(?:(?<=(?:^|[.!?…]\\s+|\\n))(?<g>[Yy] a)(?= pas (?:de|d['’]|un|une|le|la|les|que)${FIN_MOT})|${DEBUT_MOT}(?<h>(?:(?:je|tu|il|elle|on|ils|elles|nous|vous) |j['’])(?:(?:peux|peut|pouvons|pouvez|peuvent|veux|veut|voulons|voulez|veulent|dois|doit|devons|devez|doivent)(?= plus (?!(?:cher|fier|léger|amer|entier|familier|régulier|particulier|singulier|grossier|étranger|noir)${FIN_MOT})(?:\\p{L}+(?:er|ir|oir)|faire|dire|prendre|attendre|vivre|croire|boire|mettre|lire|écrire|comprendre|rendre|entendre|suivre|être|perdre|vendre|répondre)${FIN_MOT}(?![^.!?\\n]*${DEBUT_MOT}(?:que|qu['’])))|(?:sais|sait|savons|savez|savent|comprends|comprend|comprenons|comprennent|vois|voit)(?= plus (?:quoi|où|comment|pourquoi|qui|quand|combien|rien)${FIN_MOT})|(?!plus${FIN_MOT})\\p{L}*(?:e|es|s|t|d|x|ons|ez|a|ai)(?= plus (?:rien|jamais|personne|aucun|aucune|du tout)${FIN_MOT}(?![^.!?\\n]*${DEBUT_MOT}(?:que|qu['’])))))|${DEBUT_MOT}(?<f>on (?:a|avait|aura)(?= plus (?:le temps|envie|besoin|le droit|le choix|rien|personne|jamais|aucun|aucune)${FIN_MOT}(?![^.!?\\n]*${DEBUT_MOT}que${FIN_MOT}))|on \\p{L}+(?:e|t)(?= plus (?:ce|cet|cette|ces|rien|personne|jamais|aucun|aucune|du tout)${FIN_MOT}(?![^.!?\\n]*${DEBUT_MOT}que${FIN_MOT}))))`,
      "dgiu",
    ),
    message: "Négation : à l'écrit, « ne » est obligatoire avec « plus », « rien », « jamais » (on n'a plus le temps).",
    suggerer: (f) => {
      if (/^y a$/iu.test(f)) return [memeCasse(f, "il n'y a")];
      const [on, verbe] = f.trim().replace(/^([jJ])['’]/u, "$1e ").split(" ");
      return [`${on} ${/^[aeiouyéèêh]/iu.test(verbe) ? "n'" : "ne "}${verbe}`];
    },
    confiance: "moyenne",
    exemples: {
      fautes: ["Y a pas de lait.", "Je peux plus avancer.", "J'ai plus rien à dire.", "On sait plus quoi faire.", "Depuis, on a plus le temps de déjeuner.", "À la longue, on supporte plus ce bruit."],
      justes: ["Il veut plus cher.", "Tu en sais plus que moi.", "Il parle plus que jamais.", "On n'a plus le temps.", "On a plus de temps qu'avant.", "On voit plus clair.", "On a plus envie de jouer que de dormir.", "On mange plus le soir."],
    },
  },
  {
    id: "virgule_du_par",
    titre: "« du par » pour « dû par »",
    fiche: "formes-fautives",
    famille: "orthographe",
    motif: new RegExp(`(?<=\\p{L} )(?<f>du)(?= (?:par (?:le|la|les|l['’]|un|une|mon|ton|son|notre|votre|leur|ce|cet|cette)|à (?:un|une|des))${FIN_MOT.replace("'’", "")})`, "dgu"),
    message: "« dû », participe de « devoir », prend un accent circonflexe au masculin singulier (le montant dû par le client).",
    suggerer: () => ["dû"],
    confiance: "haute",
    exemples: { fautes: ["Le montant du par le client est élevé.", "Un retard du à une panne."], justes: ["Le montant dû par le client.", "La clé du parking.", "Il revient du parc."] },
  },
  {
    id: "virgule_pieds_nus",
    titre: "« pied nu » pour « pieds nus »",
    fiche: "formes-fautives",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?:marche|marcher|marchait|marchaient|marchent|marchant|court|courir|courait|couraient|courent|courant|joue|jouer|jouait|jouaient|jouent|danse|danser|dansait|dansaient|dansent|sort|sortir|sortait|vit|vivait|vivent|va|vais|vont|allait|allaient|est|était|sont|étaient|suis|reste|restait|resté|restée) (?<f>pied nu)${FIN_MOT}`, "dgiu"),
    message: "On marche « pieds nus » (au pluriel, avec accord) ou « nu-pieds » (invariable).",
    suggerer: () => ["pieds nus", "nu-pieds"],
    confiance: "haute",
    exemples: { fautes: ["Les gamins jouent pied nu dans la cour."], justes: ["Ils jouent pieds nus.", "Il montre un pied nu.", "Il marche nu-pieds."] },
  },
  {
    id: "virgule_de_ma_part",
    titre: "« de votre par » pour « de votre part »",
    fiche: "formes-fautives",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?:de (?:ma|ta|sa|notre|votre|leur|quelle)|nulle|quelque|autre) (?<f>par)(?=\\s*(?:[.,;:!?)]|$))`, "dgiu"),
    message: "Confusion : « de votre part », « nulle part », « quelque part » s'écrivent avec un t.",
    suggerer: () => ["part"],
    confiance: "haute",
    exemples: { fautes: ["Une réponse favorable de votre par.", "Je ne vais nulle par."], justes: ["Une réponse de votre part.", "Il est passé par là."] },
  },
  {
    id: "virgule_demain_futur",
    titre: "« demain, je serais » pour « je serai »",
    fiche: "conditionnel-politesse",
    famille: "conjugaison",
    // Un fait prévu, à la 1re personne : le futur. On se tait dès qu'une condition, un souhait
    // ou un discours rapporté peut justifier le conditionnel.
    motif: new RegExp(
      `(?<![^.!?\\n]*${DEBUT_MOT}(?:[Ss]i|[Ss]['’]ils?|[Ss]inon|[Ss]ans|[Aa]vec|que|qu['’](?:il|elle|on)|place|cas|sans quoi|autrement|à condition)${FIN_MOT.replace("'’", "")}[^.!?\\n]*)(?:(?:^|(?<=[.!?…]\\s+|\\n))(?:[Dd]emain|[Aa]près-demain|[Ll]a semaine prochaine|[Ll]e mois prochain|[Ll]['’]année prochaine|[Ll]['’]an prochain)(?: matin| soir| midi)?,? je (?:[mt]['’]|(?:ne|me|te|le|la|les|vous|lui|leur) ){0,2}(?<f>${NON_FUTUR}\\p{L}+rais)(?! (?:ravie?|heureux|heureuse|contente?|curieux|curieuse|d['’]accord|partante?|disposée?|tentée?|bien|mieux|plutôt|volontiers|peut-être)${FIN_MOT})|${DEBUT_MOT}[Jj]e (?:[mt]['’]|(?:ne|me|te|le|la|les|vous|lui|leur) ){1,2}(?<f2>${NON_FUTUR}\\p{L}+rais) (?=(?:demain|après-demain|la semaine prochaine|le mois prochain)(?: matin| soir| midi)?(?:,? (?:sans faute|promis|c['’]est promis))?\\s*(?:[.!]|$)))(?![^.!?\\n]*${DEBUT_MOT}(?:si|s['’]il|mais)${FIN_MOT})`,
      "dgu",
    ),
    message: "Futur ou conditionnel ? Un fait prévu se met au futur : « je serai » (sans s). « Je serais » exprime une condition ou un souhait.",
    suggerer: (f) => [f.slice(0, -1)],
    confiance: "moyenne",
    exemples: {
      fautes: ["Demain, je serais absent toute la journée.", "Je vous rappellerais demain matin.", "Je n'ai pas eu le temps, mais je le ferais demain."],
      justes: ["Demain, je serai absent.", "Demain, je serais ravi de vous voir.", "Demain, je voudrais dormir.", "Si je pouvais, je le ferais demain.", "À ta place, je le ferais demain."],
    },
  },
  {
    id: "virgule_futur_promis",
    titre: "« je confirme que je serais » pour « je serai »",
    fiche: "conditionnel-politesse",
    famille: "conjugaison",
    // Une annonce (« je vous confirme que… ») ou un « quand » qui suit un présent : le futur.
    // Avec « si » dans la phrase, le conditionnel peut être juste : on se tait.
    motif: new RegExp(
      `(?<![^.!?\\n]*${DEBUT_MOT}(?:[Ss]i|[Ss]['’]ils?)(?![\\p{L}])[^.!?\\n]*)(?:${DEBUT_MOT}[Jj]e (?:(?:te|vous|lui|leur) )?(?:confirme|promets|garantis|assure|préviens|jure) que |(?<!\\p{L})(?:tiens|tiendrai|préviens|préviendrai|appelle|appellerai|rappelle|rappellerai|dis|dirai|écris|écrirai|envoie|enverrai|viens|viendrai)${FIN_MOT}[^.!?,;\\n]{0,30}(?<! que) (?:quand|dès que|lorsque|aussitôt que) )(?:je |j['’])(?:(?:ne|me|te|le|la|les|vous|lui|leur|en|y) |[ml]['’]){0,2}(?<f>${NON_FUTUR}\\p{L}+rais)${FIN_MOT}(?![^.!?\\n]*${DEBUT_MOT}(?:si|s['’]il)${FIN_MOT})`,
      "dgu",
    ),
    message: "Futur ou conditionnel ? Un fait annoncé se met au futur : « je serai » (sans s). « Je serais » exprime une condition ou un souhait.",
    suggerer: (f) => [f.slice(0, -1)],
    confiance: "moyenne",
    exemples: {
      fautes: ["Je vous confirme que je serais présent à la réunion.", "Je te tiens au courant quand j'aurais plus d'informations.", "Je t'appelle dès que je serais arrivé."],
      justes: ["Je vous confirme que je serai présent.", "Je te promets que je viendrais si je pouvais.", "Je t'assure que j'aimerais venir.", "Je pensais que je serais présent.", "Il disait qu'il appellerait quand il aurait fini."],
    },
  },
  {
    id: "virgule_je_serais_date",
    titre: "« je serais disponible mardi » pour « je serai »",
    fiche: "conditionnel-politesse",
    famille: "conjugaison",
    motif: new RegExp(
      `(?<![^.!?\\n]*${DEBUT_MOT}(?:[Ss]i|[Ss]['’]ils?|[Ss]inon|[Ss]ans|[Aa]vec|que|qu['’](?:il|elle|on)|place|cas|autrement)(?![\\p{L}])[^.!?\\n]*)${DEBUT_MOT}[Jj]e (?<f>serais) (?:disponible|dispo|absente?|présente?|joignable|de retour|en congés?|en vacances|en déplacement|en réunion|là|chez moi)(?: pour vous)? (?:demain|après-demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|ce soir|cet après-midi|ce midi|à partir|dès|du \\d|le \\d|jusqu['’]|la semaine prochaine|toute la|à la réunion)(?![\\p{L}])(?![^.!?\\n]*${DEBUT_MOT}(?:si (?!(?:cela|ça) |besoin|(?:tu veux|vous voulez|tu préfères|vous préférez|tu peux|vous pouvez)(?![\\p{L}]))|s['’]il (?!te|vous)|mais))`,
      "dgu",
    ),
    message: "Futur ou conditionnel ? Un fait prévu se met au futur : « je serai » (sans s). « Je serais » exprime une condition ou un souhait.",
    suggerer: () => ["serai"],
    confiance: "moyenne",
    exemples: {
      fautes: ["Je serais disponible mardi après-midi si cela vous convient.", "Je serais absent du 3 au 7 mars."],
      justes: ["Je serai disponible mardi.", "Sans ce rendez-vous, je serais disponible mardi.", "Je serais là demain si tu m'aidais.", "Je serais disponible mardi, mais je travaille.", "Je serais ravi de venir mardi."],
    },
  },
  {
    id: "virgule_est_ce_que",
    titre: "« es ce que » pour « est-ce que »",
    fiche: "et-est",
    famille: "orthographe",
    motif: new RegExp(`(?:${DEBUT_MOT}(?<f>[Ee]s[ -]ce)(?= qu(?:e |['’]))|${DEBUT_MOT}(?<g>[Oo][uù] (?:est|es) ce)(?= qu(?:e |['’])))`, "dgu"),
    message: "La question se construit avec « est-ce que » (verbe être et trait d'union).",
    suggerer: (f) => [/^o/iu.test(f) ? `${memeCasse(f, "où")} est-ce` : memeCasse(f, "est-ce")],
    confiance: "haute",
    exemples: {
      fautes: ["Bonjour, es ce que cette carte marche ?", "Tu peux me dire ou est ce que se trouve le bouton ?", "Es ce que tu viens ?"],
      justes: ["Est-ce que tu viens ?", "C'est ce que je veux.", "Le résultat est ce que j'attendais.", "La guerre et ce qu'il en reste.", "Où est-ce que tu vas ?"],
    },
  },
  {
    id: "virgule_sest_passe",
    titre: "« la réunion c'est bien passé » pour « s'est »",
    fiche: "ces-ses-cest",
    famille: "grammaire",
    // Un sujet déjà exprimé, sans autre proposition entre lui et le verbe.
    motif: new RegExp(
      `(?:^|(?<=[.!?…]\\s+|\\n|, ))(?:[Ll]es?|[Ll]a|[Ll]['’]|[Mm]on|[Mm]a|[Mm]es|[Tt]on|[Tt]a|[Tt]es|[Ss]on|[Ss]a|[Ss]es|[Nn]otre|[Vv]otre|[Cc]ette|[Cc]et|[Tt]out|[Çç]a)(?:(?!${DEBUT_MOT}(?:que|qui|car|mais|et|donc|parce|si|quand|comme|dont|où)${FIN_MOT})[\\p{L}\\p{N} '’-])*? ?(?<f>[cC]['’]) ?(?:est|était) (?:très |super |plutôt |assez |vraiment |hyper |pas |trop )?(?:(?:bien|mal) )?(?:passée?s?|déroulée?s?|améliorée?s?|dégradée?s?|aggravée?s?|blessée?s?|trompée?s?|endormie?s?|réveillée?s?|disputée?s?|inscrite?s?|excusée?s?|énervée?s?|retrouvée?s?|déchirée?s?|effondrée?s?|cassé (?:la|le|un|une)|arrêtée?s? (?:de|net|à|en)|mise?s? (?:à|en|au)|fait (?:mal|avoir|voler|arnaquer|opérer|gronder|renverser|un|une)|rendue?s? compte|aperçue?s?)${FIN_MOT}`,
      "dgu",
    ),
    message: "Confusion : avec un verbe comme « se passer », « se tromper », « se faire mal », on écrit « s'est » (la réunion s'est bien passée).",
    suggerer: () => ["s'"],
    confiance: "haute",
    exemples: {
      fautes: ["Le point de ce matin c'est bien passé.", "Tout c'est bien passé.", "La réunion c'est très mal déroulée.", "La situation c'est améliorée.", "Mon fils c'est fait mal en récréation."],
      justes: ["Tout s'est bien passé.", "C'est bien passé ?", "C'est du passé.", "Le mieux, c'est fait maison.", "Le magasin c'est fermé le lundi.", "Je crois que c'est bien passé."],
    },
  },
  {
    id: "virgule_faut_subjonctif",
    titre: "« il faut qu'on se voit » pour « voie »",
    fiche: "subjonctif",
    famille: "conjugaison",
    // Les formes du subjonctif qui se prononcent comme l'indicatif : le moteur ne les distingue pas.
    motif: new RegExp(`${DEBUT_MOT}(?:faut|faudrait|faudra|fallait|aimerais|aimerait|voudrais|voudrait|veux|veut|préfère|avant|pour|afin|bien) qu(?:e |['’])(?:il|elle|on|je|tu|[jJ]['’])? ?(?:(?:ne|me|te|se|le|la|les|lui|y|en|nous|vous|leur) |[mtsl]['’]){0,2}(?<f>voit|vois|croit|crois)${FIN_MOT}`, "dgu"),
    message: "Mode : « il faut que » demande le subjonctif (qu'on se voie, comme « qu'on le fasse »).",
    suggerer: (f) => [f.replace(/t$/, "e").replace(/s$/, "es")],
    confiance: "haute",
    exemples: { fautes: ["Il faut qu'on se voit cette semaine.", "Je voudrais qu'il voit ce film."], justes: ["Il faut qu'on se voie.", "Je veux qu'il croie en lui.", "Il faut dire qu'il voit mal."] },
  },
  {
    id: "virgule_fin_du_mois",
    titre: "« la fin du moi » pour « la fin du mois »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(`(?:${DEBUT_MOT}(?:[Ff]in|[Dd]ébut|[Mm]ilieu) (?:du|de ce) |${DEBUT_MOT}(?:[Aa]u|[Cc]e|[Dd]u) (?=moi (?:de|d['’]) ?(?:janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre|dernier|prochain)))(?<f>moi)${FIN_MOT}`, "dgu"),
    message: "Homophones : la période de trente jours s'écrit « mois », avec un s.",
    suggerer: () => ["mois"],
    confiance: "haute",
    exemples: { fautes: ["Je dois rendre ma lettre avant la fin du moi.", "Il arrive au moi de juin."], justes: ["La fin du mois approche.", "Il pense à moi.", "Le culte du moi."] },
  },
  {
    id: "virgule_nous_somme",
    titre: "« nous somme » pour « nous sommes »",
    fiche: "conj-sujet",
    famille: "conjugaison",
    motif: new RegExp(`(?<!${DEBUT_MOT}(?:il|elle|on|qui|ne|en) )${DEBUT_MOT}[Nn]ous (?:ne |n['’]y |en |y )?(?<f>somme)(?! (?:de|d['’]))${FIN_MOT}`, "dgu"),
    message: "Conjugaison : avec « nous », le verbe être s'écrit « sommes ».",
    suggerer: () => ["sommes"],
    confiance: "haute",
    exemples: { fautes: ["Nous somme arrivés hier.", "Demain, nous somme en vacances."], justes: ["Nous sommes arrivés.", "Il nous somme de partir.", "La loi nous somme d'agir."] },
  },
  {
    id: "virgule_pres_accent",
    titre: "« prés du » pour « près du »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `(?<!${DEBUT_MOT}(?:les|des|ces|mes|tes|ses|nos|vos|leurs|aux|quelques|plusieurs|certains|deux|trois|quatre|verts|grands|petits|beaux|vastes|anciens|premiers|derniers|autres|et|de|en) )(?<=\\p{L} )(?<f>prés)(?= (?:du|de|des|d['’]))`,
      "dgiu",
    ),
    message: "Accent : « près de » (proche de) prend un accent grave. Les « prés » sont des prairies.",
    suggerer: (f) => [memeCasse(f, "près")],
    confiance: "haute",
    exemples: { fautes: ["Les résultats sont affichés prés du bureau.", "J'habite tout prés de la gare."], justes: ["J'habite près de la gare.", "Les prés du village sont verts.", "Entre bois et prés de montagne."] },
  },
  {
    id: "virgule_a_adverbe_participe",
    titre: "« à bien été » pour « a bien été »",
    fiche: "a-a",
    famille: "grammaire",
    motif: new RegExp(`(?<=\\p{L} )(?<f>à)(?= (?:bien|déjà|toujours|vraiment|enfin|aussi|également|encore|pas|mal) (?:été|eu|fait|reçu|pris|mis|\\p{L}{2,}é)${FIN_MOT})`, "dgu"),
    message: "Confusion : devant un participe passé, c'est le verbe avoir, « a » sans accent (il a bien été reçu).",
    suggerer: () => ["a"],
    confiance: "haute",
    exemples: { fautes: ["Le matériel à bien été réceptionné.", "Le client à déjà payé."], justes: ["Le matériel a bien été réceptionné.", "Il tient à bien faire.", "Un plat à moitié mangé.", "Un monde à jamais changé."] },
  },
  {
    id: "virgule_concordance_quand",
    titre: "Concordance des temps (il viendrait quand il aura → aurait)",
    fiche: "concordance",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?:qu['’](?:il|elle|on|ils|elles)|que (?:je|tu|nous|vous)) (?:[mtls]['’]|(?:me|te|se|le|la|les|lui|leur|nous|vous) )?\\p{L}{2,}r(?:ais|ait|ions|iez|aient) (?:[^\\s,.;:!?]+ ){0,3}?(?:quand |lorsque |lorsqu['’]|dès que |dès qu['’]|aussitôt que |aussitôt qu['’]|une fois que |une fois qu['’])(?:je |j['’]|tu |il |elle |on |nous |vous |ils |elles |(?:le|la|les|ce|cet|cette|ces|mon|ma|mes|son|sa|ses|leur|leurs) \\p{L}+ |l['’]\\p{L}+ )(?<f>(?!(?:\\p{L}*(?:entr|montr|contr|marr|clar|ssur|spir|dmir|mpar|épar|istr|ustr|éra?)|tir|retir|attir|étir|jur|dur|livr|pleur|demeur|mesur|gar|ador|vir|figur|procur)a${FIN_MOT})\\p{L}+(?:ras|ra|rons|rez|ront))${FIN_MOT}`,
      "dgu",
    ),
    message: "Concordance des temps : dans un récit au passé, le futur devient conditionnel des deux côtés (il viendrait dès qu'il aurait fini).",
    suggerer: (f) => [f.replace(/ras$/u, "rais").replace(/ra$/u, "rait").replace(/rons$/u, "rions").replace(/rez$/u, "riez").replace(/ront$/u, "raient")],
    confiance: "moyenne",
    exemples: {
      fautes: ["Il a promis qu'il appellerait quand il arrivera."],
      justes: ["Il a promis qu'il appellerait quand il arriverait.", "Il dit qu'il appellera quand il arrivera."],
    },
  },
  {
    id: "virgule_foule",
    titre: "Accord avec « la foule des… » (s'avançait)",
    fiche: "conj-sujet",
    famille: "conjugaison",
    motif: new RegExp(`${DEBUT_MOT}[Ll]a foule (?:des |de |d['’])\\p{L}+s (?:s['’]|se )?(?<f>\\p{L}+aient)${FIN_MOT}`, "dgu"),
    message: "Accord : après « la foule des… », le verbe s'accorde avec « la foule », au singulier.",
    suggerer: (f) => [f.replace(/aient$/u, "ait")],
    confiance: "moyenne",
    exemples: { fautes: ["La foule des badauds s'avançaient lentement."], justes: ["La foule des badauds s'avançait.", "Une foule de badauds s'avançaient."] },
  },
  {
    id: "virgule_vingt_mille",
    titre: "« vingts mille » pour « vingt mille »",
    fiche: "nombres",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>(?:\\p{L}+-)*(?:vingts|cents)) (?=mille${FIN_MOT})`, "dgiu"),
    message: "Nombres : « vingt » et « cent » ne prennent pas de s devant « mille » (quatre-vingt mille).",
    suggerer: (f) => [f.slice(0, -1)],
    confiance: "haute",
    exemples: {
      fautes: ["Plus de quatre-vingts mille ouvrages.", "Deux cents mille euros."],
      justes: ["Quatre-vingt mille ouvrages.", "Quatre-vingts livres.", "Deux cents millions d'euros."],
    },
  },
  {
    id: "virgule_ministere",
    titre: "Majuscule de « ministère »",
    fiche: "majuscules",
    famille: "typographie",
    motif: new RegExp(`(?<=(?:^|[\\s(])(?:[Ll]e|du|au|[Uu]n|ce) )(?<f>Ministère)(?= (?:de|des|du)${FIN_MOT})`, "dgu"),
    message: "Majuscules : « ministère » prend une minuscule ; c'est le domaine qui prend la majuscule (le ministère de la Justice).",
    suggerer: () => ["ministère"],
    confiance: "haute",
    exemples: {
      fautes: ["Le Ministère de la Justice a publié un texte.", "Il travaille au Ministère des Armées."],
      justes: ["Le ministère de la Justice a publié un texte.", "Ministère de la Culture (titre)"],
    },
  },
  {
    id: "virgule_couleur_trait",
    titre: "Couleur composée sans trait d'union (bleu marine)",
    fiche: "mots-invariables",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>(?:bleu|vert|rouge|jaune|gris|marron|rose|orange|violet|noir|blanc)-(?:marine|ciel|pomme|foncé|clair|pâle|bouteille|olive|vif|nuit|turquoise|émeraude|canard|anis|amande|saumon|glacé|roi|électrique|pastel|sapin|perle|anthracite|acier|tendre|fluo))${FIN_MOT}`,
      "dgiu",
    ),
    message: "Couleur composée de deux mots : pas de trait d'union (bleu marine, vert pomme), et elle reste invariable.",
    suggerer: (f) => [f.replace("-", " ")],
    confiance: "haute",
    exemples: { fautes: ["Une veste bleu-marine.", "Des gants vert-pomme."], justes: ["Une veste bleu marine.", "Un tableau bleu-vert.", "Des yeux bleu-gris."] },
  },
  {
    id: "virgule_nu",
    titre: "« pieds-nus » pour « pieds nus »",
    fiche: "mots-invariables",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?<f>pieds?-nus?|tête-nue|bras-nus|jambes-nues)${FIN_MOT}`, "dgiu"),
    message: "« nu » placé après le nom s'en sépare sans trait d'union et s'accorde : pieds nus, tête nue (mais nu-pieds, nu-tête).",
    suggerer: (f) => {
      const m = f.toLowerCase();
      if (m.startsWith("pied")) return [memeCasse(f, "pieds nus")];
      return [f.replace("-", " ")];
    },
    confiance: "haute",
    exemples: { fautes: ["Il marchait pieds-nus.", "Elle est sortie tête-nue."], justes: ["Il marchait pieds nus.", "Il marchait nu-pieds.", "Elle est sortie nu-tête."] },
  },
  {
    id: "virgule_possible",
    titre: "« possible » invariable après « le plus de »",
    fiche: "mots-invariables",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?:le plus|le moins|le mieux|autant) (?:de |d['’])\\p{L}+ (?<f>possibles)${FIN_MOT}`, "dgiu"),
    message: "Après « le plus de… », « possible » reste invariable : il se rapporte au sous-entendu « qu'il est possible ».",
    suggerer: () => ["possible"],
    confiance: "haute",
    exemples: { fautes: ["Il a rassemblé le plus d'informations possibles."], justes: ["Il a rassemblé le plus d'informations possible.", "Tous les cas possibles."] },
  },
  {
    id: "virgule_ci_joint",
    titre: "« ci-joint » invariable en tête de phrase",
    fiche: "mots-invariables",
    famille: "grammaire",
    motif: new RegExp(
      `(?<=(?:^|[.!?\\n])\\s*)(?<f>Ci-(?:joint|inclus)(?:e|s|es))(?= (?:les|la|le|l['’]|des|une|un|mes|nos|vos|ma|mon|votre|notre|copie|deux|trois)${FIN_MOT})`,
      "dgu",
    ),
    message: "En tête de phrase, devant le nom, « ci-joint » et « ci-inclus » restent invariables.",
    suggerer: (f) => [f.replace(/(?:e|s|es)$/u, "")],
    confiance: "haute",
    exemples: { fautes: ["Ci-joints les pièces demandées.", "Ci-jointe la copie du contrat."], justes: ["Ci-joint les pièces demandées.", "Vous trouverez ci-jointes les pièces.", "Les pièces ci-jointes."] },
  },
  {
    id: "virgule_invariables_avoir",
    titre: "Participe invariable sans complément direct (les heures dormi)",
    fiche: "ppas-avoir",
    famille: "grammaire",
    motif: new RegExp(
      `(?<![\\p{L}\\p{N}-])(?:a|ai|as|avons|avez|ont|avait|avaient|avais|aura|auront) (?<f>(?:duré|dormi|régné|existé|souri|nui|menti|suffi|toussé|éternué|ri)(?:e|s|es)|plu(?:e|es))${FIN_MOT}|(?<=${DEBUT_MOT}(?:euros|francs|dollars|centimes|kilos|kilogrammes|grammes|tonnes) (?:que |qu['’])(?:[^\\s,.;:!?]+ ){1,6}(?:a|ai|as|avons|avez|ont|avait|avaient|aura|auront) )(?<f2>(?:coûté|pesé|valu)(?:e|s|es))${FIN_MOT}`,
      "dgiu",
    ),
    message: "Une durée, un prix ou un poids n'est pas un complément direct : le participe passé ne s'accorde pas (les heures qu'il a dormi, les cent euros que cela a coûté).",
    suggerer: (f) => [f.replace(/(?:e|s|es)$/u, "")],
    confiance: "haute",
    exemples: { fautes: ["Les cent euros que ce manteau a coûtés.", "Les trois heures qu'il a dormies.", "Les vingt minutes qu'a durées la réunion."], justes: ["Les efforts que ce travail m'a coûtés.", "Les valises qu'il a pesées.", "Les trois heures qu'il a dormi.", "Il a plus de temps.", "Il a souri."] },
  },
  {
    id: "virgule_en_ppas",
    titre: "Participe invariable après « en »",
    fiche: "ppas-avoir",
    famille: "grammaire",
    motif: new RegExp(
      `${DEBUT_MOT}en (?:a|ai|as|avons|avez|ont|avait|avaient|avais|aura|auront) (?<f>(?!(?:envies?|vies?|amies?|parties?|sorties?|copies?|séries?|idées?|années?|journées?|entrées?|arrivées?|soirées?|armées?|rues?|tenues?|venues?|revues?|vues?|issues?|statues?|pluies?|suites?|fuites?|visites?|limites?|dites|faites|tous|toutes|chaque|quelque|quelques|plusieurs|aucune|chacune|une|presque|même|mêmes|jamais|assez|aussi|plus|peu|trop|beaucoup|eu|eue|eues|eus)${FIN_MOT})\\p{Ll}+(?:é(?:e|s|es)|i(?:e|es)|u(?:e|s|es)|(?:is|it)(?:e|es)))${FIN_MOT}`,
      "dgu",
    ),
    message: "Avec « en » placé avant, le participe passé reste en général invariable (des erreurs, il en a commis).",
    suggerer: (f) => [f.replace(/(?:e|s|es)$/u, "")],
    confiance: "moyenne",
    exemples: { fautes: ["Des erreurs, il en a commises plusieurs.", "Des romans, elle en a lus trente."], justes: ["Des erreurs, il en a commis plusieurs.", "Il en a envie.", "Il en a les moyens.", "Nous en avons tous vu.", "Il y en a chaque année."] },
  },
  {
    id: "virgule_mur",
    titre: "« mûr » pour « mur »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `(?<=(?:^|[\\s(])(?:[Ll]e|[Uu]n|du|au|ce|[Vv]ieux|grand|haut|petit|gros|long|les|des|ces) )(?<f>mûrs?)(?= (?:d['’]|(?:de|en|mitoyens?|porteurs?|du|antibruit)${FIN_MOT}))`,
      "dgu",
    ),
    message: "Confusion : le « mur » (la paroi) n'a pas d'accent ; « mûr » se dit d'un fruit à point.",
    suggerer: (f) => [f.replace("û", "u")],
    confiance: "haute",
    exemples: { fautes: ["Le vieux mûr de pierre menace.", "Un mûr en briques."], justes: ["Le vieux mur de pierre.", "Ce fruit est mûr.", "Un fruit bien mûr de saison."] },
  },
  {
    id: "virgule_court",
    titre: "« cour » pour « court »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?:plus|moins|trop|très|si|assez|aussi) (?<f>cour)${FIN_MOT}`, "dgiu"),
    message: "Confusion : « court » (contraire de « long ») prend un t ; la « cour » est un espace ouvert.",
    suggerer: () => ["court"],
    confiance: "haute",
    exemples: { fautes: ["Le chemin le plus cour passe ici."], justes: ["Le chemin le plus court passe ici.", "Dans la cour de l'école."] },
  },
  {
    id: "virgule_resonner",
    titre: "« raisonner » pour « résonner »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?:cloches?|sonneries?|sirènes?|échos?|tambours?|tonnerre|klaxons?|applaudissements|carillons?)(?: \\p{L}+){0,4}? (?<f>raisonn\\p{L}*)`,
      "dgiu",
    ),
    message: "Confusion : un son « résonne » ; on « raisonne » quand on réfléchit.",
    suggerer: (f) => [f.replace(/^raisonn/iu, "résonn")],
    confiance: "haute",
    exemples: { fautes: ["Les cloches ont raisonné longtemps.", "Le tonnerre raisonnait dans la vallée."], justes: ["Les cloches ont résonné.", "Il raisonne juste."] },
  },
  {
    id: "virgule_raisonner",
    titre: "« résonner » pour « raisonner »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>résonn\\p{L}*) (?=(?:calmement|logiquement|juste|correctement|froidement|sainement|faux|clairement|par l['’]absurde|avec (?:méthode|logique|rigueur|bon sens|lucidité)|ainsi|de la sorte)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : on « raisonne » quand on réfléchit ; un son « résonne ».",
    suggerer: (f) => [f.replace(/^résonn/iu, "raisonn")],
    confiance: "haute",
    exemples: { fautes: ["Il faut savoir résonner calmement."], justes: ["Il faut savoir raisonner calmement.", "Sa voix résonne dans la salle."] },
  },
  {
    id: "virgule_premices",
    titre: "« prémisses » pour « prémices »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>prémisses) (?=(?:d['’]une?|de la|du|de l['’]|des) ?(?!(?:raisonnement|syllogisme|argument|argumentation|démonstration|théorème|hypothèse|déduction|logique|thèse|preuve)${FIN_MOT})\\p{L})`,
      "dgiu",
    ),
    message: "Confusion : les « prémices » sont les débuts, les premiers signes ; les « prémisses » sont les points de départ d'un raisonnement.",
    suggerer: (f) => [memeCasse(f, "prémices")],
    confiance: "haute",
    exemples: { fautes: ["Les prémisses d'une reprise économique."], justes: ["Les prémices d'une reprise.", "Les prémisses du raisonnement."] },
  },
  {
    id: "virgule_premisses",
    titre: "« prémices » pour « prémisses »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>prémices) (?=(?:de votre|de ce|de son|du|d['’]un|de mon|de ton|de leur|de notre|de cet) ?(?:raisonnement|syllogisme|argument|argumentation|démonstration|théorème|hypothèse)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : les « prémisses » sont les points de départ d'un raisonnement ; les « prémices » sont les premiers signes.",
    suggerer: (f) => [memeCasse(f, "prémisses")],
    confiance: "haute",
    exemples: { fautes: ["Les prémices de votre syllogisme sont fausses."], justes: ["Les prémisses de votre syllogisme.", "Les prémices du printemps."] },
  },
  {
    id: "virgule_filtre",
    titre: "« philtre » pour « filtre »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>philtres?) (?=(?:de la|du|de l['’]|à) ?(?:machine|cafetière|piscine|aspirateur|hotte|lave-vaisselle|café|eau|huile|air|particules|charbon|moteur|climatisation|aquarium)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : un « filtre » retient les impuretés ; un « philtre » est une boisson magique.",
    suggerer: (f) => [f.replace(/^philtre/iu, "filtre")],
    confiance: "haute",
    exemples: { fautes: ["Nettoie le philtre de la machine.", "Un philtre à café."], justes: ["Nettoie le filtre de la machine.", "Un philtre d'amour."] },
  },
  {
    id: "virgule_philtre",
    titre: "« filtre » pour « philtre »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?<f>filtres?) (?=(?:d['’]amour|magiques?)${FIN_MOT})`, "dgiu"),
    message: "Confusion : un « philtre » est une boisson magique ; un « filtre » retient les impuretés.",
    suggerer: (f) => [f.replace(/^filtre/iu, "philtre")],
    confiance: "haute",
    exemples: { fautes: ["Elle lui fit boire un filtre d'amour."], justes: ["Un philtre d'amour.", "Un filtre à café."] },
  },
  {
    id: "virgule_quoique",
    titre: "« quoi que » pour « quoique » (bien que)",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>quoi qu['’])(?=(?:il|elle|on|ils|elles) (?:soit|soient|fût|fussent) (?:très|trop|si|bien|assez|plutôt|un peu|fort|encore|malade|malades|riche|riches|pauvre|jeune|jeunes|vieux|vieille|petit|petite|grand|grande|(?!(?:arrivée?s?|advenue?s?|survenue?s?|devenue?s?|venue?s?|passée?s?)${FIN_MOT})\\p{L}+(?:é|ée|és|ées|ant|ante|ants|antes|if|ive|ifs|ives|eux|euse|euses|able|ables|ible|ibles))${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : « quoique » en un mot veut dire « bien que » ; « quoi que » en deux mots veut dire « quelle que soit la chose que ».",
    suggerer: (f) => [memeCasse(f, "quoiqu" + f.slice(-1))],
    confiance: "haute",
    exemples: { fautes: ["Quoi qu'il soit très fatigué, il travaille."], justes: ["Quoiqu'il soit très fatigué, il travaille.", "Quoi qu'il en soit, je viens.", "Quoi qu'il fasse, il échoue."] },
  },
  {
    id: "virgule_beaucoup_de_temps",
    titre: "Accord après « beaucoup de » + singulier",
    fiche: "conj-sujet",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}(?:beaucoup|peu|trop|tant|autant) de (?:temps|monde|argent|travail|bruit|courage|patience|énergie) (?<f>ont|sont)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Accord : avec un nom au singulier (« beaucoup de temps »), le verbe reste au singulier.",
    suggerer: (f) => [f.toLowerCase() === "ont" ? "a" : "est"],
    confiance: "haute",
    exemples: { fautes: ["Beaucoup de temps ont été perdus."], justes: ["Beaucoup de temps a été perdu.", "Beaucoup de gens ont été déçus."] },
  },
  {
    id: "virgule_si_conditionnel",
    titre: "Conditionnel après « si » (si j'aurais)",
    fiche: "concordance",
    famille: "conjugaison",
    motif: new RegExp(
      `(?:^|[.!?;:]\\s*|,\\s*|(?:^|\\s)(?:et|mais|ou|même|sauf|comme) )(?:[Ss]i |[Ss]['’])(?:je |j['’]|tu |il |elle |on |nous |vous |ils |elles )(?:(?:ne |n['’])?(?:me |m['’]|te |t['’]|se |s['’]|le |la |les |l['’]|lui |leur |y |en )*)?(?<f>(?:aur|saur|ir|\\p{L}*(?:e|[cm]our|pour|ver|quer|[^a]d|tt|ît|viv|suiv|cev|(?:fin|part|sort|dorm|serv|sent|ment|ouvr|offr|souffr|chois|réuss|ag|grand|réfléch|obé|sub|bât|nourr|réag|suff|d|l|écr|r|fu|cu|du|tru|nu|jou|o)i)r)(?:ais|ait|ions|iez|aient))${FIN_MOT}`,
      "dgu",
    ),
    message: "Après « si » qui pose une condition, pas de conditionnel : on écrit l'imparfait (si j'avais su, si tu pouvais).",
    suggerer: (f) => {
      const m = f.toLowerCase();
      const table: Record<string, string> = {
        aurais: "avais", aurait: "avait", aurions: "avions", auriez: "aviez", auraient: "avaient",
        serais: "étais", serait: "était", serions: "étions", seriez: "étiez", seraient: "étaient",
        ferais: "faisais", ferait: "faisait", pourrais: "pouvais", pourrait: "pouvait", pourriez: "pouviez",
        voudrais: "voulais", voudrait: "voulait", saurais: "savais", saurait: "savait", irais: "allais",
        irait: "allait", viendrais: "venais", viendrait: "venait", devrais: "devais", devrait: "devait",
      };
      if (table[m]) return [memeCasse(f, table[m])];
      const premier = f.match(/^(.*?)er(ais|ait|ions|iez|aient)$/u);
      if (premier) {
        const [, radical, fin] = premier;
        if (/g$/u.test(radical) && /^a/u.test(fin)) return [`${radical}e${fin}`];
        if (/c$/u.test(radical) && /^a/u.test(fin)) return [`${radical.slice(0, -1)}ç${fin}`];
        return [radical + fin];
      }
      return [];
    },
    confiance: "haute",
    exemples: {
      fautes: ["Si j'aurais su, je serais venu.", "Si tu pourrais venir, ce serait bien.", "Je viendrai, et si on mangerait ensemble ?", "Si tu prendrais le train, tu arriverais."],
      justes: ["Si j'avais su, je serais venu.", "Je me demande si j'aurais le temps.", "Il ignore s'il pourrait venir.", "Dis-moi si tu viendrais.", "Si tu mourais demain.", "Si tu entrais, tu verrais.", "Si tu tirais plus fort.", "Si tu préparais le repas."],
    },
  },
  {
    id: "virgule_si_futur",
    titre: "Futur pour conditionnel après « si » + passé",
    fiche: "concordance",
    famille: "conjugaison",
    motif: new RegExp(
      `(?:^|[.!?]\\s+)[Ss]i [^.!?,\\n]{2,60}?\\p{L}+(?:ais|ait|ions|iez|aient)${FIN_MOT}[^.!?,\\n]{0,40}, (?:je |j['’])(?:(?:ne |n['’])?(?:me |m['’]|te |t['’]|le |la |les |l['’]|lui |leur |vous |nous |y |en )*)?(?<f>\\p{L}+rai)${FIN_MOT}`,
      "dgu",
    ),
    message: "Après « si » + imparfait ou plus-que-parfait, la suite est au conditionnel : je t'aurais accompagné (avec un s).",
    suggerer: (f) => [f + "s"],
    confiance: "haute",
    exemples: {
      fautes: ["Si tu m'avais prévenu, je t'aurai accompagné.", "Si j'avais le temps, je viendrai."],
      justes: ["Si tu m'avais prévenu, je t'aurais accompagné.", "Si tu viens, je viendrai.", "Si j'avais su, je serais venu."],
    },
  },
  {
    id: "virgule_bien_que_indicatif",
    titre: "Indicatif après « bien que » (subjonctif attendu)",
    fiche: "subjonctif",
    famille: "conjugaison",
    motif: new RegExp(
      `(?<!(?:si|tant|aussi) )(?<![\\p{L}\\p{N}'’-])(?:bien|quoi|pour|afin|sans|avant|à moins|en attendant|pourvu) qu['’](?:il|elle|on|ils|elles) (?:ne |n['’])?(?<f>fait|font|est|sont|a|ont|peut|peuvent|va|vont|veut|veulent|sait|savent|vient|prend)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Après « bien que, pour que, avant que, sans que, à moins que », le verbe se met au subjonctif (bien qu'il fasse).",
    suggerer: (f) => {
      const table: Record<string, string> = {
        fait: "fasse", font: "fassent", est: "soit", sont: "soient", a: "ait", ont: "aient", peut: "puisse", peuvent: "puissent",
        va: "aille", vont: "aillent", veut: "veuille", veulent: "veuillent", sait: "sache", savent: "sachent", vient: "vienne", prend: "prenne",
      };
      return table[f.toLowerCase()] ? [table[f.toLowerCase()]] : [];
    },
    confiance: "haute",
    exemples: {
      fautes: ["Bien qu'il fait nuit, ils cherchent.", "Avant qu'il vient, dis-lui.", "Pour qu'elle peut venir, aide-la."],
      justes: ["Bien qu'il fasse nuit, ils cherchent.", "Si bien qu'il fait nuit maintenant.", "Il a tant crié qu'il a mal."],
    },
  },
  {
    id: "virgule_demie",
    titre: "« et demi » pour « et demie »",
    fiche: "mots-invariables",
    famille: "grammaire",
    motif: new RegExp(
      `${DEBUT_MOT}(?:heures?|journées?|semaines?|minutes?|secondes?|douzaines?|bouteilles?|tasses?|pages?|années?|livres?|nuits?) et (?<f>demi)${FIN_MOT}`,
      "dgiu",
    ),
    message: "Après le nom, « et demie » s'accorde avec un nom féminin : une heure et demie (mais un jour et demi).",
    suggerer: () => ["demie"],
    confiance: "haute",
    exemples: { fautes: ["Il a attendu une heure et demi.", "Trois semaines et demi."], justes: ["Une heure et demie.", "Un jour et demi.", "Deux ans et demi."] },
  },
  {
    id: "virgule_demi_trait",
    titre: "« demie-heure » pour « demi-heure »",
    fiche: "mots-invariables",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>demie)-(?=\\p{L})`, "dgiu"),
    message: "Devant le nom, avec un trait d'union, « demi » ne s'accorde jamais : une demi-heure.",
    suggerer: (f) => [memeCasse(f, "demi")],
    confiance: "haute",
    exemples: { fautes: ["Une demie-heure de pause.", "Cette demie-journée."], justes: ["Une demi-heure de pause.", "Une heure et demie."] },
  },
  {
    id: "virgule_de_tel",
    titre: "Accord de « tel » (de tels agissements)",
    fiche: "gn",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?:de|De) (?<f>tel|telle)(?= \\p{L}+[sx]${FIN_MOT})`, "dgu"),
    message: "Accord : « tel » s'accorde avec le nom qui suit (de tels agissements, de telles erreurs).",
    suggerer: (f) => (f === "tel" ? ["tels", "telles"] : ["telles"]),
    confiance: "haute",
    exemples: { fautes: ["De tel agissements nuisent.", "Je n'ai jamais vu de telle erreurs."], justes: ["De tels agissements nuisent.", "Un tel homme.", "De tel ou tel endroit."] },
  },
  {
    id: "virgule_quantite_pluriel",
    titre: "Pluriel après « de nombreux », « quelques »",
    fiche: "gn",
    famille: "grammaire",
    // « de nombreux mouvement », « quelques jour » : ces déterminants annoncent toujours un
    // nom au pluriel. Les mots outils et les noms propres sont laissés de côté, ainsi que
    // les pluriels latins en -ae (« paterae ») et les mots suivis d'une majuscule (unités).
    motif: new RegExp(
      `${DEBUT_MOT}(?:de nombreux|de nombreuses|De nombreux|De nombreuses|quelques|Quelques) (?<f>(?!(?:soient|soit|sont|furent|fussent|aient|ait|eurent|et|ou|à|de|du|des|en|un|une|le|la|les|peu|fois|temps|uns|unes|autre|cent|mille|plus|moins|dont|que|qui|sur|par|pour|avec|dans|sans|mais|ni|car|ainsi|jusqu|parmi|entre|comme|très|trop|bien|mal)${FIN_MOT})(?!\\p{L}*ae${FIN_MOT})\\p{Ll}{2,}[^sxz\\s\\p{P}\\p{N}])${FIN_MOT}(?![-'’(·])(?! \\p{Lu})`,
      "dgu",
    ),
    message: "Accord : après « de nombreux » ou « quelques », le nom se met au pluriel (de nombreux mouvements, quelques jours).",
    suggerer: (f) => (/(?:au|eu|eau)$/u.test(f) ? [`${f}x`] : /al$/u.test(f) ? [f.replace(/al$/u, "aux"), `${f}s`] : [`${f}s`]),
    confiance: "haute",
    exemples: {
      fautes: ["De nombreux mouvement sont dérivés.", "Il reste quelques jour.", "De nombreuses propriété utiles."],
      justes: ["De nombreux mouvements.", "Quelques fois par an.", "Quelque temps après.", "Quelques-uns sont venus.", "De nombreux et beaux jardins.", "Quelques peu de chose.", "Quelques 2 000 euros.", "Quelques Américains.", "De nombreuses grottes sont occupées.", "Quelques jours avant de partir.", "Pour de nombreux passionné(e)s.", "Quelques soient les raisons.", "Les distributions de nombreuses paterae.", "Une valeur de quelques pico Farad."],
    },
  },
  {
    id: "virgule_avoir_eut",
    titre: "« avoir eut » pour « avoir eu »",
    fiche: "ppas-avoir",
    famille: "conjugaison",
    // « n'auraient pas eut » : après l'auxiliaire avoir, le participe passé est « eu ».
    motif: new RegExp(
      `(?:${DEBUT_MOT}|(?<=[nN]['’]))(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient|aurai|auras|aura|aurons|aurez|auront|aurais|aurait|aurions|auriez|auraient|ayant|avoir)(?: (?:pas|plus|jamais|déjà|bien|toujours|souvent|rarement|enfin|aussi|même|peut-être|tous|toutes))? (?<f>eut|eût)(?= \\p{L})`,
      "dgu",
    ),
    message: "Conjugaison : après l'auxiliaire avoir, on écrit le participe passé « eu » (il a eu, ils n'auraient pas eu).",
    suggerer: () => ["eu"],
    confiance: "haute",
    exemples: { fautes: ["Des jeux qui n'auraient pas eut la possibilité.", "Il a eut de la chance."], justes: ["Il a eu de la chance.", "Les difficultés qu'il a eues.", "Ils ont eu peur.", "Quand il eut fini, il partit."] },
  },
  {
    id: "virgule_types_pluriel",
    titre: "Pluriel après un nombre ou « plusieurs »",
    fiche: "gn",
    famille: "grammaire",
    // « deux type de comportement » : après un nombre ou « plusieurs », ces noms de
    // catégorie se mettent au pluriel.
    motif: new RegExp(
      `${DEBUT_MOT}(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|plusieurs|Plusieurs|Deux|Trois|Quatre|Cinq) (?<f>type|sorte|genre|forme|espèce|catégorie|façon|manière|variété|famille|classe)(?= d(?:e |['’]))`,
      "dgu",
    ),
    message: "Accord : après un nombre ou « plusieurs », le nom se met au pluriel (deux types de, plusieurs sortes de).",
    suggerer: (f) => [`${f}s`],
    confiance: "haute",
    exemples: { fautes: ["La conductivité est liée à deux type de comportement.", "Il existe trois sorte de pommes."], justes: ["Deux types de comportement.", "Un type de comportement."] },
  },
  {
    id: "virgule_suivants",
    titre: "Accord de « suivant » adjectif",
    fiche: "gn",
    famille: "grammaire",
    // « Les algorithmes suivant sont… » : adjectif (les suivants), pas la préposition
    // « suivant » (= selon), quand rien ne le complète.
    motif: new RegExp(
      `${DEBUT_MOT}(?:les|des|ces|Les|Des|Ces) (?:\\p{L}+ )?\\p{L}+[sx] (?<f>suivant|suivante)(?=\\s*(?:[:.;]|$)| (?:sont|ont|furent|étaient|seront|peuvent|doivent|permettent)${FIN_MOT})`,
      "dgu",
    ),
    message: "Accord : « suivant » est ici un adjectif ; il s'accorde avec le nom (les algorithmes suivants, les règles suivantes).",
    suggerer: (f) => (f === "suivante" ? ["suivantes"] : ["suivants", "suivantes"]),
    confiance: "haute",
    exemples: { fautes: ["Les algorithmes suivant sont utilisés.", "Les points suivant :"], justes: ["Les points suivants :", "Les élèves suivant le cours.", "Les règles suivantes sont claires.", "Les jours suivant la fête."] },
  },
  {
    id: "virgule_age",
    titre: "« age » pour « âge »",
    fiche: "orthographe",
    famille: "orthographe",
    // « à l'age de 43 ans » : « âge » prend un accent circonflexe (« age » est une pièce de charrue).
    motif: new RegExp(`(?<=[Ll]['’])(?<f>ages?)(?= (?:de|d['’]|adulte|d['’]or|moyen|légal|requis|mûr|tendre|avancé|limite|minimum|maximum)${FIN_MOT}|\\s*[,.;:!?])`, "dgu"),
    message: "Orthographe : « âge » prend un accent circonflexe (à l'âge de 43 ans).",
    suggerer: (f) => [f.replace(/^a/u, "â")],
    confiance: "haute",
    exemples: { fautes: ["Il termina sa carrière à l'age de 43 ans.", "Arrivé à l'age adulte."], justes: ["À l'âge de 43 ans.", "L'agence de Paris."] },
  },
  {
    id: "virgule_de_par",
    titre: "« de part » pour « de par »",
    fiche: "paronymes",
    famille: "orthographe",
    // « De part son principe » : la locution est « de par » (= par, du fait de).
    motif: new RegExp(`${DEBUT_MOT}(?:[Dd]e) (?<f>part) (?=(?:son|sa|ses|leur|leurs|mon|ma|mes|ton|ta|tes|notre|votre|nos|vos|le|la|les|l['’]|sa|ce|cette|ces|leur)${FIN_MOT})`, "dgu"),
    message: "Locution : on écrit « de par » (de par son principe, de par le monde), et non « de part ».",
    suggerer: () => ["par"],
    confiance: "haute",
    exemples: { fautes: ["De part son principe, le train est rapide.", "Connu de part le monde."], justes: ["De par son principe.", "De part et d'autre.", "Il reçoit sa part de gâteau.", "Une part de la ville."] },
  },
  {
    id: "virgule_evidemment",
    titre: "« évidement » pour « évidemment »",
    fiche: "orthographe",
    famille: "orthographe",
    // « bien évidement » : l'adverbe s'écrit « évidemment » ; « évidement » est un nom (action d'évider).
    motif: new RegExp(`(?:${DEBUT_MOT}(?:bien|tout|très|et|mais|ou|or|donc|car|sont|est|a|ont|sera|serait) |(?:^|[.!?]\\s+))(?<f>[ÉéEe]videment)(?=${FIN_MOT}(?! (?:de|du|des|d['’])${FIN_MOT}))`, "dgu"),
    message: "Orthographe : l'adverbe s'écrit « évidemment » (deux m). « Évidement » est un nom (l'évidement d'une pièce).",
    suggerer: (f) => [memeCasse(f, "évidemment")],
    confiance: "haute",
    exemples: { fautes: ["Il joue de l'alto bien évidement.", "Évidement, il a raison."], justes: ["Il joue bien évidemment.", "L'évidement de la pièce."] },
  },
  {
    id: "virgule_un_certain",
    titre: "« un certains » pour « un certain »",
    fiche: "gn",
    famille: "grammaire",
    // « un certains nombre » : après « un », « certain » reste au singulier.
    motif: new RegExp(`${DEBUT_MOT}(?:[Uu]n|[Uu]ne) (?<f>certains|certaines)(?= \\p{L})`, "dgu"),
    message: "Accord : après « un », « certain » reste au singulier (un certain nombre, une certaine idée).",
    suggerer: (f) => [f.replace(/s$/u, "")],
    confiance: "haute",
    exemples: { fautes: ["Un titre utilisé dans un certains nombre d'Églises."], justes: ["Un certain nombre.", "Certains nombres."] },
  },
  {
    id: "virgule_a_lieu",
    titre: "« à lieu » pour « a lieu »",
    fiche: "a-a",
    famille: "grammaire",
    // « La commémoration à lieu le 10e jour » : avoir lieu, verbe avoir.
    motif: new RegExp(`${DEBUT_MOT}(?<!(?:au|du|en) )(?<f>à) (?=lieu (?!de${FIN_MOT}|d['’]))`, "dgu"),
    message: "Confusion : dans « avoir lieu », c'est le verbe avoir, sans accent (la fête a lieu demain).",
    suggerer: () => ["a"],
    confiance: "haute",
    exemples: { fautes: ["La commémoration à lieu le 10e jour.", "Le festival à lieu en juillet."], justes: ["La fête a lieu demain.", "Au lieu de partir.", "Il y a lieu de s'inquiéter."] },
  },
  {
    id: "virgule_partir_de",
    titre: "« à partie de » pour « à partir de »",
    fiche: "paronymes",
    famille: "orthographe",
    // « à partie de 1855 » : la locution est « à partir de ».
    motif: new RegExp(`${DEBUT_MOT}[àÀ] (?<f>partie) (?=(?:de|d['’]) ?(?:\\d|maintenant|demain|là|ce moment|cette date|cette époque|aujourd))`, "dgu"),
    message: "Locution : on écrit « à partir de » (à partir de 1855).",
    suggerer: () => ["partir"],
    confiance: "haute",
    exemples: { fautes: ["Des bambous plantés à partie de 1855.", "À partie de maintenant."], justes: ["À partir de 1855.", "Pris à partie de façon injuste."] },
  },
  {
    id: "virgule_ppas_sujet_feminin",
    titre: "Accord du participe avec un sujet féminin (a été créée)",
    fiche: "ppas-etre",
    famille: "conjugaison",
    // « La Coupe de Croatie de football a été créé » : le sujet en tête de phrase est
    // féminin (« La », « Une », « Cette ») ; un complément s'intercale (« de football »)
    // et masque l'accord. Pas de virgule ni de relatif entre les deux ; les noms
    // collectifs (la plupart, la moitié…) sont laissés de côté.
    motif: new RegExp(
      `(?:^|[.!?]\\s+)(?:La|Une|Cette) (?!(?:plupart|moitié|majorité|minorité|totalité|partie|foule|série|centaine|dizaine|douzaine|vingtaine|trentaine|quinzaine|cinquantaine|quantité|multitude|somme|masse|poignée|infinité|personne|grande|petite|première|dernière|seule)${FIN_MOT})\\p{L}+(?:-\\p{L}+)?(?: (?:de|du|des|d['’]|de la|de l['’]|sur|en|à|au|aux|pour|contre)\\s?(?:la |le |les |l['’])?\\p{L}+(?:-\\p{L}+)?(?: (?:de|du|des|d['’])\\s?\\p{L}+)?)? (?:est|a été|fut|était|sera|serait|avait été|aura été|aurait été|fût) (?<f>(?!(?:oui|aussi|ici|ainsi|lundi|mardi|mercredi|jeudi|vendredi|samedi|midi|parmi|depuis|puis|jamais|alors|tout|plus|bien|déjà|ni|si|ceci|celui|lui|été|côté|thé|café|né)${FIN_MOT})(?!\\p{Ll}*(?:ité|auté|erté|onté)${FIN_MOT})\\p{Ll}+(?:é|i|u|is|it))(?=\\s*[.,;:!?]|\\s+(?:par|en|à|au|aux|dans|pour|sur|le|la|les|l['’]|depuis|avec|entre|lors|comme|sous|après|avant|vers)${FIN_MOT})`,
      "dgu",
    ),
    message: "Accord : avec être, le participe passé s'accorde avec le sujet, ici féminin (la coupe a été créée).",
    suggerer: (f) => [/is$|it$/u.test(f) ? `${f}e` : `${f}e`],
    confiance: "moyenne",
    exemples: {
      fautes: ["La Coupe de Croatie de football a été créé en 1941.", "La Loi sur la clarté est adopté par le Parlement.", "La langue de la région est parlé dans le Nord."],
      justes: ["La Coupe de Croatie a été créée en 1941.", "La plupart du temps est passé à lire.", "La réponse est oui.", "La moitié du groupe est parti.", "Une partie du stade a été détruit en 1990.", "La mère, dont le fils est né, sourit.", "La religion est loyauté au monde."],
    },
  },
  {
    id: "virgule_et_est_sujet",
    titre: "« et » pour « est » après un nom sujet",
    fiche: "et-est",
    famille: "grammaire",
    // « La mission et profondément liée à… » : en tête de phrase, un groupe sujet court
    // (déterminant + nom, ou « celle-ci ») suivi de « et » puis d'un participe et d'une
    // préposition : c'est le verbe être.
    motif: new RegExp(
      `(?:^|(?<=[.!?;:]\\s))(?:(?:(?:Le|La|Un|Une|Ce|Cet|Cette|Son|Sa|Leur|Mon|Ma|Ton|Ta|Notre|Votre) |L['’])\\p{Ll}[\\p{Ll}-]+|Celle-ci|Celui-ci|Cela) (?<f>et) (?:(?:très|bien|largement|généralement|notamment|profondément|cependant|également|souvent|toujours|aussi|ensuite|alors|encore|déjà|désormais|actuellement|principalement|particulièrement|surtout|parfois|rarement|pourtant|donc|lui-même|elle-même|entièrement|totalement|essentiellement|officiellement|finalement|aujourd'hui|aujourd’hui|initialement|progressivement) )?(?=(?!(?:ami|amie|allié|alliée|associé|associée|employé|employée|député|délégué|élu|élue|envoyé|invité|marié|mariée|aîné|aînée|abbé|curé|apprenti|parti|partie|vie|pluie|sortie|année|journée|idée)${FIN_MOT})\\p{Ll}+(?:é|ée|és|ées|i|ie|is|ise|u|ue|it|ite|erte|orte|einte|uite)(?: (?:par|en|à|au|aux|dans|de|d['’]|du|des|comme|sur|pour|lors|depuis|avec|entre|sous|chez|vers|dès)${FIN_MOT}|\\s*[.,;]))`,
      "dgu",
    ),
    message: "Confusion : ici, c'est le verbe être (« la mission est liée à… »), et non « et » qui relie deux mots.",
    suggerer: () => ["est"],
    confiance: "moyenne",
    exemples: {
      fautes: ["La mission et profondément liée à la foi.", "Une procession et attestée à Namur.", "Celle-ci et cependant retirée en 2016."],
      justes: ["La mission est liée à la foi.", "Le roi et la reine arrivent.", "Le confident et ami de Napoléon.", "Il fut capturé et emprisonné par les Anglais.", "La ville et ses environs.", "Malade et alité, l'empereur refuse."],
    },
  },
  {
    id: "virgule_et_entre",
    titre: "« est » pour « et » dans « entre… et… »",
    fiche: "et-est",
    famille: "grammaire",
    // « entre 320 est 790 mètres », « entre l'Épire est la Serbie » : c'est la conjonction.
    motif: new RegExp(
      `(?<=[Ee]ntre (?:l['’]an |l['’]année )?\\d[\\d\\u00a0\\u202f ]*(?:[,.]\\d+)?(?: ?(?:h|heures?|km|m|mètres|cm|mm|kg|g|t|ans|%|°C|millions?|milliards?|mille))?(?: \\d+)? )(?<f>est)(?= \\d)|(?<=[Ee]ntre (?:l['’]|la |le |les )?\\p{Lu}[\\p{L}-]+ )(?<g>est)(?= (?:l['’]|la |le |les )?\\p{Lu})`,
      "dgu",
    ),
    message: "Confusion : après « entre… », les deux termes sont reliés par « et » (entre 320 et 790 mètres).",
    suggerer: () => ["et"],
    confiance: "haute",
    exemples: {
      fautes: ["Son altitude varie entre 320 est 790 mètres.", "Entre 1665 est 1682, la ville grandit.", "Un rapprochement entre l'Épire est la Serbie."],
      justes: ["Son altitude varie entre 320 et 790 mètres.", "La différence entre les deux est la taille.", "Le lien entre Paris est ancien."],
    },
  },
  {
    id: "virgule_ou_choix",
    titre: "« où » pour « ou » (choix)",
    fiche: "ou-ou",
    famille: "grammaire",
    // « où » écrit pour « ou » (choix) : entre deux nombres, deux citations, ou devant la
    // même préposition qu'avant (« à la tempe où derrière », « de Tournai où de Bruges »).
    motif: new RegExp(
      `(?<=\\d )(?<f>où)(?= \\d)|(?<=» )(?<g>où)(?= «)|${DEBUT_MOT}(?<p>à|aux|de|en|par|pour|sur|dans|sans|sous|avec|chez|vers) (?:[^\\s.,;:!?()«»]+ ){1,4}(?<h>où) \\k<p>(?= (?!\\d|partir|cette|ce|cet|ces|l['’]époque|nouveau|effet|outre|ailleurs|particulier|la suite|son|sa|ses|leur|leurs|lui)\\p{L})`,
      "dgu",
    ),
    message: "Confusion : pour marquer un choix, écris « ou » sans accent. « Où » indique le lieu ou le moment.",
    suggerer: (f) => [memeCasse(f, "ou")],
    confiance: "moyenne",
    exemples: {
      fautes: ["Entre 1898 et 1905 où 1906.", "Elle vit en ville où en campagne.", "Originaires de Tournai où de Bruges.", "Qualifié de « despotique » où « autocratique »."],
      justes: ["Originaires de Tournai ou de Bruges.", "Il retourna en France où en 1802 il fut nommé.", "Il vit à Lyon où à partir de 1990 il enseigne.", "Dans la ville où dans chaque rue on danse.", "Des endroits où des personnes souffrent."],
    },
  },
  {
    id: "virgule_ou_lieu",
    titre: "« ou » pour « où » dans une locution (dans la mesure où…)",
    fiche: "ou-ou",
    famille: "grammaire",
    // « dans la mesure ou », « là ou », « la seule région ou il… » : c'est le relatif « où ».
    motif: new RegExp(
      `(?:${DEBUT_MOT}(?:[Dd]ans la mesure|[Aa]u sens|[Aa]u cas|[Aa]u moment|[Àà] l['’]époque|[Dd]u moment)|(?<!(?:ici|ou|et) )${DEBUT_MOT}[Ll]à) (?<f>ou)(?= (?!ailleurs|ici|là|non|pas|bien|plus|moins)\\p{L})|${DEBUT_MOT}(?:région|diocèse|rue|village|lieu|zone|cité|commune|salle|pièce|endroit|ville|pays|époque|moment|fois|période|siècle|maison|île|cas|instant)s? (?<g>ou)(?= (?:il|elle|ils|elles|on|l['’]on|je|j['’]|nous|vous|tu) )`,
      "dgu",
    ),
    message: "Confusion : pour indiquer le lieu ou le moment, écris « où » avec un accent (dans la mesure où, là où).",
    suggerer: (f) => [memeCasse(f, "où")],
    confiance: "moyenne",
    exemples: {
      fautes: ["Dans la mesure ou un des thèmes est la liberté.", "Là ou les jeux de stratégie échouent.", "La seule région ou il est populaire.", "Au sens ou elle ne contredit rien."],
      justes: ["Dans la mesure où il vient.", "Ici ou là.", "Là ou ailleurs.", "Une fois ou deux.", "Le jour ou la nuit.", "Un jour ou l'autre.", "Je commande pour un mois ou je m'abonne."],
    },
  },
  {
    id: "virgule_toute_une",
    titre: "« tout une » pour « toute une »",
    fiche: "tout",
    famille: "grammaire",
    // « c'est tout une histoire » : devant un nom féminin, « tout » adjectif s'accorde.
    motif: new RegExp(`${DEBUT_MOT}(?<!(?:avant|malgré|après|surtout|pour|en|de) )(?<f>[Tt]out) (?=une (?!fois${FIN_MOT})\\p{L})`, "dgu"),
    message: "Accord : devant « une », on écrit « toute » (toute une histoire, toute une vie).",
    suggerer: (f) => [memeCasse(f, "toute")],
    confiance: "haute",
    exemples: { fautes: ["C'est tout une page qui se tourne.", "Tout une vie de travail."], justes: ["C'est toute une page.", "Tout un monde.", "Il a tout, une maison et un jardin.", "Il fait tout une fois de plus.", "C'est avant tout une lutte.", "Elle reste malgré tout une ville."] },
  },
  {
    id: "virgule_la_plupart",
    titre: "Accord après « la plupart des »",
    fiche: "conj-sujet",
    famille: "conjugaison",
    motif: new RegExp(
      `${DEBUT_MOT}[Ll]a plupart (?:des|de ses|de leurs|de nos|de vos|de ces|d['’]entre (?:eux|elles|nous|vous)) (?:\\p{L}+ ){0,2}?(?<f>est|a|était|avait|sera|aura|fut|reste|semble|pense|veut|peut|doit)${FIN_MOT}`,
      "dgu",
    ),
    message: "Accord : après « la plupart des… », le verbe se met au pluriel (la plupart des invités sont arrivés).",
    suggerer: (f) => {
      const table: Record<string, string> = { est: "sont", a: "ont", était: "étaient", avait: "avaient", sera: "seront", aura: "auront", fut: "furent", reste: "restent", semble: "semblent", pense: "pensent", veut: "veulent", peut: "peuvent", doit: "doivent" };
      return [table[f]];
    },
    confiance: "haute",
    exemples: { fautes: ["La plupart des invités est arrivé.", "La plupart des techniciens a approuvé."], justes: ["La plupart des invités sont arrivés.", "La plupart du temps, il est là.", "La plupart des invités dont le train a du retard sont là."] },
  },
  {
    id: "virgule_pret_pres",
    titre: "« prêt de » pour « près de »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?:tout|très|si|plus|assez|trop|situé|située|situés|situées|situe|trouve|trouvent|habite|habitent|vit|vivent) (?<f>prêts?|prêtes?)(?= de (?:la|l['’]|le|les|chez|mon|ma|mes|son|sa|ses|notre|votre|leur|ce|cette|cet)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : « près de » (à côté de) ; « prêt » veut dire « préparé » (prêt à partir).",
    suggerer: () => ["près"],
    confiance: "haute",
    exemples: { fautes: ["La pharmacie est tout prêt de la gare.", "Il habite prêt de chez moi."], justes: ["La pharmacie est tout près de la gare.", "Il est prêt à partir.", "Il est prêt de tout son cœur."] },
  },
  {
    id: "virgule_cour_cours",
    titre: "« cours » pour « cour »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?:(?:la|une|cette|ma|ta|sa|notre|votre|leur) (?<f>cours)|(?:un|le|ce|du|au|mon|ton|son|des|les|ces|mes|tes|ses|aux) (?<f2>cour))${FIN_MOT}`,
      "dgiu",
    ),
    message: "Confusion : la « cour » (espace, tribunal) ; le « cours » (leçon, rivière, prix).",
    suggerer: (f) => [f === "cours" ? "cour" : "cours"],
    confiance: "haute",
    exemples: { fautes: ["Ils jouent dans la cours.", "J'ai suivi un cour de droit."], justes: ["Ils jouent dans la cour.", "J'ai suivi un cours de droit.", "Au cours de la séance."] },
  },
  {
    id: "virgule_sense",
    titre: "« censé » et « sensé »",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?:tout à fait|très|plutôt|parfaitement|fort|assez|peu|bien|si|pas) (?<f>censée?s?)${FIN_MOT}(?!\\s+(?:(?:ne |n['’])?(?:me |te |se |le |la |les |l['’]|y |en )?\\p{L}+(?:er|ir|re|oir)|être|avoir)${FIN_MOT})`,
      "dgiu",
    ),
    message: "Confusion : « sensé » veut dire « raisonnable » ; « censé » veut dire « supposé » et se construit avec un infinitif (censé venir).",
    suggerer: (f) => [f.replace("censé", "sensé")],
    confiance: "haute",
    exemples: { fautes: ["Votre analyse est tout à fait censée.", "C'est très censé."], justes: ["Votre analyse est tout à fait sensée.", "Il est tout à fait censé venir.", "Nul n'est censé ignorer la loi."] },
  },
  {
    id: "virgule_quoi_que",
    titre: "« quoique » pour « quoi que » (quelle que soit la chose)",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>quoique?|quoiqu['’]) ?(?=(?:je |j['’]|tu |il |elle |on |nous |vous |ils |elles )(?:(?:me|te|nous|vous|lui|leur|se) )?(?:dises|disiez|dise|disions|disent|fasses|fassiez|fasse|fassions|fassent|décidiez|décides|décide|décidions|décident|pensiez|penses|pense|pensent|choisissiez|choisisses|choisisse|choisissent|veuilles|vouliez|arrive|advienne|fasse)(?=\\s*[,.;]|\\s+(?:en|(?<!pens\\p{L}+\\s)à|pour|de (?:lui|moi|toi|nous|vous|cela|ça)|demain|aujourd['’]hui|maintenant|là|ici|ensuite|plus tard)${FIN_MOT}))`,
      "dgiu",
    ),
    message: "Confusion : « quoi que » en deux mots veut dire « quelle que soit la chose que » (quoi que tu dises) ; « quoique » veut dire « bien que ».",
    suggerer: (f) => [memeCasse(f, /qu['’]$/u.test(f) ? "quoi qu'" : "quoi que")],
    confiance: "haute",
    exemples: { fautes: ["Quoique vous décidiez en réunion, prévenez-moi.", "Quoique tu dises, je viens."], justes: ["Quoiqu'il le dise, rien ne change.", "Quoi que vous décidiez, prévenez-moi.", "Quoique tu sois fatigué, tu viens.", "Quoiqu'il pleuve, je sors."] },
  },
  {
    id: "virgule_quelque_adj",
    titre: "« quel que » pour « quelque » devant un adjectif",
    fiche: "quel-que",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?<f>quel(?:le)?s? que) (?=\\p{L}+ qu['’])`, "dgiu"),
    message: "Devant un adjectif suivi de « que », on écrit « quelque » en un mot, invariable : quelque habile qu'il soit.",
    suggerer: (f) => [memeCasse(f, "quelque")],
    confiance: "haute",
    exemples: { fautes: ["Quel que habile qu'il soit, il échoue."], justes: ["Quelque habile qu'il soit, il échoue.", "Quel que soit ton choix.", "Quelle que soit l'heure qu'il est."] },
  },
  {
    // « Sitôt » est juste devant un participe ou un nom (sitôt arrivé, sitôt le repas fini) :
    // on ne signale que ce qui suit « si tôt » (fin de phrase, lieu, moment).
    id: "virgule_sitot",
    titre: "« sitôt » pour « si tôt » (de si bonne heure)",
    fiche: "paronymes",
    famille: "orthographe",
    motif: new RegExp(
      `(?<![Dd]e )(?:(?<=\\p{L}(?:er|ir|re|é|i|u) )(?<f>sitôt)(?=\\s*(?:[.,;:!?)»]|$)|\\s+(?:à|au|aux|en|dans|chez|pour|aujourd|demain|hier)${FIN_MOT})|(?<=\\p{L} )(?<g>sitôt)(?= (?:le|ce) (?:matin|soir)(?:\\s*(?:[.,;:!?)»]|$)| (?:à|au|aux|en|dans|devant|chez|pour|sur|et|mais)${FIN_MOT})))`,
      "dgu",
    ),
    message: "Confusion : « si tôt » (de si bonne heure) s'écrit en deux mots ; « sitôt » veut dire « aussitôt » (sitôt arrivé).",
    suggerer: () => ["si tôt"],
    confiance: "moyenne",
    exemples: {
      fautes: ["Je ne pensais pas te voir arriver sitôt à la gare.", "Je ne pensais pas te croiser sitôt le matin.", "Il part sitôt le matin."],
      justes: [
        "Je ne pensais pas te voir arriver si tôt.",
        "Il ne reviendra pas de sitôt.",
        "Sitôt arrivé, il a appelé.",
        "Il est parti sitôt le repas fini.",
        "Sitôt le matin venu, il part.",
        "Il faut partir sitôt le soir venu.",
        "Il se mit à manger sitôt réveillé.",
      ],
    },
  },
  {
    id: "virgule_imperatif_s",
    titre: "Impératif + en/y : achètes-en, vas-y",
    fiche: "imperatif",
    famille: "conjugaison",
    motif: new RegExp(`${DEBUT_MOT}(?<f>(?:\\p{L}+e|[Vv]a)-(?:en|y))${FIN_MOT}(?!-)`, "dgu"),
    message: "Impératif : devant « en » et « y », on ajoute un s pour la liaison (donnes-en, penses-y, vas-y).",
    suggerer: (f) => [f.replace(/-(en|y)$/u, "s-$1")],
    confiance: "haute",
    exemples: { fautes: ["Achète-en trois.", "Pense-y bien.", "Va-y maintenant."], justes: ["Achètes-en trois.", "Penses-y bien.", "Vas-y.", "Va-t'en.", "Donne-m'en un peu."] },
  },
  {
    id: "virgule_avere",
    titre: "« s'avérer vrai / faux »",
    fiche: "pleonasme",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>avérée?s? (?:faux|fausses?|vraie?s?|exacte?s?))${FIN_MOT}`, "dgiu"),
    message: "« s'avérer » veut déjà dire « se révéler vrai » : « s'avérer vrai » est un pléonasme, « s'avérer faux » une contradiction. Écris « s'est avéré » ou « s'est révélé faux ».",
    suggerer: (f) => (/faux|fausse/iu.test(f) ? [f.replace(/^avér/iu, "révél"), f.split(" ")[0]] : [f.split(" ")[0]]),
    confiance: "moyenne",
    exemples: { fautes: ["Il s'est avéré faux que les colis étaient partis.", "Elle s'est avérée exacte."], justes: ["Il s'est révélé faux.", "La rumeur s'est avérée."] },
  },
  {
    id: "virgule_rappeler_de",
    titre: "« se rappeler de » pour « se rappeler »",
    fiche: "constructions",
    famille: "grammaire",
    motif: new RegExp(
      `${DEBUT_MOT}(?<f>(?:me|te|se|nous|vous) rappel\\p{L}* (?:(?:très |bien |très bien |encore |toujours |parfaitement |mal |vaguement )*)(?:de la|de l['’]|du|des|de (?=(?:notre|votre|mon|ma|mes|ton|ta|tes|son|sa|ses|leur|leurs|ce|cette|cet|ces)${FIN_MOT})))`,
      "dgiu",
    ),
    message: "On se rappelle quelque chose, sans « de » : je me rappelle ce jour (mais je me souviens de ce jour).",
    suggerer: (f) => [f.replace(/ de la$/u, " la").replace(/ de l['’]$/u, " l'").replace(/ du$/u, " le").replace(/ des$/u, " les").replace(/ de $/u, " ")],
    confiance: "haute",
    exemples: { fautes: ["Je me rappelle très bien de la signature.", "Tu te rappelles du film ?", "Je me rappelle de notre rencontre."], justes: ["Je me rappelle très bien la signature.", "Je me souviens de la signature.", "Rappelle-toi de fermer la porte.", "Je me rappelle de fermer à clé."] },
  },
  {
    id: "virgule_saurais_gre",
    titre: "« serais gré » pour « saurais gré »",
    fiche: "constructions",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?<f>serai|serais|serait|serions|seriez|seraient) (?=(?:très |infiniment |vivement |bien )?gré${FIN_MOT})`, "dgiu"),
    message: "L'expression est « savoir gré » : je vous saurais gré de… (verbe savoir).",
    suggerer: (f) => [f.replace(/^ser/iu, "saur")],
    confiance: "haute",
    exemples: { fautes: ["Je vous serais gré de répondre."], justes: ["Je vous saurais gré de répondre.", "Je serais ravi de répondre."] },
  },
  {
    id: "virgule_inversion_pluriel",
    titre: "Accord avec un sujet placé après le verbe",
    fiche: "conj-sujet",
    famille: "conjugaison",
    motif: new RegExp(
      `(?<!(?:[Ii]l|[Oo]n|[Jj]e|[Tt]u|[Ee]lle|[Çç]a|[Cc]ela|[Cc]eci|qui|que|le|la|du|au|ce|ne|se|me|te|lui|en|y|[Ii]l n['’]|qu['’]il|qu['’]il n['’]|[Ii]l ne|[Ii]l y) )(?<!['’])(?<!\\p{L} \\p{Lu}\\p{Ll}+ )(?<![\\p{L}\\p{N}'’-])(?<f>subsiste|reste|existe|demeure|figure|apparaît|règne|vit|habite)(?: encore| toujours| aussi| là| ici)? (?=(?:quelques|plusieurs|de nombreux|de nombreuses|certains|certaines|nombre de|beaucoup de)${FIN_MOT})(?!\\p{L}+(?: \\p{L}+)? (?:fois|jours|nuits|semaines|mois|ans|années|heures|minutes|siècles|décennies)${FIN_MOT})`,
      "dgu",
    ),
    message: "Accord : quand le sujet est placé après le verbe, le verbe s'accorde quand même avec lui (là subsistent quelques ateliers).",
    suggerer: (f) => [f.replace(/aît$/u, "aissent").replace(/e$/u, "ent").replace(/it$/u, "ivent")],
    confiance: "moyenne",
    exemples: { fautes: ["Dans ce village subsiste encore quelques ateliers.", "Ici vit plusieurs familles."], justes: ["Dans ce village subsistent quelques ateliers.", "Il reste quelques places.", "Il ne reste que deux places.", "Ce qui reste de nombreux efforts.", "On manque quelques fautes.", "Elle habite plusieurs mois ici.", "Pendant la rencontre, Bart Starr manque plusieurs occasions.", "Le terme, qui signifie « diviser », apparaît plusieurs fois dans la Bible."] },
  },
  {
    id: "virgule_cod_avant_pluriel",
    titre: "Accord avec le complément placé avant (que j'ai relues)",
    fiche: "ppas-avoir",
    famille: "grammaire",
    motif: new RegExp(
      `${DEBUT_MOT}(?:[Ll]es|[Dd]es|[Cc]es|[Mm]es|[Tt]es|[Ss]es|[Nn]os|[Vv]os|[Ll]eurs) (?!(?:fois|jours|heures|minutes|secondes|semaines|mois|ans|années|nuits|soirs|matins|kilomètres|mètres|kilos|euros|dollars|siècles|décennies)${FIN_MOT})\\p{L}+[sx] (?:qu['’]|que )(?:j['’]|tu |il |elle |on |nous |vous |ils |elles )(?:ai|as|a|avons|avez|ont|avais|avait|avions|aviez|avaient) (?<f>(?!(?:dormi|couru|marché|vécu|pesé|coûté|valu|duré|régné|attendu|voyagé|travaillé|nagé|roulé|existé|souri|ri|pleuré|vu|entendu|laissé|fait|senti|regardé|écouté|voulu|pu|dû|su|fallu|osé|cru|pensé|souhaité|espéré|dit|commencé|essayé|tenté|eu|été|prévu|décidé|choisi|préféré|aimé|cherché)${FIN_MOT})\\p{Ll}+(?:é|i|u))${FIN_MOT}(?!\\s+(?:(?:me |te |se |le |la |les |nous |vous |lui |leur |[mtsl]['’]|y |en )?(?!(?:hier|premier|dernier|soir|entier)${FIN_MOT})\\p{L}+(?:er|ir|re|oir))${FIN_MOT})`,
      "dgu",
    ),
    message: "Accord : avec « avoir », le participe s'accorde avec le complément placé avant (les dossiers que j'ai relus).",
    suggerer: (f) => [f + "s", f + "es"],
    confiance: "moyenne",
    exemples: {
      fautes: ["Les conventions que j'ai relu ce matin.", "Les dossiers que nous avons classé hier."],
      justes: ["Les conventions que j'ai relues.", "Les heures que j'ai dormi.", "Les fois que j'ai essayé.", "Les pommes que j'ai vu tomber.", "Les livres que j'ai dû lire.", "Les lettres que j'ai voulu t'envoyer."],
    },
  },
  {
    id: "virgule_passe_simple_is",
    titre: "Passé simple en -is pour -it (il prit)",
    fiche: "passe-simple",
    famille: "conjugaison",
    // « Julien se leva, pris son téléphone » : après un verbe au passé simple en -a (3e
    // personne), le suivant est aussi à la 3e personne (prit, mit, sortit). Un complément
    // doit suivre, pour laisser passer le participe (« il recula, pris de panique »).
    motif: new RegExp(
      `(?:${DEBUT_MOT}(?:(?:[Ii]l|[Ee]lle|[Oo]n|[Ss]e|[Ll]ui|[Ll]eur|[Yy]|[Ee]n) |[Ss]['’])|\\p{Lu}\\p{Ll}+ |(?:[Ll]e|[Ll]a|[Uu]n|[Uu]ne|[Ss]on|[Ss]a|[Mm]on|[Mm]a|[Cc]e|[Cc]ette) \\p{Ll}+ |[Ll]['’]\\p{Ll}+ )(?!(?:déjà|voilà|cela|celà|holà)${FIN_MOT})\\p{L}{2,}a(?: (?:(?:le|la|les|un|une|des|son|sa|ses|leur|leurs) |l['’])\\p{L}+)?(?:,| et| puis|, puis|, et) (?<f>(?!(?:puis|depuis|mais|jamais|parfois|toutefois|autrefois|quelquefois|désormais|assis|gris|avis|souris|Paris)${FIN_MOT})\\p{Ll}+is) (?=(?:son|sa|ses|le|la|les|l['’]|un|une|des|du|leur|leurs|ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|notre|votre|nos|vos)${FIN_MOT})`,
      "dgu",
    ),
    message: "Passé simple : à la 3e personne, ce verbe se termine par -t (il prit, il mit, il sortit). « Pris », « mis » sont la 1re ou la 2e personne (je pris, tu pris).",
    suggerer: (f) => [f.replace(/s$/u, "t")],
    confiance: "moyenne",
    exemples: {
      fautes: ["Julien se leva, pris son téléphone et se dirigea vers le garage.", "Elle entra et mis son manteau.", "Il s'approcha, saisis la poignée et tira.", "Le voisin entra et pris la parole.", "Elle posa son sac et mis la table."],
      justes: [
        "Julien se leva, prit son téléphone et se dirigea vers le garage.",
        "Il recula, pris de panique.",
        "Je me levai, pris mon téléphone.",
        "Il hésita, puis la porte s'ouvrit.",
        "Elle sourit, mais la porte resta close.",
        "Il a pris son téléphone.",
        "Tu te levas, pris ton sac.",
        "Il ferma la porte, pris d'un doute.",
        "Il compara les prix et les avis.",
      ],
    },
  },
  {
    id: "virgule_espace_apres_point",
    titre: "Espace manquante après la ponctuation",
    fiche: "espaces",
    famille: "typographie",
    motif: /(?<=[»”")\]])(?<f>[.!?…])(?=\p{Lu}\p{Ll})/dgu,
    message: "Il manque une espace après la ponctuation, avant la phrase suivante.",
    suggerer: (f) => [`${f} `],
    confiance: "haute",
    exemples: { fautes: ["Il a dit : « oui ».Puis il est parti."], justes: ["Il a dit : « oui ». Puis il est parti."] },
  },
];

const chercherListes = chercheur([...REGLES_TOURNURES, ...REGLES_HOMOPHONES]);

/** Signalements des règles Virgule sur un texte. `ignorees` : identifiants désactivés. */
export function analyserReglesVirgule(texte: string, ignorees: Set<string> = new Set()): Signalement[] {
  const res: Signalement[] = [];
  for (const r of REGLES_VIRGULE) {
    if (ignorees.has(r.id)) continue;
    r.motif.lastIndex = 0;
    for (const m of texte.matchAll(r.motif)) {
      // Passage fautif : le premier groupe nommé f, f2, f3, g, h ou i qui a trouvé quelque
      // chose (une règle à plusieurs branches en nomme un par branche), sinon tout le motif.
      const g = m.indices?.groups;
      const idx = g?.f ?? g?.f2 ?? g?.f3 ?? g?.g ?? g?.h ?? g?.i ?? m.indices?.[0];
      if (!idx) continue;
      const [debut, fin] = idx;
      const faute = texte.slice(debut, fin);
      res.push({
        debut,
        fin,
        famille: r.famille,
        regle: r.id,
        message: r.message,
        suggestions: r.suggerer(faute, m.groups ?? {}),
        lien: "",
        sources: ["virgule"],
        confiance: r.confiance,
      });
    }
  }
  // Listes de tournures et d'homophones : corrections figées, elles restent en tête face aux autres sources.
  for (const { regle: r, debut, fin, suggestions } of chercherListes(texte)) {
    if (ignorees.has(r.id)) continue;
    const proposees = suggestions.map((x) => memeCasse(texte.slice(debut, fin), x));
    res.push({ debut, fin, famille: r.famille, regle: r.id, message: r.message, suggestions: proposees, lien: "", sources: ["virgule"], confiance: r.confiance, prioritaire: proposees[0] });
  }
  return res.sort((a, b) => a.debut - b.debut);
}

/** Toutes les règles à motif : celles de ce fichier et les listes de tournures.ts et homophones.ts. */
export const TOUTES_REGLES: RegleVirgule[] = [...REGLES_VIRGULE, ...REGLES_TOURNURES, ...REGLES_HOMOPHONES];
