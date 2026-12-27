/* Swiss Grid v1.3.0 — Swiss Industrial Hardware (OP-1 × Work Louder × RX13)
 * Runs as a function body with LastWave and pluginId in scope. */

const offs = [];
let disposed = false;

/* --------------------------------------------------------------------------
 * 1. Tactile Hardware Textures (Paper/Anodized, Brushed Metal, PBT Keycap)
 * -------------------------------------------------------------------------- */
const makeTex = (w, h, fn) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  fn(img.data, w, h);
  ctx.putImageData(img, 0, 0);
  return `url("${c.toDataURL('image/png')}")`;
};

const applyHardwareTextures = () => {
  if (disposed) return;
  const rootStyle = document.documentElement.style;
  if (document.documentElement.dataset.performance === 'true') {
    rootStyle.removeProperty('--sg-paper-tex');
    rootStyle.removeProperty('--sg-brushed-tex');
    rootStyle.removeProperty('--sg-keycap-tex');
    return;
  }
  const isDark = document.documentElement.dataset.lwThemeVariant === 'zurich-dark';

  // Matte powder-coat / archival paper grain (richer dual-tone contrast in both modes)
  const paperUrl = makeTex(240, 240, (d) => {
    let seed = 130725;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const isLightSpeck = ((seed >>> 24) & 255) > 128;
      const tone = isLightSpeck ? 255 : 0;
      const a = isDark
        ? (isLightSpeck ? ((seed & 7) === 0 ? 18 : 6) : ((seed & 7) === 0 ? 16 : 6))
        : (isLightSpeck ? ((seed & 7) === 0 ? 20 : 7) : ((seed & 7) === 0 ? 26 : 11));
      d[i] = tone;
      d[i + 1] = tone;
      d[i + 2] = tone;
      d[i + 3] = a;
    }
  });

  // Multi-harmonic horizontal brushed aluminum striations
  const brushedUrl = makeTex(200, 120, (d, w, h) => {
    let seed = 420891;
    for (let y = 0; y < h; y++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const isHi = ((seed >>> 24) & 255) > 124;
      const rowTone = isHi ? 255 : 0;
      const rowAlpha = isDark
        ? (isHi ? ((seed & 3) === 0 ? 17 : 7) : ((seed & 3) === 0 ? 15 : 6))
        : (isHi ? ((seed & 3) === 0 ? 22 : 9) : ((seed & 3) === 0 ? 22 : 10));
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        seed = (seed * 1664525 + 1013904223) >>> 0;
        d[idx] = rowTone;
        d[idx + 1] = rowTone;
        d[idx + 2] = rowTone;
        d[idx + 3] = (seed & 7) === 0 ? rowAlpha + 6 : rowAlpha;
      }
    }
  });

  // Fine PBT keycap micro-pebble grain
  const keycapUrl = makeTex(120, 120, (d) => {
    let seed = 881344;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const isHi = ((seed >>> 24) & 255) > 122;
      const tone = isHi ? 255 : 0;
      const a = isDark
        ? (isHi ? ((seed & 3) === 0 ? 16 : 6) : ((seed & 3) === 0 ? 15 : 5))
        : (isHi ? ((seed & 3) === 0 ? 18 : 7) : ((seed & 3) === 0 ? 23 : 10));
      d[i] = tone;
      d[i + 1] = tone;
      d[i + 2] = tone;
      d[i + 3] = a;
    }
  });

  if (paperUrl) rootStyle.setProperty('--sg-paper-tex', paperUrl);
  if (brushedUrl) rootStyle.setProperty('--sg-brushed-tex', brushedUrl);
  if (keycapUrl) rootStyle.setProperty('--sg-keycap-tex', keycapUrl);
};

try {
  applyHardwareTextures();
  if (LastWave?.theme?.onVariantChange) {
    const offTexVar = LastWave.theme.onVariantChange(() => applyHardwareTextures());
    if (typeof offTexVar === 'function') offs.push(offTexVar);
  }
  offs.push(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--sg-paper-tex');
    rootStyle.removeProperty('--sg-brushed-tex');
    rootStyle.removeProperty('--sg-keycap-tex');
  });
} catch (_) {}

/* --------------------------------------------------------------------------
 * 2. Fonts
 * -------------------------------------------------------------------------- */
const FONT_LINK_ID = 'swiss-grid-fonts';
try {
  document.getElementById(FONT_LINK_ID)?.remove();
  const link = document.createElement('link');
  link.id = FONT_LINK_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap';
  document.head.append(link);
  offs.push(() => link.remove());
} catch (_) {}

const ROUTE = '/app/swiss-grid';
const MAX_QUEUE = 10;
const store = LastWave?.storage ? LastWave.storage(pluginId) : null;

const getPref = (k, fallback) => {
  try {
    return store ? store.get(k, fallback) : fallback;
  } catch (_) {
    return fallback;
  }
};

const setPref = (k, val) => {
  try {
    store?.set?.(k, val);
  } catch (_) {}
};

/* --------------------------------------------------------------------------
 * 2b. Synthesized Mechanical Key-Click & Rotary Detent Audio (Web Audio)
 * -------------------------------------------------------------------------- */
let audioCtx = null;
const MECH_VOICES = {
  key: { type: 'sine', f0: 920, f1: 180, dur: 0.02, vol: 0.055 },
  detent: { type: 'triangle', f0: 1450, f1: 320, dur: 0.016, vol: 0.035 },
  toggle: {
    type: 'triangle',
    f0: 560,
    f1: 210,
    dur: 0.032,
    vol: 0.045,
    thunk: { type: 'sine', f0: 190, f1: 62, dur: 0.06, vol: 0.05, delay: 0.012 },
  },
  play: { type: 'sine', f0: 360, f1: 95, dur: 0.034, vol: 0.06 },
};
const playMechClick = (kind = 'key') => {
  if (disposed || !getPref('clickFx', true)) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    const voice = MECH_VOICES[kind] || MECH_VOICES.key;
    const now = audioCtx.currentTime;
    const layers = [voice];
    if (voice.thunk) layers.push(voice.thunk);
    for (const layer of layers) {
      const at = now + (layer.delay || 0);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = layer.type;
      osc.frequency.setValueAtTime(layer.f0, at);
      osc.frequency.exponentialRampToValueAtTime(layer.f1, at + layer.dur * 0.85);

      gain.gain.setValueAtTime(layer.vol, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + layer.dur);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(at);
      osc.stop(at + layer.dur + 0.006);
    }
  } catch (_) {}
};

offs.push(() => {
  try {
    audioCtx?.close?.();
  } catch (_) {}
  audioCtx = null;
});

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = String(text);
  return n;
};

const addLeverParts = (btn, label, pressed) => {
  if (label) btn.setAttribute('data-sg-lever-label', label);
  if (pressed !== undefined) btn.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  const leds = el('span', 'sg-lever-leds');
  leds.setAttribute('aria-hidden', 'true');
  const arm = el('span', 'sg-lever-arm');
  arm.setAttribute('aria-hidden', 'true');
  btn.append(leds, arm);
  return btn;
};

const fmtTime = (sec) => {
  if (!(sec > 0)) return '0:00';
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return `${m}:${r}`;
};

