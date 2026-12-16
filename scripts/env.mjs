// Keeps the engine self-contained: caches, config and temp live in this folder, telemetry and update checks
// are off, and FFmpeg paths are explicit. Set here, it applies to the engine and to every tool it starts.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = p => path.join(root, p);
const env = process.env;

// Tools the engine starts (npm, the CLI) use the same portable Node.
env.PATH = `${path.dirname(process.execPath)}${path.delimiter}${env.PATH || ''}`;
Object.assign(env, {
  npm_config_cache: at('.cache/npm'),
  npm_config_update_notifier: 'false',
  TEMP: at('.tmp'), TMP: at('.tmp'), TMPDIR: at('.tmp'),
  HYPERFRAMES_CONFIG_DIR: at('.config/hyperframes'),
  HYPERFRAMES_CACHE_DIR: at('.cache/hyperframes'),
  HYPERFRAMES_FONT_CACHE_DIR: at('.cache/fonts'),
  HYPERFRAMES_FONT_SEED_CACHE_DIR: at('.cache/font-seeds'),
  HYPERFRAMES_MEDIA_HOME: at('.cache/media'),
  HYPERFRAMES_HISTORY_ROOT: at('.cache/history'),
  PUPPETEER_CACHE_DIR: at('.cache/puppeteer'),
  XDG_CONFIG_HOME: at('.config'),
  XDG_STATE_HOME: at('.state'),
  XDG_RUNTIME_DIR: at('.runtime'),
  HYPERFRAMES_NO_TELEMETRY: '1',
  DISABLE_TELEMETRY: '1',
  DO_NOT_TRACK: '1',
  HYPERFRAMES_NO_UPDATE_CHECK: '1',
  HYPERFRAMES_SKIP_SKILLS: '1',
  HYPERFRAMES_NO_OPTIONAL_INSTALL: '1',
});

const which = exe => {
  const r = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [exe], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? r.stdout.split(/\r?\n/)[0].trim() : '';
};
for (const [key, exe] of [['HYPERFRAMES_FFMPEG_PATH', 'ffmpeg'], ['HYPERFRAMES_FFPROBE_PATH', 'ffprobe']]) {
  if (!env[key]) env[key] = which(exe);
  if (!env[key]) {
    console.error(`${exe} is not on PATH. Install FFmpeg (Windows: winget install Gyan.FFmpeg; macOS: brew install ffmpeg), then open a new terminal.`);
    process.exit(1);
  }
}

for (const key of ['TEMP', 'HYPERFRAMES_CONFIG_DIR', 'HYPERFRAMES_CACHE_DIR', 'HYPERFRAMES_FONT_CACHE_DIR', 'HYPERFRAMES_FONT_SEED_CACHE_DIR',
  'HYPERFRAMES_MEDIA_HOME', 'HYPERFRAMES_HISTORY_ROOT', 'PUPPETEER_CACHE_DIR', 'XDG_STATE_HOME', 'XDG_RUNTIME_DIR']) {
  fs.mkdirSync(env[key], { recursive: true });
}
