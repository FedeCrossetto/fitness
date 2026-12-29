/**
 * Visor 3D de ejercicios — corre dentro de un WebView (app) o un iframe (panel).
 *
 * Config: `window.__EXERCISE_3D__` (la app la inyecta en el HTML) o JSON en el
 * hash de la URL (el panel la pasa en el `src` del iframe).
 * Avisa al contenedor con { type: 'ready' } o { type: 'error', message }.
 */
import { ExercisePlayer, type Sex } from '../../vendor/talktofit/player';
import zones from './zones.json';

interface MistakeConfig {
  id: string;
  region: string;
  label: string;
}

interface Config {
  data: string;
  id: string;
  sex: Sex;
  shares: number[];
  /** Mapa de zonas trabajadas: intensidad (0–1) por zona, sobre el cuerpo quieto y sin equipamiento. */
  zones?: Record<string, number>;
  /** false: solo el modelo, sin botones (reproductor de intervalos). */
  controls?: boolean;
  mistakes: MistakeConfig[];
  theme: { text: string; muted: string; surface: string; accent: string; onAccent: string };
  labels: { play: string; pause: string; speed: string; whole: string; mistakes: string; technique: string; good: string; wrong: string };
}

declare global {
  interface Window {
    __EXERCISE_3D__?: Config;
    ReactNativeWebView?: { postMessage: (message: string) => void };
    exercise3dThumbs?: unknown;
    exercise3dZones?: unknown;
  }
}

function notify(message: { type: 'ready' } | { type: 'error'; message: string }): void {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(message));
  else if (window.parent !== window) window.parent.postMessage({ source: 'exercise-3d', ...message }, window.location.origin);
}

function readConfig(): Config | null {
  if (window.__EXERCISE_3D__) return window.__EXERCISE_3D__;
  const hash = window.location.hash.slice(1);
  return hash ? (JSON.parse(decodeURIComponent(hash)) as Config) : null;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', onClick);
  return el;
}

const PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

const BODY = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="12" cy="4.2" r="2.2"/><path d="M6 8h12v2h-4v11h-1.6v-5.5h-.8V21H10V10H6z"/></svg>';

/** Dos toques seguidos en el mismo lugar, con un solo dedo (girar o hacer zoom no cuentan). */
function onDoubleTap(el: HTMLElement, run: () => void): void {
  let down = { x: 0, y: 0, time: 0 };
  let last = { x: 0, y: 0, time: 0 };
  const near = (a: { x: number; y: number }, x: number, y: number, max: number): boolean => Math.hypot(a.x - x, a.y - y) < max;
  el.addEventListener('pointerdown', (e) => {
    if (e.isPrimary) down = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    else down.time = last.time = -Infinity;
  });
  el.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || e.timeStamp - down.time > 300 || !near(down, e.clientX, e.clientY, 12)) return;
    if (e.timeStamp - last.time < 350 && near(last, e.clientX, e.clientY, 40)) {
      last.time = -Infinity;
      run();
    } else {
      last = { x: e.clientX, y: e.clientY, time: e.timeStamp };
    }
  });
}

