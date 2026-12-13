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
