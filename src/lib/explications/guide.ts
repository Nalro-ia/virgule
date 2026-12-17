// Guide de grammaire de Virgule : fiches rédigées pour le projet (cahier des charges,
// 4.3 et 4.4). Chaque fiche explique une règle avec un exemple correct et un exemple
// fautif ; `explication()` choisit la fiche qui correspond à un signalement.

import type { Signalement } from "$lib/correction/signalement.ts";

export interface FicheGuide {
  id: string;
  titre: string;
  /** La règle, en deux ou trois phrases simples. */
  regle: string;
  correct: string[];
  fautif: string[];
  /** Moyen mnémotechnique ou vérification rapide. */
  astuce?: string;
}

export const GUIDE: FicheGuide[] = [
  {
    id: "a-a",
    titre: "a ou à",
    regle: "« a » est le verbe avoir (il a, elle a). « à » est une préposition : elle introduit un lieu, un moment, un complément.",
    correct: ["Il a beaucoup de travail.", "Je vais à Paris à midi."],
    fautif: ["Il à beaucoup de travail.", "Bonjour a tous."],
    astuce: "Remplace par « avait » : si la phrase garde son sens, écris « a ».",
  },
  {
    id: "ou-ou",
    titre: "ou ou où",
    regle: "« ou » sans accent marque un choix (ou bien). « où » avec accent indique le lieu ou le moment.",
    correct: ["Je ne sais pas où il est.", "Du thé ou du café ?"],
    fautif: ["Je ne sais pas ou il est."],
    astuce: "Si tu peux dire « ou bien », c'est « ou » sans accent.",
  },
  {
    id: "on-ont",
    titre: "on ou ont",
    regle: "« ont » est le verbe avoir à la 3ᵉ personne du pluriel (ils ont). « on » est un pronom sujet, comme « il ».",
    correct: ["Ils ont fini.", "On part demain."],
    fautif: ["Ils on fini.", "Ont part demain."],
    astuce: "Remplace par « avaient » : si ça marche, écris « ont ».",
  },
  {
    id: "son-sont",
    titre: "son ou sont",
    regle: "« sont » est le verbe être à la 3ᵉ personne du pluriel (ils sont). « son » est un déterminant possessif (son livre).",
    correct: ["Ils sont prévus pour lundi.", "Il a perdu son livre."],
    fautif: ["Ils son prévus pour lundi."],
    astuce: "Remplace par « étaient » : si ça marche, écris « sont ».",
  },
  {
    id: "ces-ses-cest",
    titre: "ces, ses, c'est, s'est",
    regle:
      "« ces » montre (ces livres-là), « ses » marque la possession (ses livres à lui). « c'est » veut dire « cela est ». « s'est » est le verbe être d'un verbe pronominal (il s'est trompé).",
    correct: ["C'est un plaisir.", "Il a oublié ses clés.", "Elle s'est trompée."],
    fautif: ["Ces un plaisir.", "Elle c'est trompée."],
    astuce: "« C'est » se remplace par « cela est » ; « s'est » se met à l'imparfait : « s'était ».",
  },
  {
    id: "ce-se",
    titre: "ce ou se",
    regle: "« se » accompagne un verbe pronominal (se demander, se tromper). « ce » accompagne un nom (ce chien) ou signifie « cela » (ce serait bien).",
    correct: ["Ce serait bien de se revoir.", "Ce chien aboie."],
    fautif: ["Se serait bien de se revoir."],
    astuce: "Devant un verbe, essaie « me » : « je me demande » → c'est « se ».",
  },
  {
    id: "sa-ca",
    titre: "sa ou ça",
    regle: "« sa » est un déterminant possessif devant un nom féminin (sa jambe). « ça » est un pronom, la forme courte de « cela ».",
    correct: ["Ça ira mieux demain.", "Elle a cassé sa montre."],
    fautif: ["Sa ira mieux demain."],
    astuce: "Si tu peux dire « cela », écris « ça ».",
  },
  {
    id: "quand-quant",
    titre: "quand, quant, qu'en",
    regle: "« quand » indique le moment. « quant à » signifie « en ce qui concerne ». « qu'en » est « que » suivi de « en ».",
    correct: ["Quant à moi, je reste ici.", "Quand viendras-tu ?"],
    fautif: ["Quand à moi, je reste ici."],
  },
  {
    id: "quel-que",
    titre: "quel que ou quelque",
    regle: "Devant le verbe être, on écrit « quel que » en deux mots, et « quel » s'accorde avec le sujet (quelle que soit la raison). « quelque » en un mot accompagne un nom.",
    correct: ["Quel que soit le prix.", "Quelles que soient les raisons.", "Quelques minutes."],
    fautif: ["Quelque soit le prix."],
  },
  {
    id: "mais-mes",
    titre: "mais, mes, mai",
    regle: "« mais » marque une opposition. « mes » est un possessif pluriel (mes amis). « mai » est le mois.",
    correct: ["Il a peur, mais il avance."],
    fautif: ["Il a peur, mai il avance."],
  },
  {
    id: "leur",
    titre: "leur ou leurs",
    regle: "Devant un verbe, « leur » est un pronom et ne prend jamais de s (je leur parle). Devant un nom, il s'accorde : leur maison, leurs amis.",
    correct: ["Je leur parle.", "Leurs amis sont là."],
    fautif: ["Je leurs parle.", "On a parlé de leurs apparence."],
  },
  {
    id: "tout",
    titre: "tout, tous, toute, toutes",
    regle: "Devant un nom, « tout » s'accorde avec ce nom : tout le jour, tous les jours, toute la semaine, toutes les semaines.",
    correct: ["Tous les jours.", "Toutes les semaines."],
    fautif: ["Tout les jours.", "Toute les semaines."],
  },
  {
    id: "gn",
    titre: "Accord dans le groupe nominal",
    regle: "Le déterminant, le nom et l'adjectif s'accordent ensemble, en genre (masculin, féminin) et en nombre (singulier, pluriel).",
    correct: ["Les dossiers sont prêts.", "Quelle belle journée !"],
    fautif: ["Les dossier sont prêts.", "Quel belle journée !"],
    astuce: "Après « les », « des », « ces », « mes »… le nom prend la marque du pluriel.",
  },
  {
    id: "conj-sujet",
    titre: "Accord du verbe avec son sujet",
    regle: "Le verbe se conjugue selon son sujet : je finis, tu peux, il a, nous allons, vous faites, ils allaient.",
    correct: ["Tu peux venir.", "Ils allaient au marché.", "Vous faites."],
    fautif: ["Tu peut venir.", "Ils allait au marché.", "Vous faite."],
    astuce: "Cherche le sujet en demandant « qui est-ce qui… ? » avant le verbe.",
  },
  {
    id: "et-est",
    titre: "et ou est",
    regle: "« est » est le verbe être (elle est partie). « et » relie deux mots ou deux idées (elle et lui).",
    correct: ["Elle est repartie aussitôt.", "Elle et sa sœur sont venues."],
    fautif: ["Elle et repartie aussitôt."],
    astuce: "Remplace par « était » : si la phrase garde son sens, écris « est ».",
  },
  {
    id: "plutot",
    titre: "plutôt ou plus tôt",
    regle: "« plus tôt » est le contraire de « plus tard ». « plutôt » marque une préférence ou veut dire « assez ».",
    correct: ["Nous sommes partis plus tôt que prévu.", "Je prendrai plutôt du thé.", "Il fait plutôt beau."],
    fautif: ["Nous sommes partis plutôt que prévu."],
    astuce: "Remplace par « plus tard » : si la phrase garde un sens, écris « plus tôt ».",
  },
  {
    id: "voie-voix",
    titre: "voie ou voix",
    regle: "La « voix » est le son qu'on émet en parlant ou en chantant. La « voie » est une route, un chemin, un moyen.",
    correct: ["Il a perdu sa voix.", "Parle à voix basse.", "La seule voie d'accès au refuge."],
    fautif: ["Il a perdu sa voie.", "La seule voix d'accès."],
    astuce: "Si tu peux dire « chemin », écris « voie ». Si c'est un son, écris « voix ».",
  },
  {
    id: "concordance",
    titre: "Concordance des temps",
    regle: "Quand le verbe principal est au passé, le futur devient conditionnel et le passé composé devient plus-que-parfait.",
    correct: ["Je pense qu'il viendra.", "Je pensais qu'il viendrait.", "Je pensais que tu avais compris."],
    fautif: ["Je pensais qu'il viendra.", "Je pensais que tu as compris."],
    astuce: "Mets la phrase au présent (« je pense qu'il viendra ») puis recule chaque verbe d'un cran dans le passé.",
  },
  {
    id: "negation",
    titre: "Ne pas oublier « ne »",
    regle: "À l'écrit, une négation a deux parties : « ne » (ou « n' ») et « pas, plus, rien, jamais, personne ». À l'oral, on oublie souvent « ne ».",
    correct: ["On n'a plus le temps.", "On ne supporte plus ce bruit."],
    fautif: ["On a plus le temps.", "On supporte plus ce bruit."],
    astuce: "Avec « on », le « n' » s'entend mal devant une voyelle : « on n'a » se prononce comme « on a ». Écris-le quand la phrase est négative.",
  },
  {
    id: "nombres",
    titre: "Écrire les nombres",
    regle: "« vingt » et « cent » prennent un s quand ils sont multipliés et terminent le nombre (quatre-vingts, deux cents), mais pas devant « mille » ni devant un autre nombre (quatre-vingt mille, deux cent trois). « mille » ne prend jamais de s.",
    correct: ["quatre-vingts euros", "quatre-vingt mille", "deux cents", "deux cent trois"],
    fautif: ["quatre-vingts mille", "deux cents mille", "milles euros"],
    astuce: "Le s ne reste que si « vingt » ou « cent » est le dernier mot du nombre.",
  },
  {
    id: "majuscules",
    titre: "Majuscules des institutions",
    regle: "Dans le nom d'un ministère, d'une direction ou d'un service, le mot générique reste en minuscule ; c'est le domaine qui prend la majuscule.",
    correct: ["le ministère de la Justice", "le ministère de la Culture"],
    fautif: ["le Ministère de la Justice"],
    astuce: "Le mot qui distingue cet organisme des autres prend la majuscule ; le mot commun (ministère) n'en prend pas.",
  },
  {
    id: "paronymes",
    titre: "Mots qui se ressemblent",
    regle: "Certains mots se prononcent presque pareil mais n'ont pas le même sens : mur (paroi) / mûr (à point) ; cour (espace) / court (pas long) ; résonner (un son) / raisonner (réfléchir) ; prémices (premiers signes) / prémisses (base d'un raisonnement) ; filtre (qui retient) / philtre (boisson magique) ; quoique (bien que) / quoi que (quelle que soit la chose) ; sitôt (aussitôt) / si tôt (de si bonne heure).",
    correct: ["Le vieux mur de pierre.", "Les cloches ont résonné.", "Quoiqu'il soit fatigué, il travaille."],
    fautif: ["Le vieux mûr de pierre.", "Les cloches ont raisonné.", "Quoi qu'il soit fatigué, il travaille."],
    astuce: "Remplace par un synonyme : « bien que » pour quoique, « aussitôt » pour sitôt, « réfléchir » pour raisonner.",
  },
  {
    id: "mots-invariables",
    titre: "Couleurs composées, nu, possible, ci-joint",
    regle: "Une couleur faite de deux mots s'écrit sans trait d'union et ne s'accorde pas (des vestes bleu marine). « nu » après le nom s'accorde sans trait d'union (pieds nus). « possible » après « le plus de » reste invariable. « ci-joint » en tête de phrase reste invariable.",
    correct: ["Des gants vert pomme.", "Il marche pieds nus.", "Le plus d'informations possible.", "Ci-joint les pièces."],
    fautif: ["Des gants vert-pomme.", "Il marche pieds-nus.", "Le plus d'informations possibles.", "Ci-joints les pièces."],
    astuce: "Pour « possible », ajoute mentalement « qu'il est possible » : le mot ne se rapporte pas au nom.",
  },
  {
    id: "ni-ny",
    titre: "ni ou n'y",
    regle: "« ni » relie deux négations (ni sel ni poivre). « n'y » est la négation suivie de « y » (je n'y vais pas).",
    correct: ["Il n'y a ni sel ni poivre.", "Je n'y pense plus."],
    fautif: ["Il n'y a ni sel n'y poivre."],
  },
  {
    id: "formes-fautives",
    titre: "Formes de verbes fautives",
    regle: "Certains verbes ont des formes irrégulières que l'on refait à tort sur le modèle des verbes réguliers.",
    correct: ["Vous faites, vous dites.", "Nous enverrons, il résout, ils croient, je courrai.", "Manges-en un peu."],
    fautif: ["Vous faisez, vous disez.", "Nous envoyerons, il résoud, ils croivent, je courirai."],
  },
  {
    id: "etre-avoir",
    titre: "Être ou avoir",
    regle: "Les temps composés se forment avec « avoir » pour la plupart des verbes (j'ai envoyé), avec « être » pour les verbes de mouvement et les verbes pronominaux (je suis venu, je me suis levé).",
    correct: ["Je vous ai envoyé le rapport."],
    fautif: ["Je vous est envoyé le rapport."],
  },
  {
    id: "ppas-etre",
    titre: "Participe passé avec être",
    regle: "Avec l'auxiliaire être, le participe passé s'accorde avec le sujet : il est parti, elle est partie, ils sont partis, elles sont parties.",
    correct: ["Elles sont parties tôt.", "Les colis sont livrés demain."],
    fautif: ["Elles sont parti tôt.", "Les colis sont livré demain."],
    astuce: "Demande « qui est-ce qui est… ? » : la réponse donne le genre et le nombre.",
  },
  {
    id: "ppas-avoir",
    titre: "Participe passé avec avoir",
    regle:
      "Avec l'auxiliaire avoir, le participe passé ne s'accorde jamais avec le sujet. Il s'accorde seulement avec le complément d'objet direct placé avant le verbe (souvent « que », « la », « les »).",
    correct: ["Les enfants ont mangé des pommes.", "Les fleurs que j'ai cueillies."],
    fautif: ["Les enfants ont mangés des pommes.", "Les fleurs que j'ai cueilli."],
    astuce: "Après « avoir », demande « quoi ? » : si la réponse vient avant le verbe, on accorde.",
  },
  {
    id: "ppas-infinitif",
    titre: "Participe passé (-é) ou infinitif (-er)",
    regle: "Après « avoir » ou « être », on met le participe passé (il a mangé). Après une préposition ou un autre verbe, on met l'infinitif (il va manger, avant de partir).",
    correct: ["Il a mangé trop vite.", "Elle va acheter du pain."],
    fautif: ["Il a manger trop vite.", "Elle va acheté du pain."],
    astuce: "Remplace par un verbe du 3ᵉ groupe, comme « prendre » : « il a pris » (participe), « il va prendre » (infinitif).",
  },
  {
    id: "ppas-pronominal",
    titre: "Participe passé des verbes pronominaux",
    regle:
      "Avec un verbe pronominal, on accorde le participe avec le pronom (se, nous, vous…) seulement s'il est complément d'objet direct. Quand il est complément indirect (parler à, plaire à, se permettre de), le participe reste invariable.",
    correct: ["Elles se sont levées.", "Ils se sont parlé.", "Elle s'est permis de partir."],
    fautif: ["Ils se sont parlés.", "Elle s'est permise de partir."],
    astuce: "Remplace « se » par « à soi » : « ils ont parlé à eux-mêmes » → pas d'accord.",
  },
  {
    id: "conditionnel-politesse",
    titre: "Conditionnel de politesse",
    regle: "Pour une demande polie, on emploie le conditionnel : je voudrais, j'aimerais (terminaison -ais). « Je voudrai » est un futur.",
    correct: ["Je voudrais un café.", "J'aimerais un renseignement."],
    fautif: ["Je voudrai un café.", "J'aimerai un renseignement."],
    astuce: "Remplace par « nous » : « nous voudrions » (conditionnel) ou « nous voudrons » (futur) ?",
  },
  {
    id: "chez-a",
    titre: "Chez ou à",
    regle: "On va « chez » une personne et « à » un lieu : chez le coiffeur, au salon de coiffure.",
    correct: ["Je vais chez le dentiste.", "Je vais au cabinet."],
    fautif: ["Je vais au dentiste."],
  },
  {
    id: "constructions",
    titre: "Constructions fautives courantes",
    regle:
      "Certains verbes se construisent sans préposition : pallier un manque, se rappeler quelque chose. D'autres tournures sont familières : « la faute à », « pour pas que ».",
    correct: ["Il faut pallier ce problème.", "Je me rappelle cette histoire.", "C'est la faute de Paul."],
    fautif: ["Il faut pallier à ce problème.", "Je m'en rappelle de cette histoire.", "C'est la faute à Paul."],
  },
  {
    id: "repetition",
    titre: "Répétition",
    regle: "Le même mot revient à quelques mots d'intervalle. Un synonyme, un pronom ou une phrase reformulée rendent le texte plus agréable.",
    correct: ["Le jardin est beau. On y trouve des fleurs."],
    fautif: ["Le jardin est beau. Dans le jardin, il y a des fleurs."],
    astuce: "Clic droit sur le mot → Synonymes.",
  },
  {
    id: "phrase-longue",
    titre: "Phrase longue",
    regle: "Une phrase très longue se lit difficilement. La couper en deux, à l'endroit d'un « et », d'un « mais » ou d'un « car », la rend plus claire.",
    correct: ["Il est parti tôt. Il voulait éviter les bouchons."],
    fautif: ["Il est parti tôt parce qu'il voulait éviter les bouchons qui, à cette heure-là, bloquent toute la ville et rendent le trajet interminable."],
  },
  {
    id: "verbe-conjugue",
    titre: "Un verbe conjugué est attendu",
    regle: "Après un pronom sujet (je, tu, il, ils…) ou une négation (ne le…), il faut un verbe conjugué, pas un nom, une préposition ou un participe passé.",
    correct: ["Je te conseille de partir tôt.", "Personne ne le crut."],
    fautif: ["Je te conseil de partir tôt.", "Personne ne le cru."],
  },
  {
    id: "subjonctif",
    titre: "Bien que, pour que… + subjonctif",
    regle: "Après « bien que, quoique, pour que, afin que, avant que, sans que, à moins que », le verbe se met au subjonctif.",
    correct: ["Bien qu'il fasse nuit.", "Pour que tu puisses venir."],
    fautif: ["Bien qu'il fait nuit.", "Pour que tu peux venir."],
  },
  {
    id: "imperatif",
    titre: "L'impératif : donne, donnes-en",
    regle: "À l'impératif, les verbes en -er n'ont pas de s (donne, pense, va). On ajoute un s devant « en » et « y » pour la liaison.",
    correct: ["Cueille ces fleurs.", "Donnes-en un.", "Penses-y.", "Vas-y."],
    fautif: ["Cueilles ces fleurs.", "Donne-en un.", "Va-y."],
  },
  {
    id: "passe-simple",
    titre: "Le passé simple : il prit, je pris",
    regle:
      "Au passé simple, les verbes en -ir, -re et -oir se terminent par -s aux deux premières personnes (je pris, tu pris) et par -t à la troisième (il prit, elle mit, il sortit). Dans un récit à la 3e personne, tous les verbes de la suite prennent -t.",
    correct: ["Julien se leva, prit son téléphone et sortit.", "Je me levai et pris mon sac."],
    fautif: ["Julien se leva, pris son téléphone.", "Elle entra et mis son manteau."],
  },
  {
    id: "mode-apres-que",
    titre: "Après que + indicatif",
    regle: "« Après que » est suivi de l'indicatif, car l'action a eu lieu. À l'inverse, « avant que » demande le subjonctif.",
    correct: ["Après qu'il est parti.", "Avant qu'il parte."],
    fautif: ["Après qu'il soit parti."],
  },
  {
    id: "pleonasme",
    titre: "Pléonasme",
    regle: "Un pléonasme répète une idée déjà contenue dans un mot : « collaborer ensemble », « monter en haut ». Le mot en trop peut être retiré.",
    correct: ["Nous allons collaborer sur ce projet."],
    fautif: ["Nous allons collaborer ensemble sur ce projet."],
  },
  {
    id: "doublon",
    titre: "Mot répété",
    regle: "Le même mot apparaît deux fois de suite, souvent par erreur de frappe.",
    correct: ["Je vais au cinéma demain."],
    fautif: ["Je vais au cinéma demain demain."],
  },
  {
    id: "espaces",
    titre: "Espaces et ponctuation",
    regle:
      "En français : pas d'espace avant la virgule et le point, une espace après. Une espace (insécable si possible) avant les deux-points, le point-virgule, le point d'interrogation et le point d'exclamation.",
    correct: ["Bonjour, comment vas-tu ?", "Il dit : oui."],
    fautif: ["Bonjour , comment vas-tu?", "Il dit:oui."],
  },
  {
    id: "orthographe",
    titre: "Mot inconnu",
    regle: "Ce mot ne figure pas dans le dictionnaire : faute de frappe, accent manquant, ou mot rare. Si le mot est juste (nom propre, terme de métier), ajoute-le au dictionnaire personnel.",
    correct: ["Une erreur de calcul."],
    fautif: ["Une erreure de calcul."],
  },
];

