import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node24', external: ['electron', 'serialport', 'usb'], sourcemap: true, logLevel: 'warning' };
await Promise.all([
  build({ ...common, entryPoints: ['electron/main.ts'], outfile: 'dist/main/main.js' }),
  build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'dist/main/preload.js' }),
]);
writeFileSync('dist/main.stamp', String(Date.now()));
