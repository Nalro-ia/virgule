// Règles Virgule : règles écrites par le projet pour des fautes courantes que
// Grammalecte laisse passer (cahier des charges, 4.2). Chaque règle est une expression
// régulière au contexte étroit, pour ne pas créer de fausses alertes ; le groupe nommé
// « f » marque le passage fautif. Les tests (tests/unitaires/regles-virgule.test.ts)
// donnent pour chaque règle des phrases fautives ET des phrases justes proches.

import type { Confiance, Famille, Signalement } from "./signalement.ts";

export interface RegleVirgule {
  id: string;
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

/** Participes passés des verbes pronominaux dont le pronom est complément indirect : toujours invariables. */
const INVARIABLES = "parlé|téléphoné|souri|nui|plu|déplu|complu|menti|ressemblé|succédé|suffi|répondu|survécu|succombé";

export const REGLES_VIRGULE: RegleVirgule[] = [
  {
    id: "virgule_ce_serait",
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
    famille: "grammaire",
    motif: new RegExp(
      `(?:${DEBUT_MOT}(?:sais|sait|savons|savez|savent|savoir|su|savais|savait|demande|demandes|demandait|demandent|ignore|ignores|ignorait|dis-moi|dites-moi|montre-moi|devine|regarde|voir|voilà|c'est là|là|partout|par|endroit|moment|instant|époque|pays|ville|maison|quartier|jour|soir|matin|nuit|semaine|mois|heure|minute|seconde|fois|an|année|période)(?: (?:pas|plus|bien|trop|vraiment|même|jamais))? (?<f>ou)(?= (?:je|j'|tu|il|elle|on|nous|vous|ils|elles|se|s'|ça|cela|tout|aller|trouver|est|sont|était|va|vont|vas|allez|habite|habites|habitent|vit|vivent|mettre|ranger|chercher)${FIN_MOT})(?! [^\\s]+ (?:ne|n'|pas)${FIN_MOT})|(?<=[dD]['’])(?<g>ou)(?= ))`,
      "dgiu",
    ),
    message: "Confusion : pour indiquer le lieu ou le moment, écris « où » avec un accent. « Ou » sans accent marque un choix (ou bien).",
    suggerer: (f) => [memeCasse(f, "où")],
    confiance: "haute",
    exemples: {
      fautes: ["Dis-moi ou tu vas.", "Je ne sais pas ou il est.", "Le pays ou ils vivent.", "D'ou viens-tu ?", "La nuit ou tout a basculé.", "La fois ou il est venu."],
      justes: ["Dis-moi où tu vas.", "Du thé ou du café ?", "Je viens de Paris ou de Lyon.", "Tu sais ou tu ne sais pas ?", "D'où viens-tu ?", "Une fois ou deux.", "La nuit ou le jour."],
    },
  },
  {
    id: "virgule_a_tous",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?:bonjour|bonsoir|salut|merci|bienvenue|bravo|courage|félicitations|santé|gloire) (?<f>a) (?:tous|toutes|toi|vous|chacun|chacune|tout le monde)${FIN_MOT}`, "dgiu"),
    message: "Confusion : après une salutation, « à » est une préposition (bonjour à tous). « a » sans accent est le verbe avoir.",
    suggerer: () => ["à"],
    confiance: "haute",
    exemples: { fautes: ["Bonjour a tous et bienvenue.", "Merci a vous !"], justes: ["Bonjour à tous.", "Il a tous les droits."] },
  },
  {
    id: "virgule_a_locution",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>a) (?:cause d|partir d|travers|propos d|peu près|condition qu|condition d|l'heure actuelle|plusieurs reprises)|(?<=(?:va|vais|vas|allons|allez|vont|aller|venu|venue|venus|venues|venir|viens|vient|parti|partie|partis|parties|rentré|rentrée|rentrer|revenu|revenue|y) )(?<g>a) (?:vélo|cheval|pied|genoux)`, "dgu"),
    message: "Confusion : dans cette locution, « à » est une préposition et prend un accent.",
    suggerer: () => ["à"],
    confiance: "haute",
    exemples: {
      fautes: ["Il est venu a cause de toi.", "Il y va a vélo."],
      justes: ["Il est venu à cause de toi.", "Il a pied dans la piscine.", "Il a tout de suite compris.", "Il a moins que toi.", "Il a vélo et voiture."],
    },
  },
  {
    id: "virgule_a_date",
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
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<v>pallie|pallies|pallient|pallier|pallions|palliez|palliait|palliaient|pallié|palliée|pallieront|palliera|pallierait) (?<f>(?:à|au|aux) )`, "dgiu"),
    message: "Construction : « pallier » est transitif direct (on pallie un manque), sans « à ».",
    suggerer: (f) => ({ "à ": [""], "au ": ["le "], "aux ": ["les "] })[f.toLowerCase()] ?? [""],
    confiance: "haute",
    exemples: { fautes: ["Il faut pallier à ce problème.", "Cela pallie au manque."], justes: ["Il faut pallier ce problème."] },
  },
  {
    id: "virgule_pleonasme",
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
    famille: "conjugaison",
    motif: new RegExp(`${DEBUT_MOT}(?:[Jj]e |[Jj]['’])(?<f>voudrai|aimerai|souhaiterai) (?:un|une|des|du|de la|le|la|les|bien|beaucoup|vous|te|savoir|connaître|que|qu')${FIN_MOT}`, "dgu"),
    message: "Pour une demande polie, on emploie le conditionnel (je voudrais, j'aimerais), qui se termine par -ais. « Je voudrai » est un futur.",
    suggerer: (f) => [`${f}s`],
    confiance: "moyenne",
    exemples: { fautes: ["Je voudrai un café, s'il vous plaît.", "J'aimerai un renseignement."], justes: ["Je voudrais un café.", "Demain, je voudrai partir tôt."] },
  },
  {
    id: "virgule_chez_le",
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
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}la faute (?<f>à|au|aux) (?=\\p{L})`, "dgiu"),
    message: "En langue soignée : « la faute de quelqu'un » (c'est la faute de Paul), et non « la faute à ».",
    suggerer: (f) => [{ à: "de", au: "du", aux: "des" }[f.toLowerCase()] ?? "de"],
    confiance: "basse",
    exemples: { fautes: ["C'est la faute à Paul."], justes: ["C'est la faute de Paul."] },
  },
  {
    id: "virgule_pour_pas_que",
    famille: "grammaire",
    motif: new RegExp(`${DEBUT_MOT}(?<f>pour pas qu)`, "dgiu"),
    message: "En langue soignée : « pour que… ne… pas » (pour que tu ne partes pas), et non « pour pas que ».",
    suggerer: () => [],
    confiance: "basse",
    exemples: { fautes: ["Pour pas que tu partes."], justes: ["Pour que tu ne partes pas."] },
  },
  {
    id: "virgule_mots_rares",
    famille: "orthographe",
    motif: new RegExp(`${DEBUT_MOT}(?:(?<f>encor)(?! et toujours)|(?<=(?:très|si|trop|plus|aussi|fait|bien) )(?<g>bau))${FIN_MOT}`, "dgiu"),
    message: "Ce mot existe (forme poétique ou terme de marine), mais ici il s'agit sans doute d'une faute de frappe.",
    suggerer: (f) => [f.toLowerCase() === "bau" ? "beau" : memeCasse(f, "encore")],
    confiance: "moyenne",
    exemples: { fautes: ["Je n'ai pas encor reçu le colis.", "Il fait très bau aujourd'hui."], justes: ["Je n'ai pas encore reçu le colis."] },
  },
  {
    id: "virgule_espace_apres_point",
    famille: "typographie",
    motif: /(?<=[»”")\]])(?<f>[.!?…])(?=\p{Lu}\p{Ll})/dgu,
    message: "Il manque une espace après la ponctuation, avant la phrase suivante.",
    suggerer: (f) => [`${f} `],
    confiance: "haute",
    exemples: { fautes: ["Il a dit : « oui ».Puis il est parti."], justes: ["Il a dit : « oui ». Puis il est parti."] },
  },
];

/** Signalements des règles Virgule sur un texte. `ignorees` : identifiants désactivés. */
export function analyserReglesVirgule(texte: string, ignorees: Set<string> = new Set()): Signalement[] {
  const res: Signalement[] = [];
  for (const r of REGLES_VIRGULE) {
    if (ignorees.has(r.id)) continue;
    r.motif.lastIndex = 0;
    for (const m of texte.matchAll(r.motif)) {
      const idx = m.indices?.groups?.f ?? m.indices?.groups?.g ?? m.indices?.[0];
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
  return res.sort((a, b) => a.debut - b.debut);
}
