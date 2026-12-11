// Copie le moteur Grammalecte de vendor/ vers static/, d'où l'interface le charge.
// Lancé automatiquement avant `npm run dev` et `npm run build`.
import { cpSync, existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(racine, "vendor", "grammalecte");
const cible = join(racine, "static", "grammalecte");

if (!existsSync(source)) {
  console.error("Moteur Grammalecte introuvable dans vendor/grammalecte.");
  process.exit(1);
}
rmSync(cible, { recursive: true, force: true });
cpSync(source, cible, { recursive: true });
console.log("Grammalecte copié dans static/grammalecte.");
