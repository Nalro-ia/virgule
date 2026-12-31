// Tournures fautives, expressions figées et mots pris l'un pour l'autre.
// Comment ajouter un cas : voir l'en-tête de listes.ts.

import { AVOIR, DET, DEVANT_VERBE, FIN, SUJET, liste, type RegleListe } from "./listes.ts";

/** Noms suivis d'un « que » complétif ou de temps : « l'idée que », « la fois que ». */
const COMPLETIVES =
  "(?:idée|preuve|certitude|impression|hypothèse|nouvelle|crainte|peur|possibilité|conviction|rumeur|théorie|thèse|condition|fois|sensation|croyance|chance|confirmation|information|annonce|affirmation|probabilité|promesse|supposition|garantie|vérité|fait|signe|moment|jour|jours|soir|matin|nuit|heure|heures|minute|minutes|seconde|secondes|semaine|semaines|mois|an|ans|an(?:née|nées)|temps|instant|époque|été|hiver|printemps|automne|week-end|dimanche|lundi|mardi|mercredi|jeudi|vendredi|samedi|raison|avis|espoir|souhait|vœu|malheur|bonheur|miracle|hasard|honte|dommage|problème|message|façon|manière|sorte|point|cas|risque)";
/** « C'est l'outil que », « Le livre que » (en tête de phrase) : le nom est repris par « que ». */
const AVANT_NOM = "(?:seule?s?|autres?|même|petite?s?|grande?s?|nouve(?:au|l|lle)s?|bonne?s?|première?s?|dernière?s?|premiers?|derniers?|vraie?s?|belles?|beaux?|gros(?:se)?|jeunes?|vieux|vieille|meilleure?s?)";
const NOM_REPRIS = `(?:(?:c'est(?: exactement| vraiment| juste| bien| pile| justement)?|c'était|ce sont|voilà|voici|(?:ai|as|a|avons|avez|ont) (?:trouvé|acheté|vu|lu|reçu|perdu|retrouvé|regardé|cherché)|cherche|connais) |(?:^|[.!?…] ))(?:${DET} |l')(?:${AVANT_NOM} )?(?!(?:${COMPLETIVES}|est|sont|était|a|ont|sais|sait|dit|croit) )\\p{L}+|(?<![\\p{L}])(?:celui|celle|ceux|celles|(?:la|une|des|les|cette|quelque) choses?)`;
/** Ce que l'on fait « de » quelque chose, une fois sorti de la phrase. */
const AVEC_DE = `(?:${AVOIR} (?:vraiment |tant |tellement |toujours |le plus |le moins |trop |très |si )?(?:besoin|envie|peur|honte|marre)|(?:parle|parles|parlons|parlez|parlent|parlais|parlait|parlerai|${AVOIR} (?:déjà |tant |souvent )?parlé)|(?:souviens|souvient|souvenons|souvenez|souviennent|souvenais|souvenait))`;

const PERSONNE = "(?:père|mère|frère|sœur|fils|fille|oncle|tante|cousin|cousine|ami|amie|amis|parents|patron|patronne|médecin|voisin|voisine|copain|copine|mari|femme|collègue|collègues|grand-mère|grand-père|enfant|enfants|client|clients|chef|directeur|directrice|professeur|avocat|banque|assurance)";
const VILLES = "(?:Paris|Lyon|Marseille|Toulouse|Nice|Nantes|Montpellier|Strasbourg|Bordeaux|Lille|Rennes|Reims|Toulon|Grenoble|Dijon|Angers|Nîmes|Brest|Limoges|Tours|Amiens|Metz|Besançon|Orléans|Rouen|Caen|Nancy|Avignon|Poitiers|Pau|Perpignan|Annecy|Dunkerque|Valenciennes|Bruxelles|Genève|Montréal|Québec|Londres)";
const contracter = (det: string) => ({ le: "au", les: "aux" })[det.trim().toLowerCase()] ?? `à ${det}`;

/** Adjectif en -ant que l'on confond avec le participe présent (« fatigant », « en fatiguant »). */
const ADJECTIF: Record<string, string> = {
  fatiguant: "fatigant", intriguant: "intrigant", provoquant: "provocant", convainquant: "convaincant", suffoquant: "suffocant",
  naviguant: "navigant", communiquant: "communicant", extravaguant: "extravagant", négligeant: "négligent", vaquant: "vacant",
};
const PARTICIPE: Record<string, string> = {
  fatigant: "fatiguant", provocant: "provoquant", convaincant: "convainquant", suffocant: "suffoquant", communicant: "communiquant",
  négligent: "négligeant", navigant: "naviguant", précédent: "précédant", influent: "influant", adhérent: "adhérant", différent: "différant",
};

