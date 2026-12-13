// Ce que l'extension ne lit jamais, même sur un site activé.
//
// Script ordinaire, sans import ni export, pour servir partout : chargé avant contenu.js
// dans les pages, importé pour son effet par fond.js et popup.js, et par les tests. Il
// range ses fonctions dans `globalThis.virguleExclusions`.

(() => {
  /**
   * Sites de banque, de paiement et d'administration sensibles : Virgule n'y corrige
   * jamais, même si l'utilisateur les active par erreur. Un site est exclu s'il est l'un
   * de ces domaines ou l'un de leurs sous-domaines.
   */
  const SITES_EXCLUS = [
    // Banques françaises et en ligne
    "credit-agricole.fr", "ca-paris.fr", "labanquepostale.fr", "societegenerale.fr", "particuliers.sg.fr",
    "bnpparibas", "bnpparibas.net", "mabanque.bnpparibas", "lcl.fr", "creditmutuel.fr", "cic.fr",
    "caisse-epargne.fr", "banquepopulaire.fr", "boursorama.com", "boursobank.com", "hellobank.fr",
    "fortuneo.fr", "monabanq.com", "ing.fr", "axa.fr", "n26.com", "revolut.com", "qonto.com", "shine.fr",
    "nickel.eu", "ma-french-bank.fr", "orangebank.fr", "bforbank.com", "credit-cooperatif.coop",
    "banque-bcp.fr", "cmb.fr", "cmso.com", "creditmaritime.fr", "allianzbanque.fr",
    // Paiement
    "paypal.com", "paypal.me", "stripe.com", "checkout.stripe.com", "pay.google.com", "wise.com",
    "lydia-app.com", "sumeria.eu", "payplug.com", "lemonway.com", "mangopay.com", "adyen.com",
    "sumup.com", "klarna.com", "alma.eu", "oney.fr", "cetelem.fr", "cofidis.fr", "sofinco.fr", "floa.fr",
    // Cryptomonnaies
    "coinbase.com", "binance.com", "kraken.com", "bitpanda.com",
    // Administration sensible
    "impots.gouv.fr", "ameli.fr", "caf.fr", "franceconnect.gouv.fr", "ants.gouv.fr",
  ];

  /** Mots qui, dans le nom d'un site, signalent une banque. */
  const MOTS_BANQUE = /banque|bank|banking/i;

  function siteExclu(nomDeDomaine) {
    const h = String(nomDeDomaine ?? "").toLowerCase().replace(/\.$/, "");
    if (!h) return false;
    if (MOTS_BANQUE.test(h)) return true;
    return SITES_EXCLUS.some((d) => h === d || h.endsWith(`.${d}`));
  }

  /** Valeurs `autocomplete` des champs de paiement, de mot de passe et de code unique. */
  const AUTOCOMPLETE_SENSIBLE = /(^|\s)(cc-[a-z-]+|one-time-code|current-password|new-password|transaction-amount)(\s|$)/i;

  /** Mots qui, dans le nom, l'étiquette ou l'aide d'un champ, signalent une donnée sensible. */
  const MOTS_SENSIBLES = new RegExp(
    [
      "carte\\s*(bancaire|de\\s*crédit|de\\s*paiement|bleue)", "\\bcard\\b", "credit\\s*card", "\\bcb\\b",
      "cvv", "cvc", "cryptogramme", "date\\s*d['’]expiration", "\\bexpir(y|ation)\\b",
      "iban", "\\bbic\\b", "swift", "\\brib\\b", "numéro\\s*de\\s*compte", "account\\s*number", "routing",
      "\\bpin\\b", "code\\s*(pin|secret|confidentiel|d['’]accès|de\\s*(vérification|confirmation|sécurité))",
      "verification\\s*code", "security\\s*code", "\\botp\\b", "one[\\s_-]*time", "2fa", "\\bmfa\\b",
      "mot\\s*de\\s*passe", "password", "passwd", "passphrase", "phrase\\s*secrète", "\\bseed\\s*phrase",
      "sécurité\\s*sociale", "\\bnir\\b", "\\bssn\\b", "social\\s*security",
    ].join("|"),
    "i",
  );

  /**
   * Vrai si un champ ne doit jamais être lu. `d` décrit le champ :
   * `{ type, autocomplete, nom, id, aide, etiquette, formulaireAvecMotDePasse }`.
   */
  function champSensible(d) {
    if (String(d.type ?? "").toLowerCase() === "password") return true;
    if (d.formulaireAvecMotDePasse) return true; // formulaire de connexion ou d'inscription
    if (AUTOCOMPLETE_SENSIBLE.test(String(d.autocomplete ?? ""))) return true;
    // « cardNumber », « card_number », « card-number » → « card number ».
    const textes = [d.nom, d.id, d.aide, d.etiquette]
      .filter(Boolean)
      .join(" ")
      .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
      .replace(/[_-]+/g, " ");
    return MOTS_SENSIBLES.test(textes);
  }

  globalThis.virguleExclusions = { siteExclu, champSensible, SITES_EXCLUS };
})();