const catalogId = (id) => {
  let h = 0;
  for (const ch of String(id ?? '0000')) {
    h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return `${String(h % 10000).padStart(4, '0')}-${String(((h >> 4) % 90) + 10)}`;
};

/* --------------------------------------------------------------------------
 * 3. Dynamic Per-Song Background Controller
 * -------------------------------------------------------------------------- */
const hashTrack = (track) => {
  const key = `${track?.id ?? ''}|${track?.title ?? ''}|${track?.artist ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
};

const DEFAULT_SONG_PALETTE = { primary: [250, 60, 0], secondary: [240, 131, 33] };
const SONG_FADE_MS = 1800;
const SONG_ART_FADE_MS = 2200;
const BEAT_MOVE_MS = 380;
const BEAT_PULSE_DECAY_MS = 240;
const AMBIENT_IDLE_MS = 3200;
const AMBIENT_MOVE_MS = 3000;
const SONG_SPOTS = [
  { x: 82, y: 22, x2: 15, y2: 88 },
  { x: 18, y: 24, x2: 84, y2: 80 },
  { x: 82, y: 78, x2: 16, y2: 20 },
  { x: 22, y: 80, x2: 82, y2: 26 },
  { x: 50, y: 16, x2: 50, y2: 86 },
  { x: 16, y: 50, x2: 84, y2: 50 },
];
const songPaletteCache = new Map();

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const pickNextSpot = (cur) => {
  const clampBound = (v) => Math.max(18, Math.min(82, v));
  const stepTarget = (val) => {
    const dir = Math.random() < 0.5 ? -1 : 1;
    const dist = 16 + Math.random() * 24;
    let next = val + dir * dist;
    if (next < 18 || next > 82) next = val - dir * dist;
    return clampBound(next);
  };
  const x = stepTarget(cur.x);
  const y = stepTarget(cur.y);
  // Keep secondary harmonic field balanced in an opposing quadrant with organic jitter
  const x2 = clampBound(100 - x + (Math.random() - 0.5) * 18);
  const y2 = clampBound(100 - y + (Math.random() - 0.5) * 18);
  return { x, y, x2, y2 };
};
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const mix = (a, b, t) => a + (b - a) * t;

const parseHexRgb = (value) => {
  if (typeof value !== 'string') return null;
  const m = value.trim().match(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (!m) return null;
  let hex = m[1].toLowerCase();
  if (hex.length === 3 || hex.length === 4) hex = hex.slice(0, 3).split('').map((c) => c + c).join('');
  else hex = hex.slice(0, 6);
  const n = parseInt(hex, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const rgbToHex = (rgb) =>
  '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const rgba = (rgb, alpha) =>
  `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;

const rgbToHsl = ([r, g, b]) => {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
};

const hslToRgb = (h, s, l) => {
  const hue = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  return [channel(hue + 1 / 3) * 255, channel(hue) * 255, channel(hue - 1 / 3) * 255];
};

const secondaryFrom = (rgb) => {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb(h + 26, Math.min(0.86, Math.max(0.42, s * 0.96)), Math.min(0.64, Math.max(0.34, l + (l < 0.46 ? 0.1 : -0.08))));
};

const relativeLuminance = (rgb) => {
  const ch = [rgb[0], rgb[1], rgb[2]].map((v) => {
    const n = Math.max(0, Math.min(255, v)) / 255;
    return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};

const contrastRatio = (a, b) => {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const shiftLightness = (rgb, delta) => {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb(h, s, Math.max(0.1, Math.min(0.9, l + delta)));
};

const ensureContrast = (rgb, against, target) => {
  let out = rgb.slice();
  const darkBg = relativeLuminance(against) < 0.45;
  for (let i = 0; i < 16 && contrastRatio(out, against) < target; i++) {
    out = shiftLightness(out, darkBg ? 0.05 : -0.05);
  }
  return out;
};

const accentStopsFor = (base) => ({
  base,
  hi: shiftLightness(base, 0.09),
  lo: shiftLightness(base, -0.1),
});

const inkScoreOnStops = (stops, ink) =>
  Math.min(
    contrastRatio(stops.base, ink),
    contrastRatio(stops.hi, ink),
    contrastRatio(stops.lo, ink)
  );

const pickInkOnStops = (stops) => {
  const lightInk = [255, 255, 255];
  const darkInk = [16, 17, 20];
  const lightScore = inkScoreOnStops(stops, lightInk);
  const darkScore = inkScoreOnStops(stops, darkInk);
  return lightScore >= darkScore
    ? { hex: '#FFFFFF', rgb: lightInk, score: lightScore }
    : { hex: '#101114', rgb: darkInk, score: darkScore };
};

const buildUiAccent = (rgb, isDark) => {
  const surface = isDark ? [30, 32, 36] : [223, 224, 227];
  const [h, s, l0] = rgbToHsl(rgb);
  const sat = Math.min(0.92, Math.max(s, 0.22));
  let best = null;
  for (let i = 0; i <= 22; i++) {
    const l = 0.11 + i * 0.035;
    const candidate = hslToRgb(h, sat, l);
    if (contrastRatio(candidate, surface) < 2.65) continue;
    const stops = accentStopsFor(candidate);
    const ink = pickInkOnStops(stops);
    const okInk = ink.score >= 4.5;
    const penalty = Math.abs(l - l0) + (okInk ? 0 : (4.5 - ink.score) * 6);
    if (
      !best ||
      (okInk && !best.okInk) ||
      (okInk === best.okInk && penalty < best.penalty)
    ) {
      best = { base: candidate, stops, ink, okInk, penalty };
    }
  }
  if (!best) {
    const base = ensureContrast(rgb, surface, 3.2);
    const stops = accentStopsFor(base);
    const ink = pickInkOnStops(stops);
    best = { base, stops, ink, okInk: ink.score >= 4.5, penalty: 0 };
  }
  const oled = ensureContrast(best.base, [9, 10, 12], 4.5);
  const text = ensureContrast(best.base, surface, 4.5);
  return {
    accent: best.base,
    hi: best.stops.hi,
    lo: best.stops.lo,
    ink: best.ink.hex,
    oled,
    text,
  };
};

const fallbackSongPalette = (track, h, isDark) => {
  const accent = parseHexRgb(track?.accentColor);
  if (accent) return { primary: accent, secondary: accent.slice() };
  const hue = h % 360;
  const rgb = hslToRgb(hue, 0.74, isDark ? 0.56 : 0.48);
  return { primary: rgb, secondary: rgb.slice() };
};

const paletteFromImage = (img) => {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const buckets = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 165) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    const sat = max > 0 ? (max - min) / max : 0;
    if (luma < 34 || luma > 226 || sat < 0.14) continue;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { r: 0, g: 0, b: 0, count: 0 };
      buckets.set(key, bucket);
    }
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    bucket.count += 1;
  }

  if (!buckets.size) return null;
  const candidates = [];
  for (const bucket of buckets.values()) {
    const rgb = [bucket.r / bucket.count, bucket.g / bucket.count, bucket.b / bucket.count];
    const max = Math.max(rgb[0], rgb[1], rgb[2]);
    const min = Math.min(rgb[0], rgb[1], rgb[2]);
    const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
    const sat = max > 0 ? (max - min) / max : 0;
    const score = (sat * 1.55 + 0.3) * (1 - Math.abs(luma - 132) / 190) * Math.sqrt(bucket.count);
    candidates.push({ rgb, score });
  }
  candidates.sort((a, b) => b.score - a.score);

  const picked = [candidates[0].rgb];
  for (let i = 1; i < candidates.length && picked.length < 3; i++) {
    const cand = candidates[i].rgb;
    let isDistinct = true;
    for (const prev of picked) {
      const dist = Math.abs(cand[0] - prev[0]) + Math.abs(cand[1] - prev[1]) + Math.abs(cand[2] - prev[2]);
      if (dist < 88) {
        isDistinct = false;
        break;
      }
    }
    if (isDistinct) picked.push(cand);
  }

  const primary = picked[0];
  return { primary, secondary: picked[1] || secondaryFrom(primary) };
};

let songActive = false;
let activeSongKey = '';
let songArtToken = 0;
let songColorRaf = 0;
let songMoveRaf = 0;
let songCurrent = {
  primary: DEFAULT_SONG_PALETTE.primary.slice(),
  secondary: DEFAULT_SONG_PALETTE.secondary.slice(),
};
let songPos = { x: 82, y: 22, x2: 15, y2: 88 };
let songSpotIndex = 0;

let beatBaseline = 0;
let beatPrevEnergy = 0;
let beatRms = 0;
let beatLastAt = 0;
let beatFrames = 0;
let lastMoveAt = 0;
let beatPulse = 0;
let bandBass = 0;
let bandMid = 0;
let bandTreble = 0;
let bandRms = 0;
let bandLastApplyAt = 0;
let pulseRaf = 0;
let pulseLastAt = 0;
let beatPeriodMs = 0;
const beatIntervals = [];
let motionQuality = 0;
let motionMinInterval = 0;
let motionLastStyleAt = -1;
let motionMonitorRaf = 0;
let motionAvgFrame = 0;
let motionLastTickAt = 0;
let motionSlowAcc = 0;
let motionFastAcc = 0;
let uiAccentOledHex = '#FF8A60';
let uiAccentFillRgba = 'rgba(184, 50, 12, 0.25)';

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const applySongVars = (force = false) => {
  if (!songActive || disposed) return;
  const now = performance.now();
  if (!force && motionMinInterval > 0 && motionLastStyleAt >= 0 && now - motionLastStyleAt < motionMinInterval) return;
  motionLastStyleAt = now;
  const rootStyle = document.documentElement.style;
  const isDark = document.documentElement.dataset.lwThemeVariant === 'zurich-dark';
  const pulse = Math.max(0, Math.min(1, beatPulse));
  const swell = clamp01(bandBass * 0.55 + bandRms * 0.45);
  const alpha1 = Math.min(0.56, (isDark ? 0.34 : 0.24) + swell * 0.14 + pulse * 0.08).toFixed(3);
  const alpha2 = Math.min(0.42, (isDark ? 0.20 : 0.15) + bandMid * 0.14 + pulse * 0.06).toFixed(3);
  const alpha3 = Math.min(0.26, (isDark ? 0.12 : 0.09) + bandTreble * 0.12 + pulse * 0.04).toFixed(3);
  const mixRgb = [
    Math.round(mix(songCurrent.primary[0], songCurrent.secondary[0], 0.5)),
    Math.round(mix(songCurrent.primary[1], songCurrent.secondary[1], 0.5)),
    Math.round(mix(songCurrent.primary[2], songCurrent.secondary[2], 0.5)),
  ];
  const t = now * 0.001;
  const gridStep = 88;
  const gridX = ((t * 3.2 + pulse * 9) % gridStep + gridStep) % gridStep;
  const gridY = ((t * 2.2) % gridStep + gridStep) % gridStep;
  const sweepX = (50 + Math.sin(t * 0.22) * 46).toFixed(2);
  const sweepAlpha = Math.min(0.16, 0.03 + bandTreble * 0.09 + pulse * 0.04).toFixed(3);
  const uiAccent = buildUiAccent(songCurrent.primary, isDark);
  uiAccentOledHex = rgbToHex(uiAccent.oled);
  uiAccentFillRgba = rgba(uiAccent.accent, 0.25);
  rootStyle.setProperty('--sg-song-accent', rgbToHex(songCurrent.primary));
  rootStyle.setProperty('--sg-ui-accent', rgbToHex(uiAccent.accent));
  rootStyle.setProperty('--sg-ui-accent-hi', rgbToHex(uiAccent.hi));
  rootStyle.setProperty('--sg-ui-accent-lo', rgbToHex(uiAccent.lo));
  rootStyle.setProperty('--sg-ui-accent-ink', uiAccent.ink);
  rootStyle.setProperty('--sg-ui-accent-soft', rgba(uiAccent.accent, 0.2));
  rootStyle.setProperty('--sg-ui-accent-glow', rgba(uiAccent.accent, 0.42));
  rootStyle.setProperty('--sg-ui-accent-oled', uiAccentOledHex);
  rootStyle.setProperty('--sg-ui-accent-text', rgbToHex(uiAccent.text));
  rootStyle.setProperty('--sg-song-tint', rgba(songCurrent.primary, alpha1));
  rootStyle.setProperty('--sg-song-tint-2', rgba(songCurrent.secondary, alpha2));
  rootStyle.setProperty('--sg-song-tint-3', rgba(mixRgb, alpha3));
  rootStyle.setProperty('--sg-song-x', `${songPos.x.toFixed(2)}%`);
  rootStyle.setProperty('--sg-song-y', `${songPos.y.toFixed(2)}%`);
  rootStyle.setProperty('--sg-song-x2', `${songPos.x2.toFixed(2)}%`);
  rootStyle.setProperty('--sg-song-y2', `${songPos.y2.toFixed(2)}%`);
  rootStyle.setProperty('--sg-song-x3', `${(50 + (50 - songPos.x) * 0.6).toFixed(2)}%`);
  rootStyle.setProperty('--sg-song-y3', `${(50 + (50 - songPos.y2) * 0.5).toFixed(2)}%`);
  rootStyle.setProperty('--sg-grid-x', `${gridX.toFixed(2)}px`);
  rootStyle.setProperty('--sg-grid-y', `${gridY.toFixed(2)}px`);
  rootStyle.setProperty('--sg-sweep-x', `${sweepX}%`);
  rootStyle.setProperty('--sg-sweep-alpha', sweepAlpha);
  rootStyle.setProperty('--sg-bass', bandBass.toFixed(3));
  rootStyle.setProperty('--sg-mid', bandMid.toFixed(3));
  rootStyle.setProperty('--sg-treble', bandTreble.toFixed(3));
  rootStyle.setProperty('--sg-rms', bandRms.toFixed(3));
};

const cancelColorFade = () => {
  if (songColorRaf) cancelAnimationFrame(songColorRaf);
  songColorRaf = 0;
};

const cancelMove = () => {
  if (songMoveRaf) cancelAnimationFrame(songMoveRaf);
  songMoveRaf = 0;
};

const fadeSongTo = (palette, duration) => {
  cancelColorFade();
  if (!songActive || disposed) return;
  const fromPrimary = songCurrent.primary.slice();
  const fromSecondary = songCurrent.secondary.slice();
  const toPrimary = palette.primary.slice();
  const toSecondary = palette.secondary.slice();
  const instant =
    !(duration > 0) ||
    prefersReducedMotion() ||
    document.documentElement.dataset.performance === 'true';

  if (instant) {
    songCurrent = { primary: toPrimary, secondary: toSecondary };
    applySongVars(true);
    return;
  }

  const t0 = performance.now();
  const tick = (now) => {
    if (disposed) return;
    const t = clamp01((now - t0) / duration);
    const e = easeInOutCubic(t);
    songCurrent.primary = [
      mix(fromPrimary[0], toPrimary[0], e),
      mix(fromPrimary[1], toPrimary[1], e),
      mix(fromPrimary[2], toPrimary[2], e),
    ];
    songCurrent.secondary = [
      mix(fromSecondary[0], toSecondary[0], e),
      mix(fromSecondary[1], toSecondary[1], e),
      mix(fromSecondary[2], toSecondary[2], e),
    ];
    applySongVars(t >= 1);
    if (t < 1) songColorRaf = requestAnimationFrame(tick);
    else songColorRaf = 0;
  };
  songColorRaf = requestAnimationFrame(tick);
};

const moveSongTo = (spot, duration, easing = easeInOutCubic) => {
  cancelMove();
  if (!songActive || disposed || !spot) return;
  const from = { ...songPos };
  const to = {
    x: spot.x,
    y: spot.y,
    x2: spot.x2 ?? spot.x,
    y2: spot.y2 ?? spot.y,
  };
  const instant =
    !(duration > 0) ||
    prefersReducedMotion() ||
    document.documentElement.dataset.performance === 'true';

  if (instant) {
    songPos = to;
    applySongVars(true);
    return;
  }

  const t0 = performance.now();
  const tick = (now) => {
    if (disposed) return;
    const t = clamp01((now - t0) / duration);
    const e = easing(t);
    songPos = {
      x: mix(from.x, to.x, e),
      y: mix(from.y, to.y, e),
      x2: mix(from.x2, to.x2, e),
      y2: mix(from.y2, to.y2, e),
    };
    applySongVars(t >= 1);
    if (t < 1) songMoveRaf = requestAnimationFrame(tick);
    else songMoveRaf = 0;
  };
  songMoveRaf = requestAnimationFrame(tick);
};

const cancelPulse = () => {
  if (pulseRaf) cancelAnimationFrame(pulseRaf);
  pulseRaf = 0;
  pulseLastAt = 0;
  beatPulse = 0;
};

const pulseTick = (now) => {
  if (disposed || !songActive) {
    pulseRaf = 0;
    return;
  }
  const dt = Math.max(0, Math.min(80, now - pulseLastAt));
  pulseLastAt = now;
  beatPulse *= Math.exp(-dt / BEAT_PULSE_DECAY_MS);
  if (beatPulse < 0.01) {
    beatPulse = 0;
    pulseRaf = 0;
  } else {
    pulseRaf = requestAnimationFrame(pulseTick);
  }
  applySongVars(beatPulse === 0);
};

const triggerBeatPulse = (strength, now) => {
  beatPulse = Math.max(beatPulse, clamp01(strength));
  if (!pulseRaf) {
    pulseLastAt = now;
    pulseRaf = requestAnimationFrame(pulseTick);
  }
  applySongVars(true);
};

const setMotionQuality = (level) => {
  motionQuality = Math.max(0, Math.min(2, level));
  if (motionQuality === 0) {
    motionMinInterval = 0;
  } else {
    const avg = motionAvgFrame > 0 ? motionAvgFrame : 16.7;
    const factor = motionQuality === 1 ? 1.2 : 2.2;
    motionMinInterval = Math.min(120, Math.max(motionQuality === 1 ? 20 : 36, avg * factor));
  }
};

const motionMonitorTick = (now) => {
  if (disposed || !songActive || document.documentElement.dataset.performance === 'true' || prefersReducedMotion()) {
    motionMonitorRaf = 0;
    return;
  }
  if (motionLastTickAt > 0) {
    const dt = now - motionLastTickAt;
    if (dt > 0 && dt < 120) {
      motionAvgFrame = motionAvgFrame > 0 ? motionAvgFrame * 0.92 + dt * 0.08 : dt;
      if (motionAvgFrame > 28) {
        if (motionQuality < 2) {
          motionSlowAcc += dt;
          motionFastAcc = Math.max(0, motionFastAcc - dt);
          if (motionSlowAcc > 1400) {
            setMotionQuality(motionQuality + 1);
            motionSlowAcc = 0;
            motionFastAcc = 0;
          }
        } else {
          motionSlowAcc = 0;
        }
      } else if (motionAvgFrame < 20) {
        if (motionQuality > 0) {
          motionFastAcc += dt;
          motionSlowAcc = Math.max(0, motionSlowAcc - dt);
          if (motionFastAcc > 3000) {
            setMotionQuality(motionQuality - 1);
            motionSlowAcc = 0;
            motionFastAcc = 0;
          }
        } else {
          motionFastAcc = 0;
        }
      } else {
        motionSlowAcc = Math.max(0, motionSlowAcc - dt * 0.5);
        motionFastAcc = Math.max(0, motionFastAcc - dt * 0.5);
      }
    }
  }
  motionLastTickAt = now;
  motionMonitorRaf = requestAnimationFrame(motionMonitorTick);
};

const startMotionMonitor = () => {
  if (motionMonitorRaf || !songActive) return;
  motionAvgFrame = 0;
  motionLastTickAt = 0;
  motionSlowAcc = 0;
  motionFastAcc = 0;
  motionMonitorRaf = requestAnimationFrame(motionMonitorTick);
};

const stopMotionMonitor = () => {
  if (motionMonitorRaf) cancelAnimationFrame(motionMonitorRaf);
  motionMonitorRaf = 0;
  motionLastTickAt = 0;
  motionAvgFrame = 0;
  motionSlowAcc = 0;
  motionFastAcc = 0;
  setMotionQuality(0);
  motionLastStyleAt = -1;
};

const resetBeatState = () => {
  cancelPulse();
  beatBaseline = 0;
  beatPrevEnergy = 0;
  beatRms = 0;
  beatLastAt = 0;
  beatFrames = 0;
  lastMoveAt = 0;
  beatIntervals.length = 0;
  beatPeriodMs = 0;
};

const resetSongBackground = () => {
  songArtToken += 1;
  cancelColorFade();
  cancelMove();
  cancelGridPulse();
  stopTrackSequence();
  resetBeatState();
  stopMotionMonitor();
  activeSongKey = '';
  songActive = false;
  const s = document.documentElement.style;
  s.removeProperty('--sg-song-art');
  s.removeProperty('--sg-song-accent');
  s.removeProperty('--sg-ui-accent');
  s.removeProperty('--sg-ui-accent-hi');
  s.removeProperty('--sg-ui-accent-lo');
  s.removeProperty('--sg-ui-accent-ink');
  s.removeProperty('--sg-ui-accent-soft');
  s.removeProperty('--sg-ui-accent-glow');
  s.removeProperty('--sg-ui-accent-oled');
  s.removeProperty('--sg-ui-accent-text');
  s.removeProperty('--sg-song-tint');
  s.removeProperty('--sg-song-tint-2');
  s.removeProperty('--sg-song-tint-3');
  s.removeProperty('--sg-song-x');
  s.removeProperty('--sg-song-y');
  s.removeProperty('--sg-song-x2');
  s.removeProperty('--sg-song-y2');
  s.removeProperty('--sg-song-x3');
  s.removeProperty('--sg-song-y3');
  s.removeProperty('--sg-grid-x');
  s.removeProperty('--sg-grid-y');
  s.removeProperty('--sg-sweep-x');
  s.removeProperty('--sg-sweep-alpha');

  s.removeProperty('--sg-song-grid');
  s.removeProperty('--sg-bass');
  s.removeProperty('--sg-mid');
  s.removeProperty('--sg-treble');
  s.removeProperty('--sg-rms');
};

const sampleSongArtwork = (url, token, onDone) => {
  if (songPaletteCache.has(url)) {
    onDone(songPaletteCache.get(url));
    return;
  }
  let img;
  try {
    img = new Image();
  } catch (_) {
    onDone(null);
    return;
  }
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (disposed || token !== songArtToken) return;
    let palette = null;
    try {
      palette = paletteFromImage(img);
    } catch (_) {
      palette = null;
    }
    if (songPaletteCache.size > 24) songPaletteCache.clear();
    songPaletteCache.set(url, palette);
    if (!disposed && token === songArtToken) onDone(palette);
  };
  img.onerror = () => {
    if (disposed || token !== songArtToken) return;
    if (songPaletteCache.size > 24) songPaletteCache.clear();
    songPaletteCache.set(url, null);
    onDone(null);
  };
  img.src = url;
};

const NOW_ART_FADE_MS = 1600;

let nowArtObserver = null;
let nowArtHost = null;
let nowArtLayer = null;
let nowArtPlanes = [];
let nowArtActive = 0;
let nowArtShown = null;
let nowArtWantedCss = 'none';
let nowArtFadeRaf = 0;
let nowArtOpacity = [0, 0];

const ensureNowArtLayer = () => {
  if (nowArtLayer) return nowArtLayer;
  nowArtLayer = document.createElement('div');
  nowArtLayer.className = 'sg-np-art-layer';
  nowArtLayer.setAttribute('aria-hidden', 'true');
  const a = document.createElement('div');
  a.className = 'sg-np-art-plane';
  a.style.opacity = '0';
  const b = document.createElement('div');
  b.className = 'sg-np-art-plane';
  b.style.opacity = '0';
  nowArtLayer.append(a, b);
  nowArtPlanes = [a, b];
  nowArtOpacity = [0, 0];
  return nowArtLayer;
};

const cancelNowArtFade = () => {
  if (nowArtFadeRaf) cancelAnimationFrame(nowArtFadeRaf);
  nowArtFadeRaf = 0;
};

const showNowArtPlane = (index) => {
  const active = nowArtPlanes[index];
  const other = nowArtPlanes[1 - index];
  if (active) active.style.opacity = '1';
  if (other) other.style.opacity = '0';
  nowArtActive = index;
  nowArtOpacity = [0, 0];
  nowArtOpacity[index] = 1;
};

const applyNowArt = (wanted, animate) => {
  ensureNowArtLayer();
  const target = wanted || 'none';
  const instant =
    !animate ||
    nowArtShown === null ||
    document.documentElement.dataset.performance === 'true' ||
    prefersReducedMotion();
  cancelNowArtFade();
  if (instant) {
    const active = nowArtPlanes[nowArtActive];
    if (active) active.style.backgroundImage = target;
    showNowArtPlane(nowArtActive);
    nowArtShown = target;
    return;
  }
  const prevIndex = nowArtActive;
  const nextIndex = 1 - prevIndex;
  const nextPlane = nowArtPlanes[nextIndex];
  const prevPlane = nowArtPlanes[prevIndex];
  if (!nextPlane || !prevPlane) return;
  const startNext = nowArtOpacity[nextIndex] || 0;
  const startPrev = nowArtOpacity[prevIndex] || 0;
  nextPlane.style.backgroundImage = target;
  nextPlane.style.opacity = startNext.toFixed(3);
  prevPlane.style.opacity = startPrev.toFixed(3);
  nowArtActive = nextIndex;
  nowArtShown = target;
  const startedAt = performance.now();
  const tick = (ts) => {
    if (disposed) {
      nowArtFadeRaf = 0;
      return;
    }
    const now = typeof ts === 'number' ? ts : performance.now();
    let t = (now - startedAt) / NOW_ART_FADE_MS;
    if (t < 0) t = 0;
    if (t >= 1) {
      nextPlane.style.opacity = '1';
      prevPlane.style.opacity = '0';
      nowArtOpacity[nextIndex] = 1;
      nowArtOpacity[prevIndex] = 0;
      nowArtFadeRaf = 0;
      return;
    }
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const nextOp = startNext + (1 - startNext) * eased;
    const prevOp = startPrev * (1 - eased);
    nextPlane.style.opacity = nextOp.toFixed(3);
    prevPlane.style.opacity = prevOp.toFixed(3);
    nowArtOpacity[nextIndex] = nextOp;
    nowArtOpacity[prevIndex] = prevOp;
    nowArtFadeRaf = requestAnimationFrame(tick);
  };
  nowArtFadeRaf = requestAnimationFrame(tick);
};

const attachNowArtLayer = (host) => {
  ensureNowArtLayer();
  if (nowArtHost && nowArtHost !== host) {
    try {
      delete nowArtHost.dataset.sgArtReady;
    } catch (_) {}
  }
  if (nowArtLayer.parentNode !== host) {
    if (nowArtLayer.parentNode) nowArtLayer.parentNode.removeChild(nowArtLayer);
    host.insertBefore(nowArtLayer, host.firstChild || null);
  }
  if (host.dataset.sgArtReady !== 'true') host.dataset.sgArtReady = 'true';
  nowArtHost = host;
};

const syncNowPlayingArt = () => {
  if (disposed) return;
  const host = document.querySelector('[data-lw="now-playing"]');
  if (!host) {
    if (nowArtHost) {
      try {
        delete nowArtHost.dataset.sgArtReady;
      } catch (_) {}
    }
    nowArtHost = null;
    if (nowArtLayer && nowArtLayer.parentNode) nowArtLayer.parentNode.removeChild(nowArtLayer);
    return;
  }
  const wanted = nowArtWantedCss || 'none';
  const changed = wanted !== nowArtShown;
  attachNowArtLayer(host);
  if (changed) {
    applyNowArt(wanted, true);
  } else if (!nowArtFadeRaf) {
    const active = nowArtPlanes[nowArtActive];
    const other = nowArtPlanes[1 - nowArtActive];
    if (active) {
      if (active.style.backgroundImage !== wanted) active.style.backgroundImage = wanted;
      active.style.opacity = '1';
    }
    if (other) other.style.opacity = '0';
    nowArtOpacity = [0, 0];
    nowArtOpacity[nowArtActive] = 1;
  }
};

const setNowPlayingArt = (cssUrl) => {
  nowArtWantedCss = cssUrl || 'none';
  syncNowPlayingArt();
};

const startNowPlayingArtObserver = () => {
  if (typeof MutationObserver === 'function' && document.body) {
    nowArtObserver = new MutationObserver(() => {
      syncNowPlayingArt();
      runTrackSequenceArt();
    });
    nowArtObserver.observe(document.body, { childList: true, subtree: true });
  }
  syncNowPlayingArt();
  runTrackSequenceArt();
};

const stopNowPlayingArtObserver = () => {
  cancelNowArtFade();
  if (nowArtObserver) {
    try {
      nowArtObserver.disconnect();
    } catch (_) {}
    nowArtObserver = null;
  }
  if (nowArtLayer && nowArtLayer.parentNode) nowArtLayer.parentNode.removeChild(nowArtLayer);
  if (nowArtHost) {
    try {
      delete nowArtHost.dataset.sgArtReady;
    } catch (_) {}
  }
  nowArtHost = null;
  nowArtLayer = null;
  nowArtPlanes = [];
  nowArtActive = 0;
  nowArtShown = null;
  nowArtWantedCss = 'none';
  nowArtOpacity = [0, 0];
};

let gridPulseRaf = 0;
let trackSeqTimer = 0;
let trackSeqActive = false;
let trackSeqUntil = 0;
let trackSeqHost = null;
let trackSeqCoverNode = null;
let trackSeqOledsDone = false;
let npScanNode = null;

const cancelGridPulse = () => {
  if (gridPulseRaf) cancelAnimationFrame(gridPulseRaf);
  gridPulseRaf = 0;
};

const animateGridPulse = (targetStep) => {
  cancelGridPulse();
  const rootS = document.documentElement.style;
  const instant =
    prefersReducedMotion() ||
    document.documentElement.dataset.performance === 'true' ||
    motionQuality > 0;
  if (instant) {
    rootS.setProperty('--sg-song-grid', `${targetStep}px`);
    return;
  }
  const tightMs = 140;
  const releaseMs = 480;
  const t0 = performance.now();
  const tick = (now) => {
    if (disposed) {
      gridPulseRaf = 0;
      return;
    }
    const elapsed = now - t0;
    if (elapsed >= tightMs + releaseMs) {
      rootS.setProperty('--sg-song-grid', `${targetStep}px`);
      gridPulseRaf = 0;
      return;
    }
    let step;
    if (elapsed <= tightMs) {
      const e = easeOutCubic(clamp01(elapsed / tightMs));
      step = mix(targetStep, targetStep * 0.78, e);
    } else {
      const e = easeInOutCubic(clamp01((elapsed - tightMs) / releaseMs));
      step = mix(targetStep * 0.78, targetStep, e);
    }
    rootS.setProperty('--sg-song-grid', `${step.toFixed(2)}px`);
    gridPulseRaf = requestAnimationFrame(tick);
  };
  gridPulseRaf = requestAnimationFrame(tick);
};

const stopTrackSequence = () => {
  trackSeqActive = false;
  if (trackSeqTimer) {
    clearTimeout(trackSeqTimer);
    trackSeqTimer = 0;
  }
};

const triggerNpScanline = (host) => {
  if (!host) return;
  let scan = host.querySelector('.sg-np-scanline');
  if (!scan) {
    scan = document.createElement('div');
    scan.className = 'sg-np-scanline';
    scan.setAttribute('aria-hidden', 'true');
    host.appendChild(scan);
  }
  scan.classList.remove('is-refreshing');
  void scan.offsetWidth;
  scan.classList.add('is-refreshing');
  npScanNode = scan;
};

const triggerCoverSnap = (node) => {
  if (!node || !node.classList) return;
  node.classList.remove('sg-cover-snap');
  void node.offsetWidth;
  node.classList.add('sg-cover-snap');
  node.addEventListener(
    'animationend',
    () => node.classList.remove('sg-cover-snap'),
    { once: true }
  );
};

const runTrackSequenceArt = () => {
  if (disposed || !trackSeqActive) return;
  if (
    performance.now() > trackSeqUntil ||
    prefersReducedMotion() ||
    document.documentElement.dataset.performance === 'true'
  ) {
    trackSeqActive = false;
    return;
  }
  const host = document.querySelector('[data-lw="now-playing"]');
  if (host) {
    if (trackSeqHost !== host) {
      trackSeqHost = host;
      trackSeqCoverNode = null;
      triggerNpScanline(host);
    } else if (!npScanNode || npScanNode.parentNode !== host) {
      triggerNpScanline(host);
    }
    const cover = host.querySelector('[data-lw="artwork"], .now-cover');
    if (cover && cover !== trackSeqCoverNode) {
      trackSeqCoverNode = cover;
      triggerCoverSnap(cover);
    }
  }
  if (!trackSeqOledsDone) {
    trackSeqOledsDone = true;
    const nodes = document.querySelectorAll('.sg-oled-screen, .sg-mini-oled, .sg-greeting-oled');
    nodes.forEach((node) => {
      node.classList.remove('sg-oled-refresh');
      void node.offsetWidth;
      node.classList.add('sg-oled-refresh');
    });
  }
};

const playTrackSequence = (gridStep) => {
  if (disposed) return;
  animateGridPulse(gridStep);
  if (prefersReducedMotion() || document.documentElement.dataset.performance === 'true') return;
  trackSeqActive = true;
  trackSeqUntil = performance.now() + 1100;
  trackSeqHost = null;
  trackSeqCoverNode = null;
  trackSeqOledsDone = false;
  runTrackSequenceArt();
  if (trackSeqTimer) clearTimeout(trackSeqTimer);
  trackSeqTimer = setTimeout(() => {
    trackSeqTimer = 0;
    runTrackSequenceArt();
  }, 120);
};

const cleanupTrackSequenceArt = () => {
  stopTrackSequence();
  document.querySelectorAll('.sg-cover-snap').forEach((n) => n.classList.remove('sg-cover-snap'));
  document.querySelectorAll('.sg-oled-refresh').forEach((n) => n.classList.remove('sg-oled-refresh'));
  document.querySelectorAll('.sg-np-scanline').forEach((n) => n.remove());
  npScanNode = null;
  trackSeqHost = null;
  trackSeqCoverNode = null;
};

const onSongSpectrum = (frame) => {
  if (disposed || !songActive || document.documentElement.dataset.performance === 'true') return;
  if (prefersReducedMotion()) return;

  const bins = frame?.bins;
  const rawRms = typeof frame?.rms === 'number' ? Math.max(0, Math.min(1, frame.rms)) : 0;
  let bass = 0;
  let mid = 0;
  let treble = 0;
  if (Array.isArray(bins) && bins.length) {
    const avgRange = (start, end) => {
      const s = Math.min(start, bins.length);
      const e = Math.min(end, bins.length);
      if (e <= s) return 0;
      let sum = 0;
      for (let i = s; i < e; i++) {
        const v = Number(bins[i]);
        if (Number.isFinite(v)) sum += Math.max(0, Math.min(1, v));
      }
      return sum / (e - s);
    };
    bass = avgRange(0, 9);
    mid = avgRange(17, 29);
    treble = avgRange(34, 48);
  }
  bandBass += (bass - bandBass) * 0.30;
  bandMid += (mid - bandMid) * 0.28;
  bandTreble += (treble - bandTreble) * 0.26;
  bandRms += (rawRms - bandRms) * 0.30;
  beatFrames += 1;
  if (beatFrames === 1) beatRms = rawRms;
  else beatRms += (rawRms - beatRms) * 0.4;
  const energy = bass * 0.82 + beatRms * 0.18;
  const now = performance.now();
  if (now - bandLastApplyAt >= 33) {
    bandLastApplyAt = now;
    applySongVars(true);
  }
  if (beatFrames < 6) {
    beatBaseline = energy;
    beatPrevEnergy = energy;
    return;
  }

  beatBaseline += (energy - beatBaseline) * 0.02;
  const rise = energy - beatPrevEnergy;
  const overBaseline = energy - beatBaseline;
  const line = Math.max(0.011, beatBaseline * 0.045);
  const isBeat = energy > 0.055 && rise > 0.002 && overBaseline > line && now - beatLastAt > 180;

  if (isBeat) {
    const interval = beatLastAt > 0 ? now - beatLastAt : 0;
    if (interval >= 220 && interval <= 1500) {
      beatIntervals.push(interval);
      if (beatIntervals.length > 7) beatIntervals.shift();
      const sorted = beatIntervals.slice().sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      beatPeriodMs = beatPeriodMs > 0 ? mix(beatPeriodMs, median, 0.4) : median;
    }
    const strength = clamp01((overBaseline - line) / 0.15 + 0.46);
    beatLastAt = now;
    lastMoveAt = now;
    triggerBeatPulse(strength, now);
    const moveMs = beatPeriodMs > 0 ? Math.max(230, Math.min(600, beatPeriodMs * 0.55)) : BEAT_MOVE_MS;
    moveSongTo(pickNextSpot(songPos), moveMs, easeOutCubic);
  } else if (now - lastMoveAt > AMBIENT_IDLE_MS) {
    lastMoveAt = now;
    moveSongTo(pickNextSpot(songPos), AMBIENT_MOVE_MS + Math.random() * 900, easeInOutCubic);
  }
  beatPrevEnergy = energy;
};

const applySongBackground = (track) => {
  if (disposed) return;
  if (!track || document.documentElement.dataset.performance === 'true') {
    resetSongBackground();
    setNowPlayingArt('none');
    return;
  }

  const h = hashTrack(track);
  const isDark = document.documentElement.dataset.lwThemeVariant === 'zurich-dark';
  const artUrl = typeof track.artworkUrl === 'string' ? track.artworkUrl.trim() : '';
  const artCss = artUrl ? `url("${artUrl.replace(/["\\()\n\r]/g, '')}")` : 'none';
  const songKey = `${h}|${artUrl}`;

  if (songActive && songKey === activeSongKey) {
    applySongVars(true);
    setNowPlayingArt(artCss);
    return;
  }

  songActive = true;
  activeSongKey = songKey;
  const token = ++songArtToken;
  resetBeatState();
  lastMoveAt = performance.now();
  startMotionMonitor();
  const rootStyle = document.documentElement.style;
  const gridStep = 76 + ((h >> 14) % 32);

  rootStyle.setProperty('--sg-song-art', artCss);
  setNowPlayingArt(artCss);
  playTrackSequence(gridStep);

  songSpotIndex = h % SONG_SPOTS.length;
  const spot = SONG_SPOTS[songSpotIndex];
  const fallback = fallbackSongPalette(track, h, isDark);
  const cached = artUrl ? songPaletteCache.get(artUrl) : undefined;
  const firstPalette = cached || fallback;
  fadeSongTo(firstPalette, SONG_FADE_MS);
  moveSongTo(spot, SONG_FADE_MS, easeInOutCubic);

  if (artUrl && cached === undefined) {
    sampleSongArtwork(artUrl, token, (palette) => {
      if (disposed || token !== songArtToken || activeSongKey !== songKey) return;
      if (palette) fadeSongTo(palette, SONG_ART_FADE_MS);
    });
  }
};

try {
  applySongBackground(LastWave?.player?.getCurrentTrack?.() || null);
  startNowPlayingArtObserver();
  if (LastWave?.events?.on) {
    const offBgTrack = LastWave.events.on('trackChange', (track) =>
      applySongBackground(track || LastWave?.player?.getCurrentTrack?.() || null)
    );
    if (typeof offBgTrack === 'function') offs.push(offBgTrack);
    const offBgPlay = LastWave.events.on('playState', (st) => {
      if (!st?.isPlaying && songActive) {
        bandBass = 0;
        bandMid = 0;
        bandTreble = 0;
        bandRms = 0;
        beatPulse = 0;
        applySongVars(true);
      }
    });
    if (typeof offBgPlay === 'function') offs.push(offBgPlay);
  }
  if (LastWave?.theme?.onVariantChange) {
    const offBgVar = LastWave.theme.onVariantChange(() => {
      applySongBackground(LastWave?.player?.getCurrentTrack?.() || null);
    });
    if (typeof offBgVar === 'function') offs.push(offBgVar);
  }
  if (LastWave?.player?.onSpectrum) {
    const offBgSpec = LastWave.player.onSpectrum(onSongSpectrum);
    if (typeof offBgSpec === 'function') offs.push(offBgSpec);
  }
  offs.push(() => {
    resetSongBackground();
    songPaletteCache.clear();
    stopNowPlayingArtObserver();
    cleanupTrackSequenceArt();
  });
} catch (_) {}

/* --------------------------------------------------------------------------
 * 4. Bold Solid Swiss Hardware SVG Icon Pack (Etched Keycap Glyphs)
 * -------------------------------------------------------------------------- */
try {
  if (LastWave?.ui?.registerIconPack) {
    const offIcons = LastWave.ui.registerIconPack(
      {
        play: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6.5 4.2c0-.9 1-1.4 1.8-.9l11.2 7.8c.7.5.7 1.4 0 1.9L8.3 20.8c-.8.5-1.8 0-1.8-.9V4.2z"/></svg>',
        pause: '<svg viewBox="0 0 24 24"><rect x="5.5" y="4" width="4.8" height="16" rx="1.4" fill="currentColor"/><rect x="13.7" y="4" width="4.8" height="16" rx="1.4" fill="currentColor"/></svg>',
        next: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4.5 5.3c0-.8.9-1.3 1.6-.8l9.2 6.7c.6.4.6 1.2 0 1.6l-9.2 6.7c-.7.5-1.6 0-1.6-.8V5.3z"/><rect x="16.5" y="4.5" width="3.2" height="15" rx="1" fill="currentColor"/></svg>',
        prev: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.5 5.3c0-.8-.9-1.3-1.6-.8l-9.2 6.7c-.6.4-.6 1.2 0 1.6l9.2 6.7c.7.5 1.6 0 1.6-.8V5.3z"/><rect x="4.3" y="4.5" width="3.2" height="15" rx="1" fill="currentColor"/></svg>',
        shuffle: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 3l4.5 4.2L16 11.4V8.6h-2.6l-2.8 3.6 2.8 3.6H16v-2.8l4.5 4.2L16 21.4v-2.8h-3.8c-.6 0-1.2-.3-1.6-.8L8.4 15l-2.2 2.8c-.4.5-1 .8-1.6.8H3v-2.6h1.2l2.6-3.4-2.6-3.4H3V6.6h1.6c.6 0 1.2.3 1.6.8l2.2 2.8 2.2-2.8c.4-.5 1-.8 1.6-.8H16V3.8z"/></svg>',
        repeat: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M17 2.5l4 3.8-4 3.8V7.6H6.5v4.2H4V6.3C4 5.5 4.7 4.9 5.5 4.9H17V2.5zM7 21.5l-4-3.8 4-3.8v2.5h10.5v-4.2H20v5.5c0 .8-.7 1.4-1.5 1.4H7v2.4z"/></svg>',
        repeatOne: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M17 2.5l4 3.8-4 3.8V7.6H6.5v4.2H4V6.3C4 5.5 4.7 4.9 5.5 4.9H17V2.5zM7 21.5l-4-3.8 4-3.8v2.5h10.5v-4.2H20v5.5c0 .8-.7 1.4-1.5 1.4H7v2.4z"/><rect x="11" y="9" width="2.2" height="6" rx=".6" fill="currentColor"/></svg>',
        home: '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M11.2 3.3a1.3 1.3 0 011.6 0l7.5 6c.4.3.7.9.7 1.4V19a2 2 0 01-2 2H5a2 2 0 01-2-2v-8.3c0-.5.3-1.1.7-1.4l7.5-6zM10.5 13a1.5 1.5 0 013 0v4.5h-3V13z"/></svg>',
        search: '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M10.5 3.5a7 7 0 104.3 12.5l4.1 4.1a1.4 1.4 0 002-2l-4.1-4.1A7 7 0 0010.5 3.5zm0 3a4 4 0 100 8 4 4 0 000-8z"/></svg>',
        library: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4" width="4.5" height="16" rx="1.2" fill="currentColor"/><rect x="9.8" y="4" width="4.5" height="16" rx="1.2" fill="currentColor"/><path fill="currentColor" d="M16 4.4c0-.6.6-1 1.2-.8l3.5.9c.5.1.8.6.8 1.1v13.6c0 .5-.4.8-.9.8h-3.6c-.6 0-1-.4-1-1V4.4z"/></svg>',
        queue: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="3" rx="1.2" fill="currentColor"/><rect x="3.5" y="10.5" width="17" height="3" rx="1.2" fill="currentColor"/><rect x="3.5" y="16" width="11" height="3" rx="1.2" fill="currentColor"/></svg>',
        eq: '<svg viewBox="0 0 24 24"><rect x="4.5" y="4" width="3" height="16" rx="1.5" fill="currentColor"/><rect x="10.5" y="4" width="3" height="16" rx="1.5" fill="currentColor"/><rect x="16.5" y="4" width="3" height="16" rx="1.5" fill="currentColor"/><rect x="3" y="13" width="6" height="3.2" rx="1" fill="currentColor"/><rect x="9" y="7.5" width="6" height="3.2" rx="1" fill="currentColor"/><rect x="15" y="14" width="6" height="3.2" rx="1" fill="currentColor"/></svg>',
        stats: '<svg viewBox="0 0 24 24"><rect x="3.5" y="12" width="4.4" height="8" rx="1.2" fill="currentColor"/><rect x="9.8" y="5" width="4.4" height="15" rx="1.2" fill="currentColor"/><rect x="16.1" y="9" width="4.4" height="11" rx="1.2" fill="currentColor"/></svg>',
        settings: '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M10.3 2.5h3.4l.7 2.4c.5.2 1 .4 1.4.7l2.3-.9 2.4 2.4-.9 2.3c.3.5.5.9.7 1.4l2.4.7v3.4l-2.4.7c-.2.5-.4 1-.7 1.4l.9 2.3-2.4 2.4-2.3-.9c-.5.3-.9.5-1.4.7l-.7 2.4h-3.4l-.7-2.4c-.5-.2-1-.4-1.4-.7l-2.3.9-2.4-2.4.9-2.3c-.3-.5-.5-.9-.7-1.4l-2.4-.7v-3.4l2.4-.7c.2-.5.4-1 .7-1.4l-.9-2.3 2.4-2.4 2.3.9c.5-.3.9-.5 1.4-.7l.7-2.4zM12 8.8a3.2 3.2 0 100 6.4 3.2 3.2 0 000-6.4z"/></svg>',
        heart: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 20.6l-1.3-1.2C5.4 14.6 2.5 11.9 2.5 8.4A4.9 4.9 0 017.4 3.5c1.8 0 3.5.9 4.6 2.3 1.1-1.4 2.8-2.3 4.6-2.3a4.9 4.9 0 014.9 4.9c0 3.5-2.9 6.2-8.2 11l-1.3 1.2z"/></svg>',
        layers: '<svg viewBox="0 0 24 24"><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.8" fill="currentColor"/><rect x="13" y="3.5" width="7.5" height="7.5" rx="1.8" fill="currentColor"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.8" fill="currentColor"/><rect x="13" y="13" width="7.5" height="7.5" rx="1.8" fill="currentColor"/></svg>',
        playlists: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="12" height="2.8" rx="1" fill="currentColor"/><rect x="3.5" y="10" width="12" height="2.8" rx="1" fill="currentColor"/><rect x="3.5" y="15" width="8" height="2.8" rx="1" fill="currentColor"/><path fill="currentColor" d="M16.5 10.5v7.2a2.5 2.5 0 11-2-2.4V9.5c0-.6.5-1 1.1-1h4.4v2h-3.5z"/></svg>',
        lyrics: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4.5A2.5 2.5 0 016.5 2h11A2.5 2.5 0 0120 4.5v10A2.5 2.5 0 0117.5 17H9l-4.2 3.6c-.4.3-.8 0-.8-.5V4.5zM7.5 7.2h9v2h-9v-2zm0 4h6v2h-6v-2z"/></svg>',
        volume: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.5 9.5H7l5-4.2c.6-.5 1.5-.1 1.5.7v12c0 .8-.9 1.2-1.5.7L7 14.5H3.5c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1zm13.2-1.8a6 6 0 010 8.6l-1.5-1.5a4 4 0 000-5.6l1.5-1.5z"/></svg>',
        volumeMute: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M3.5 9.5H7l5-4.2c.6-.5 1.5-.1 1.5.7v12c0 .8-.9 1.2-1.5.7L7 14.5H3.5c-.6 0-1-.4-1-1v-3c0-.6.4-1 1-1zm13.4 2.5l2.8-2.8 1.5 1.5-2.8 2.8 2.8 2.8-1.5 1.5-2.8-2.8-2.8 2.8-1.5-1.5 2.8-2.8-2.8-2.8 1.5-1.5 2.8 2.8z"/></svg>',
        miniPlayer: '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M3.5 5A2.5 2.5 0 016 2.5h12A2.5 2.5 0 0120.5 5v14a2.5 2.5 0 01-2.5 2.5H6A2.5 2.5 0 013.5 19V5zm8 7.5a1.2 1.2 0 011.2-1.2h5.1a1.2 1.2 0 011.2 1.2v4.3a1.2 1.2 0 01-1.2 1.2h-5.1a1.2 1.2 0 01-1.2-1.2v-4.3z"/></svg>',
        plus: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M10.8 4.5h2.4v6.3h6.3v2.4h-6.3v6.3h-2.4v-6.3H4.5v-2.4h6.3V4.5z"/></svg>',
        headphones: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3.5a8.5 8.5 0 00-8.5 8.5v5.5A2.5 2.5 0 006 20h1.5a1.5 1.5 0 001.5-1.5v-4A1.5 1.5 0 007.5 13H6v-1a6 6 0 1112 0v1h-1.5a1.5 1.5 0 00-1.5 1.5v4a1.5 1.5 0 001.5 1.5H18a2.5 2.5 0 002.5-2.5V12A8.5 8.5 0 0012 3.5z"/></svg>',
        store: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4.5h16l1.2 4.3a2.7 2.7 0 01-2.6 3.4c-.9 0-1.7-.4-2.2-1.1a2.7 2.7 0 01-4.4 0 2.7 2.7 0 01-4.4 0 2.7 2.7 0 01-2.2 1.1A2.7 2.7 0 012.8 8.8L4 4.5zm1 9.3h14v5.7a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 19.5v-5.7z"/></svg>',
        jam: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm7.5 1a2.8 2.8 0 100-5.6 2.8 2.8 0 000 5.6zM9 13c-3.3 0-6 1.8-6 4.2V19a1 1 0 001 1h10a1 1 0 001-1v-1.8C15 14.8 12.3 13 9 13zm7.5 1c-.6 0-1.2.1-1.7.3.8.9 1.2 2 1.2 3.2V20h4a1 1 0 001-1v-1.5c0-2-2-3.5-4.5-3.5z"/></svg>',
        contact: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12a4 4 0 100-8 4 4 0 000 8zm0 2c-4 0-7.5 2-7.5 4.8V20a1 1 0 001 1h13a1 1 0 001-1v-1.2c0-2.8-3.5-4.8-7.5-4.8z"/></svg>',
        compass: '<svg viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zm3.8 5.7l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3z"/></svg>',
        radio: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 10a2 2 0 100 4 2 2 0 000-4zm-4.2-2.2a6 6 0 000 8.4l1.5-1.5a3.9 3.9 0 010-5.4L7.8 7.8zm8.4 0l-1.5 1.5a3.9 3.9 0 010 5.4l1.5 1.5a6 6 0 000-8.4z"/></svg>',
        sparkles: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-2.2L12 2z"/></svg>',
      },
      pluginId
    );
    if (typeof offIcons === 'function') offs.push(offIcons);
  }
} catch (_) {}

/* --------------------------------------------------------------------------
 * 5. OP-SWISS Hardware Console (/app/swiss-grid)
 * -------------------------------------------------------------------------- */
try {
  if (LastWave?.ui?.registerCustomApp) {
    const offApp = LastWave.ui.registerCustomApp(
      {
        id: 'swiss-grid-index',
        route: ROUTE,
        title: 'OP-Swiss Deck',
        mount(container) {
          let mounted = true;
          let rafId = 0;
          let latestBins = new Array(28).fill(0);
          let offSpec = null;
          let offTrack = null;
          let offPlay = null;
          let offQueue = null;
          let offProg = null;

          let artMode = getPref('artMode', 'color'); // color | bw
          let specMode = getPref('specMode', 'bars'); // bars | wave | off
          let jogAngle = 0;

          const wrap = el('div', 'sg-poster-wrap');
          const toolbar = el('div', 'sg-studio-bar');
          const chassis = el('article', 'sg-hw-chassis');
          wrap.append(toolbar, chassis);
          container.replaceChildren(wrap);

          let fillEl = null;
          let thumbEl = null;
          let timeEl = null;
          let volKnobCtrl = null;
          let jogKnobCtrl = null;
          let volSyncTimer = 0;

          const updateProgressUi = (posSec, durSec) => {
            if (!mounted || disposed) return;
            const dur = durSec || LastWave?.player?.getDuration?.() || 0;
            const pos = posSec ?? LastWave?.player?.getPosition?.() ?? 0;
            if (timeEl) timeEl.textContent = `${fmtTime(pos)} / ${fmtTime(dur)}`;
            const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
            if (fillEl) fillEl.style.width = `${pct.toFixed(2)}%`;
            if (thumbEl) thumbEl.style.left = `${pct.toFixed(2)}%`;
            if (jogKnobCtrl && !jogKnobCtrl.isGrabbing()) {
              jogAngle = (pos * 12) % 360;
              jogKnobCtrl.set(jogAngle, `JOG ${fmtTime(pos)}`);
            }
          };

          const buildToolbar = () => {
            toolbar.replaceChildren();
            const g1 = el('div', 'sg-studio-group');
            const artBw = artMode === 'bw';
            const artBtn = addLeverParts(el('button', 'sg-lever'), 'OLED ART', artBw);
            artBtn.type = 'button';
            artBtn.setAttribute('aria-label', `OLED Art ${artBw ? 'Black and White' : 'Color'}`);
            artBtn.title = `OLED Art: ${artBw ? 'B&W' : 'COLOR'}`;
            artBtn.addEventListener('click', () => {
              artMode = artMode === 'color' ? 'bw' : 'color';
              setPref('artMode', artMode);
              playMechClick('toggle');
              renderAll();
            });
            g1.append(
              artBtn,
              el('span', `sg-lever-state${artBw ? ' sg-lever-state--on' : ''}`, artBw ? 'B&W' : 'COLOR')
            );

            const g2 = el('div', 'sg-studio-group');
            g2.appendChild(el('span', 'sg-studio-label', 'METER'));
            [
              ['bars', 'BARS'],
              ['wave', 'WAVE'],
              ['radar', 'RADAR'],
              ['off', 'OFF'],
            ].forEach(([id, lbl]) => {
              const b = el('button', `sg-chip${specMode === id ? ' sg-chip--active' : ''}`, lbl);
              b.type = 'button';
              b.addEventListener('click', () => {
                playMechClick('key');
                specMode = id;
                setPref('specMode', id);
                renderAll();
              });
              g2.appendChild(b);
            });

            const g3 = el('div', 'sg-studio-group');
            const fxOn = Boolean(getPref('clickFx', true));
            const fxBtn = addLeverParts(el('button', 'sg-lever'), 'CLICK FX', fxOn);
            fxBtn.type = 'button';
            fxBtn.setAttribute('aria-label', `Click FX ${fxOn ? 'On' : 'Off'}`);
            fxBtn.title = `Click FX ${fxOn ? 'On' : 'Off'}`;
            fxBtn.addEventListener('click', () => {
              const next = !Boolean(getPref('clickFx', true));
              setPref('clickFx', next);
              playMechClick('toggle');
              buildToolbar();
            });
            g3.append(fxBtn, el('span', `sg-lever-state${fxOn ? ' sg-lever-state--on' : ''}`, fxOn ? 'ON' : 'OFF'));

            toolbar.append(g1, g2, g3);
          };

          const renderDeck = () => {
            if (!mounted || disposed) return;
            chassis.replaceChildren();

            const track = LastWave?.player?.getCurrentTrack?.() || null;
            const playing = Boolean(LastWave?.player?.isPlaying?.());
            const queue = LastWave?.player?.getQueue?.() || [];
            const dur = track?.durationSec || LastWave?.player?.getDuration?.() || 0;
            const pos = LastWave?.player?.getPosition?.() || 0;
            const vol = Math.round((LastWave?.player?.getVolume?.() ?? 0.8) * 100);
            const liked = track?.id && LastWave?.library?.isLiked ? LastWave.library.isLiked(track.id) : false;

            chassis.append(
              el('div', 'sg-screw sg-screw--tl'),
              el('div', 'sg-screw sg-screw--tr'),
              el('div', 'sg-screw sg-screw--bl'),
              el('div', 'sg-screw sg-screw--br'),
              el('div', 'sg-hw-tag', 'OP-SWISS // 025')
            );

            // Top Row: Speaker + Knobs + Dark OLED Screen
            const top = el('div', 'sg-hw-top');

            const speaker = el('div', 'sg-hw-speaker');
            speaker.appendChild(el('div', 'sg-speaker-circle'));
            top.appendChild(speaker);

            const encoders = el('div', 'sg-hw-encoders');
            const makeInteractiveKnob = (initialLabel, initialAngle, onDelta) => {
              const kw = el('div', 'sg-knob-wrap');
              const well = el('div', 'sg-knob-well');
              const k = el('div', 'sg-knob');
              const lbl = el('span', 'sg-knob-label', initialLabel);
              let angle = initialAngle;
              let grabbing = false;
              k.style.transform = `rotate(${angle}deg)`;
              k.title = 'Hold & drag or scroll to turn';

              k.addEventListener('pointerdown', (ev) => {
                ev.preventDefault();
                grabbing = true;
                k.classList.add('sg-knob--grabbing');
                try {
                  k.setPointerCapture(ev.pointerId);
                } catch (_) {}
                let lastX = ev.clientX;
                let lastY = ev.clientY;

                const onMove = (mv) => {
                  const dx = mv.clientX - lastX;
                  const dy = lastY - mv.clientY;
                  lastX = mv.clientX;
                  lastY = mv.clientY;
                  const delta = (dx + dy) * 1.4;
                  if (Math.abs(delta) < 0.05) return;
                  const res = onDelta(delta, angle);
                  if (res) {
                    angle = res.angle;
                    k.style.transform = `rotate(${angle}deg)`;
                    if (res.label) lbl.textContent = res.label;
                  }
                };

                const onUp = (upEv) => {
                  grabbing = false;
                  k.classList.remove('sg-knob--grabbing');
                  try {
                    k.releasePointerCapture(upEv.pointerId);
                  } catch (_) {}
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                  window.removeEventListener('pointercancel', onUp);
                };

                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
              });

              k.addEventListener(
                'wheel',
                (ev) => {
                  ev.preventDefault();
                  const delta = ev.deltaY < 0 ? 12 : -12;
                  const res = onDelta(delta, angle);
                  if (res) {
                    angle = res.angle;
                    k.style.transform = `rotate(${angle}deg)`;
                    if (res.label) lbl.textContent = res.label;
                  }
                },
                { passive: false }
              );

              well.appendChild(k);
              kw.append(well, lbl);
              return {
                el: kw,
                isGrabbing: () => grabbing,
                set: (nextAngle, nextLabel) => {
                  angle = nextAngle;
                  k.style.transform = `rotate(${angle}deg)`;
                  if (nextLabel != null) lbl.textContent = nextLabel;
                },
              };
            };

            let currentVol = LastWave?.player?.getVolume?.() ?? 0.8;
            let jogAccum = 0;

            volKnobCtrl = makeInteractiveKnob(`VOL ${vol}%`, -135 + currentVol * 270, (delta) => {
              currentVol = Math.max(0, Math.min(1, currentVol + delta / 270));
              LastWave?.player?.setVolume?.(currentVol);
              return {
                angle: -135 + currentVol * 270,
                label: `VOL ${Math.round(currentVol * 100)}%`,
              };
            });

            jogKnobCtrl = makeInteractiveKnob(`JOG ${fmtTime(pos)}`, (pos * 12) % 360, (delta) => {
              jogAngle += delta;
              jogAccum += delta;
              const stepDeg = 18;
              if (Math.abs(jogAccum) >= stepDeg) {
                playMechClick('detent');
                const steps = Math.trunc(jogAccum / stepDeg);
                jogAccum -= steps * stepDeg;
                const total = track?.durationSec || LastWave?.player?.getDuration?.() || 0;
                const curPos = LastWave?.player?.getPosition?.() ?? 0;
                const nextPos = Math.max(0, total > 0 ? Math.min(total, curPos + steps * 4) : curPos + steps * 4);
                LastWave?.player?.seek?.(nextPos);
                updateProgressUi(nextPos, total);
                return { angle: (nextPos * 12) % 360, label: `JOG ${fmtTime(nextPos)}` };
              }
              return { angle: jogAngle };
            });

            encoders.append(volKnobCtrl.el, jogKnobCtrl.el);
            top.appendChild(encoders);

            // Recessed Dark OLED Display
            const oled = el('div', 'sg-oled-screen');
            const artBox = el('div', `sg-oled-art${artMode === 'bw' ? ' sg-oled-art--bw' : ''}`);
            if (track?.artworkUrl) {
              const img = document.createElement('img');
              img.src = track.artworkUrl;
              img.alt = '';
              artBox.appendChild(img);
            }
            const meta = el('div', 'sg-oled-meta');
            const oledTop = el('div', 'sg-oled-top');
            timeEl = el('span', null, `${fmtTime(pos)} / ${fmtTime(dur)}`);
            oledTop.append(el('span', null, playing ? '● ON AIR' : '■ STANDBY'), timeEl);
            meta.append(
              oledTop,
              el('h2', 'sg-oled-title', track?.title || 'Hello World, Let’s rock!'),
              el('p', 'sg-oled-artist', track?.artist || 'Select a track to load OLED telemetry')
            );
            const canvas = el('canvas', 'sg-spectrum-canvas');
            meta.appendChild(canvas);
            oled.append(artBox, meta);
            top.appendChild(oled);
            chassis.appendChild(top);

            // Scrubber Groove + Twin-Ribbed Fader Cap Thumb
            const scrubTrack = el('div', 'sg-scrubber-track');
            fillEl = el('div', 'sg-scrubber-fill');
            thumbEl = el('div', 'sg-scrubber-thumb');
            scrubTrack.append(fillEl, thumbEl);
            scrubTrack.addEventListener('click', (ev) => {
              const total = track?.durationSec || LastWave?.player?.getDuration?.() || 0;
              if (!(total > 0)) return;
              const rect = scrubTrack.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
              LastWave?.player?.seek?.(ratio * total);
            });
            chassis.appendChild(scrubTrack);
            updateProgressUi(pos, dur);

            // Recessed Keycap Well (6 grey keys + 2 tall orange-red action keys)
            const keywell = el('div', 'sg-keywell');
            const shuffleOn = Boolean(LastWave?.player?.getShuffle?.());
            const repeatMode = LastWave?.player?.getRepeat?.() || 'off';
            const repeatLabel =
              repeatMode === 'one' ? 'REPEAT 1' : repeatMode === 'all' ? 'REPEAT ALL' : 'REPEAT';
            const queueOpen = LastWave?.window?.getRightPanel?.() === 'queue';
            const inNowPlaying = LastWave?.nav?.getPath?.() === '/now-playing';

            const addKey = (label, variant, stateText, onClick) => {
              const cls =
                variant === 'orange'
                  ? 'sg-hw-key sg-hw-key--orange'
                  : variant === 'repeat-all'
                    ? 'sg-hw-key sg-hw-key--repeat-all'
                    : variant === 'repeat-one'
                      ? 'sg-hw-key sg-hw-key--repeat-one'
                      : variant === 'active'
                        ? 'sg-hw-key sg-hw-key--active'
                        : 'sg-hw-key';
              const k = el('button', cls);
              k.type = 'button';
              const head = el('div', 'sg-key-head');
              head.appendChild(el('span', 'sg-key-dot'));
              if (stateText) {
                const side = el('span', 'sg-key-side');
                side.append(el('span', 'sg-key-state', stateText), el('span', 'sg-key-side-led'));
                head.appendChild(side);
              }
              k.append(head, el('span', null, label));
              k.addEventListener('click', () => {
                playMechClick('key');
                onClick();
              });
              keywell.appendChild(k);
            };

            addKey('PREV', 'normal', null, () => LastWave?.player?.previous?.());
            addKey('SHUFFLE', shuffleOn ? 'active' : 'normal', shuffleOn ? 'ON' : 'OFF', () => {
              LastWave?.player?.toggleShuffle?.();
              renderDeck();
            });
            addKey(
              repeatLabel,
              repeatMode === 'one' ? 'repeat-one' : repeatMode === 'all' ? 'repeat-all' : 'normal',
              repeatMode === 'one' ? '1' : repeatMode === 'all' ? 'ALL' : 'OFF',
              () => {
                LastWave?.player?.cycleRepeat?.();
                renderDeck();
              }
            );
            addKey('QUEUE', queueOpen ? 'active' : 'normal', queueOpen ? 'ON' : 'OFF', () => {
              LastWave?.window?.toggleRightPanel?.('queue');
              setTimeout(renderDeck, 60);
            });
            addKey(liked ? 'SAVED' : 'SAVE', liked ? 'active' : 'normal', liked ? 'ON' : 'OFF', () => {
              LastWave?.library?.toggleLike?.(track);
              renderDeck();
            });
            addKey('LYRICS', inNowPlaying ? 'active' : 'normal', inNowPlaying ? 'ON' : 'OFF', () =>
              LastWave?.nav?.navigate?.('/now-playing')
            );
            addKey(playing ? 'PAUSE' : 'PLAY', 'orange', playing ? 'ON' : 'OFF', () =>
              LastWave?.player?.togglePlay?.()
            );
            addKey('NEXT', 'orange', null, () => LastWave?.player?.next?.());
            chassis.appendChild(keywell);

            // Swiss Programme / Queue Sheet
            if (queue.length > 0) {
              const qBox = el('section', 'sg-queue-box');
              const qHead = el('div', 'sg-queue-head');
              qHead.append(
                el('h3', 'sg-queue-title', 'PROGRAMME // QUEUE'),
                el('span', 'sg-queue-num', track ? `ID ${catalogId(track.id)}` : 'ID 0000-00')
              );
              const ul = el('ul', 'sg-queue-list');
              const curIdx = track ? queue.findIndex((q) => q.id === track.id) : -1;
              const start = curIdx > 2 ? Math.min(curIdx - 2, Math.max(0, queue.length - MAX_QUEUE)) : 0;
              queue.slice(start, start + MAX_QUEUE).forEach((item, offset) => {
                const realIdx = start + offset;
                const li = el(
                  'li',
                  `sg-queue-item${item.id === track?.id ? ' sg-queue-item--active' : ''}`
                );
                li.append(
                  el('span', 'sg-queue-num', String(realIdx + 1).padStart(2, '0')),
                  el('span', null, `${item.title || 'Untitled'} — ${item.artist || 'Unknown'}`),
                  el('span', 'sg-queue-num', fmtTime(item.durationSec))
                );
                li.addEventListener('click', () => LastWave?.player?.playAt?.(realIdx));
                ul.appendChild(li);
              });
              qBox.append(qHead, ul);
              chassis.appendChild(qBox);
            }

            // Spectrum Loop inside OLED
            cancelAnimationFrame(rafId);
            const drawSpectrum = () => {
              if (!mounted || disposed) return;
              const dpr = window.devicePixelRatio || 1;
              const w = canvas.clientWidth || 260;
              const h = canvas.clientHeight || 36;
              if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
                canvas.width = Math.round(w * dpr);
                canvas.height = Math.round(h * dpr);
              }
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.clearRect(0, 0, w, h);
                if (specMode !== 'off') {
                  const perf = document.documentElement.dataset.performance === 'true';
                  const isLive = !perf && Boolean(LastWave?.player?.isPlaying?.());
                  const count = 28;
                  if (specMode === 'radar') {
                    const cx = w / 2;
                    const cy = h / 2;
                    const maxR = Math.min(cx, cy) - 3;
                    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.beginPath();
                    for (let i = 0; i <= count; i++) {
                      const idx = i % count;
                      const val = isLive ? Math.max(0.15, latestBins[idx] || 0.15) : 0.35 + Math.sin(i * 0.7) * 0.18;
                      const r = val * maxR;
                      const a = (idx / count) * Math.PI * 2 - Math.PI / 2;
                      const x = cx + Math.cos(a) * r;
                      const y = cy + Math.sin(a) * r;
                      if (i === 0) ctx.moveTo(x, y);
                      else ctx.lineTo(x, y);
                    }
                    ctx.closePath();
                    ctx.fillStyle = uiAccentFillRgba;
                    ctx.fill();
                    ctx.strokeStyle = uiAccentOledHex;
                    ctx.lineWidth = 1.6;
                    ctx.stroke();
                  } else if (specMode === 'wave') {
                    ctx.beginPath();
                    ctx.lineWidth = 1.8;
                    ctx.strokeStyle = uiAccentOledHex;
                    for (let i = 0; i < count; i++) {
                      const val = isLive ? latestBins[i] || 0 : 0.25 + Math.sin(i * 0.5) * 0.14;
                      const x = (i / (count - 1)) * w;
                      const y = h - 4 - val * (h - 8);
                      if (i === 0) ctx.moveTo(x, y);
                      else ctx.lineTo(x, y);
                    }
                    ctx.stroke();
                  } else {
                    const gap = 2;
                    const bw = Math.max(2, (w - gap * (count - 1)) / count);
                    for (let i = 0; i < count; i++) {
                      const val = isLive ? Math.max(0.08, latestBins[i] || 0.08) : 0.15 + (i % 5) * 0.08;
                      const bh = Math.round(val * (h - 4));
                      ctx.fillStyle = i % 6 === 0 ? uiAccentOledHex : '#F4F5F7';
                      ctx.fillRect(i * (bw + gap), h - bh, bw, bh);
                    }
                  }
                }
              }
              if (document.documentElement.dataset.performance !== 'true' && specMode !== 'off') {
                rafId = requestAnimationFrame(drawSpectrum);
              }
            };
            drawSpectrum();
          };

          const renderAll = () => {
            buildToolbar();
            renderDeck();
          };

          renderAll();

          let lastPolledVol = LastWave?.player?.getVolume?.() ?? 0.8;
          volSyncTimer = setInterval(() => {
            if (!mounted || disposed || !volKnobCtrl || volKnobCtrl.isGrabbing()) return;
            const liveVol = LastWave?.player?.getVolume?.();
            if (typeof liveVol === 'number' && Math.abs(liveVol - lastPolledVol) > 0.005) {
              lastPolledVol = liveVol;
              volKnobCtrl.set(-135 + liveVol * 270, `VOL ${Math.round(liveVol * 100)}%`);
            }
          }, 180);

          try {
            if (LastWave?.player?.onSpectrum) {
              offSpec = LastWave.player.onSpectrum((frame) => {
                if (!mounted || disposed || !Array.isArray(frame?.bins)) return;
                const out = [];
                for (let i = 0; i < 28; i++) {
                  const idx = Math.min(frame.bins.length - 1, Math.floor((i / 28) * frame.bins.length));
                  out.push(frame.bins[idx] ?? 0);
                }
                latestBins = out;
              });
            }
            if (LastWave?.events?.on) {
              offTrack = LastWave.events.on('trackChange', renderDeck);
              offPlay = LastWave.events.on('playState', renderDeck);
              offQueue = LastWave.events.on('queueUpdate', renderDeck);
              offProg = LastWave.events.on('progress', (p) => updateProgressUi(p?.positionSec, p?.durationSec));
            }
          } catch (_) {}

          return () => {
            mounted = false;
            clearInterval(volSyncTimer);
            cancelAnimationFrame(rafId);
            if (typeof offSpec === 'function') offSpec();
            if (typeof offTrack === 'function') offTrack();
            if (typeof offPlay === 'function') offPlay();
            if (typeof offQueue === 'function') offQueue();
            if (typeof offProg === 'function') offProg();
            container.replaceChildren();
          };
        },
      },
      pluginId
    );
    if (typeof offApp === 'function') offs.push(offApp);
  }
} catch (_) {}

