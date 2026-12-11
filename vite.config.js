import { defineConfig } from "vite";
import { sveltekit } from "@sveltejs/kit/vite";
// @ts-expect-error pas de types Node dans ce projet
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(() => ({
  plugins: [sveltekit()],

  // Réglages pour Tauri, utilisés par `tauri dev` et `tauri build` :
  // 1. ne pas effacer l'écran, pour garder visibles les erreurs du Rust
  clearScreen: false,
  // 2. Tauri attend un port fixe : échouer s'il est déjà pris
  server: {
    port: 1420,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. ne pas surveiller `src-tauri`, compilé par Cargo
      ignored: ["**/src-tauri/**"],
    },
  },
}));
