import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['src/server.ts'],
  outfile: 'dist/server.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  alias: {
    '@chotu/contracts': fileURLToPath(
      new URL('../../packages/contracts/src/index.ts', import.meta.url),
    ),
  },
  logLevel: 'info',
});