/* --------------------------------------------------------------------------
 * 6. Sidebar Item, Player Bar Toggle & Track Menu Action
 * -------------------------------------------------------------------------- */
try {
  if (LastWave?.ui?.registerSidebarItem) {
    const offSide = LastWave.ui.registerSidebarItem(
      { id: 'swiss-grid-nav', label: 'OP-Swiss Deck', route: ROUTE, icon: 'layers' },
      pluginId
    );
    if (typeof offSide === 'function') offs.push(offSide);
  }
} catch (_) {}

try {
  if (LastWave?.ui?.registerPlayerBarControl) {
    const offBar = LastWave.ui.registerPlayerBarControl(
      {
        id: 'swiss-grid-toggle',
        label: 'OP-Swiss Hardware Deck',
        icon: 'layers',
        onClick: () => {
          if (LastWave?.nav?.getPath?.() === ROUTE) {
            LastWave.nav.back?.();
          } else {
            LastWave?.nav?.navigate?.(ROUTE);
          }
        },
      },
      pluginId
    );
    if (typeof offBar === 'function') offs.push(offBar);
  }
} catch (_) {}

try {
  if (LastWave?.ui?.registerTrackMenuItem) {
    const offMenu = LastWave.ui.registerTrackMenuItem(
      {
        id: 'swiss-grid-copy-cat',
        label: 'Copy Swiss Catalog ID',
        onClick: (track) => {
          const text = `[SG-${catalogId(track?.id)}] ${track?.artist || 'Unknown'} — ${track?.title || 'Untitled'}`;
          navigator.clipboard?.writeText?.(text).catch(() => {});
          LastWave?.ui?.showToast?.('Copied Catalog Entry', text, 'info');
        },
      },
      pluginId
    );
    if (typeof offMenu === 'function') offs.push(offMenu);
  }
} catch (_) {}