const PAR_ID = new Map(GUIDE.map((f) => [f.id, f]));

/** Correspondances règle de Grammalecte → fiche, de la plus précise à la plus générale. */
const CORRESPONDANCES: { fiche: string; regle?: RegExp; extrait?: RegExp }[] = [
  // Règles Virgule.
  { fiche: "ce-se", regle: /^virgule_ce_serait$/ },
  { fiche: "ou-ou", regle: /^virgule_ou_relatif$/ },
  { fiche: "a-a", regle: /^virgule_a_/ },
  { fiche: "ppas-pronominal", regle: /^virgule_(participe_pronominal|permis_de|pronominal_pluriel|pronominal_corps)$/ },
  { fiche: "et-est", regle: /^virgule_et_(?:est|est_sujet|entre)$/ },
  { fiche: "ou-ou", regle: /^virgule_ou_(?:choix|lieu)$/ },
  { fiche: "plutot", regle: /^virgule_plus_tot$/ },
  { fiche: "paronymes", regle: /^virgule_(?:mur|court|resonner|raisonner|premices|premisses|filtre|philtre|quoique|si_tot)$/ },
  { fiche: "mots-invariables", regle: /^virgule_(?:couleur_trait|nu|possible|ci_joint)$/ },
  { fiche: "ppas-avoir", regle: /^virgule_(?:invariables_avoir|en_ppas)$/ },
  { fiche: "conj-sujet", regle: /^virgule_beaucoup_de_temps$/ },
  { fiche: "voie-voix", regle: /^virgule_voi[ex]$/ },
  { fiche: "quand-quant", regle: /^virgule_quen_a$/ },
  { fiche: "ppas-avoir", regle: /^virgule_combien_ppas$/ },
  { fiche: "concordance", regle: /^virgule_concordance$/ },
  { fiche: "concordance", regle: /^virgule_si_(?:conditionnel|futur)$/ },
  { fiche: "subjonctif", regle: /^virgule_bien_que_indicatif$/ },
  { fiche: "imperatif", regle: /^virgule_imperatif_s$/ },
  { fiche: "passe-simple", regle: /^virgule_passe_simple_is$/ },
  { fiche: "mots-invariables", regle: /^virgule_demi(?:e|_trait)$/ },
  { fiche: "gn", regle: /^virgule_de_tel$|^virgule_quantite_pluriel$|^virgule_types_pluriel$|^virgule_suivants$/ },
  { fiche: "ppas-avoir", regle: /^virgule_avoir_eut$/ },
  { fiche: "orthographe", regle: /^virgule_(?:age|evidemment)$/ },
  { fiche: "paronymes", regle: /^virgule_(?:de_par|partir_de)$/ },
  { fiche: "gn", regle: /^virgule_un_certain$/ },
  { fiche: "ppas-etre", regle: /^virgule_(?:ppas_sujet_feminin|accord_sujet)$/ },
  { fiche: "conj-sujet", regle: /^virgule_(?:la_plupart|inversion_pluriel)$/ },
  { fiche: "paronymes", regle: /^virgule_(?:pret_pres|cour_cours|sense|sitot|quoi_que)$/ },
  { fiche: "quel-que", regle: /^virgule_quelque_adj$/ },
  { fiche: "pleonasme", regle: /^virgule_avere$/ },
  { fiche: "constructions", regle: /^virgule_(?:rappeler_de|saurais_gre)$/ },
  { fiche: "ppas-avoir", regle: /^virgule_cod_avant_pluriel$/ },
  { fiche: "negation", regle: /^virgule_ne_oublie$/ },
  { fiche: "nombres", regle: /^virgule_vingt_mille$/ },
  { fiche: "majuscules", regle: /^virgule_ministere$/ },
  { fiche: "ni-ny", regle: /^virgule_ni_ny$/ },
  { fiche: "ppas-etre", regle: /^virgule_(prisent|et_moi_sommes)$/ },
  { fiche: "ppas-infinitif", regle: /^virgule_ete_infinitif$/ },
  { fiche: "tout", regle: /^virgule_toutes_feminin$|^virgule_toute_une$/ },
  { fiche: "formes-fautives", regle: /^virgule_barbarismes$/ },
  { fiche: "conditionnel-politesse", regle: /^virgule_conditionnel/ },
  { fiche: "chez-a", regle: /^virgule_chez_le$/ },
  { fiche: "constructions", regle: /^virgule_(en_rappeler_de|pallier_a|faute_de|pour_pas_que)$/ },
  { fiche: "pleonasme", regle: /^virgule_pleonasme$/ },
  { fiche: "orthographe", regle: /^virgule_mots_rares$/ },
  { fiche: "espaces", regle: /^virgule_espace/ },
  { fiche: "repetition", regle: /^virgule_repetition$/ },
  { fiche: "phrase-longue", regle: /^virgule_phrase_longue$/ },
  // Homophones repérés par le mot fautif, quelle que soit la règle.
  { fiche: "a-a", extrait: /^[aà]$/i },
  { fiche: "ou-ou", extrait: /^o[uù]$/i },
  { fiche: "on-ont", regle: /conf_ont|conj_on\b|conj_on_/ },
  { fiche: "on-ont", extrait: /^(on|ont)$/i },
  { fiche: "son-sont", extrait: /^(son|sont)$/i },
  { fiche: "sa-ca", extrait: /^(sa|ça|ca)$/i },
  { fiche: "leur", extrait: /^leurs?$/i },
  { fiche: "ces-ses-cest", regle: /ces_ses|c_s_verbe|c_est/ },
  { fiche: "ces-ses-cest", extrait: /^(ces|ses|c'est|c’est|s'est|s’est)$/i },
  { fiche: "ce-se", regle: /se_ceux_ce|conf_ce_se/ },
  { fiche: "ce-se", extrait: /^(ce|se)$/i },
  // Mémoire statistique : la fiche dépend du mot (les homophones sont pris plus haut).
  { fiche: "et-est", regle: /^ngrammes$/, extrait: /^(et|est)$/i },
  { fiche: "tout", regle: /^ngrammes$/, extrait: /^tou(t|s|te|tes)$/i },
  { fiche: "ppas-infinitif", regle: /^ngrammes$/, extrait: /(é|ée|és|ées|er)$/i },
  { fiche: "gn", regle: /^ngrammes$/ },
  { fiche: "quand-quant", regle: /quant_quand/ },
  { fiche: "quel-que", regle: /quel_que/ },
  { fiche: "mais-mes", regle: /mai_mais/ },
  { fiche: "tout", regle: /gn_tout|gn_toute|gn_tous/ },
  { fiche: "leur", regle: /leurs?_/ },
  { fiche: "etre-avoir", regle: /conj_je__b3|être_avoir|etre_avoir/ },
  { fiche: "ppas-infinitif", regle: /ppas_avoir__|ppas_être_confusion|ppas_n_m_t_l_avoir|infi_|conf_de_vconj/ },
  { fiche: "ppas-avoir", regle: /ppas_.*avoir|ppas_.*COD/ },
  { fiche: "ppas-etre", regle: /ppas_/ },
  { fiche: "verbe-conjugue", regle: /non_verbe/ },
  { fiche: "conj-sujet", regle: /conj_/ },
  { fiche: "mode-apres-que", regle: /vmode_après/ },
  { fiche: "gn", regle: /gn_/ },
  { fiche: "pleonasme", regle: /pleo/ },
  { fiche: "doublon", regle: /^doublon$/ },
  { fiche: "espaces", regle: /^typo_|^esp_/ },
  { fiche: "orthographe", regle: /^ortho$/ },
];

/** Fiche du guide qui explique ce signalement, ou `null`. `extrait` : le passage fautif. */
export function explication(s: Pick<Signalement, "regle">, extrait: string): FicheGuide | null {
  const mot = extrait.trim();
  for (const c of CORRESPONDANCES) {
    if (c.regle && !c.regle.test(s.regle)) continue;
    if (c.extrait && !c.extrait.test(mot)) continue;
    return PAR_ID.get(c.fiche) ?? null;
  }
  return null;
}

export function fiche(id: string): FicheGuide | undefined {
  return PAR_ID.get(id);
}
