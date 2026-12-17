/*
 * The design preview as a production build, for the learning network's frame
 * times (#833): React in production mode and minified, as a phone would run the
 * shipped page. Builds src/dev/preview.html alone into dist-network833/, which
 * never deploys; like vite.bench.config.ts it leaves out the guard that keeps
 * src/dev/ out of a build, and only here.
 *
 *   node scripts/vite.mjs build --config vite.network833.config.ts
 *   STOA_833_BASE=http://127.0.0.1:4833 npx playwright test -c playwright.network833.config.ts -g "frame times"
 *   (with `node scripts/vite.mjs preview --config vite.network833.config.ts` running)
 */
import path from 'node:path'
import { defineConfig, mergeConfig, type PluginOption } from 'vite'
import base, { devOnlyCodeStaysOut } from './vite.config'

const guard = devOnlyCodeStaysOut().name
const notTheGuard = (plugin: PluginOption) => !(plugin && typeof plugin === 'object' && 'name' in plugin && plugin.name === guard)

export default mergeConfig(
  { ...base, plugins: base.plugins?.filter(notTheGuard) },
  defineConfig({
    build: {
      outDir: 'dist-network833',
      emptyOutDir: true,
      rollupOptions: { input: path.resolve(__dirname, 'src/dev/preview.html') },
    },
    preview: { host: '127.0.0.1', port: 4833, strictPort: true },
  }),
)