/* --------------------------------------------------------------------------
 * 6b. Native Player Bar Hardware: Fader, Toggle Switches & Click FX
 * -------------------------------------------------------------------------- */
let playerBarObs = null;
let lastVolClickAt = 0;

const detectRepeatMode = (btn) => {
  try {
    const apiMode = LastWave?.player?.getRepeat?.();
    if (apiMode === 'off' || apiMode === 'all' || apiMode === 'one') return apiMode;
  } catch (_) {}
  if (!btn) return 'off';
  const txt = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`.toLowerCase();
  if (txt.includes('one') || txt.includes('single') || txt.includes('1')) return 'one';
  if (
    btn.getAttribute('aria-pressed') === 'true' ||
    btn.getAttribute('aria-checked') === 'true' ||
    btn.getAttribute('data-active') === 'true' ||
    btn.classList.contains('active')
  ) {
    return 'all';
  }
  return 'off';
};

const ensureSwitchParts = (btn) => {
  if (!btn || disposed) return;
  const kind = btn.dataset.sgToggle;
  if (kind === 'shuffle') {
    btn.setAttribute('data-sg-lever-label', 'SHUFFLE');
    btn.removeAttribute('data-sg-repeat-mode');
  } else if (kind === 'repeat') {
    const mode = detectRepeatMode(btn);
    btn.setAttribute('data-sg-repeat-mode', mode);
    btn.setAttribute('data-sg-lever-label', mode === 'one' ? 'RPT 1' : mode === 'all' ? 'RPT ALL' : 'REPEAT');
  }
  let leds = btn.querySelector('.sg-lever-leds');
  if (!leds) {
    leds = document.createElement('span');
    leds.className = 'sg-lever-leds';
    leds.setAttribute('aria-hidden', 'true');
    btn.insertBefore(leds, btn.firstChild || null);
  }
  let arm = btn.querySelector('.sg-lever-arm');
  if (!arm) {
    arm = document.createElement('span');
    arm.className = 'sg-lever-arm';
    arm.setAttribute('aria-hidden', 'true');
    btn.appendChild(arm);
  }
  const svg = btn.querySelector('svg');
  if (svg && svg.parentNode !== arm) arm.appendChild(svg);
};

const markPlayerBarHardware = () => {
  if (disposed) return;
  const bar = document.querySelector('[data-lw="player-bar"]');
  if (!bar) return;
  const vol = bar.querySelector('.dock-vol-slider');
  if (vol && vol.dataset.sgFader !== 'volume') {
    vol.dataset.sgFader = 'volume';
    vol.classList.add('sg-hw-fader');
  }
  const buttons = Array.from(bar.querySelectorAll('button'));
  let foundShuffle = false;
  let foundRepeat = false;
  for (const btn of buttons) {
    const txt = `${btn.getAttribute('aria-label') || ''} ${btn.getAttribute('title') || ''}`.toLowerCase();
    let kind = '';
    if (txt.includes('shuffle') || txt.includes('random')) kind = 'shuffle';
    else if (txt.includes('repeat') || txt.includes('loop')) kind = 'repeat';
    if (!kind) continue;
    if (btn.dataset.sgToggle !== kind) {
      btn.dataset.sgToggle = kind;
      btn.classList.add('sg-hw-switch');
    }
    if (kind === 'shuffle') foundShuffle = true;
    else foundRepeat = true;
  }
  if (!foundShuffle || !foundRepeat) {
    const controls = bar.querySelector('[data-lw="player-controls"]') || bar;
    const controlBtns = Array.from(controls.querySelectorAll('button'));
    const playBtn = controlBtns.find((b) => {
      const txt = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
      return b.classList.contains('dock-play') || /play|pause/i.test(txt);
    });
    if (playBtn) {
      const idx = controlBtns.indexOf(playBtn);
      for (let i = idx - 1; i >= 0 && !foundShuffle; i--) {
        const b = controlBtns[i];
        const txt = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
        if (/prev/i.test(txt) || b.dataset.sgToggle) continue;
        if (b.hasAttribute('aria-pressed') || b.hasAttribute('aria-checked') || b.hasAttribute('data-active') || b.classList.contains('dock-glyph')) {
          b.dataset.sgToggle = 'shuffle';
          b.classList.add('sg-hw-switch');
          foundShuffle = true;
        }
      }
      for (let i = idx + 1; i < controlBtns.length && !foundRepeat; i++) {
        const b = controlBtns[i];
        const txt = `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''}`;
        if (/next/i.test(txt) || b.dataset.sgToggle) continue;
        if (b.hasAttribute('aria-pressed') || b.hasAttribute('aria-checked') || b.hasAttribute('data-active') || b.classList.contains('dock-glyph')) {
          b.dataset.sgToggle = 'repeat';
          b.classList.add('sg-hw-switch');
          foundRepeat = true;
        }
      }
    }
  }
  Array.from(bar.querySelectorAll('.sg-hw-switch')).forEach(ensureSwitchParts);
};

const onPlayerBarClick = (ev) => {
  if (disposed) return;
  const target = ev.target?.closest?.('[data-lw="player-bar"] button, [data-lw="player-bar"] [role="button"]');
  if (!target || target.disabled) return;
  if (target.dataset.sgToggle) {
    playMechClick('toggle');
    setTimeout(markPlayerBarHardware, 30);
    setTimeout(markPlayerBarHardware, 120);
  }
  else if (target.classList.contains('dock-play')) playMechClick('play');
  else playMechClick('key');
};

const onPlayerBarVolume = (ev) => {
  if (disposed) return;
  if (!ev.target?.closest?.('[data-lw="player-bar"] .dock-vol-slider')) return;
  const now = performance.now();
  if (now - lastVolClickAt < 55) return;
  lastVolClickAt = now;
  playMechClick('detent');
};

const startPlayerBarHardware = () => {
  if (typeof MutationObserver === 'function' && document.body) {
    playerBarObs = new MutationObserver(() => markPlayerBarHardware());
    playerBarObs.observe(document.body, { childList: true, subtree: true });
  }
  document.addEventListener('click', onPlayerBarClick, true);
  document.addEventListener('input', onPlayerBarVolume, true);
  document.addEventListener('pointerdown', onPlayerBarVolume, true);
  markPlayerBarHardware();
  offs.push(() => {
    if (playerBarObs) {
      try {
        playerBarObs.disconnect();
      } catch (_) {}
      playerBarObs = null;
    }
    document.removeEventListener('click', onPlayerBarClick, true);
    document.removeEventListener('input', onPlayerBarVolume, true);
    document.removeEventListener('pointerdown', onPlayerBarVolume, true);
    document.querySelectorAll('[data-sg-toggle]').forEach((b) => {
      const arm = b.querySelector('.sg-lever-arm');
      if (arm) {
        Array.from(arm.querySelectorAll('svg')).forEach((svg) => b.appendChild(svg));
        arm.remove();
      }
      b.querySelectorAll('.sg-lever-leds').forEach((n) => n.remove());
      b.removeAttribute('data-sg-toggle');
      b.removeAttribute('data-sg-lever-label');
      b.classList.remove('sg-hw-switch');
    });
    document.querySelectorAll('[data-sg-fader]').forEach((f) => {
      f.removeAttribute('data-sg-fader');
      f.classList.remove('sg-hw-fader');
    });
  });
};

try {
  startPlayerBarHardware();
} catch (_) {}

/* --------------------------------------------------------------------------
 * 7. Custom Mini Player (RX13 × OP-1 Pocket Hardware Unit)
 * -------------------------------------------------------------------------- */
let miniCard = null;
let miniObs = null;
let miniOffs = [];

const clickNativeMiniBtn = (labels) => {
  const root = document.querySelector('[data-lw="mini-player"]');
  if (!root) return false;
  for (const lbl of labels) {
    const btn = root.querySelector(`button[aria-label="${lbl}"]`);
    if (btn) {
      try {
        btn.click();
        return true;
      } catch (_) {}
    }
  }
  return false;
};

const unmountMiniPlayer = () => {
  while (miniOffs.length) {
    const fn = miniOffs.pop();
    try {
      if (typeof fn === 'function') fn();
    } catch (_) {}
  }
  if (miniCard) {
    try {
      miniCard.remove();
    } catch (_) {}
  }
  miniCard = null;
  document.body?.classList?.remove('sg-mini-on');
};

const mountMiniPlayer = () => {
  if (disposed) return;
  const host = document.querySelector('[data-lw="mini-player"]');
  if (!host) {
    if (miniCard) unmountMiniPlayer();
    return;
  }
  if (miniCard && miniCard.isConnected) return;
  unmountMiniPlayer();

  document.body.classList.add('sg-mini-on');
  const card = el('aside', null);
  card.id = 'sg-mini-card';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', 'OP-Swiss Mini Player');

  // Top bar (draggable)
  const top = el('div', 'sg-mini-top');
  top.setAttribute('data-tauri-drag-region', '');

  const brand = el('span', 'sg-mini-brand');
  brand.setAttribute('data-tauri-drag-region', '');
  const led = el('span', 'sg-mini-led');
  brand.append(led, el('span', null, 'RX·MINI // 025'));

  const tools = el('div', 'sg-mini-win-btns');
  const likeBtn = el('button', 'sg-mini-tool', '♥');
  likeBtn.type = 'button';
  likeBtn.title = 'Like / Save';

  const expandBtn = el('button', 'sg-mini-tool', '⤢');
  expandBtn.type = 'button';
  expandBtn.title = 'Expand to Full Player';
  expandBtn.addEventListener('click', () => {
    if (!clickNativeMiniBtn(['Expand', 'Exit mini player', 'Restore', 'Open full player'])) {
      LastWave?.window?.toggleMiniPlayer?.();
    }
  });

  const closeBtn = el('button', 'sg-mini-tool', '×');
  closeBtn.type = 'button';
  closeBtn.title = 'Close Mini Player';
  closeBtn.addEventListener('click', () => {
    if (!clickNativeMiniBtn(['Close', 'Close mini player'])) {
      LastWave?.window?.toggleMiniPlayer?.();
    }
  });

  tools.append(likeBtn, expandBtn, closeBtn);
  top.append(brand, tools);

  // Recessed OLED Screen
  const oled = el('div', 'sg-mini-oled');
  const artWrap = el('div', 'sg-mini-art');
  const artImg = document.createElement('img');
  artImg.alt = '';
  artWrap.appendChild(artImg);

  const meta = el('div', 'sg-mini-meta');
  const titleEl = el('div', 'sg-mini-title', 'No Signal');
  const artistEl = el('div', 'sg-mini-artist', 'LastWave');
  const progRow = el('div', 'sg-mini-prog-row');
  const trackBar = el('div', 'sg-mini-track');
  const fillBar = el('div', 'sg-mini-fill');
  trackBar.appendChild(fillBar);
  const timeEl = el('span', 'sg-mini-time', '0:00');
  progRow.append(trackBar, timeEl);
  meta.append(titleEl, artistEl, progRow);
  oled.append(artWrap, meta);

  trackBar.addEventListener('click', (ev) => {
    const t = LastWave?.player?.getCurrentTrack?.();
    const dur = t?.durationSec || LastWave?.player?.getDuration?.() || 0;
    if (!(dur > 0)) return;
    const rect = trackBar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    LastWave?.player?.seek?.(ratio * dur);
  });

  // Bottom Keycap Strip
  const keys = el('div', 'sg-mini-keys');
  const prevKey = el('button', 'sg-mini-key', 'PREV');
  prevKey.type = 'button';
  prevKey.addEventListener('click', () => LastWave?.player?.previous?.());

  const playKey = el('button', 'sg-mini-key sg-mini-key--orange', 'PLAY');
  playKey.type = 'button';
  playKey.addEventListener('click', () => LastWave?.player?.togglePlay?.());

  const nextKey = el('button', 'sg-mini-key', 'NEXT');
  nextKey.type = 'button';
  nextKey.addEventListener('click', () => LastWave?.player?.next?.());

  const shufKey = addLeverParts(el('button', 'sg-lever'), 'SHUFFLE', false);
  shufKey.type = 'button';
  shufKey.setAttribute('aria-label', 'Shuffle');
  shufKey.title = 'Shuffle';

  keys.append(prevKey, playKey, nextKey, shufKey);
  card.append(top, oled, keys);
  host.appendChild(card);
  miniCard = card;

  const syncMini = () => {
    if (disposed || !miniCard) return;
    const t = LastWave?.player?.getCurrentTrack?.() || null;
    const playing = Boolean(LastWave?.player?.isPlaying?.());
    const shuf = Boolean(LastWave?.player?.getShuffle?.());
    const liked = t?.id && LastWave?.library?.isLiked ? LastWave.library.isLiked(t.id) : false;

    titleEl.textContent = t?.title || 'STANDBY';
    artistEl.textContent = t?.artist || 'Select a track';
    playKey.textContent = playing ? 'PAUSE' : 'PLAY';
    led.style.opacity = playing ? '1' : '0.45';
    shufKey.setAttribute('aria-pressed', shuf ? 'true' : 'false');
    likeBtn.className = `sg-mini-tool${liked ? ' sg-mini-tool--active' : ''}`;

    if (t?.artworkUrl) {
      if (artImg.src !== t.artworkUrl) artImg.src = t.artworkUrl;
      artImg.style.display = 'block';
    } else {
      artImg.removeAttribute('src');
      artImg.style.display = 'none';
    }

    const dur = t?.durationSec || LastWave?.player?.getDuration?.() || 0;
    const pos = LastWave?.player?.getPosition?.() || 0;
    timeEl.textContent = fmtTime(pos);
    fillBar.style.width = dur > 0 ? `${Math.max(0, Math.min(100, (pos / dur) * 100)).toFixed(2)}%` : '0%';
  };

  likeBtn.addEventListener('click', () => {
    const t = LastWave?.player?.getCurrentTrack?.();
    LastWave?.library?.toggleLike?.(t);
    syncMini();
  });

  shufKey.addEventListener('click', () => {
    playMechClick('toggle');
    LastWave?.player?.toggleShuffle?.();
    syncMini();
  });

  syncMini();

  try {
    if (LastWave?.events?.on) {
      miniOffs.push(LastWave.events.on('trackChange', syncMini));
      miniOffs.push(LastWave.events.on('playState', syncMini));
      miniOffs.push(
        LastWave.events.on('progress', (p) => {
          if (disposed || !miniCard) return;
          const dur = p?.durationSec || LastWave?.player?.getDuration?.() || 0;
          const pos = p?.positionSec ?? 0;
          timeEl.textContent = fmtTime(pos);
          fillBar.style.width = dur > 0 ? `${Math.max(0, Math.min(100, (pos / dur) * 100)).toFixed(2)}%` : '0%';
        })
      );
    }
  } catch (_) {}
};

/* --------------------------------------------------------------------------
 * 7b. Swiss Hardware Home Greeting Banner
 * -------------------------------------------------------------------------- */
const getGreetingText = () => {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'GOOD MORNING';
  if (h >= 12 && h < 17) return 'GOOD AFTERNOON';
  if (h >= 17 && h < 22) return 'GOOD EVENING';
  return 'LATE NIGHT SESSION';
};

let homeVuOff = null;
const unmountHomeGreeting = () => {
  try {
    if (typeof homeVuOff === 'function') homeVuOff();
  } catch (_) {}
  homeVuOff = null;
  try {
    document.getElementById('sg-home-greeting')?.remove();
  } catch (_) {}
};

const mountHomeGreeting = () => {
  if (disposed) return;
  const home = document.querySelector('[data-lw="home-page"]');
  if (!home || home.querySelector('#sg-home-greeting')) return;

  const banner = el('section', 'sg-greeting-banner');
  banner.id = 'sg-home-greeting';

  const left = el('div', 'sg-greeting-left');
  const eyebrow = el('div', 'sg-greeting-eyebrow');
  eyebrow.append(el('span', 'sg-mini-led'), el('span', null, 'SWISS AUDIO SYSTEM // RX-025'));
  const title = el('h2', 'sg-greeting-title', getGreetingText());
  const sub = el('p', 'sg-greeting-sub', 'Clarity, grid and tactile order — ready for playback.');
  left.append(eyebrow, title, sub);

  const right = el('div', 'sg-greeting-right');
  const vuStrip = el('div', 'sg-vu-strip');
  vuStrip.title = 'Live Audio Peak Meter';
  const vuLeds = [];
  for (let i = 0; i < 12; i++) {
    const led = el('span', 'sg-vu-led');
    vuLeds.push(led);
    vuStrip.appendChild(led);
  }

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const oled = el('div', 'sg-greeting-oled', `${hh}:${mm} // ONLINE`);
  const deckBtn = el('button', 'sg-chip sg-chip--active', 'OPEN OP-SWISS DECK');
  deckBtn.type = 'button';
  deckBtn.addEventListener('click', () => {
    playMechClick('key');
    LastWave?.nav?.navigate?.(ROUTE);
  });
  right.append(vuStrip, oled, deckBtn);

  banner.append(left, right);
  home.prepend(banner);

  try {
    if (typeof homeVuOff === 'function') homeVuOff();
    homeVuOff = null;
    if (LastWave?.player?.onSpectrum && document.documentElement.dataset.performance !== 'true') {
      homeVuOff = LastWave.player.onSpectrum((frame) => {
        if (disposed || !banner.isConnected) return;
        const rms = Math.max(0, Math.min(1, frame?.rms ?? 0));
        const lit = Math.round(rms * 12);
        for (let i = 0; i < 12; i++) {
          if (i < lit) {
            vuLeds[i].className =
              i >= 9 ? 'sg-vu-led sg-vu-led--red' : i >= 6 ? 'sg-vu-led sg-vu-led--amber' : 'sg-vu-led sg-vu-led--green';
          } else {
            vuLeds[i].className = 'sg-vu-led';
          }
        }
      });
    }
  } catch (_) {}
};

