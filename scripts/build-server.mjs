// Packs server/ and the api/ handlers it uses into server/dist, ready to upload to the backend host.
import { copyFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));

const { dependencies } = JSON.parse(await readFile(`${root}server/package.json`, 'utf8'));

await build({
  root,
  configFile: false,
  // The port assigned by the host, used when it sets neither PORT nor SERVER_PORT.
  define: { 'process.env.DEFAULT_PORT': JSON.stringify('16805') },
  build: {
    ssr: 'server/index.js',
    outDir: 'server/dist',
    emptyOutDir: true,
    copyPublicDir: false,
    target: 'node20',
    rollupOptions: {
      // Installed by the host from package.json.
      external: Object.keys(dependencies),
      output: { entryFileNames: 'index.js' },
    },
  },
});
await copyFile(`${root}server/package.json`, `${root}server/dist/package.json`);
