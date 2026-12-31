import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/** The five independent experiment apps, each served at /safari/<id>/. */
const experiments = ['sheru-local', 'sheru-cloud', 'sheru-hybrid', 'pi-local', 'pi-cloud'];

const page = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  appType: 'mpa',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Three.js alone is ~540 kB minified; each game ships it in its own chunk.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      input: {
        main: page('./index.html'),
        ...Object.fromEntries(experiments.map((id) => [id, page(`./safari/${id}/index.html`)])),
      },
    },
  },
});