try {
  mountHomeGreeting();
  mountMiniPlayer();
  if (typeof MutationObserver === 'function' && document.body) {
    miniObs = new MutationObserver(() => {
      mountMiniPlayer();
      mountHomeGreeting();
    });
    miniObs.observe(document.body, { childList: true, subtree: true });
    offs.push(() => {
      miniObs?.disconnect?.();
      miniObs = null;
      unmountMiniPlayer();
      unmountHomeGreeting();
    });
  } else {
    offs.push(() => {
      unmountMiniPlayer();
      unmountHomeGreeting();
    });
  }
} catch (_) {}

/* --------------------------------------------------------------------------
 * 7b. Pointer Tilt for Home-Screen Cards
 * -------------------------------------------------------------------------- */
const TILT_MAX_DEG = 9;
const TILT_RETURN_MS = 340;
let tiltCard = null;
let tiltReturnTimer = 0;

const tiltBlocked = () =>
  disposed ||
  document.documentElement.dataset.performance === 'true' ||
  prefersReducedMotion();

// Find the card around the pointed element without :has(), so older webviews work.
const findTiltCard = (target) => {
  if (!(target instanceof Element)) return null;
  const home = target.closest('[data-lw="home-page"]');
  if (!home) return null;
  const maxArea = window.innerWidth * window.innerHeight * 0.4;
  let node = target;
  while (node && node !== home) {
    const tag = node.tagName;
    const clickable = tag === 'BUTTON' || tag === 'A' || node.getAttribute('role') === 'button';
    if (
      clickable ||
      node.classList.contains('lw-press') ||
      node.classList.contains('lw-card-skip') ||
      node.dataset.dkHomeCard === 'true'
    ) {
      const rect = node.getBoundingClientRect();
      const arts = node.querySelectorAll('[data-lw="artwork"]').length;
      if (arts <= 1 && rect.width * rect.height <= maxArea) return node;
    }
    node = node.parentElement;
  }
  const art = target.closest('[data-lw="artwork"]');
  if (art) {
    const holder = art.parentElement && art.parentElement !== home ? art.parentElement : art;
    const rect = holder.getBoundingClientRect();
    const arts = holder.querySelectorAll('[data-lw="artwork"]').length;
    if (arts <= 1 && rect.width * rect.height <= maxArea) return holder;
  }
  return null;
};

