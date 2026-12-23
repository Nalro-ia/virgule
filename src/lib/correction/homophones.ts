// Homophones : mots qui se prononcent pareil et que seul le contexte départage.
// Comment ajouter un cas : voir l'en-tête de listes.ts.

import { AVOIR, FIN, SUJET, liste, type RegleListe } from "./listes.ts";

const NOMBRES = ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "vingt", "trente", "quarante", "cinquante", "cent"];
const NOMBRE = `(?:une|${NOMBRES.join("|")}|\\d+)`;
const valeur = (x: string) => (/^\d+$/.test(x) ? Number(x) : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 20, 30, 40, 50, 100][NOMBRES.indexOf(x.toLowerCase().replace("une", "un"))]);

/** Fin de phrase ou de proposition, sans mot après. */
const ARRET = "(?= *(?:[.,;:!?…)»]|$))";
/** Début de phrase, ou après une virgule. */
const TETE = "(?<=^|[.!?…;:,«(] ?)";
const PERSONNE_EST = "(?:infirmière|médecin|professeure?|institutrice|malade|morte|décédée|venue|partie|née|arrivée|rentrée|tombée|à la maison|à l'hôpital|au travail|fâchée|en colère|fatiguée|inquiète|gentille|sévère|enceinte|divorcée|mariée|retraitée|très gentille|très malade|très inquiète)";
const DUREE = "(?:secondes|minutes|heures|jours|semaines|mois|années|siècles)";

