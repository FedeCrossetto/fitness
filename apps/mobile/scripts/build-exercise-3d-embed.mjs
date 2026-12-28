#!/usr/bin/env node
/**
 * Compila el visor 3D (vendor/talktofit/player + three) a un HTML autocontenido:
 *   - apps/mobile/src/generated/exercise3dEmbed.ts  → WebView de la app
 *   - apps/web/public/exercise-3d.html              → iframe del panel
 *
 * Primera vez: npm install --no-workspaces  (en scripts/exercise-3d-embed)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const mobileRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const embedDir = path.join(mobileRoot, 'scripts/exercise-3d-embed');
const viteBin = path.join(embedDir, 'node_modules/vite/bin/vite.js');

if (!fs.existsSync(viteBin)) {
  console.error('Faltan dependencias — corré: npm install --no-workspaces  (en apps/mobile/scripts/exercise-3d-embed)');
  process.exit(1);
}
const build = spawnSync(process.execPath, [viteBin, 'build'], { cwd: embedDir, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const bundle = fs.readFileSync(path.join(embedDir, 'dist/embed.js'), 'utf8').replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync(path.join(embedDir, 'template.html'), 'utf8').replace('__BUNDLE__', () => bundle);

const tsFile = path.join(mobileRoot, 'src/generated/exercise3dEmbed.ts');
fs.writeFileSync(tsFile, `/** Generado por scripts/build-exercise-3d-embed.mjs — no editar a mano. */
export const EXERCISE_3D_EMBED_HTML: string = ${JSON.stringify(html)};
`);
const webFile = path.resolve(mobileRoot, '../web/public/exercise-3d.html');
fs.writeFileSync(webFile, html);
console.log(`✓ exercise3dEmbed.ts y exercise-3d.html (${Math.round(html.length / 1024)} KB)`);