const updateCardTilt = (card, ev) => {
  const rect = card.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const px = clamp01((ev.clientX - rect.left) / rect.width);
  const py = clamp01((ev.clientY - rect.top) / rect.height);
  const ry = (px - 0.5) * 2 * TILT_MAX_DEG;
  const rx = -(py - 0.5) * 2 * TILT_MAX_DEG;
  card.style.setProperty('transform-origin', '50% 50%', 'important');
  card.style.setProperty(
    'transform',
    `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px) scale(1.01)`,
    'important'
  );
  card.style.setProperty('--sg-tilt-gx', `${(px * 100).toFixed(1)}%`);
  card.style.setProperty('--sg-tilt-gy', `${(py * 100).toFixed(1)}%`);
};

const releaseTiltCard = (card) => {
  if (!card) return;
  card.style.setProperty('transition', 'transform 320ms cubic-bezier(0.2, 0.9, 0.3, 1.15), box-shadow 180ms ease', 'important');
  card.style.setProperty('transform', 'perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0px) scale(1)', 'important');
  card.style.removeProperty('--sg-tilt-gx');
  card.style.removeProperty('--sg-tilt-gy');
  if (tiltReturnTimer) clearTimeout(tiltReturnTimer);
  tiltReturnTimer = setTimeout(() => {
    tiltReturnTimer = 0;
    if (card === tiltCard) return;
    card.style.removeProperty('transform');
    card.style.removeProperty('transition');
    card.style.removeProperty('transform-origin');
    card.classList.remove('sg-tilt-card');
  }, TILT_RETURN_MS);
};

