// PH-UI-001. One small player for every sound: play, a picture of the sound, the time. The picture is drawn from the file
// itself, so a short hit and a slow riser look different before anyone presses play.
import { locale, t } from './i18n.mjs';

export const BARS = 56;
/** Loudest sample of each slice, scaled so the loudest bar is 1. Silence gives flat bars. */
export function peaks(samples, bars = BARS) {
  const step = samples.length / bars, out = [];
  for (let i = 0; i < bars; i++) {
    let top = 0;
    for (let at = Math.floor(i * step); at < Math.floor((i + 1) * step); at++) top = Math.max(top, Math.abs(samples[at]));
    out.push(top);
  }
  const loudest = Math.max(...out);
  return loudest > 0 ? out.map(v => v / loudest) : out;
}
/** 0.35 s, 2.4 s, then 1:05. */
export function clock(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  if (seconds < 10) return t('{0} s', seconds.toLocaleString(locale, { minimumFractionDigits: seconds < 1 ? 2 : 1, maximumFractionDigits: seconds < 1 ? 2 : 1 }));
  const whole = Math.round(seconds);
  return Math.floor(whole / 60) + ':' + String(whole % 60).padStart(2, '0');
}
const path = values => values.map((v, i) => { const h = Math.max(1.5, v * 28); return `M${i * 4 + 1.5} ${(32 - h) / 2}v${h.toFixed(1)}`; }).join('');
const FLAT = Array(BARS).fill(.12);

// A few files at a time, only for players on screen. A whole song would take too much memory to read this way.
const LONGEST = 20, known = new Map(), waiting = [];
let busy = 0;
async function draw(src, view) {
  if (!known.has(src)) {
    const response = await view.fetch(src); if (!response.ok) throw Error('Unavailable');
    const audio = await new view.OfflineAudioContext(1, 1, 22050).decodeAudioData(await response.arrayBuffer());
    known.set(src, peaks(audio.getChannelData(0)));
  }
  return known.get(src);
}
function next() {
  while (busy < 3 && waiting.length) { busy++; waiting.shift()().catch(() => {}).finally(() => { busy--; next(); }); }
}

let playing = null;
/** Stops whatever sound is on, for a page that goes away. */
export const stopSound = () => playing?.pause();

export function createSoundPlayer(document, { src, label, seconds = null, missing = t('This sound is not on this computer.') }) {
  const view = document.defaultView, NS = 'http://www.w3.org/2000/svg';
  const root = document.createElement('div'); root.className = 'sound-player';
  const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'sound-toggle';
  const track = document.createElement('div'); track.className = 'sound-track';
  const time = document.createElement('span'); time.className = 'sound-time';
  const wave = document.createElementNS(NS, 'svg'); wave.setAttribute('viewBox', `0 0 ${BARS * 4 - 1} 32`); wave.setAttribute('preserveAspectRatio', 'none'); wave.setAttribute('aria-hidden', 'true');
  const lines = ['sound-wave', 'sound-wave sound-played'].map(cls => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); p.setAttribute('d', path(FLAT)); wave.append(p); return p; });
  const seek = document.createElement('input'); seek.type = 'range'; seek.min = 0; seek.max = 1000; seek.value = 0; seek.className = 'sound-seek'; seek.setAttribute('aria-label', t('Position in {0}', label));
  track.append(wave, seek); root.append(toggle, track, time);
  let audio = null, length = seconds, frame = 0;
  const show = () => {
    const on = audio && !audio.paused, at = audio?.currentTime ?? 0, part = length ? Math.min(1, at / length) : 0;
    toggle.setAttribute('aria-label', t(on ? 'Pause {0}' : 'Play {0}', label)); root.dataset.playing = String(!!on);
    root.style.setProperty('--played', part * 100 + '%'); seek.value = part * 1000; seek.setAttribute('aria-valuetext', clock(at));
    time.textContent = clock(at || length);
    frame = on ? view.requestAnimationFrame(show) : 0;
  };
  // The audio element is made on first use, so a page of sounds does not open a page of files.
  const sound = () => {
    if (audio) return audio;
    audio = document.createElement('audio'); audio.preload = 'metadata'; audio.src = src;
    audio.addEventListener('loadedmetadata', () => { if (Number.isFinite(audio.duration)) length = audio.duration; show(); });
    audio.addEventListener('play', () => { if (playing !== audio) playing?.pause(); playing = audio; view.cancelAnimationFrame(frame); show(); });
    audio.addEventListener('pause', show);
    audio.addEventListener('ended', () => { audio.currentTime = 0; show(); });
    audio.addEventListener('error', () => { const note = document.createElement('p'); note.className = 'muted sound-missing'; note.textContent = missing; root.replaceWith(note); }, { once: true });
    return audio;
  };
  toggle.addEventListener('click', () => { const a = sound(); if (a.paused) a.play().catch(() => {}); else a.pause(); });
  seek.addEventListener('input', () => { const a = sound(), to = seek.value / 1000; const go = () => { a.currentTime = to * (length || a.duration || 0); show(); }; if (a.readyState) go(); else a.addEventListener('loadedmetadata', go, { once: true }); });
  show();
  const seen = () => {
    if (seconds === null) { sound(); return; }
    if (seconds > LONGEST) return;
    waiting.push(async () => { if (!root.isConnected) return; const d = path(await draw(src, view)); for (const p of lines) p.setAttribute('d', d); root.dataset.drawn = 'true'; });
    next();
  };
  if (view?.IntersectionObserver) {
    const watch = new view.IntersectionObserver(([entry]) => { if (entry.isIntersecting) { watch.disconnect(); seen(); } }, { rootMargin: '200px' });
    watch.observe(root);
  }
  return root;
}