/** « que » → « dont », « qu' » → « dont » suivi d'une espace. */
const dont = (m: RegExpExecArray) => (/['’]$/.test(m[0]) ? "dont " : "dont");

export const REGLES_TOURNURES: RegleListe[] = [
  liste(
    {
      id: "virgule_que_dont",
      titre: "« l'outil que j'ai besoin » pour « dont »",
      fiche: "constructions",
      famille: "grammaire",
      message: "On a besoin « de », on parle « de », on se souvient « de » quelque chose : le pronom est « dont » (l'outil dont j'ai besoin).",
      confiance: "haute",
      exemples: {
        fautes: ["C'est l'outil que j'ai besoin.", "Voilà le livre que je t'ai parlé.", "La personne que je te parle est absente.", "C'est la chose que j'ai le plus peur.", "Ce que j'ai besoin, c'est de calme.", "Fais ce que tu as envie.", "Le film donc je t'ai parlé passe ce soir."],
        justes: ["C'est l'outil dont j'ai besoin.", "J'ai dit à ma mère que j'avais peur.", "Le problème est que j'ai honte.", "Ma mère croit que j'ai peur.", "Il croit que j'ai besoin d'aide.", "Ce que j'ai besoin de savoir, c'est l'heure.", "C'est la première fois que j'ai peur.", "La vérité est que j'ai envie de partir.", "C'est la langue que je parle.", "C'est à lui que je parle.", "C'est l'idée que j'ai peur qui le gêne.", "Il pleut, donc je t'ai parlé."],
      },
    },
    [
      [`(?<=(?:${NOM_REPRIS}) )(?:(?:que|donc)(?= )|qu')(?= ?${DEVANT_VERBE}${AVOIR} (?:vraiment |tant |tellement |toujours |le plus |le moins |trop |très |si )?(?:besoin|envie|peur|honte|marre)${FIN})`, dont],
      [`(?<=(?:${NOM_REPRIS}) )(?:(?:que|donc)(?= )|qu')(?= ?(?:j'|${SUJET} )(?:(?:me|te|lui|leur|nous|vous) |[mt]')(?:ne )?(?:parle|parles|parlons|parlez|parlent|parlais|parlait|${AVOIR} (?:déjà |tant |souvent )?parlé)${FIN})`, dont],
      [`(?<=(?:${NOM_REPRIS}) )(?:(?:que|donc)(?= )|qu')(?= ?(?:je me|tu te|il se|elle se|on se|nous nous|vous vous) (?:souviens|souvient|souvenons|souvenez|souvenais|souvenait)${FIN})`, dont],
      [`(?<=(?:^|[\\s,])ce )(?:que(?= )|qu')(?= ?${DEVANT_VERBE}${AVOIR} (?:vraiment |le plus |tant |tellement )?(?:besoin|envie|peur|honte)${FIN})`, dont],
    ],
  ),
  liste(
    {
      id: "virgule_dont_que",
      titre: "« c'est de cela dont je parle » pour « que »",
      fiche: "constructions",
      famille: "grammaire",
      message: "« De » est déjà dit : « c'est de cela que je parle », ou bien « c'est ce dont je parle ».",
      confiance: "haute",
      exemples: {
        fautes: ["C'est de cela dont je parle.", "C'est de toi dont il s'agit."],
        justes: ["C'est de cela que je parle.", "C'est ce dont je parle.", "C'est de l'argent dont j'ai besoin.", "C'est de cet homme dont tu parles que vient l'idée."],
      },
    },
    [[`(?<=c'(?:est|était) (?:de (?:cela|ça|lui|toi|moi|nous|vous)|d'(?:elle|elles|eux)|(?:de |d')(?:ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|votre|vos|leur|leurs|un|une) \\p{L}+) )dont(?: (?=(?:il|elle|on|ils|elles) )|(?= (?:j'|(?:je|tu|nous|vous) )))(?![^.;!?]*(?<![\\p{L}])(?:que |qu'))`, (m) => (/ $/.test(m[0]) ? "qu'" : "que")]],
  ),
  liste(
    {
      id: "virgule_relatif_double",
      titre: "« la raison pour laquelle que », « là où que »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Deux mots de liaison à la suite : un seul suffit.",
      confiance: "haute",
      exemples: {
        fautes: ["La raison pour laquelle que je t'écris est simple.", "La manière dont laquelle il parle me gêne.", "C'est là où que j'habite.", "Quand bien même qu'il viendrait, je refuse."],
        justes: ["La raison pour laquelle je t'écris est simple.", "Où que j'habite, il me retrouve.", "Quand bien même il viendrait, je refuse."],
      },
    },
    [
      ["((?:pour|dans|sur|avec|par|sous) (?:lequel|laquelle|lesquels|lesquelles)) (?:que|dont)", "$1"],
      ["((?:pour|dans|sur|avec|par|sous) (?:lequel|laquelle|lesquels|lesquelles)) qu'(?=\\p{L})", "$1 "],
      ["dont (?:lequel|laquelle|lesquels|lesquelles)(?= (?:je|tu|il|elle|on|nous|vous|ils|elles) )", "dont"],
      ["là où que(?= (?:je|j'|tu|il|elle|on|nous|vous))", "là où"],
      ["quand bien même que", "quand bien même"],
      ["quand bien même qu'(?=\\p{L})", "quand bien même "],
    ],
  ),
  liste(
    {
      id: "virgule_interrogation_indirecte",
      titre: "« dis-moi qu'est-ce qui ne va pas », « je sais pas c'est quoi »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Question à l'intérieur d'une phrase : on écrit « ce qui », « ce que » ou « quel est » (dis-moi ce qui ne va pas).",
      confiance: "haute",
      exemples: {
        fautes: ["Dis-moi qu'est-ce qui ne va pas.", "Je sais pas c'est quoi le problème.", "Je sais pas c'est quoi."],
        justes: ["Qu'est-ce qui ne va pas ?", "C'est quoi le problème ?", "Il a demandé : « Qu'est-ce qui se passe ? »"],
      },
    },
    [
      ["(?<=(?:dis-moi|dites-moi|sais pas|sait pas|savez pas|savoir|demande|demandé|demandait|comprends pas|explique-moi|expliquez-moi) )qu'est-ce qui", "ce qui"],
      ["(?<=(?:sais|sait|savez|savent|savais|savait) (?:pas |même pas |plus ))c'est quoi le", "quel est le"],
      ["(?<=(?:sais|sait|savez|savent|savais|savait) (?:pas |même pas |plus ))c'est quoi la", "quelle est la"],
      ["(?<=(?:sais|sait|savez|savent|savais|savait) (?:pas |même pas |plus ))c'est quoi(?= *(?:[.,;!?]|$))", "ce que c'est"],
    ],
  ),
  liste(
    {
      id: "virgule_verbe_preposition",
      titre: "« ressembler son père », « remédier ce problème »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Ce verbe se construit avec « à » : ressembler à, téléphoner à, remédier à, subvenir à.",
      confiance: "haute",
      exemples: {
        fautes: ["Il faut remédier ce problème.", "Il faut subvenir les besoins de la famille.", "Il ressemble son père.", "Elle a téléphoné sa mère."],
        justes: ["Il faut remédier à ce problème.", "À qui ressemble son père ?", "Je me demande à quoi ressemble sa maison.", "Elle a téléphoné à sa mère."],
      },
    },
    [
      [`(remédi(?:er|e|é|ons|ez|ait|era|erait)|subven(?:ir|ait|u)|subvient|subviennent) (${DET}(?= )|l')`, (m) => `${m[1]} ${contracter(m[2])}`],
      [`(?<!(?:à|a) (?:qui|quoi|quel \\p{L}+) )(ressembl(?:er|e|es|ait|ais|aient|ent)(?: beaucoup| pas| plus| tellement| vraiment| trop| un peu)?|téléphon(?:er|é|e|es|ait|erai|era)) ((?:mon|ma|mes|ton|ta|tes|son|sa|ses|leur|leurs|notre|nos|votre|vos))(?= ${PERSONNE}(?![\\p{L}]))`, "$1 à $2"],
    ],
  ),
  liste(
    {
      id: "virgule_lui_aider",
      titre: "« je lui ai aidé » pour « je l'ai aidé »",
      fiche: "constructions",
      famille: "grammaire",
      message: "On aide quelqu'un (sans « à ») : je l'ai aidé, je les ai aidés.",
      confiance: "haute",
      exemples: { fautes: ["Je lui ai aidé à déménager.", "Il faut lui aider."], justes: ["Je l'ai aidé à déménager.", "Une aide lui a été versée.", "Je lui ai proposé mon aide."] },
    },
    [
      [`lui (${AVOIR})(?= aidé(?![\\p{L}]))`, "l'$1"],
      ["(?<=(?:faut|vais|va|vas|veux|veut|peux|peut|pour|de|allons|allez|dois|doit) )lui aider", "l'aider"],
    ],
  ),
  liste(
    {
      id: "virgule_sur_ville",
      titre: "« il habite sur Paris » pour « à Paris »",
      fiche: "constructions",
      famille: "grammaire",
      message: "On habite « à » une ville. « Sur Paris » est familier.",
      confiance: "moyenne",
      exemples: { fautes: ["Il habite sur Paris depuis dix ans.", "Nous vivons sur Lyon."], justes: ["Il habite à Paris.", "Il a écrit un livre sur Paris.", "Elle travaille sur Lyon et ses quartiers."] },
    },
    [[`(?<=(?:habit(?:e|es|ons|ez|ent|ais|ait|aient|er|é)|vi(?:s|t|vons|vez|vent|vais|vait|vre)|log(?:e|es|ent|er|eait)|résid(?:e|es|ent|er|ait)|(?:dém|emm)énag(?:e|es|ent|er|é)) )sur(?= ${VILLES}(?![\\p{L}-]))`, "à"]],
  ),
  liste(
    {
      id: "virgule_convenir_de",
      titre: "« nous avons convenu à un prix » pour « d'un prix »",
      fiche: "constructions",
      famille: "grammaire",
      message: "On convient « de » quelque chose avec quelqu'un : nous avons convenu d'un prix.",
      confiance: "haute",
      exemples: { fautes: ["Nous avons convenu à un prix."], justes: ["Nous avons convenu d'un prix.", "Ce prix a convenu à un acheteur."] },
    },
    [["(?<=convenue?s? )à une? (prix|accord|date|rendez-vous|rdv|horaire|montant|tarif|arrangement|loyer|heure)", (m) => `d'${m[0].slice(2)}`]],
  ),
  liste(
    {
      id: "virgule_plus_comme",
      titre: "« plus grand comme moi » pour « que moi »",
      fiche: "constructions",
      famille: "grammaire",
      message: "Après « plus », « moins » ou « aussi », la comparaison se fait avec « que ».",
      confiance: "haute",
      exemples: { fautes: ["Il est plus grand comme moi."], justes: ["Il est grand comme moi.", "Il est plus calme, comme moi.", "Rien de plus simple comme recette."] },
    },
    [["(?<=(?:suis|es|est|sommes|êtes|sont|était|étais|cours|court) (?:plus|moins|aussi) \\p{L}+ )comme(?= (?:moi|toi|lui|elle|nous|vous|eux|elles)(?![\\p{L}]))", "que"]],
  ),
  liste(
    {
      id: "virgule_adjectif_verbal",
      titre: "« un travail fatiguant » pour « fatigant »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "L'adjectif et le verbe s'écrivent différemment : un travail fatigant, un ton provocant ; mais « en fatiguant ses élèves ».",
      confiance: "haute",
      exemples: {
        fautes: ["C'est un travail fatiguant.", "Il est très convainquant.", "Son argument est peu convainquant et mal placé.", "Le personnel naviguant fait grève.", "Une chaleur suffoquante."],
        justes: ["C'est un travail fatigant.", "Il parle en fatiguant son public.", "Il a réussi en se fatiguant.", "Le bateau naviguant au large a coulé.", "Il est parti, provoquant la colère de tous."],
      },
    },
    [
      [`(?<!(?:en|en (?:se|le|la|les|me|te|nous|vous)|ne|se|ne se) )(${Object.keys(ADJECTIF).filter((x) => x !== "négligeant").join("|")})(s?)(?= *(?:[.;:!?…)»]|$)| (?:et|mais|car|pour)(?![\\p{L}]))`, (m) => ADJECTIF[m[1].toLowerCase()] + m[2]],
      [`(?<=(?:très|trop|si|plus|peu|assez|vraiment|est|sont|était|étaient|c'est) )(${Object.keys(ADJECTIF).join("|")})(s?)`, (m) => ADJECTIF[m[1].toLowerCase()] + m[2]],
      ["(?<=personnels? )naviguant(s?)", "navigant$1"],
      ["(?<=vases )communiquants", "communicants"],
      ["suffoquante(s?)", "suffocante$1"],
      ["convainquante(s?)", "convaincante$1"],
      ["provoquante(s?)", "provocante$1"],
    ],
  ),
  liste(
    {
      id: "virgule_participe_present",
      titre: "« en négligent ce détail » pour « négligeant »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Après « en », c'est le verbe : en négligeant, en provoquant, en convainquant. L'adjectif s'écrit autrement (négligent, provocant).",
      confiance: "haute",
      exemples: {
        fautes: ["En négligent ce détail, il a tout perdu.", "Le personnel est en grève, provocant des retards.", "Il a gagné en convaincant les électeurs."],
        justes: ["En négligeant ce détail, il a tout perdu.", "Ils négligent les détails.", "Un regard provocant.", "Il l'a dit en différent lieux."],
      },
    },
    [
      [`(?<=(?:^|[^\\p{L}])en )(${Object.keys(PARTICIPE).filter((x) => x !== "différent").join("|")})(?= (?:${DET} |l'|quelques |plusieurs ))`, (m) => PARTICIPE[m[1].toLowerCase()]],
      ["(?<=, )provocant(?= (?:un|une|des|la|le|les|de nombreux|de nombreuses|ainsi) )", "provoquant"],
    ],
  ),
  liste(
    {
      id: "virgule_paronymes",
      titre: "Mots pris l'un pour l'autre (effraction, différend, recouvré, balade)",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Deux mots se ressemblent, mais n'ont pas le même sens.",
      confiance: "haute",
      exemples: {
        fautes: [
          "Il a fait une infraction pour entrer dans la maison.", "Les voleurs sont entrés par infraction.", "Les frais afférant à ce dossier sont élevés.", "Le différent entre les deux voisins dure.", "Elle a recouvert la santé.", "Il a été pris en flagrant délire.",
          "Il l'a induit, ou plutôt enduit en erreur.", "Ce serpent est vénéneux.", "Un champignon venimeux.", "C'est un bon point de repaire.", "Un repère de brigands.", "Ils ont payé un lourd tribu.", "Nous partons en ballade.", "Une côte de popularité en baisse.", "Le golf du Mexique.",
          "La fosse sceptique déborde.", "On fait une pose café.", "La conjecture économique est mauvaise.", "Un danger éminent.", "Il a fait éruption dans la pièce.", "Un dessein animé.", "La période glacière.", "Il a jeté l'encre dans le port.", "Il a perpétué un crime.", "Une végétation luxurieuse.",
        ],
        justes: [
          "Il a commis une infraction.", "Un avis différent entre dans le débat.", "Elle a recouvert la table.", "Un champignon vénéneux.", "Un point de repère.", "Le repaire des brigands.", "Il chante une ballade.", "La côte est belle.", "Un terrain de golf.", "Il reste sceptique.", "Il garde la pose.",
          "Un professeur éminent.", "Une éruption volcanique.", "Il a dessiné à l'encre.", "Il perpétue la tradition.", "Une glacière pleine.",
        ],
      },
    },
    [
      ["(?<=(?:entr\\p{L}+|pénétr\\p{L}+|introdui\\p{L}+|vols?|cambriolages?)(?: dans \\p{L}+ \\p{L}+)? (?:par|avec) )infraction", "effraction"],
      ["infraction(?= pour (?:entrer|pénétrer|s'introduire))", "effraction"],
      ["(?<=s )afférant(?= (?:à|au|aux)(?![\\p{L}]))", "afférents"],
      ["afférant(s?)(?= (?:à|au|aux)(?![\\p{L}]))", "afférent$1"],
      ["afférante(s?)", "afférente$1"],
      ["(?<=(?:^|[^\\p{L}])(?:le|ce|leur|notre|votre|un) )différent(?= (?:entre|avec|opposant|qui (?:nous|les|vous|oppose))(?![\\p{L}]))(?! entre (?:dans|en|au|à)(?![\\p{L}]))", "différend"],
      ["(?<=(?:leurs|nos|vos|ces) )différents(?= (?:entre|avec) )", "différends"],
      [`(?<=${AVOIR} (?:enfin |vite |totalement |peu à peu |presque |jamais |déjà )?)recouvert(?= (?:la (?:santé|vue|parole|raison|mémoire|liberté)|l'(?:ouïe|usage|appétit)|ses (?:esprits|forces|sens|droits)))`, "recouvré"],
      ["recouvrir(?= (?:la (?:santé|vue|parole|raison|mémoire|liberté)|l'(?:ouïe|usage|appétit)|ses (?:esprits|forces|sens)))", "recouvrer"],
      ["flagrants? délires?", "flagrant délit"],
      ["enduire en erreur", "induire en erreur"],
      ["enduit(e?s?) en erreur", "induit$1 en erreur"],
      ["(?<=(?:serpents?|araignées?|scorpions?|vipères?|reptiles?|insectes?)(?: est| sont)? )vénéneu(x|ses?)", "venimeu$1"],
      ["(?<=(?:champignons?|plantes?|baies?|fleurs?|fruits?|feuilles?)(?: est| sont)? )venimeu(x|ses?)", "vénéneu$1"],
      ["points? de repaires?", (m) => m[0].replace(/repaire/i, "repère")],
      ["repère(s?)(?= (?:de|des) (?:brigands|pirates|voleurs|bandits|malfaiteurs|gangsters|truands|contrebandiers))", "repaire$1"],
      ["repère(s?)(?= aux (?:brigands|pirates|voleurs|bandits|malfaiteurs|contrebandiers))", "repaire$1"],
      ["(?<=(?:lourd|payer un|payé un|payent un|paient un|paie un) )tribu", "tribut"],
      ["(?<=(?:en|(?:faire|fait|faisons|font|belle|petite|grande|longue) (?:une|des|la)?) ?)ballade(s?)(?= *(?:[.,;!?]|$)| (?:en|à|dans|sur|avec|au|le long|hier|demain)(?![\\p{L}]))", "balade$1"],
      ["se ballader", "se balader"],
      ["(?<=(?:^|[^\\p{L}])(?:la|sa|une|leur|cette|en) )côte(?= de (?:popularité|confiance|amour)(?![\\p{L}]))", "cote"],
      ["golf(?= (?:du (?:Mexique|Lion|Morbihan|Bengale)|de (?:Gascogne|Guinée|Finlande|Saint-Tropez|Corinthe|Naples)|Persique))", "golfe"],
      ["(?<=(?:terrain|parcours|club|joueur|balle) de )golfe", "golf"],
      ["(?<=fosses? )sceptique(s?)", "septique$1"],
      ["(?<=(?:une|la|ma|petite) )pose(?= (?:café|déjeuner|cigarette|clope|repas|pipi)(?![\\p{L}]))", "pause"],
      ["(?<=(?:la|cette|une) )conjecture(?= (?:économique|actuelle|internationale|politique|difficile|mondiale))", "conjoncture"],
      ["(?<=(?:danger|départ|péril|conflit|retour) )éminent", "imminent"],
      ["(?<=(?:arrivée|mort|guerre|menace|attaque|catastrophe|sortie) )éminente", "imminente"],
      [`(?<=${AVOIR} fait )éruption(?= (?:dans|chez|sur|au|en))`, "irruption"],
      ["irruption(s?)(?= (?:volcanique|cutanée|solaire)s?)", "éruption$1"],
      ["desseins? animés?", (m) => m[0].replace(/dessein/i, "dessin")],
      ["(?<=(?:ère|période|époque|calotte|calottes) )glacière(s?)", "glaciaire$1"],
      ["(?<=(?:jet\\p{L}+|lev\\p{L}+) )l'encre(?= *(?:[.,;!?]|$)| (?:dans|au|à|devant|près))", "l'ancre"],
      [`(?<=${AVOIR} )perpétué(?= (?:un|une|des|ce|ces|cet|cette|le|les) (?:crime|crimes|meurtre|meurtres|attentat|attentats|vol|vols|massacre|massacres|délit|délits|agression|attaque))`, "perpétré"],
      ["perpétrer(?= (?:la|une|cette|le|les) (?:tradition|souvenir|mémoire|traditions|coutume|coutumes))", "perpétuer"],
      ["(?<=(?:végétation|forêts?|jungle|nature|plantes?) )luxurieuse(s?)", "luxuriante$1"],
      ["cession(s?)(?= (?:de formation|de rattrapage|d'examens?|parlementaire|extraordinaire))", "session$1"],
    ],
  ),
  liste(
    {
      id: "virgule_homophones_locutions",
      titre: "Le bon mot dans l'expression (coup de poing, tout compte fait, à jeun)",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Dans cette expression, c'est un autre mot qui se prononce pareil.",
      confiance: "haute",
      exemples: {
        fautes: [
          "Je n'ai pas le tant de venir.", "De temps en tant, il appelle.", "En temps que directeur, il décide.", "Il a mangé à sa fin.", "Il est mort de fin.", "Elle a le mal de mère en bateau.", "Des fruits de mère.", "Il a mal au dot.", "Il a reçu un coup de point.", "J'ai la chaire de poule.",
          "En chaire et en os.", "Tout conte fait, je reste.", "Un compte de fées.", "Il est parti sur le chant.", "Elle a perdu du pois.", "Des petits poids.", "Il est de mauvaise fois.", "C'est ma fois vrai.", "Une crise de foi.", "Du foi gras.", "Il a gardé son sans-froid.", "Ma mer est là.",
          "Je vous pris de m'excuser.", "Suite à votre appelle, je vous écris.", "Il a eu vend de l'affaire.", "Il est en perd de vitesse.", "L'affaire suit son court.", "Il pense que temps pis.", "Il a confiance en soit.", "Chacun pour soit.",
        ],
        justes: [
          "Il a tant de travail.", "En tant que directeur, il décide.", "En temps de guerre, tout change.", "Il est arrivé à ses fins.", "La mère est là.", "Un point de vue.", "Il a coupé court.", "Du bon poids.", "Il est de bonne foi.", "Une seule fois.", "Il a mal au foie.", "Je vous ai pris un café.",
          "Il appelle sa mère.", "Quoi qu'il en soit, il vient.", "La mer est calme.", "Il monta en chaire.", "Il était une fois un compte.", "En même temps, il rit.",
        ],
      },
    },
    [
      ["(?<=(?:pas|plus|peu|eu|avoir|prendre|prends|perdre|perdu|avez|tout) (?:le |de |du |un peu de )?)tant(?= (?:de|d')(?: ?)(?:venir|faire|lire|manger|finir|répondre|partir|voir|écrire|passer|parler|dormir|terminer|réfléchir|me|te|se|le|la|les|m'|t'|s'|l'|y|en))", "temps"],
      ["(?<=(?:de temps en|en même|tout le|pas le|la plupart du|passer du|passe du|perdu du|beaucoup de|peu de) )tant(?= *(?:[.,;!?]|$))", "temps"],
      ["de temps en tant|de tant en tant|de tant en temps", "de temps en temps"],
      ["en temps que(?= (?:directeur|directrice|responsable|parent|parents|client|cliente|chef|professeur|médecin|président|présidente|citoyen|femme|homme|père|mère|professionnel|salarié|employé|élève|étudiant|étudiante|joueur|locataire|propriétaire|tel|telle|bénévole|membre|représentant)(?![\\p{L}]))", "en tant que"],
      ["(?<!en )(?:temps|tan|tend) (pis|mieux)(?= *(?:[.,;!?]|$)| (?:pour|si)(?![\\p{L}]))", "tant $1"],
      ["(?<=(?:mang\\p{L}+|bu) à (?:sa|ma|ta|leur|notre|votre) )fin", "faim"],
      ["(?<=(?:mort|morte|morts|mourir|meurs|meurt|crève|crevé) de )(?:fin|fins)", "faim"],
      ["(?<=mal de |fruits? de |bords? de |bord de |au bord de la |niveau de la |au bord de |pleine |haute )mères?(?= *(?:[.,;!?]|$)| (?:en|et|à|au|pour|avec|sont|est|dans|cet|cette)(?![\\p{L}]))", "mer"],
      ["(?<=(?:^|[^\\p{L}])(?:ma|ta) (?:petite |pauvre )?)mer(?= (?:est|a|m'|me|te|et|va|dit|qui|était|avait|travaille|veut)(?![\\p{L}]))", "mère"],
      ["(?<=mal )au dot", "au dos"],
      ["(?<=(?:^|[^\\p{L}])coups? de )points?(?! (?:de|d'))", "poing"],
      ["(?<=(?:^|[^\\p{L}])la )(?:chaire|cher) de poule", "chair de poule"],
      ["en (?:chaire|cher) et en os", "en chair et en os"],
      ["tout (?:conte|comte) fait", "tout compte fait"],
      ["compte(s?) de fées?", "conte$1 de fées"],
      ["(?<=ren(?:d|ds|dre|du|dent|dez|dons) )(?:conte|comte)", "compte"],
      ["sur le chant(?= *(?:[.,;!?]|$)| (?:après|pour|et|par|sans)(?![\\p{L}]))", "sur-le-champ"],
      ["(?<=(?:perd\\p{L}*|pris|prend\\p{L}*|prendre) du )pois", "poids"],
      ["(?<=(?:^|[^\\p{L}])(?:des|les|de|aux) )petits poids(?= *(?:[.,;!?]|$)| (?:et|carottes|surgelés|frais))", "petits pois"],
      ["(?<=de (?:bonne|mauvaise) )fois", "foi"],
      ["ma fois(?= (?:oui|non|vrai|bien|très|assez|plutôt|c'|je|il|elle|on))", "ma foi"],
      ["(?<=(?:crises? de|mal au) )fois?", "foie"],
      ["fois? gras", "foie gras"],
      ["(?<=(?:son|mon|ton|leur|de|du|votre|notre) )(?:sans|cent)[- ]froid", "sang-froid"],
      ["(?<=(?:^|[^\\p{L}])je (?:vous|te|t') ?)pris(?= (?:de |d'))", "prie"],
      ["(?<=(?:^|[^\\p{L}])(?:un|votre|mon|ton|son|cet|quel|notre|bref) )appelle(?= *(?:[.,;!?]|$)| (?:de|d'|à|et|du|hier|téléphonique|ce|pour)(?![\\p{L}]))", "appel"],
      ["(?<=eu )vend(?= (?:de|d'|du|des)(?![\\p{L}]))", "vent"],
      ["(?<=en )perd(?= de (?:vitesse|temps|sens|repères))", "perte"],
      ["(?<=(?:suit|suivre|suivent|suivait|suivi|reprend|repris|reprendre) (?:son|leur) )courts?", "cours"],
      ["(?<=(?:pour|chez|sur|en|de|à) )soit(?= *(?:[.,;!?]|$))(?<!(?:qu'il|quoi qu'il|qu'elle|quelle|qu'on) en soit)", "soi"],
      ["(?<=(?:va|allait|coule|coulait) de )soit", "soi"],
      ["(?<=(?:qu'il en|quoi qu'il en) )(?:soi|soie|sois)", "soit"],
    ],
  ),
  liste(
    {
      id: "virgule_plutot_2",
      titre: "« il est plus tôt sympa » pour « plutôt »",
      fiche: "plutot",
      famille: "orthographe",
      message: "« Plutôt » (en un mot) marque une préférence ou veut dire « assez ». « Plus tôt » est le contraire de « plus tard ».",
      confiance: "haute",
      exemples: { fautes: ["Il est plus tôt sympa.", "Je préfère rester plus tôt que de sortir.", "C'est plus tôt une bonne idée."], justes: ["Il est arrivé plus tôt que prévu.", "Il est plutôt sympa.", "Il est plus tôt que je ne pensais.", "Lève-toi plus tôt."] },
    },
    [
      ["(?<=(?:est|suis|es|sont|était|étaient|c'est) )plus tôt(?= (?:un|une|sympa|bon|bonne|bien|mal|gentil|gentille|grand|grande|petit|petite|content|contente|calme|facile|difficile|rare|cher|chère|joli|jolie|beau|belle|drôle|timide|satisfait|satisfaite|simple|froid|chaud|agréable|intéressant|positif|négatif)(?![\\p{L}]))", "plutôt"],
      ["plus tôt(?= que (?:de |d')(?!habitude|ordinaire|usage|coutume|raison)(?!un |une ))", "plutôt"],
    ],
  ),
  liste(
    {
      id: "virgule_donc_dont",
      titre: "« la façon donc il parle » pour « dont »",
      fiche: "constructions",
      famille: "grammaire",
      message: "« Dont » relie la façon à ce qu'elle décrit (la façon dont il parle). « Donc » annonce une conséquence.",
      confiance: "haute",
      exemples: { fautes: ["La façon donc il parle me gêne."], justes: ["La façon dont il parle me gêne.", "C'est sa façon, donc il continue."] },
    },
    [[`(?<=(?:la|cette) (?:façon|manière) )donc(?= (?:j'|${SUJET} ))`, "dont"]],
  ),
  liste(
    {
      id: "virgule_locutions_figees",
      titre: "Expressions mal écrites (d'ores et déjà, à bon escient, hors pair)",
      fiche: "formes-fautives",
      famille: "orthographe",
      message: "Expression figée : elle s'écrit toujours de la même façon.",
      confiance: "haute",
      exemples: {
        fautes: [
          "C'est une histoire à dormir de bout.", "Il a agi à dépit du bon sens.", "Il a échappé belle.", "Je vous écris à l'attention de vous informer.", "J'ai affaire des courses.", "Il démarre au quart de tours.", "Nous sommes d'accords.", "Il a donné son accort.", "Il a payé en espèce.", "Il a répondu au tac-au-tac.",
          "C'est du pareil aux mêmes.", "Il les met sur le même pied d'estale.", "Il a relevé le défit.", "Dès fois, il pleut.", "Partez, sous peine de quoi il sera trop tard.", "Il vit au dépend de ses parents.", "C'est de mauvaise augure.", "Il l'a dit à tord.", "Il a tord.", "C'est d'or et déjà réglé.", "Une musicienne hors paire.",
          "Cela va de paire avec le reste.", "Il est rentré sain et sauve.", "En mon fort intérieur, je doute.", "Une bonne fois pour toute, arrête.", "Tout à chacun peut venir.", "Ça n'a rien avoir avec toi.", "Il va s'en dire que je viens.", "Il viendra s'en doute demain.", "Par acquis de conscience, je vérifie.",
          "Un verre plein à raz bord.", "En bonne et du forme.", "Il l'utilise à bonne escient.", "Il l'a remis en mains propre.", "De plein pied avec le jardin.", "Un espèce de gros chien.", "Il y a entre autre du pain.", "Il a tiré d'affaires son ami, au grand damne de tous.",
        ],
        justes: [
          "Il est debout.", "En dépit du bon sens.", "Il l'a échappé belle.", "Cette lettre est à l'attention de Paul.", "J'ai affaire à lui.", "Les accords sont signés.", "Il a eu tort.", "Il a trois tours d'avance.", "Une paire de gants.", "L'or est déjà vendu.", "Il va s'en occuper.", "Il s'en doute.", "Un acquis social.",
          "Une espèce de chien.", "Il en dépend de plus en plus.", "Il a avoir et devoir.", "Il fera cela dès que possible.", "Un défi.", "Entre autres choses.", "Une espèce rare.",
        ],
      },
    },
    [
      ["(?<=dormir )de bout", "debout"],
      ["à dépit(?= (?:de|du|des|d')(?![\\p{L}]))", "en dépit"],
      [`(?<!l'|\\p{L}l)(${AVOIR}) échappée? belle`, "l'$1 échappé belle"],
      ["à l'(?:attention|intention) de(?= (?:vous |te |nous |se |le |la |les |lui |leur |me )?\\p{L}{2,}(?:er|ir|re)(?: |[.,;]|$))(?! (?:Pierre|notre|votre|maire|père|mère|frère))", "dans l'intention de"],
      ["(?<=(?:j'ai|as|a|avons|avez|ont|avais|avait) )affaire(?= (?:des|une|le|les|la|mes|ses|tes|deux|plusieurs) )", "à faire"],
      ["(?<=au quart de )tours", "tour"],
      ["(?<=(?:suis|es|est|sommes|êtes|sont|étais|était|étions|étiez|étaient|serais|serait|être|pas|mettre|mis|fait|bien|tous|tombés?) )d'accords", "d'accord"],
      ["(?<=(?:un|mon|ton|son|votre|notre|leur|cet|d'|bon) ?)accort", "accord"],
      ["(?<=(?:pay|régl|rembours|vers)\\p{L}+ (?:\\p{L}+ ){0,3})en espèce", "en espèces"],
      ["(?:au|du) tac[- ]au[- ]tac(?<!du tac au tac)", "du tac au tac"],
      ["du pareil aux? mêmes?(?<!au même)", "du pareil au même"],
      ["pied[s]? d'estale?s?", "piédestal"],
      ["(?<=(?:un|ce|au|mon|son|du|grand|relev\\p{L}+ (?:le|un)|lanc\\p{L}+ (?:le|un)) )défit", "défi"],
      ["dès fois(?! que)", "des fois"],
      ["sous peine de quoi", "sans quoi"],
      ["aux? dép(?:end|ends|en)(?= (?:de|des|du|d')(?![\\p{L}]))", "aux dépens"],
      ["(bonne?|mauvaise?) augure(?<!(?:bon|mauvais) augure)", (m) => (/^b/i.test(m[1]) ? "bon augure" : "mauvais augure")],
      ["à tord", "à tort"],
      ["(?<=(?:^|[^\\p{L}])(?:ai|as|a|avons|avez|ont|avais|avait|aurais|avoir|eu|donné|donne) )tord", "tort"],
      ["(?:d'(?:or|ors|ore|hors)|dors|dore) et déjà", "d'ores et déjà"],
      ["hors paires?", "hors pair"],
      ["(?<=(?:va|vont|aller|allait|allant) )de paire?s?(?<!pair)", "de pair"],
      ["s(?:ain|aint|ein) et sau(?:ve|fs|ves|f)(?<!sain et sauf)", "sain et sauf|saine et sauve|sains et saufs"],
      ["saine et sauf", "saine et sauve"],
      ["du coq à l'âme", "du coq à l'âne"],
      ["par cœurs", "par cœur"],
      ["à bout de nerf", "à bout de nerfs"],
      ["(?<=longue )(?:halène|allaine|alène|haleines)", "haleine"],
      ["cercle vicié", "cercle vicieux"],
      ["(?<=(?:mon|ton|son|leur|notre|votre) )fort intérieur", "for intérieur"],
      ["une (bonne )?fois pour toute", "une $1fois pour toutes"],
      ["tout à chacun", "tout un chacun"],
      ["(?<=(?:rien|quelque chose|n'a rien|peu) )avoir(?= (?:avec|là-dedans|dans)(?![\\p{L}]))", "à voir"],
      ["(?<=(?:va|allait) )s'en dire", "sans dire"],
      ["s'en doute(?= (?:que|qu'|demain|bientôt|un|une|le|la|plus|pas|trop|raison|encore)(?![\\p{L}]))(?<!(?:il|elle|on|qui|ne|personne|nul|jamais) s'en doute)", "sans doute"],
      ["par acquis de conscience", "par acquit de conscience"],
      ["à raz bord", "à ras bord"],
      ["en bonne et (?:du|dûe|due?|dûes?) forme(?<!due forme)", "en bonne et due forme"],
      ["à bonne escient", "à bon escient"],
      ["en mains? propres?(?<!main propre|mains propres)", "en main propre"],
      ["de plein[- ]pied", "de plain-pied"],
      ["un espèce de", "une espèce de"],
      ["entre autre(?= *(?:[.,;:!?]|$)| (?:du|de|des|le|la|les|un|une|pour|par|à|au)(?![\\p{L}]))", "entre autres"],
      ["au grand (?:damne|dame|dan)", "au grand dam"],
      ["peu ou (?:proue|prout)", "peu ou prou"],
      ["(?:mise|mises|mis|mettre|met) à pieds", (m) => m[0].slice(0, -1)],
      ["(?<=(?:à vol|vol) )d'oiseaux", "d'oiseau"],
      ["sans dess?us dessous", "sens dessus dessous"],
      ["(?<=(?:^|[^\\p{L}]))de s'empirer", "d'empirer"],
      ["s'est empirée?", "a empiré"],
      ["se sont empiré(?:e?s)", "ont empiré"],
      ["s'est accaparée? (du |de la |de l'|des )", (m) => `a accaparé ${({ "du ": "le ", "de la ": "la ", "des ": "les " })[m[1].toLowerCase()] ?? "l'"}`],
    ],
  ),
  liste(
    {
      id: "virgule_il_ny_a",
      titre: "« il ny a plus » pour « il n'y a plus »",
      fiche: "ni-ny",
      famille: "orthographe",
      message: "« N'y » s'écrit avec une apostrophe : c'est « ne » suivi de « y » (il n'y a plus de pain).",
      confiance: "haute",
      exemples: {
        fautes: ["Il ny a plus de pain.", "Je ny arrive pas.", "On ny va jamais."],
        justes: ["Il n'y a plus de pain.", "Il est né à Ny, en Belgique.", "Je vis à NY."],
      },
    },
    [[`(?<=(?:^|[^\\p{L}])${SUJET} )ny(?= \\p{L})`, "n'y"]],
  ),
  liste(
    {
      id: "virgule_est_ce_question",
      titre: "« comment est ce qu'on fait ? » pour « est-ce »",
      fiche: "et-est",
      famille: "typographie",
      message: "Dans une question, « est-ce » prend un trait d'union.",
      confiance: "haute",
      exemples: {
        fautes: ["Comment est ce qu'on fait ?", "Pourquoi est ce si long ?", "Qui est ce qui vient ?"],
        justes: ["Comment est-ce qu'on fait ?", "Le comment est ce qui m'intéresse.", "Le pourquoi est ce que je cherche.", "Celui qui est ce que nous voulons devenir."],
      },
    },
    [["(?<=(?:^|[.!?…:;,«] ?)(?:comment|pourquoi|quand|qui|où|combien|à qui|de qui|avec qui|pour qui) )est ce(?= (?:que|qui|si) |  ?qu')", "est-ce"]],
  ),
  liste(
    {
      id: "virgule_gens_la",
      titre: "« ces gens la sont » pour « ces gens-là »",
      fiche: "formes-fautives",
      famille: "orthographe",
      message: "Pour désigner ce dont on parle, on écrit « -là » avec un trait d'union et un accent (ces gens-là, ce jour-là).",
      confiance: "haute",
      exemples: {
        fautes: ["Ces gens la sont gentils.", "Ce jour la, il pleuvait.", "À cette époque la, tout était simple."],
        justes: ["Ces gens-là sont gentils.", "Ces gens la connaissent bien.", "Ce jour, la pluie tombait.", "Ces gens, la plupart sont partis."],
      },
    },
    [
      ["(?<=(?:^|[^\\p{L}])ces )(gens|jours|personnes|choses|trucs|types|moments) la(?= *(?:[.,;:!?…]|$)| (?:ne |n'|sont|étaient|seront|ont |avaient|auront))", "$1-là"],
      ["(?<=(?:^|[^\\p{L}])(?:ce|cette) )(jour|soir|matin|moment|fois|époque|période|nuit|année|semaine|personne|chose|type|truc) la(?= *(?:[.,;:!?…]|$)| (?:ne |n'|est |était |sera |a |avait ))", "$1-là"],
    ],
  ),
  liste(
    {
      id: "virgule_jour_apres_midi",
      titre: "« demain après midi » pour « demain après-midi »",
      fiche: "formes-fautives",
      famille: "typographie",
      message: "Le moment de la journée s'écrit avec un trait d'union : demain après-midi. « Après midi » veut dire « passé midi ».",
      confiance: "moyenne",
      exemples: {
        fautes: ["Il vient demain après midi.", "Le rendez-vous est samedi après midi."],
        justes: ["Il vient demain après-midi.", "Il viendra après midi.", "Il est passé hier, après midi."],
      },
    },
    [["(?<=(?:hier|demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) )après midi", "après-midi"]],
  ),
  liste(
    {
      id: "virgule_plus_qu_a",
      titre: "« il ne reste plus qu'a finir » pour « qu'à »",
      fiche: "a-a",
      famille: "grammaire",
      message: "Devant un verbe à l'infinitif, « à » est une préposition et prend un accent (plus qu'à finir).",
      confiance: "haute",
      exemples: {
        fautes: ["Il reste plus qu'a finaliser le devis.", "Il ne reste qu'a signer.", "Tu n'as qu'a lui demander."],
        justes: ["Il reste plus qu'à finaliser le devis.", "Il gagne plus qu'a gagné son père.", "Le dîner qu'a préparé Paul est bon.", "Le souper qu'a servi le chef."],
      },
    },
    [
      ["(?<=(?:rest\\p{L}+(?: donc| maintenant| alors)?(?: plus)?|(?:n'ai|n'as|n'a|n'avons|n'avez|n'ont|n'y a|as|avez|y a)(?: plus)?) qu')a ((?:(?:me|te|se|le|la|les|lui|leur|nous|vous|y|en) |[mtsl]')?(?!(?:hier|fier|cher|entier|dernier|premier|papier|clair|noir|pair)(?![\\p{L}]))\\p{Ll}{2,}(?:er|ir|dre|tre|ire))", "à $1"],
    ],
  ),
  liste(
    {
      id: "virgule_avec_impatience",
      titre: "« avec impatiente » pour « avec impatience »",
      fiche: "paronymes",
      famille: "orthographe",
      message: "Après « avec », il faut le nom : avec impatience, avec patience. « Impatiente » est l'adjectif.",
      confiance: "haute",
      exemples: {
        fautes: ["J'attends ta réponse avec impatiente.", "Il écoute avec patiente."],
        justes: ["J'attends ta réponse avec impatience.", "Elle est impatiente.", "Il parle avec une patiente."],
      },
    },
    [["(?<=avec (?:beaucoup d'|grande |une grande |une certaine |tant d')?)impatientes?", "impatience"], ["(?<=avec (?:beaucoup de |grande )?)patiente", "patience"]],
  ),
  liste(
    {
      id: "virgule_ci_trait",
      titre: "« ci joint » pour « ci-joint »",
      fiche: "formes-fautives",
      famille: "typographie",
      message: "« Ci » est toujours relié au mot qui suit par un trait d'union : ci-joint, ci-inclus.",
      confiance: "haute",
      exemples: { fautes: ["Vous trouverez ci joint mon CV.", "La facture ci jointe est à régler."], justes: ["Vous trouverez ci-joint mon CV.", "Il a joint sa sœur."] },
    },
    [["ci (joint|jointe|joints|jointes|inclus|incluse|incluses)", "ci-$1"]],
  ),
];
