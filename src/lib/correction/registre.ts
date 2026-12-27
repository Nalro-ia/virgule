// Registre de langue : mots de tous les jours absents du dictionnaire de Grammalecte,
// tournures parlées acceptées avec le réglage « langage familier », et remarques de pure
// présentation gardées pour la typographie stricte.
//
// Appliqué par `fusionner` (signalement.ts), donc de la même façon dans la fenêtre,
// l'extension et les outils de mesure.

import type { Signalement } from "./signalement.ts";

export interface Registre {
  /** « j'ai pas », « t'as vu », « tkt » : acceptés (messages entre proches). */
  familier?: boolean;
  /** Virgule devant « mais », heures « 18 h 30 » : signalées seulement si vrai. */
  typographieStricte?: boolean;
}

const mots = (liste: string) => liste.trim().split(/\s+/u);

/** Noms et adjectifs ; le pluriel en « s » est accepté aussi. */
const NOMS = mots(`
  aprèm visio notif dispo appli anniv récap dissert exam muscu impec sympa perso promo compta
  resto ciné restau coloc proprio intérim démo déco rando aprem récré vidéoproj
  gaming gamer gameuse gameplay streamer streameuse stream live replay teaser trailer spoiler spoil
  slide deck call meeting brief briefing débrief workshop wording brainstorming feedback reporting onboarding
  offboarding kickoff roadmap backlog sprint deadline deliverable process planning staff manager
  homepage footer header landing newsletter emailing mailing webinaire webinar podcast podcasteur
  tuto thread post story reel follower feed hashtag selfie mème gif emoji émoji smiley
  smartphone smartwatch powerbank airpod écouteur hub dongle webcam laptop desktop setup
  firmware driver plugin addon add-on widget patch reset reboot login logout username password backup
  cloud drive template mockup wireframe framework frontend backend front-end back-end fullstack devops
  chatbot prompt token dataset benchmark dashboard screenshot screen print
  freelance startup start-up scale-up business coworking télétravailleur teambuilding afterwork after-work
  sneaker hoodie sweat legging top outfit crop-top jogging baggy oversize
  burger wrap bagel brunch smoothie cookie brownie muffin cheesecake tacos kebab bowl food-truck foodtruck
  fitness crossfit cardio squat burpee workout running trail coaching
  crush date ghosting feeling mood vibe hype buzz fail bashing haters hater troll
  raid loot skin boss lobby matchmaking lag spawn respawn build nerf buff speedrun
  playlist beatmaker remix setlist
  cringe chill fun cool trash cash soft fake random safe clean smart mainstream vintage
  daron daronne relou chelou meuf keuf reuf teuf seum boloss bolosse kiff bouquin flemme galère
  covoit clim frigo micro-onde ordi imprimante écocup gourde tote-bag totebag
  déconfinement distanciel présentiel cluster vapoteuse vapote trottinette
  dressing open-space openspace parking pressing shopping packaging merchandising storytelling
  mapping matching ranking rating scoring sourcing testing tracking training branding pricing
  kid team flag badge box pack bundle voucher cashback giveaway dropshipping
  switch routeur répéteur ampli barquette toolbox stock-option crowdfunding blockchain crypto bitcoin
  métavers deepfake cookie phishing hameçonnage spam malware ransomware
`);

/** Verbes du premier groupe : toutes leurs formes en -er. */
const VERBES = mots(`
  checker liker poster reposter twitter retweeter streamer scroller pinguer spoiler spammer troller
  uploader downloader updater upgrader rebooter débuguer débugger déboguer forker merger commiter pusher
  screener screenshoter follower unfollower ghoster stalker matcher swiper bookmarker taguer hashtaguer
  googliser googler googeler skyper facetimer mailer forwarder briefer débriefer brainstormer
  prioriser onboarder benchmarker booster rebooster challenger coacher manager sponsoriser timer
  kiffer chiller bader flipper flasher zapper buzzer crusher farmer looter leveler nerfer buffer ragequitter
  binger hacker cracker leaker faker bruncher vapoter covoiturer télétravailler
  designer customiser relooker shooter filtrer mixer remixer sampler zoomer dézoomer
  switcher skipper snoozer tester retester implémenter réexpliquer reconfirmer replanifier
`).filter((v) => v.endsWith("er"));
const TERMINAISONS = mots(`er e es ons ez ent é ée és ées ais ait ions iez aient ant
  erai eras era erons erez eront erais erait erions eriez eraient`);

/** Mots invariables et abréviations admises partout. */
const INVARIABLES = mots(`stp svp rdv asap fyi ok okay yes no-stop non-stop free glucofree hyper hs
  sensass nickel basta pfff pff mouais ouais ouaip bah beh hop yep yeah oups waouh wouah wahou
  gg wp afk pdf jpg png mp3 mp4 usb wifi wi-fi hdmi led oled ssd ram gps nfc qr`);

