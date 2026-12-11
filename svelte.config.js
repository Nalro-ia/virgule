// Tauri n'a pas de serveur Node : SvelteKit est construit en application d'une seule
// page (adapter-static avec repli sur index.html).
// Voir https://svelte.dev/docs/kit/single-page-apps et https://v2.tauri.app/start/frontend/sveltekit/
import adapter from "@sveltejs/adapter-static";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({
      fallback: "index.html",
    }),
  },
};

export default config;
