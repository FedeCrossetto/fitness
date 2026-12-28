import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: here,
  // El player vive en vendor/, fuera de este node_modules: apuntamos three acá.
  resolve: {
    alias: [
      { find: /^three\/addons\//, replacement: `${path.resolve(here, 'node_modules/three/examples/jsm')}/` },
      { find: /^three$/, replacement: path.resolve(here, 'node_modules/three/build/three.module.js') },
    ],
  },
  build: {
    outDir: path.resolve(here, 'dist'),
    emptyOutDir: true,
    target: 'es2020',
    minify: true,
    lib: { entry: path.resolve(here, 'main.ts'), name: 'Exercise3D', formats: ['iife'], fileName: () => 'embed.js' },
  },
});