/** Marques et services : avec leurs majuscules (« Excel », pas « excel »). */
const MARQUES = mots(`Excel Teams Slack Word PowerPoint Outlook OneDrive OneNote SharePoint Windows Office
  Gmail Google Chrome Firefox Safari Edge Android Apple iPhone iPad iPod iOS macOS MacBook iMac AirPods AirDrop iCloud
  Siri Alexa Samsung Galaxy Huawei Xiaomi Pixel OnePlus Asus Lenovo Dell Acer Logitech Nvidia AMD Intel Ryzen GeForce
  WhatsApp Messenger Instagram Insta Facebook Snapchat Snap TikTok Twitter Bluesky Mastodon LinkedIn Pinterest Reddit
  Discord Telegram Signal Skype Zoom Meet FaceTime YouTube Twitch Netflix Spotify Deezer Disney Prime Canal Crunchyroll
  Amazon AliExpress Vinted Leboncoin eBay Shein Temu Zalando Decathlon Ikea Fnac Darty Boulanger Lidl Carrefour Leclerc
  Auchan Monoprix Picard Uber Deliveroo BlaBlaCar Airbnb Booking Doctolib Ameli PayPal Lydia Revolut Boursorama Trustpilot
  PlayStation Xbox Nintendo Switch Steam Fortnite Minecraft Roblox Valorant Zelda Mario Pokémon Epic
  Photoshop Illustrator InDesign Canva Figma Notion Trello Asana Jira GitHub GitLab Docker Python JavaScript TypeScript
  Dropbox WeTransfer Doodle Moodle Pronote Parcoursup Kahoot Wikipédia Wikipedia ChatGPT Gemini Claude Copilot Mistral
  Waze Maps Strava Garmin Fitbit Bluetooth Ethernet Linux Ubuntu WordPress Shopify Stripe Salesforce HubSpot`);

/** Écriture rapide des messages : admise seulement avec « langage familier ». */
const FAMILIERS = mots(`bcp tkt tqt mdr ptdr lol xd jsp jpp qqn qqch qqchose pcq pk pq tjrs tjs tt auj ajd dsl slt cc
  bjr bsr cdt biz bizz bisous mtn msg pb pbs nn oe ouep oki dak dac dég trkl osef askip wesh wsh frr bg bff btw imo omg wtf
  irl tldr np nvm vrmt grv jms ds ms rn pck psk pls vs nan`);

const COURANTS = new Set([
  ...INVARIABLES,
  ...NOMS.flatMap((n) => (/[sxz]$/u.test(n) ? [n] : [n, `${n}s`])),
  ...VERBES.flatMap((v) => TERMINAISONS.map((t) => radical(v.slice(0, -2), t))),
]);
const MARQUES_CONNUES = new Set(MARQUES);
const MOTS_FAMILIERS = new Set(FAMILIERS);

/** « challengeons », « forçait » : g et c gardent leur son devant a et o. */
function radical(base: string, terminaison: string): string {
  if (/^[aoâ]/u.test(terminaison)) {
    if (base.endsWith("g")) return `${base}e${terminaison}`;
    if (base.endsWith("c")) return `${base.slice(0, -1)}ç${terminaison}`;
  }
  return base + terminaison;
}

/** Mot de tous les jours : tel quel, avec une majuscule initiale ou tout en capitales. */
export function motCourant(mot: string, familier = false): boolean {
  if (MARQUES_CONNUES.has(mot)) return true;
  const capitales = mot.length > 1 && mot === mot.toUpperCase();
  const m = capitales ? mot.toLowerCase() : mot.charAt(0).toLowerCase() + mot.slice(1);
  return COURANTS.has(m) || (familier && MOTS_FAMILIERS.has(m));
}

/** Tournures parlées : négation sans « ne », « t'as », « c'est abusé ». */
const REGLES_FAMILIERES = /^(?:g2__neg_|virgule_ne_oublie$|modele_ne$|lt_P_V_PAS$|lt_NE_VERBE_RIEN$|lt_BARBARISME_TU$|g3__conf_abusif__)/u;

/** Présentation recommandée mais sans faute : virgule devant « mais », « 18 h 30 ». */
const REGLES_PRESENTATION = /^(?:g0__virg_virgules_manquantes__|lt_(?:VIRG_NON_TROUVEE|PLACE_DE_LA_VIRGULE|VIRGULE_DEBUT_DE_PHRASE|HEURES)$)/u;

/** Faux signalement pour ce registre ? */
export function horsRegistre(s: Signalement, texte: string, { familier = false, typographieStricte = false }: Registre): boolean {
  if (s.regle === "ortho") return motCourant(texte.slice(s.debut, s.fin), familier);
  // « c trop bien », « g faim » : abréviations, comme « tkt ». (« on c pas vu » reste une faute.)
  if (familier && s.regle === "virgule_lettre_seule" && /^(?:c['’]est|j['’]ai|t['’]es)$/iu.test(s.suggestions[0] ?? "")) return true;
  if (!typographieStricte && REGLES_PRESENTATION.test(s.regle)) return true;
  return familier && REGLES_FAMILIERES.test(s.regle);
}