const onCardTiltMove = (ev) => {
  if (tiltBlocked() || ev.pointerType === 'touch') return;
  const found = findTiltCard(ev.target);
  if (found !== tiltCard) {
    const old = tiltCard;
    tiltCard = found;
    if (old) releaseTiltCard(old);
    if (tiltCard) {
      if (tiltReturnTimer) clearTimeout(tiltReturnTimer);
      tiltCard.classList.add('sg-tilt-card');
      tiltCard.style.setProperty('transition', 'transform 70ms linear, box-shadow 180ms ease', 'important');
      tiltCard.style.setProperty('will-change', 'transform', 'important');
    }
  }
  if (tiltCard) updateCardTilt(tiltCard, ev);
};

const onCardTiltOut = (ev) => {
  if (!tiltCard || ev.pointerType === 'touch') return;
  if (ev.relatedTarget instanceof Node && tiltCard.contains(ev.relatedTarget)) return;
  const card = tiltCard;
  tiltCard = null;
  releaseTiltCard(card);
};

try {
  document.addEventListener('pointermove', onCardTiltMove, { passive: true });
  document.addEventListener('pointerout', onCardTiltOut, { passive: true });
  offs.push(() => {
    document.removeEventListener('pointermove', onCardTiltMove);
    document.removeEventListener('pointerout', onCardTiltOut);
    if (tiltReturnTimer) clearTimeout(tiltReturnTimer);
    tiltReturnTimer = 0;
    if (tiltCard) {
      tiltCard.style.removeProperty('transform');
      tiltCard.style.removeProperty('transition');
      tiltCard.style.removeProperty('transform-origin');
      tiltCard.classList.remove('sg-tilt-card');
    }
    tiltCard = null;
  });
} catch (_) {}

/* --------------------------------------------------------------------------
 * 8. Cleanup
 * -------------------------------------------------------------------------- */
return () => {
  disposed = true;
  while (offs.length) {
    const fn = offs.pop();
    try {
      if (typeof fn === 'function') fn();
    } catch (_) {}
  }
};
