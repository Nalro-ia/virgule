// Extension navigateur : fonctions partagées et cohérence avec la partie Rust.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { NOM_HOTE, message, motifDuSite } from "../../extension/commun.js";

const manifeste = JSON.parse(readFileSync(new URL("../../extension/manifest.json", import.meta.url), "utf8"));
const rust = readFileSync(new URL("../../src-tauri/src/extension.rs", import.meta.url), "utf8");

test("motif d'autorisation limité au site", () => {
  assert.equal(motifDuSite("https://mail.exemple.fr/boite?x=1"), "https://mail.exemple.fr/*");
  assert.equal(motifDuSite("http://127.0.0.1:8765/page"), "http://127.0.0.1/*");
  assert.equal(motifDuSite("chrome://extensions"), null);
  assert.equal(motifDuSite("pas une adresse"), null);
});

test("chaque erreur a une phrase simple", () => {
  for (const code of ["virgule-ferme", "desactivee", "non-installe", "trop-long", "delai-depasse"]) {
    assert.notEqual(message(code), message("inconnu"));
  }
});

test("identifiant de l'extension et nom d'hôte identiques côté Rust", () => {
  // Chrome tire l'identifiant des 32 premiers chiffres hexadécimaux du SHA-256 de la clé.
  const id = [...createHash("sha256").update(Buffer.from(manifeste.key, "base64")).digest("hex").slice(0, 32)]
    .map((h) => String.fromCharCode(97 + parseInt(h, 16)))
    .join("");
  assert.ok(rust.includes(`ID_EXTENSION: &str = "${id}"`), `identifiant ${id} absent de extension.rs`);
  assert.ok(rust.includes(`NOM_HOTE: &str = "${NOM_HOTE}"`));
});

test("permissions minimales : aucun site d'office", () => {
  assert.deepEqual(manifeste.permissions.sort(), ["activeTab", "nativeMessaging", "scripting", "storage"]);
  assert.equal(manifeste.host_permissions, undefined);
  assert.equal(manifeste.content_scripts, undefined);
});

// ── Exclusions de sécurité ──────────────────────────────────────────────────────

await import("../../extension/exclusions.js");
const { siteExclu, champSensible } = globalThis.virguleExclusions;

test("sites de banque, de paiement et d'administration exclus", () => {
  for (const h of [
    "www.credit-agricole.fr", "particuliers.societegenerale.fr", "mabanque.bnpparibas", "www.paypal.com",
    "checkout.stripe.com", "www.impots.gouv.fr", "clients.boursobank.com", "www.mabanque-en-ligne.fr",
    "secure.bankofamerica.com", "app.revolut.com", "WWW.LCL.FR",
  ]) assert.ok(siteExclu(h), h);
});

test("sites ordinaires non exclus", () => {
  for (const h of ["mail.google.com", "outlook.live.com", "www.linkedin.com", "fr.wikipedia.org", "www.leboncoin.fr", "github.com", "paypalfan.example.org", "127.0.0.1", ""]) {
    assert.ok(!siteExclu(h), h);
  }
});

test("champs sensibles jamais lus", () => {
  const sensibles = [
    { type: "password" },
    { autocomplete: "cc-number" },
    { autocomplete: "one-time-code" },
    { autocomplete: "section-paiement cc-csc" },
    { nom: "cardNumber" },
    { nom: "card_number" },
    { id: "iban" },
    { aide: "Saisissez le code de vérification reçu par SMS" },
    { etiquette: "Numéro de carte bancaire" },
    { etiquette: "Cryptogramme visuel" },
    { aide: "Votre mot de passe" },
    { nom: "otp" },
    { etiquette: "Code PIN" },
    { etiquette: "Numéro de sécurité sociale" },
    { nom: "commentaire", formulaireAvecMotDePasse: true },
  ];
  for (const d of sensibles) assert.ok(champSensible(d), JSON.stringify(d));
});

test("champs d'écriture ordinaires lus", () => {
  const ordinaires = [
    { nom: "message", aide: "Écris ton message" },
    { id: "commentaire", etiquette: "Votre avis sur le produit" },
    { nom: "body", aide: "Corps du courriel" },
    { etiquette: "Description de la carte postale" },
    { aide: "Ajoutez un commentaire au code" },
    { nom: "contribution" },
    { autocomplete: "off" },
    { nom: "discard_notes" },
    {},
  ];
  for (const d of ordinaires) assert.ok(!champSensible(d), JSON.stringify(d));
});