export const REGLES_HOMOPHONES: RegleListe[] = [
  liste(
    {
      id: "virgule_donc_ou_dont",
      titre: "« je suis malade dont je reste », « un ami donc je suis fier »",
      fiche: "constructions",
      famille: "grammaire",
      message: "« Donc » annonce une conséquence (je suis malade, donc je reste). « Dont » reprend un nom (un ami dont je suis fier).",
      confiance: "haute",
      exemples: {
        fautes: ["Le livre donc je parle est épuisé.", "Je suis malade dont je ne viens pas.", "Il pleut, dont je reste ici.", "C'est un ami donc je suis fier.", "Voilà le film donc tout le monde parle."],
        justes: ["Le chef écoute, donc je parle.", "Je suis malade donc je ne viens pas.", "C'est un ami dont je suis fier.", "La maladie dont il souffre est rare.", "C'est un ami, donc je suis fier de lui.", "C'est mon jour, donc on parle de moi."],
      },
    },
    [
      [`(?<=${TETE}(?:(?:le|la|les|cette|ce|ces) |l')\\p{L}+ )donc(?= (?:je parle|tu parles|il parle|elle parle|on parle|nous parlons|vous parlez|ils parlent|je parlais|tu parlais|il parlait|on parlait) (?:est|sont|était|étaient|a|ont|n'|ne|se)(?![\\p{L}]))`, "dont"],
      [`(?<=(?:suis|es|est|sommes|êtes|sont|étais|était|étaient) (?:très |trop |un peu |vraiment |déjà |en |pas )?(?:malades?|fatiguée?s?|absente?s?|occupée?s?|retard|prête?s?|pressée?s?|désolée?s?|contente?s?|libres?|seule?s?|tard|fermée?s?|inquiète?s?|inquiets?|jeunes?|tôt),? )dont(?= (?:j'|${SUJET} |c'est ))`, "donc"],
      [`(?<=${TETE}(?:il (?:pleut|pleuvait|neige|neigeait|fait \\p{L}+|faisait \\p{L}+)|c'est (?:fermé|trop tard|tard|fini|loin|trop cher|cher|bon|dimanche)),? )dont(?= (?:j'|${SUJET} |c'est ))`, "donc"],
      [`(?<=(?:c'est|voilà|voici|c'était) (?:un|une|le|la|mon|ma|ton|ta|son|sa|notre|votre|quelqu'un|des|les) ?\\p{L}* )donc(?= (?:je suis|tu es|il est|elle est|on est|nous sommes|vous êtes|ils sont|elles sont|j'étais|il était|elle était) (?:très |si |trop |vraiment |plutôt |assez )?(?:fi(?:er|ère)s?|contente?s?|amoureuse|amoureux|satisfaite?s?|responsables?|jaloux|jalouse|sûre?s?|capables?|membres?)${FIN})`, "dont"],
      [`(?<=(?:c'est|voilà|voici|c'était|connais|(?:ai|as|a) vu) (?:un|une|le|la|l'|mon|ma|des|les) ?\\p{L}+ )donc(?= (?:tout le monde|on|les gens|la presse|ils|elles) (?:parle|parlent|parlait|parlaient)(?: (?:souvent|beaucoup|tant|toujours|encore|partout))?${ARRET})`, "dont"],
    ],
  ),
  liste(
    {
      id: "virgule_dont_debut",
      titre: "« Dont je suis resté » en début de phrase pour « donc »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Une phrase commence rarement par « dont ». Pour une conséquence, on écrit « donc ».",
      confiance: "moyenne",
      exemples: { fautes: ["Il pleuvait. Dont je suis resté chez moi."], justes: ["Donc je suis resté chez moi.", "Dont acte.", "Un ami, dont je suis fier."] },
    },
    [[`(?<=^|[.!?…] )dont(?= (?:j'|(?:je|tu|on|nous|vous) ))`, "donc"]],
  ),
  liste(
    {
      id: "virgule_donc_dont_nombre",
      titre: "« trois enfants, donc deux filles » pour « dont »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Pour citer une partie d'un groupe, on écrit « dont » : trois enfants, dont deux filles.",
      confiance: "moyenne",
      exemples: { fautes: ["Il a trois enfants, donc deux filles."], justes: ["Il a trois enfants, dont deux filles.", "Nous sommes trois couples, donc six personnes.", "Il a trois jours, donc deux nuits de trop pour finir."] },
    },
    [
      [`(?<=(?<![\\p{L}\\d])(${NOMBRE}) (?!${DUREE})\\p{L}+,? )donc(?= (${NOMBRE}) (?!${DUREE}|fois)\\p{L}+${ARRET})`, (m) => (valeur(m[2]) < valeur(m[1]) ? "dont" : m[0])],
    ],
  ),
  liste(
    {
      id: "virgule_voire_2",
      titre: "« des jours, voir des semaines » pour « voire »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "« Voire » veut dire « et même » : des jours, voire des semaines. « Voir » est le verbe.",
      confiance: "haute",
      exemples: { fautes: ["C'est rare, voir même unique.", "Il faut attendre des jours, voir des semaines."], justes: ["Voir même un peu de soleil fait du bien.", "Il faut attendre des jours, voire des semaines.", "Après des jours, voir des amis fait du bien."] },
    },
    [
      ["(?<=, )voir(?= même(?! (?:si|le|la|les|un|une|des|ce|cette|mon|ma|mes)(?![\\p{L}])))", "voire"],
      ["(?<=^|[.!?…] )voir(?= même (?:très |tout à fait )?(?:impossible|dangereux|dangereuse|inutile|ridicule|absurde|pire|mieux|plus|moins))", "voire"],
      [`(?<=(?:secondes|minutes|heures|jours|semaines|mois|années|ans|centaines|dizaines|milliers|millions|mètres|kilomètres|euros),? )voir(?= (?:même )?(?:une |un |des |plusieurs |quelques |deux |trois |quatre |cinq |six |dix |\\d+ )(?:heures?|jours?|semaines?|mois|années?|ans|siècles?|dizaines|centaines|milliers|millions|milliards|kilomètres|euros)(?![\\p{L}]))`, "voire"],
    ],
  ),
  liste(
    {
      id: "virgule_faim_fin",
      titre: "« la faim du film », « à la faim du mois » pour « fin »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "La « fin » est le moment où une chose se termine. La « faim » est l'envie de manger.",
      confiance: "haute",
      exemples: { fautes: ["La fin lui donnait mal au ventre.", "C'est la faim du film.", "À la faim du mois, je n'ai plus rien."], justes: ["La fin lui donnait raison.", "C'est la fin du film.", "La faim du loup l'a poussé au village.", "Une faim de loup."] },
    },
    [
      ["(?<=(?:^|[^\\p{L}])la )fin(?= (?:(?:me|te|le|la|les|nous|vous) (?:tenaill|tortur|creus|rong)\\p{L}+|(?:me|te|lui|nous|vous|leur) (?:donn\\p{L}+ mal|tord\\p{L}* le ventre|creus\\p{L}+)|dans le monde))", "faim"],
      ["(?<=(?:^|[^\\p{L}])(?:la|une|en|sa|leur|cette|avant|vers) )faim(?= (?:du|de la|de l'|des|de|de cette|de ce|de notre) ?(?:mois|film|livre|roman|semaine|week-end|journée|matinée|soirée|année|match|repas|cours|séance|saison|vacances|réunion|histoire|jeu|spectacle|été|hiver|printemps|automne|travaux|contrat|siècle|phrase|texte|partie|voyage|concert|stage|conversation|discussion|série|épisode)(?![\\p{L}]))", "fin"],
    ],
  ),
  liste(
    {
      id: "virgule_mer_mere",
      titre: "« partir à la mère », « sa mer travaille »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "La « mer » est l'étendue d'eau salée. La « mère » est la maman. Le « maire » dirige la commune.",
      confiance: "haute",
      exemples: {
        fautes: ["Nous partons à la mère cet été.", "Sa mer est infirmière.", "La mère est démontée.", "Le mère de la ville a démissionné."],
        justes: ["Nous partons à la mer cet été.", "Il pense à la mère de Paul.", "La mère est calme avec ses enfants.", "Le Portugal et sa mer attirent les touristes.", "Il parle à la mère en été."],
      },
    },
    [
      ["(?<=(?:(?:par(?:s|t|tons|tez|tent|tir|tis|ti|tie|tira|tirons)|va|vais|vas|allons|allez|vont|aller|allés?|allées?|irai|irons|vacances|week-end|séjour|semaine|baigner|maison) (?:\\p{L}+ )?(?:à|vers) la|(?:près|loin|bord|au-dessus) de la|dans la|en pleine|face à la|vue sur la) )mère(?= (?:cet|cette|demain|en (?:été|août|juillet|juin|vacances|famille)|ce week-end|pendant|pour (?:les|nos|des) vacances|la semaine)(?![\\p{L}]))", "mer"],
      [`(?<=(?:(?:habit\\p{L}+|viv\\p{L}+|vit|log\\p{L}+|maison|hôtel|appartement|camping) (?:\\p{L}+ )?près de la|vacances à la|partons à la|vue sur la|baign\\p{L}+ dans la|nag\\p{L}+ dans la) )mère${ARRET}`, "mer"],
      ["(?<=(?:^|[^\\p{L}])la )mère(?= (?:est|était|sera|semble) (?:très |trop |un peu )?(?:démontée|houleuse|salée|d'huile|polluée|turquoise|à marée|déchaînée))", "mer"],
      [`(?<=(?:^|[^\\p{L}])sa )mer(?= (?:(?:est|était) ${PERSONNE_EST}|a (?:dit|appelé|travaillé|préparé|téléphoné|eu|fait|voulu|toujours)|travaille|travaillait|veut|voulait|lui|m'|me|t'|te|s'appelle|et son père|et sa sœur|et son frère)(?![\\p{L}]))`, "mère"],
      ["le mère(?= (?:de (?:la (?:ville|commune)|notre (?:ville|village|commune)|cette (?:ville|commune)|Paris|Lyon|Marseille|Bordeaux|Lille|Toulouse|Nantes|Nice)|du village|a (?:démissionné|inauguré|signé|annoncé|décidé|prononcé)))", "le maire"],
    ],
  ),
  liste(
    {
      id: "virgule_tant_temps_2",
      titre: "« je t'aime temps », « il fait beau tant »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "« Tant » veut dire « tellement » (je t'aime tant). Le « temps » passe, ou il est beau.",
      confiance: "haute",
      exemples: { fautes: ["Il est tant de partir.", "Il a temps mangé qu'il est malade.", "Je t'aime temps.", "Il fait beau tant aujourd'hui.", "Quel mauvais tant !"], justes: ["Il est tant de choses que j'ignore.", "Il a tant mangé.", "Je t'aime tant.", "Il fait beau temps.", "Il aime le temps passé.", "Il est beau, tant mieux."] },
    },
    [
      ["(?<=(?:^|[^\\p{L}])il (?:est|était|serait|fait|sera) (?:grand |plus que )?)tant(?= (?:de |d')(?:partir|rentrer|manger|dormir|agir|finir|changer|commencer|arrêter|y aller|aller|se |s'|penser|passer|réagir|lever|faire|prendre|dire|mettre))", "temps"],
      [`(?<=(?:^|[^\\p{L}])(?:j'|tu |il |elle |on |nous |vous |ils |elles )${AVOIR} )temps(?= \\p{L}+(?:é|i|u)(?![\\p{L}]))`, "tant"],
      [`(?<=(?:^|[^\\p{L}])(?:t'|l'|m'|les |vous |nous )(?:aime|aimes|aimais|aimait|ai aimée?|a aimée?) )temps${ARRET}`, "tant"],
      [`(?<=(?:me manques?|te manque|me manquez|me manquent|nous manques?|lui manque) )temps${ARRET}`, "tant"],
      ["(?<=(?:fait|faisait|fera|faire|quel|un|du|ce|le) (?:très |si )?(?:beau|mauvais|sale|gros) )tant(?! (?:mieux|pis|que|de|d'))", "temps"],
    ],
  ),
  liste(
    {
      id: "virgule_plutot_que_prevu",
      titre: "« il est parti plutôt que d'habitude » pour « plus tôt »",
      fiche: "plutot",
      famille: "orthographe",
      message: "« Plus tôt » (en deux mots) est le contraire de « plus tard ». « Plutôt » marque une préférence.",
      confiance: "haute",
      exemples: { fautes: ["Il est parti plutôt que d'habitude.", "Je me lève plutôt que toi le matin.", "Je préfère plus tôt le rouge."], justes: ["Il est parti plus tôt que d'habitude.", "Viens plutôt que lui.", "Je me couche plutôt que de travailler.", "Je préfère plus tôt dans la journée.", "Je préfère plutôt le rouge."] },
    },
    [
      ["plutôt(?= que (?:prévu|d'habitude|d'ordinaire|de coutume|les autres jours|la semaine dernière|la dernière fois|l'an dernier|l'année dernière)(?![\\p{L}]))", "plus tôt"],
      ["(?<=(?:lève|lèves|lever|levée?|couche|couches|coucher|couchée?|réveille|réveilles|réveillée?|arrive|arrives|arrivée?|part|pars|partie?|rentre|rentres|rentrée?) )plutôt(?= que (?:moi|toi|lui|elle|nous|vous|eux|elles) (?:le matin|le soir|ce matin|ce soir|hier|aujourd'hui|tous les jours))", "plus tôt"],
      ["(?<=préfèr(?:e|es|ent) )plus tôt(?= (?:le|la|les|l'|un|une|des|ce|cette|ne pas|rester|partir|manger|dormir|attendre|lire|marcher|ça|celui|celle)(?![\\p{L}])(?! (?:matin|soir|journée|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)))", "plutôt"],
      ["(?<=préfér(?:ons|ez|ais|ait|erais|erait) )plus tôt(?= (?:le|la|les|un|une|ne pas|rester|partir)(?![\\p{L}])(?! (?:matin|soir|journée)))", "plutôt"],
    ],
  ),
  liste(
    {
      id: "virgule_prets_a",
      titre: "« les invités sont près à manger » pour « prêts à »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "« Prêt à » veut dire « préparé pour » et s'accorde : ils sont prêts à manger.",
      confiance: "haute",
      exemples: { fautes: ["Les invités sont près à manger.", "Nous sommes près à partir."], justes: ["Les invités sont prêts à manger.", "Ils sont près de la gare.", "Ils sont près à près."] },
    },
    [
      ["(?<=(?:elles (?:sont|étaient|seront)) )près(?= à \\p{L}+(?:er|ir|re)(?![\\p{L}]))", "prêtes"],
      ["(?<=(?:sont|étaient|seront|sommes|étions) )près(?= à \\p{L}+(?:er|ir|re)(?![\\p{L}]))", "prêts|prêtes"],
    ],
  ),
  liste(
    {
      id: "virgule_sans_sens",
      titre: "« partir sens dire au revoir », « ça n'a pas de sans »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "« Sans » marque l'absence (sans dire un mot). Le « sens » est la signification ou la direction.",
      confiance: "haute",
      exemples: { fautes: ["Il s'en va sens dire au revoir.", "Cela n'a pas de sans.", "Tu as raison, sen doute."], justes: ["Il s'en va sans dire au revoir.", "Je sens venir la pluie.", "Cela n'a pas de sens.", "Le bon sens commande de partir.", "Les sans-abri ont froid."] },
    },
    [
      ["(?<!(?:je|tu|tous|toutes|plusieurs|quelques|leurs|nos|vos|le|les|des|du|de|bon|ce|ces|cinq|un|en|au|aux|mon|ton|son|mes|tes|ses|leur|me|te|ne|y|quel|même|autre|double|premier) |[mtl]')sens(?= (?:dire|savoir|faire|parler|doute|cesse|arrêt|attendre|vouloir|compter|toi|moi|lui|elle|eux|rien (?:dire|faire)|s'arrêter|se|me|te|le|la|même (?:dire|savoir|un)|aucun|aucune)(?![\\p{L}]))", "sans"],
      ["sen doute", "sans doute"],
      [`(?<=(?:pas de|pas|aucun|plus de|le bon|du bon|peu de) )sans${ARRET}`, "sens"],
      ["(?<=(?:un|le|en|dans (?:le|ce|un|quel|l'autre)) )sans(?= (?:unique|interdit|contraire|inverse|figuré|propre|large|giratoire))", "sens"],
    ],
  ),
  liste(
    {
      id: "virgule_sy_verbe",
      titre: "« il faut si habituer » pour « s'y habituer »",
      fiche: "constructions",
      famille: "grammaire",
      message: "« S'y » contient le pronom « y » (s'habituer à cela). « Si » marque une condition ou l'intensité.",
      confiance: "haute",
      exemples: { fautes: ["Si rendre à pied prend une heure.", "Il faut si habituer.", "On va si mettre tout de suite."], justes: ["Si elle s'y rend, préviens-moi.", "Il faut s'y habituer.", "Il est si habitué au bruit qu'il dort.", "Pour si peu, il se fâche."] },
    },
    [
      [`(?<=^|[.!?…] )si (rendre|habituer|mettre|installer|connaître|retrouver|opposer|intéresser|perdre|fier|promener|baigner)`, "s'y $1"],
      ["si (habituer|rendre|attendre|mettre|connaître|prendre|retrouver|installer|opposer|intéresser|perdre|fier|engager|remettre|faire|reprendre|tenir|promener|sentir|baigner)(?<=(?:faut|falloir|faudra|faudrait|va|vont|vais|peut|peuvent|doit|doivent|devrait|pour|de|à|veut|veulent|pourra|allait|sait|commence à|aime|voudrait) si \\p{L}+)", "s'y $1"],
    ],
  ),
  liste(
    {
      id: "virgule_quelle_nom",
      titre: "« je ne sais pas qu'elle robe mettre » pour « quelle »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Devant un nom, on écrit « quelle » : quelle robe, quelle heure. « Qu'elle » se remplace par « qu'il ».",
      confiance: "haute",
      exemples: { fautes: ["Je ne sais pas qu'elle robe mettre.", "Je me demande qu'elle heure il est."], justes: ["Je ne sais pas quelle robe mettre.", "Je crois qu'elle robotise tout.", "Je sais qu'elle mange."] },
    },
    [["qu'elle(?= (?:heure|robe|couleur|taille|raison|idée|voiture|chance|histoire|route|école|solution|sorte|ville|année|horreur|honte|joie|équipe|matière|langue|pointure|adresse|belle (?:journée|maison|surprise)|bonne (?:idée|surprise|nouvelle))(?![\\p{L}]))", "quelle"]],
  ),
  liste(
    {
      id: "virgule_ni_repete",
      titre: "« n'y ne dort », « n'y toi n'y moi » pour « ni »",
      fiche: "constructions",
      famille: "grammaire",
      message: "« Ni » relie deux négations (ni toi ni moi, il ne mange ni ne dort). « N'y » contient le pronom « y » (il n'y va pas).",
      confiance: "haute",
      exemples: { fautes: ["Elle ne mange n'y ne dort.", "Ce n'est la faute de personne, n'y toi."], justes: ["Elle ne mange ni ne dort.", "Il n'y va pas.", "Il n'y a ni toi ni moi."] },
    },
    [["n'y(?= (?:ne (?!\\p{L}+ (?:rien|pas))|n'|(?:moi|toi|l'un|l'autre)(?![\\p{L}])))", "ni"]],
  ),
  liste(
    {
      id: "virgule_la_participe",
      titre: "« elle là dit » pour « l'a dit »",
      fiche: "a-a",
      famille: "grammaire",
      message: "« L'a » contient le verbe avoir (elle l'a dit = elle l'avait dit). « Là » indique un lieu.",
      confiance: "haute",
      exemples: { fautes: ["Elle là dit.", "Il là fait hier."], justes: ["Elle l'a dit.", "Elle est là, dit-il.", "Il est là pour toi."] },
    },
    [
      ["(?<=(?:^|[^\\p{L}])(?:il|elle|on|qui|ne) )là(?= (?:dit|fait|vue?|prise?|mise?|eue?|lue?|perdue?|trouvée?|donnée?|acheté|mangé|cassé|laissée?|appelée?|demandé|déjà|toujours|jamais|bien (?:dit|fait|vu))(?![\\p{L}-]))", "l'a"],
      ["(?<=(?:^|[^\\p{L}])tu )là(?= (?:dit|fait|vue?|prise?|mise?|eue?|lue?|perdue?|trouvée?|donnée?|acheté|mangé|cassé|laissée?|appelée?)(?![\\p{L}-]))", "l'as"],
    ],
  ),
  liste(
    {
      id: "virgule_un_ou_deux_mots",
      titre: "« par fois », « sur tout », « bien tôt », « près que » en un seul mot",
      fiche: "mots-invariables",
      famille: "orthographe",
      message: "Ici, le mot s'écrit d'un seul tenant : parfois, surtout, bientôt, aussitôt, presque.",
      confiance: "haute",
      exemples: {
        fautes: ["Par fois je doute.", "Sur tout, ne dis rien.", "Il aime sur tout le chocolat.", "On se voit bien tôt.", "Bien tôt, il fera nuit.", "Aussi tôt arrivé, il est reparti.", "La salle est près que vide.", "Il a du talent, or mis son caractère.", "Ces livres si sont à moi."],
        justes: ["Parfois je doute.", "C'est dix euros par fois.", "Il règne sur tout le pays.", "Il est bien tôt pour manger.", "Il est arrivé aussi tôt que moi.", "Il est plus près que jamais du but.", "Ce livre si beau est à moi."],
      },
    },
    [
      [`${TETE}par fois(?=,| (?:je|j'|tu|il|elle|on|nous|vous|ils|elles|c'est|le|la|les|même)(?![\\p{L}]))`, "parfois"],
      ["(?<=(?:est|suis|sont|arrive|pleut|semble|peut|faut|oublie) )par fois", "parfois"],
      [`${TETE}sur tout(?=,| (?:ne|n'|pas|si|quand|que|pour|parce)(?![\\p{L}]))`, "surtout"],
      ["(?<=(?:aime|aimes|aimait|aimons|aiment|adore|adores|adorait|déteste) )sur tout", "surtout"],
      ["(?<=(?:mais|et) )sur tout(?= (?:pas|ne|n'|si|quand|parce)(?![\\p{L}]))", "surtout"],
      ["sur tout(?= pas(?![\\p{L}]))", "surtout"],
      [`(?<=(?:voit|verra|verrons|reverra|reviens|reviendrai|reviendra|dis|dit|à) )bien tôt${ARRET}`, "bientôt"],
      [`${TETE}bien tôt(?=,| (?:il|elle|on|nous|les|le|la|ce|c'est)(?![\\p{L}]))`, "bientôt"],
      [`${TETE}aussi tôt(?= (?:dit|fait|arrivée?s?|rentrée?s?|parti|partie|sortie?|levée?|terminée?|finie?|réveillée?|après|que (?:je|tu|il|elle|on|nous|vous|ils|elles)(?! (?:peux|peut|pourras?|voudras?|veux|veut)))(?![\\p{L}]))`, "aussitôt"],
      ["(?<!(?:plus|moins|aussi|trop|si|assez|tout|très) )près que(?= (?:tout|tous|toutes?|rien|vide|plein|pleine|finie?|jamais|toujours|pas|plus|impossible|personne|\\d+)(?![\\p{L}]))", "presque"],
      ["or mis(?= (?:le|la|les|un|une|mon|ma|mes|son|sa|ses|ton|ta|ce|cette|quelques|toi|moi|lui)(?![\\p{L}]))", "hormis"],
      ["((?:ces|ce|cet|cette) \\p{L}+) si(?= (?:sont|est|étaient|était|ne|me)(?![\\p{L}]))", "$1-ci"],
    ],
  ),
  liste(
    {
      id: "virgule_parce_que",
      titre: "« par ce que j'étais malade » pour « parce que »",
      fiche: "mots-invariables",
      famille: "orthographe",
      message: "« Parce que » (en deux mots) donne la raison. « Par ce que » veut dire « par la chose que » (surpris par ce que tu dis).",
      confiance: "moyenne",
      exemples: { fautes: ["Je suis resté par ce que j'étais malade.", "Il est tombé par ce que le sol glissait."], justes: ["Je suis resté parce que j'étais malade.", "Il est surpris par ce que tu dis.", "Il est intéressé par ce que j'ai vu."] },
    },
    [
      ["par ce qu(?:e (?=(?:j'(?:ai (?:mal|faim|soif|peur|froid|chaud|envie|besoin)|étais \\p{L}+)|je (?:suis|ne)|c'(?:est|était)|tu (?:es|n'as|ne)|nous sommes|vous êtes|(?:le|la|les|mon|ma|mes|son|sa) \\p{L}+ (?:est|était|sont|étaient|glisse|glissait|ne|n'))(?![\\p{L}]))|'(?=(?:il (?:pleut|pleuvait|neige|fait|faisait|y a|y avait|est|était|ne|n')|elle (?:est|était|ne|n')|on (?:est|était|n'))(?![\\p{L}])))", (m) => (/['’]$/.test(m[0]) ? "parce qu'" : "parce que ")],
    ],
  ),
  liste(
    {
      id: "virgule_corps",
      titre: "cou et coup, cœur et chœur, poing et point",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Le « cou » porte la tête, un « coup » se donne. On a mal au « cœur », on chante dans un « chœur ». On serre le « poing », on met un « point ».",
      confiance: "haute",
      exemples: {
        fautes: ["Il a une plaie au coup.", "Il a bu d'un cou.", "Elle porte une écharpe autour du coup.", "Il a mal au chœur.", "Je connais ce poème par chœur.", "C'est mon poing de vue.", "Il a mis un poing à la fin de la phrase.", "Il dort à points fermés."],
        justes: ["Il a une plaie au cou.", "Il a pris un coup.", "Il chante dans le chœur.", "Il lève le poing.", "Un point de suture.", "Il le tient par le cou.", "Il a eu un coup au cœur."],
      },
    },
    [
      [`(?<=(?:plaie|mal|douleurs?|collier|écharpe|foulard|sueur|boutons?|tatouage|bisou|bisous|pendue?|coupure|cicatrice|grain de beauté|chaîne|balle|mordue?|mordu) (?:au|autour du|autour de (?:son|mon|ton|leur)|dans le|sur le|pour (?:son|mon|ton)|à (?:son|mon|ton)) )coup(?=(?: *(?:[.,;:!?…)]|$)| (?:et|depuis|avec|qui|pour|car|parce)(?![\\p{L}])))`, "cou"],
      ["(?<=autour (?:du|de (?:son|mon|ton|leur)) )coup", "cou"],
      ["(?<=jambes à (?:son|mon|ton|leur) )coup", "cou"],
      [`(?<=(?:bu|avalé|vidé|vida|but|avala|parti|partie|arrêté|réveillé|disparu) (?:\\p{L}+ )?d'un (?:seul )?)cou${ARRET}`, "coup"],
      ["cou(?= (?:de (?:main|pied|foudre|fil|feu|poing|soleil|tête|barre|gueule|chance|théâtre|pouce|cœur|balai|vent|marteau|couteau|chaud|froid|fouet|grâce|maître|sifflet|téléphone)|dur|d'œil|d'État|d'envoi|d'éclat)(?![\\p{L}]))", "coup"],
      ["(?<=(?:mal au|mal de|par|de bon|de tout|de gaieté de|crise de|à contre|de tout (?:mon|son|ton|notre)|battements? de|coup de|haut-le-) ?)chœur", "cœur"],
      ["poings?(?= (?:de (?:vue|départ|repère|rencontre|suture|vente|chute|côté)|d'(?:interrogation|exclamation|eau|appui|honneur|ancrage)|final|commun|virgule|à la (?:fin|ligne)|faible|positif|négatif|important)(?![\\p{L}]))", (m) => m[0].replace(/poing/i, "point")],
      ["(?<=à )points(?= (?:fermés|liés))", "poings"],
      ["(?<=(?:serr(?:e|es|er|é|ait|ant)|lev(?:er|é|ait|ant)|lève) (?:le|les|son|ses|mes|mon) )point(s?)(?= *(?:[.,;:!?…]|$)| (?:et|de (?:rage|colère)|en signe)(?![\\p{L}]))", "poing$1"],
    ],
  ),
  liste(
    {
      id: "virgule_homophones_noms",
      titre: "Noms qui se prononcent pareil (seau et saut, pain et pin, champ et chant)",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Deux noms se prononcent pareil, mais n'ont pas le même sens : le reste de la phrase montre lequel écrire.",
      confiance: "haute",
      exemples: {
        fautes: [
          "Il a eu un amande de cent euros.", "On en parlera au cour de la semaine.", "Il raconte un compte aux enfants.", "Apporte un saut de peinture.", "Il a fait un sceau en parachute.", "J'ai un pair de gants.", "L'hauteur de ce livre est connu.", "Le balai de l'opéra était beau.", "Passe le ballet dans la cuisine.",
          "Le boulanger pétri le pain.", "J'ai acheté du pin à la boulangerie.", "Une forêt de pains.", "Il a l'aire fatigué.", "Il est à l'aire libre.", "Le signe nage sur le lac.", "C'est bon cygne.", "Il m'a fait cygne de la main.", "On fleurit la tombe de sa tente.", "On a dormi sous la tante.",
          "Un litre de lais.", "Les vaches sont dans le chant.", "Un champ de Noël.", "J'ai pécher un poisson.", "Il fait un jeune de trois jours.", "Le prêtre est devant l'hôtel de l'église.", "Cet emploi offre un davantage certain.", "Une bague en hors.", "Il a dit oui, hors il pensait non.", "Il est guéri, si non il serait resté au lit.",
        ],
        justes: [
          "Il a mangé une amande salée.", "La cour de récréation est vide.", "Il ouvre un compte aux enfants.", "Le saut de la rivière est dangereux.", "Il a apposé son sceau.", "Un pair de France siégeait.", "La hauteur du mur est de deux mètres.", "Le ballet commence à vingt heures.", "Une planche de pin.", "Le pain est cuit.",
          "La ville a l'aire de jeux la plus grande.", "Le signe noir sur la page est une virgule.", "La tente est à ma tante.", "Il est laid.", "Il apprend le chant.", "Le champ des possibles s'élargit.", "Il a péché par orgueil.", "Un jeune de dix-huit ans est arrivé.", "L'hôtel de la gare est complet.", "Il en veut davantage.", "Tout le monde est venu, hors mon frère.",
        ],
      },
    },
    [
      ["une? amande(?= (?:de (?:\\d+|cent|deux cents|trois cents|cinquante|mille|vingt|trente|\\p{L}+(?:-\\p{L}+)* euros)|pour (?:excès|stationnement|avoir)|forfaitaire|majorée)(?![\\p{L}]))", "une amende"],
      ["au cour(?= (?:de (?:la|l'|cette|ce|notre|son|sa) ?(?:semaine|journée|année|réunion|soirée|matinée|nuit|vie|partie|discussion|saison|été|hiver|mois|voyage|séjour|repas)|du (?:mois|temps|siècle|voyage|repas|match|séjour|week-end)|des (?:années|siècles|mois|jours|semaines|derniers|dernières|prochains|prochaines))(?![\\p{L}]))", "au cours"],
      ["au cour(?= de (?:danse|français|maths|musique|piano|yoga|sport|gym|judo|natation|dessin|chant|anglais)(?![\\p{L}]))", "au cours"],
      ["(?<=(?:racont\\p{L}+|lire|lit|lisait|lis) (?:un|des|les|le) )compte(s?)(?= (?:aux? |à (?:ses|mes|sa|ma|son|mon) ?)(?:enfants?|petits?|élèves|fille|fils|petits-enfants)| avant de (?:dormir|se coucher))", "conte$1"],
      ["saut(?= de (?:peinture|sable|glace|glaçons|plage|pop-corn|ciment|charbon|colle))", "seau"],
      ["sceau(?= (?:d'eau|de (?:peinture|sable|glace|glaçons|plage|ciment)))", "seau"],
      ["sceau(?= (?:en (?:parachute|longueur|hauteur)|à (?:l'élastique|la perche)|périlleux|dans le vide))", "saut"],
      ["un pair de(?= (?:gants|chaussures|lunettes|ciseaux|bottes|chaussettes|skis|baskets|boucles|sandales|jumelles|draps|claques)(?![\\p{L}]))", "une paire de"],
      ["l'hauteur(?= (?:de (?:ce|cet|cette|la) (?:livre|roman|article|film|texte|poème|chanson|lettre|message|crime|œuvre|pièce)|du (?:livre|roman|crime|texte|poème|message|vol|film)|principal|compositeur|a (?:écrit|publié|voulu|signé))(?![\\p{L}]))", "l'auteur"],
      ["balais?(?= (?:de (?:l'opéra|danseurs|danseuses)|classique|russe)(?![\\p{L}]))", (m) => m[0].replace(/balai/i, "ballet")],
      ["(?<=(?:cours|école|danseuses?|danseurs?|spectacle|chaussons) de )balai", "ballet"],
      ["(?<=(?:pass(?:e|es|er|é|ait) (?:le|un coup de)|coups? de|manche à|manche de) )ballet", "balai"],
      ["(?<=boulang(?:er|ère) )pétri(?= (?:le|la|les|sa|son|une|du)(?![\\p{L}]))", "pétrit"],
      ["(?<=(?:du|de|le|un|mon|son) )pin(?= (?:(?:à|de) la boulangerie|et (?:du|de la) (?:beurre|fromage|vin|jambon|confiture|lait)|complet|de mie|grillé|frais|au chocolat|de campagne|perdu|rassis)(?![\\p{L}]))", "pain"],
      ["(?<=(?:baguette|tranches?|miche|miettes?) de )pin", "pain"],
      ["(?<=(?:forêts?|pommes?|aiguilles?|planches?|bois|meubles?) (?:de|en|des) )pains?", (m) => (/s$/i.test(m[0]) || /forêts? de $/i.test(m.input.slice(0, m.index)) ? "pins" : "pin")],
      [`(?<=(?<!\\p{L})(?:${AVOIR}|avoir|ayant) )l'aire(?= (?!(?:de|d'|du|des|urbaine|la|est|et|à|en|où|qui)(?![\\p{L}]))\\p{L}| de (?:rien|dire|bien|penser|croire|s'|se|ne))`, "l'air"],
      ["(?<=à )l'aire(?= (?:libre|frais|ambiant))", "l'air"],
      ["(?<=(?:plein|courants? d'|bol d'|en l') ?)aire(?! (?:urbaine|de|d'))", "air"],
      ["(?<=mal à )l'aire", "l'aise"],
      ["signe(s?)(?= (?:nage|nagent|nageait|nageaient|sur le lac|sur l'étang))", "cygne$1"],
      ["(?<=lac des )signes", "cygnes"],
      [`(?<=(?:bon|mauvais) )cygne(?=(?: *(?:[.,;:!?…]|$)| (?:pour|du|que)(?![\\p{L}])))`, "signe"],
      ["(?<=(?:fait|faire|fais|faisait|font|fit|en|aucun|un) )cygne(?= (?:de (?:la main|tête|la tête|vie|croix|paix|fatigue|respect|protestation|faiblesse)|d'(?:amitié|accord|affection)|que|à)(?![\\p{L}]))", "signe"],
      ["(?<=(?:oncle et (?:ma|ta|sa|notre)|tombe de (?:ma|ta|sa|notre)|chez (?:ma|ta|sa|notre)|(?:fille|fils|mari|anniversaire|maison) de (?:ma|ta|sa|notre)) )tente", "tante"],
      ["(?<=(?:sous (?:la|une|ma|notre|sa)|plant(?:er|é|e|ons|ait) (?:la|une|ma|notre|sa)|mont(?:er|é|e|ons|ait) (?:la|une|ma|notre)|toile de) )tante", "tente"],
      ["(?<=(?:(?:litres?|verres?|bouteilles?|briques?|bols?|gouttes?|dents?) de|(?:café|chocolat|riz|thé|confiture) (?:au|de)) )(?:lais|laid|laie)", "lait"],
      ["(?<=(?:vaches?|moutons?|chevaux|cheval|tracteur|agriculteur|paysan|fermier|coquelicots|chèvres)(?: \\p{L}+){0,3} dans (?:le|les|son|ses|leur|leurs|un|des|mon) )chant", "champ"],
      ["chant(s?)(?= de (?:blé|maïs|bataille|tir|vision|mines|courses|coquelicots|colza|tournesols|patates|lavande|fleurs)(?![\\p{L}]))", "champ$1"],
      ["à tout bout de chant", "à tout bout de champ"],
      ["champ(s?)(?= (?:de Noël|d'oiseaux?|des (?:oiseaux|sirènes|cigales)|du coq)(?![\\p{L}]))", "chant$1"],
      ["(?<=(?:aller|allée?s?|vais|va|vas|vont|allons|partir|partie?s?) )péch(?:er|é)", "pêcher"],
      ["péch(?:er|é)(?= (?:un|une|des|du|la|le|les|deux|trois|quatre|quelques) (?:gros |petit |petits |beau |belle )?(?:poissons?|truites?|brochets?|carpes?|saumons?|sardines?|moules?|crabes?|crevettes?|thons?|anguilles?)(?![\\p{L}]))", (m) => (new RegExp(`(?<!\\p{L})${AVOIR} (?:déjà |bien )?$`, "iu").test(m.input.slice(0, m.index)) ? "pêché" : "pêcher")],
      ["(?<=(?:fait|faire|fais|suivi|suit|suivre|commence|commencé|observe|observé) (?:un|le|son) )jeune(?= (?:de (?:\\p{L}+|\\d+) (?:jours?|heures|semaines?)|intermittent|du ramadan|complet)(?![\\p{L}]))", "jeûne"],
      ["(?<=(?:devant|sur|derrière|au pied de|vers) )l'hôtel(?= de (?:l'église|la chapelle|la cathédrale))", "l'autel"],
      ["(?<=(?:un|cet|son|leur|grand|gros|principal|aucun|notre|mon) )davantage", "avantage"],
      ["(?<=(?:bague|chaîne|collier|médaille|montre|bracelet|bijoux?|cœur|alliance|boucles d'oreilles?|dent|lingot) en )hors", "or"],
      ["(?<=, )hors(?= (?:il|elle|on|je|nous|vous|ils|elles|tu|ce n'est|c'est)(?![\\p{L}]))", "or"],
      ["(?<=, )si non(?= (?:je|tu|il|elle|on|nous|vous|ils|elles|c'est|ça|le|la|les)(?![\\p{L}]))", "sinon"],
    ],
  ),
  liste(
    {
      id: "virgule_homophones_doute",
      titre: "Homophones à vérifier (le compte est bon, un seau d'eau)",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Ces deux mots se prononcent pareil et les deux sont possibles ici : vérifie le sens.",
      confiance: "moyenne",
      exemples: { fautes: ["Le comte est bon.", "Il a rempli un saut d'eau.", "Il joue avec son paire.", "La mère est agitée aujourd'hui.", "Le pot est sur le sceau."], justes: ["Le compte est bon.", "Un seau d'eau.", "La mère est calme avec ses enfants.", "Le comte de Monte-Cristo est un roman."] },
    },
    [
      [`(?<=${TETE}le )comte(?= est bon${ARRET})`, "compte"],
      ["(?<=(?:un|le|du|deux|des) )sauts?(?= d'eau)", (m) => (/s$/i.test(m[0]) ? "seaux" : "seau")],
      [`(?<=(?:mon|ton|son) )paire${ARRET}`, "père|pair"],
      ["(?<=(?:^|[^\\p{L}])la )mère(?= (?:est|était) (?:très |trop |un peu )?(?:agitée|froide|bleue|basse|haute|bonne)(?: (?:aujourd'hui|ce matin|ce soir|hier|cet été|en hiver|en été))? *(?:[.,!?]|$))", "mer"],
      [`(?<=(?:pots?|pelle|éponge|eau|serpillière) (?:\\p{L}+ ){0,3}(?:sur|dans) le )sceau${ARRET}`, "seau"],
    ],
  ),
];