function buildControls(player: ExercisePlayer, config: Config): void {
  const { labels, mistakes } = config;
  let current: MistakeConfig | null = null;

  const play = button('', () => {
    if (player.playing) player.pause();
    else player.play();
    paintPlay();
  });
  play.className = 'round';
  const paintPlay = (): void => {
    play.innerHTML = player.playing ? PAUSE : PLAY;
    play.setAttribute('aria-label', player.playing ? labels.pause : labels.play);
  };
  paintPlay();

  const speed = button('1×', () => {
    player.speed = player.speed === 1 ? 0.5 : 1;
    speed.textContent = player.speed === 1 ? '1×' : '0.5×';
  });
  speed.className = 'round';
  speed.setAttribute('aria-label', labels.speed);

  const side = document.getElementById('side')!;
  // Con un error elegido la cámara está cerca: alterna entre el cuerpo entero y ese lugar.
  let close = false;
  const showWhole = (): void => {
    player.showWhole(close);
    close = !close && current !== null;
  };
  const whole = button('', showWhole);
  whole.className = 'round';
  whole.innerHTML = BODY;
  whole.setAttribute('aria-label', labels.whole);
  side.append(play, speed, whole);
  onDoubleTap(player.canvas, showWhole);

  if (mistakes.length === 0) return;

  const track = document.getElementById('track')!;
  const form = document.getElementById('form')!;
  const count = document.createElement('span');
  let wrong = true;

  // Primero la técnica correcta; al deslizar, cada error se elige solo.
  const slides: (MistakeConfig | null)[] = [null, ...mistakes];
  const cards = slides.map((slide, i) => {
    const card = button(slide?.label ?? labels.technique, () => {
      select(i);
      moving = true;
      track.scrollTo({ left: cards[i].offsetLeft - cards[0].offsetLeft, behavior: 'smooth' });
      settle();
    });
    card.className = 'card';
    if (!slide) card.dataset.tone = 'good';
    return card;
  });
  const bad = button(labels.wrong, () => { wrong = true; apply(); });
  const good = button(labels.good, () => { wrong = false; apply(); });
  bad.dataset.tone = 'bad';
  good.dataset.tone = 'good';

  const apply = (): void => {
    player.compare(current ? { id: current.id, region: current.region } : null, wrong);
    cards.forEach((card, i) => card.setAttribute('aria-pressed', String(slides[i] === current)));
    count.textContent = current ? `${slides.indexOf(current)}/${mistakes.length}` : String(mistakes.length);
    form.hidden = !current;
    bad.setAttribute('aria-pressed', String(wrong));
    good.setAttribute('aria-pressed', String(!wrong));
  };
  const select = (i: number): void => {
    if (slides[i] === current) return;
    current = slides[i];
    wrong = true;
    close = current !== null;
    apply();
  };

  // Al tocar una tarjeta, el desplazamiento que sigue no tiene que elegir las del medio.
  let moving = false;
  let timer = 0;
  const settle = (): void => {
    clearTimeout(timer);
    timer = window.setTimeout(() => { moving = false; }, 160);
  };
  const nearest = (): number => {
    const x = track.scrollLeft + cards[0].offsetLeft;
    return cards.reduce((best, card, i) => (Math.abs(card.offsetLeft - x) < Math.abs(cards[best].offsetLeft - x) ? i : best), 0);
  };
  track.addEventListener('scroll', () => {
    if (!moving) select(nearest());
    settle();
  }, { passive: true });

  const title = document.createElement('span');
  title.textContent = labels.mistakes;
  document.getElementById('mistakes-title')!.append(title, count);
  track.append(...cards);
  document.getElementById('mistakes')!.hidden = false;
  form.append(bad, good);
  apply();
}

/** Zona (1…n, en el orden de zones.ids; 0 = ninguna) de cada triángulo del cuerpo. */
function zoneGroups(sex: Sex): Uint8Array {
  const bytes = Uint8Array.from(atob(zones[sex]), (c) => c.charCodeAt(0));
  const groups: number[] = [];
  for (let i = 0; i < bytes.length; i += 3) {
    for (let n = bytes[i + 1] + (bytes[i + 2] << 8); n > 0; n -= 1) groups.push(bytes[i]);
  }
  return Uint8Array.from(groups);
}

async function start(): Promise<void> {
  const config = readConfig();
  if (!config) return;
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(config.theme)) root.setProperty(`--${name}`, value);

  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const player = new ExercisePlayer(canvas, { data: config.data });
  if (config.zones) {
    const shares = zones.ids.map((id) => config.zones?.[id] ?? 0);
    player.speed = 0;
    await player.load(config.id, config.sex, shares, zoneGroups(config.sex));
    const whole = button('', () => player.showWhole(true));
    whole.className = 'round';
    whole.innerHTML = BODY;
    whole.setAttribute('aria-label', config.labels.whole);
    document.getElementById('side')!.append(whole);
    onDoubleTap(canvas, () => player.showWhole(true));
  } else {
    await player.load(config.id, config.sex, config.shares);
  }
  if (config.controls !== false && !config.zones) buildControls(player, config);
  document.body.classList.add('ready');
  notify({ type: 'ready' });
}

window.exercise3dThumbs = ExercisePlayer;
window.exercise3dZones = { ids: zones.ids, zoneGroups };
start().catch((err: unknown) => {
  notify({ type: 'error', message: err instanceof Error ? err.message : String(err) });
});
