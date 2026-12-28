#!/usr/bin/env node
/**
 * Renderiza la miniatura de cada ejercicio 3D con Chrome headless.
 *
 *   TALKTOFIT_DIR=<clon del repo> node scripts/render-exercise-3d-thumbs.mjs
 *
 * Salida: scripts/data/media-cache/talktofit-thumbs/<id>.webp (gitignored; las
 * sube seed-talktofit.mjs). CHROME_PATH si Chrome no está en la ruta estándar.
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.TALKTOFIT_DIR ?? '', 'data');
const ownDir = path.join(here, 'data/media-cache/exercise-3d-own');
const outDir = path.join(here, 'data/media-cache/talktofit-thumbs');
const embed = path.resolve(here, '../../web/public/exercise-3d.html');
const chrome = process.env.CHROME_PATH ?? [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find((file) => fs.existsSync(file));
const WORKERS = 4;

if (!process.env.TALKTOFIT_DIR || !fs.existsSync(dataDir)) { console.error('Falta TALKTOFIT_DIR (clon de talktofit-3d-exercises)'); process.exit(1); }
if (!chrome) { console.error('No encontré Chrome: seteá CHROME_PATH'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });

const catalog = ['talktofit-catalog.json', 'exercise-3d-own-catalog.json'].flatMap((name) => JSON.parse(fs.readFileSync(path.join(here, 'data', name), 'utf8')));
const pending = catalog.filter((item) => !fs.existsSync(path.join(outDir, `${item.id}.webp`)));
console.log(`${pending.length} miniaturas por renderizar (${catalog.length - pending.length} ya estaban)`);
if (pending.length === 0) process.exit(0);

const page = (worker) => `<body style="margin:0"><script>${/<script>([\s\S]*)<\/script>/.exec(fs.readFileSync(embed, 'utf8'))[1]}</script>
<canvas id="c" style="width:256px;height:256px"></canvas><script>
(async () => {
  const jobs = ${JSON.stringify(pending.filter((_, i) => i % WORKERS === worker))};
  const player = new window.exercise3dThumbs(document.getElementById('c'), { data: '/data', background: 0xffffff });
  player.pause();
  // El cuadro más alejado de la pose inicial: muestra el movimiento aunque el
  // ejercicio alterne lados y pase por la pose neutra a la mitad.
  const peak = (p) => {
    p.seek(0);
    const start = p.loaded.skin.points.slice();
    let best = 0, most = -1;
    for (let i = 1; i < 16; i += 1) {
      const frame = Math.round((p.frames * i) / 16);
      p.seek(frame);
      const points = p.loaded.skin.points;
      let moved = 0;
      for (let k = 0; k < points.length; k += 30) moved += Math.abs(points[k] - start[k]) + Math.abs(points[k + 1] - start[k + 1]) + Math.abs(points[k + 2] - start[k + 2]);
      if (moved > most * 1.02) { most = moved; best = frame; }
    }
    return best;
  };
  for (const job of jobs) {
    try {
      await player.load(job.id, 'male', job.muscles.map((m) => m.share));
      player.resize();
      player.seek(peak(player));
      player.renderer.render(player.scene, player.camera);
      await fetch('/thumb/' + job.id, { method: 'POST', body: player.canvas.toDataURL('image/webp', 0.86).split(',')[1] });
    } catch (err) {
      await fetch('/fail/' + job.id, { method: 'POST', body: String(err) });
    }
  }
})();
</script>`;

const TYPES = { '.json': 'application/json', '.jpg': 'image/jpeg' };
let done = 0;
let failed = 0;
const children = [];
const profiles = [];

function finish() {
  children.forEach((child) => child.kill());
  server.close();
  console.log(`\n✓ ${done} listas, ${failed} fallidas`);
  setTimeout(() => {
    for (const dir of profiles) try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* Chrome tarda en soltar el perfil */ }
    process.exit(failed ? 1 : 0);
  }, 800);
}

const server = http.createServer((req, res) => {
  const [, kind, id] = req.url.split('/');
  if (req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      if (kind === 'thumb' && /^[a-z0-9-]+$/.test(id)) {
        fs.writeFileSync(path.join(outDir, `${id}.webp`), Buffer.from(body, 'base64'));
        done += 1;
      } else { failed += 1; console.warn(`⚠ ${id}: ${body}`); }
      res.end();
      if (done + failed === pending.length) finish();
    });
    return;
  }
  if (kind === 'worker') { res.setHeader('content-type', 'text/html'); res.end(page(Number(id))); return; }
  const asked = decodeURIComponent(req.url.replace(/^\/data\//, ''));
  const file = [dataDir, ownDir].map((dir) => path.join(dir, asked)).find((full, i) => full.startsWith([dataDir, ownDir][i]) && fs.existsSync(full));
  if (!file) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', TYPES[path.extname(file)] ?? 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address();
  for (let i = 0; i < WORKERS; i += 1) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ex3d-'));
    profiles.push(profile);
    children.push(spawn(chrome, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=300,300',
      '--force-device-scale-factor=1', '--enable-unsafe-swiftshader', `http://127.0.0.1:${port}/worker/${i}`], { stdio: 'ignore' }));
  }
});
