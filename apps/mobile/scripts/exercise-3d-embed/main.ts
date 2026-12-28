/**
 * Visor 3D de ejercicios — corre dentro de un WebView (app) o un iframe (panel).
 *
 * Config: `window.__EXERCISE_3D__` (la app la inyecta en el HTML) o JSON en el
 * hash de la URL (el panel la pasa en el `src` del iframe).
 * Avisa al contenedor con { type: 'ready' } o { type: 'error', message }.
 */
import { ExercisePlayer, type Sex } from '../../vendor/talktofit/player';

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
  /** false: solo el modelo, sin botones (reproductor de intervalos). */
  controls?: boolean;
  mistakes: MistakeConfig[];
  theme: { text: string; muted: string; surface: string; accent: string; onAccent: string };
  labels: { play: string; pause: string; speed: string; mistakes: string; good: string; wrong: string };
}

declare global {
  interface Window {
    __EXERCISE_3D__?: Config;
    ReactNativeWebView?: { postMessage: (message: string) => void };
    exercise3dThumbs?: unknown;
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

function buildControls(player: ExercisePlayer, config: Config): void {
  const { labels, mistakes } = config;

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
  side.append(play, speed);

  if (mistakes.length === 0) return;

  const bar = document.getElementById('mistakes')!;
  const form = document.getElementById('form')!;
  let current: MistakeConfig | null = null;
  let wrong = true;

  const chips = mistakes.map((mistake) =>
    button(mistake.label, () => {
      current = current?.id === mistake.id ? null : mistake;
      wrong = true;
      apply();
    }),
  );
  const bad = button(labels.wrong, () => { wrong = true; apply(); });
  const good = button(labels.good, () => { wrong = false; apply(); });
  bad.dataset.tone = 'bad';
  good.dataset.tone = 'good';

  const apply = (): void => {
    player.compare(current ? { id: current.id, region: current.region } : null, wrong);
    chips.forEach((chip, i) => chip.setAttribute('aria-pressed', String(mistakes[i].id === current?.id)));
    form.hidden = !current;
    bad.setAttribute('aria-pressed', String(wrong));
    good.setAttribute('aria-pressed', String(!wrong));
  };

  const title = document.createElement('span');
  title.textContent = labels.mistakes;
  bar.append(title, ...chips);
  form.append(bad, good);
  apply();
}

async function start(): Promise<void> {
  const config = readConfig();
  if (!config) return;
  const root = document.documentElement.style;
  for (const [name, value] of Object.entries(config.theme)) root.setProperty(`--${name}`, value);

  const canvas = document.getElementById('stage') as HTMLCanvasElement;
  const player = new ExercisePlayer(canvas, { data: config.data });
  await player.load(config.id, config.sex, config.shares);
  if (config.controls !== false) buildControls(player, config);
  document.body.classList.add('ready');
  notify({ type: 'ready' });
}

window.exercise3dThumbs = ExercisePlayer;
start().catch((err: unknown) => {
  notify({ type: 'error', message: err instanceof Error ? err.message : String(err) });
});
