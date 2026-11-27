'use strict';
// =====================================================================
//  NEON CLASH — core: canvas, math, input, audio, save, sprites, FX, camera
// =====================================================================

const W = 1536, H = 1024;            // logical resolution (matches the menu art)
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

// The game draws in a fixed W x H space. The canvas backing store is sized to the real
// screen pixels it covers (capped at 2x for speed) so nothing is stretched by the browser.
// Every fixed transform and glow blur on the main context is scaled by RES to match.
let RES = 1, RES_CAP = 2;   // RES_CAP drops to 1 if frames get slow (see main.js)
{
  const proto = CanvasRenderingContext2D.prototype;
  const setT = proto.setTransform, blur = Object.getOwnPropertyDescriptor(proto, 'shadowBlur');
  ctx.setTransform = function (a, b, c, d, e, f) {
    if (typeof a === 'object') return setT.call(this, a);
    return setT.call(this, a * RES, b * RES, c * RES, d * RES, e * RES, f * RES);
  };
  ctx.resetTransform = function () { setT.call(this, RES, 0, 0, RES, 0, 0); };
  Object.defineProperty(ctx, 'shadowBlur', { get() { return blur.get.call(this) / RES; }, set(v) { blur.set.call(this, v * RES); } });
}
function fitCanvas() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  const cw = Math.floor(W * s), ch = Math.floor(H * s);
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
  RES = clamp(s * (window.devicePixelRatio || 1), 0.5, RES_CAP);
  canvas.width = Math.round(W * RES); canvas.height = Math.round(H * RES);
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------------------------------------------------------------- math
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const sgn = v => v < 0 ? -1 : 1;
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
addEventListener('resize', fitCanvas); fitCanvas();

// --------------------------------------------------------------- input
const BUTTONS = ['left', 'right', 'up', 'down', 'jump', 'light', 'heavy', 'special', 'grab', 'guard', 'dash', 'counter', 'lock', 'super'];
const KEYMAP = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  jump: ['Space'], light: ['KeyJ'], heavy: ['KeyK'], special: ['KeyL'], grab: ['KeyI'], guard: ['KeyO'],
  dash: ['ShiftLeft', 'ShiftRight'], counter: ['KeyP'], lock: ['Tab', 'KeyQ'], super: ['KeyC'],
};
const keysDown = new Set();
const keysPressed = new Set();          // edge-triggered, cleared every frame (menus)
let lastInputDevice = 'keyboard';
addEventListener('keydown', e => {
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keysDown.has(e.code)) keysPressed.add(e.code);
  keysDown.add(e.code);
  lastInputDevice = 'keyboard';
  Sound.unlock();
});
addEventListener('keyup', e => keysDown.delete(e.code));
addEventListener('blur', () => keysDown.clear());

const mouse = { x: 0, y: 0, down: false, clicked: false, moved: false };
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('mousemove', e => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; mouse.moved = true; });
canvas.addEventListener('mousedown', e => { const p = toLogical(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.clicked = true; Sound.unlock(); });
addEventListener('mouseup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

function readKeyboard() {
  const h = {};
  for (const b of BUTTONS) h[b] = KEYMAP[b].some(k => keysDown.has(k));
  return h;
}

// Standard-mapping gamepad: A jump, X light, Y heavy, B special, RB grab, LB guard,
// RT dash, LT counter, R3/Select lock-switch, Y+B (or LB+RB) super.
function readPad(index) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const p = pads && pads[index];
  const h = {};
  for (const b of BUTTONS) h[b] = false;
  if (!p) return null;
  const btn = i => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.5));
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
  h.left = ax < -0.45 || btn(14); h.right = ax > 0.45 || btn(15);
  h.up = ay < -0.5 || btn(12); h.down = ay > 0.5 || btn(13);
  h.jump = btn(0); h.light = btn(2); h.heavy = btn(3); h.special = btn(1);
  h.grab = btn(5); h.guard = btn(4); h.dash = btn(7); h.counter = btn(6);
  h.lock = btn(11) || btn(8); h.super = (btn(3) && btn(1)) || (btn(4) && btn(5) && btn(7));
  h.start = btn(9);
  if (p.buttons.some(b => b.pressed)) lastInputDevice = 'pad';
  return h;
}
function padCount() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let n = 0; for (const p of pads) if (p) n++;
  return n;
}

class Controller {
  constructor() { this.held = {}; this.pressed = {}; this.released = {}; this.buf = {}; this.frame = 0; for (const b of BUTTONS) { this.held[b] = false; this.buf[b] = -999; } }
  read() { return {}; }
  update() {
    this.frame++;
    const h = this.read() || {};
    for (const b of BUTTONS) {
      const now = !!h[b];
      this.pressed[b] = now && !this.held[b];
      this.released[b] = !now && this.held[b];
      if (this.pressed[b]) this.buf[b] = this.frame;
      this.held[b] = now;
    }
  }
  buffered(b, win = 6) { return this.frame - this.buf[b] <= win; }
  consume(b) { this.buf[b] = -999; }
}
class KeyboardPadController extends Controller {      // player 1: keyboard + first pad
  constructor(padIndex = 0, useKeyboard = true) { super(); this.padIndex = padIndex; this.useKeyboard = useKeyboard; }
  read() {
    const k = this.useKeyboard ? readKeyboard() : {};
    const p = this.padIndex >= 0 ? readPad(this.padIndex) : null;
    if (!p) return k;
    const h = {};
    for (const b of BUTTONS) h[b] = !!(k[b] || p[b]);
    return h;
  }
}
class VirtualController extends Controller {           // driven by AI / scripts
  constructor() { super(); this.virt = {}; }
  set(b, v) { this.virt[b] = v; }
  clear() { for (const b of BUTTONS) this.virt[b] = false; }
  read() { return this.virt; }
}

// Menu navigation edges from keyboard + every pad
const padPrev = {};
function menuInput() {
  const k = c => keysPressed.has(c);
  const r = {
    up: k('ArrowUp') || k('KeyW'), down: k('ArrowDown') || k('KeyS'),
    left: k('ArrowLeft') || k('KeyA'), right: k('ArrowRight') || k('KeyD'),
    confirm: k('Enter') || k('Space') || k('KeyJ'), back: k('Escape') || k('Backspace') || k('KeyK'),
    pause: k('Escape'), tab: k('Tab'),
  };
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i]; if (!p) continue;
    const st = {
      up: (p.axes[1] || 0) < -0.6 || !!p.buttons[12]?.pressed, down: (p.axes[1] || 0) > 0.6 || !!p.buttons[13]?.pressed,
      left: (p.axes[0] || 0) < -0.6 || !!p.buttons[14]?.pressed, right: (p.axes[0] || 0) > 0.6 || !!p.buttons[15]?.pressed,
      confirm: !!p.buttons[0]?.pressed, back: !!p.buttons[1]?.pressed, pause: !!p.buttons[9]?.pressed,
    };
    const prev = padPrev[i] || {};
    for (const key in st) if (st[key] && !prev[key]) { r[key] = true; lastInputDevice = 'pad'; }
    padPrev[i] = st;
  }
  return r;
}

// --------------------------------------------------------------- audio
// Everything is synthesized with WebAudio — no sound files needed.
const Sound = {
  ac: null, master: null, sfx: null, music: null, noiseBuf: null, musicOn: false, nextBeat: 0, step: 0, timer: null,
  unlock() {
    if (this.ac) { if (this.ac.state === 'suspended') this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ac = new AC();
    this.master = this.ac.createGain(); this.master.connect(this.ac.destination);
    this.sfx = this.ac.createGain(); this.sfx.connect(this.master);
    this.music = this.ac.createGain(); this.music.connect(this.master);
    const len = this.ac.sampleRate;
    this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    if (this.wantMusic) this.startMusic();
  },
  applyVolumes() {
    if (!this.ac) return;
    const o = Save.data.options;
    this.master.gain.value = o.master;
    this.sfx.gain.value = o.sfx;
    this.music.gain.value = o.music * 0.55;
  },
  tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, dest) {
    if (!this.ac) return;
    const t = this.ac.currentTime + delay;
    const o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol = 0.3, freq = 2000, q = 1, type = 'bandpass', delay = 0, sweep = 0, dest) {
    if (!this.ac) return;
    const t = this.ac.currentTime + delay;
    const s = this.ac.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ac.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + dur);
    const g = this.ac.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  hit(power = 1) {
    const p = clamp(power, 0.5, 4);
    this.noise(0.08 + p * 0.04, 0.25 + p * 0.1, 1800 - p * 250, 0.8);
    this.tone(160 - p * 20, 0.1 + p * 0.05, 'sine', 0.35 + p * 0.08, 0.4);
    if (p > 2.5) this.noise(0.4, 0.3, 400, 0.7, 'lowpass', 0, 0.3);
  },
  block() { this.tone(900, 0.06, 'square', 0.08, 0.7); this.noise(0.05, 0.15, 3000, 2); },
  whoosh(p = 1) { this.noise(0.12 + p * 0.05, 0.08 + p * 0.04, 1200, 0.6, 'bandpass', 0, 3); },
  jump() { this.tone(300, 0.1, 'triangle', 0.1, 1.8); },
  dash() { this.noise(0.15, 0.12, 600, 0.8, 'bandpass', 0, 4); },
  land() { this.noise(0.06, 0.08, 300, 1, 'lowpass'); },
  parry() { this.tone(1400, 0.35, 'triangle', 0.2, 1.5); this.tone(2100, 0.3, 'sine', 0.12, 1, 0.03); },
  perfect() { this.tone(500, 0.6, 'sine', 0.18, 0.5); this.tone(1000, 0.5, 'triangle', 0.08, 0.5, 0.05); },
  counter() { this.tone(700, 0.2, 'sawtooth', 0.1, 2); this.noise(0.25, 0.25, 2500, 0.7); },
  bounce() { this.tone(110, 0.25, 'sine', 0.35, 0.5); this.noise(0.2, 0.2, 500, 0.8, 'lowpass'); },
  projectile() { this.tone(600, 0.18, 'sawtooth', 0.06, 2.2); this.noise(0.2, 0.08, 3000, 1, 'highpass'); },
  ko() { this.tone(80, 1.2, 'sine', 0.5, 0.4); this.noise(1.0, 0.35, 800, 0.5, 'lowpass', 0, 0.2); },
  superStart() { this.tone(200, 0.8, 'sawtooth', 0.12, 4); this.noise(0.8, 0.15, 500, 1, 'bandpass', 0, 6); },
  blip() { this.tone(880, 0.05, 'square', 0.05); },
  confirm() { this.tone(660, 0.07, 'square', 0.07); this.tone(990, 0.1, 'square', 0.06, 1, 0.06); },
  back() { this.tone(440, 0.08, 'square', 0.06, 0.7); },
  link() { this.tone(1046, 0.08, 'triangle', 0.1); this.tone(1568, 0.16, 'triangle', 0.09, 1, 0.07); },
  rankUp() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'square', 0.07, 1, i * 0.08)); },
  // ---- music: a small synthwave sequencer
  startMusic() {
    this.wantMusic = true;
    if (!this.ac || this.musicOn) return;
    this.musicOn = true; this.nextBeat = this.ac.currentTime + 0.1; this.step = 0;
    this.timer = setInterval(() => this.schedule(), 50);
  },
  stopMusic() { this.wantMusic = false; this.musicOn = false; clearInterval(this.timer); },
  schedule() {
    const spb = 60 / 112 / 4;                         // sixteenth notes at 112 bpm
    const roots = [45, 41, 48, 43];                    // A F C G
    while (this.nextBeat < this.ac.currentTime + 0.2) {
      const s = this.step % 64, bar = Math.floor(s / 16), t = this.nextBeat - this.ac.currentTime;
      const root = roots[bar];
      const midi = n => 440 * Math.pow(2, (n - 69) / 12);
      if (s % 2 === 0) this.tone(midi(root - 12 + (s % 4 === 2 ? 12 : 0)), spb * 1.8, 'sawtooth', 0.09, 1, t, this.music);
      const arp = [0, 7, 12, 15, 12, 7, 3, 7][s % 8];
      this.tone(midi(root + 12 + arp), spb * 0.9, 'square', 0.025, 1, t, this.music);
      if (s % 4 === 0) this.tone(120, 0.18, 'sine', 0.3, 0.3, t, this.music);
      if (s % 8 === 4) this.noise(0.12, 0.12, 1800, 0.6, 'bandpass', t, 1, this.music);
      if (s % 2 === 1) this.noise(0.03, 0.04, 8000, 1, 'highpass', t, 1, this.music);
      this.nextBeat += spb; this.step++;
    }
  },
};

// ---------------------------------------------------------------- save
const Save = {
  KEY: 'neonclash_save_v1',
  data: null,
  defaults() {
    return {
      name: 'Player1', xp: 0, level: 1, gems: 300,
      unlocked: { volt: true, blaze: true, titan: true },
      palette: {}, mastery: {}, selected: 'volt',
      rank: { rp: 0, wins: 0, losses: 0, best: 0, streak: 0 },
      links: {}, challenges: {},
      stats: { matches: 0, wins: 0, bestHits: 0, bestDmg: 0, bestStyle: 0, parries: 0, perfects: 0, resets: 0, brawlBest: 0, totalHits: 0 },
      options: { master: 0.8, sfx: 0.9, music: 0.5, shake: true, hitboxes: false, frameData: false, cpuLevel: 3, slowmo: true },
    };
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { d = null; }
    const def = this.defaults();
    if (!d || typeof d !== 'object') d = def;
    for (const k in def) if (d[k] === undefined) d[k] = def[k];
    for (const k in def.options) if (d.options[k] === undefined) d.options[k] = def.options[k];
    for (const k in def.stats) if (d.stats[k] === undefined) d.stats[k] = def.stats[k];
    for (const k in def.rank) if (d.rank[k] === undefined) d.rank[k] = def.rank[k];
    this.data = d;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) { /* storage blocked: progress lasts this session */ } },
  reset() { this.data = this.defaults(); this.save(); },
};
Save.load();
// Earned by finishing off the 10,000-hit training dummy
const DUMMY_HITS = 10000;
// Codes entered on the phone (Up + Down arrows). Session only.
const CHEATS = { power: false, skin: null };
// The [DEDICATED] tag is never part of the name string: it is drawn separately in
// its own colour, and names are always drawn in a normal colour, so it can't be faked.
const DEDICATED_TAG = '[DEDICATED]', DEDICATED_COLOR = '#ffb800';
function playerName() { return (Save.data.dedicated ? DEDICATED_TAG + ' ' : '') + Save.data.name; }
function cleanName(n) { return n.replace(/\[\s*dedicated\s*\]/gi, '').replace(/\s+/g, ' ').trim(); }
{ const c = cleanName(String(Save.data.name || '')); if (c !== Save.data.name) { Save.data.name = c || 'Player1'; Save.save(); } }

// ------------------------------------------------------------- sprites
const IMG = {};
function loadImages(done) {
  const keys = Object.keys(window.ASSETS);
  let left = keys.length;
  for (const k of keys) {
    const img = new Image();
    img.onload = () => { if (k === 'sprites') IMG[k] = sharpenSheet(img); if (--left === 0) done(); };
    img.onerror = () => { console.error('asset failed', k); if (--left === 0) done(); };
    img.src = window.ASSETS[k];
    IMG[k] = img;
  }
}

// The sheet's frames are tiny with soft, pre-blurred edges. Upscale it SHEET_UP x and
// re-harden the alpha so fighters get a clean outline; the glow pass adds the neon back.
const SHEET_UP = 2;
function sharpenSheet(img) {
  const c = document.createElement('canvas'); c.width = img.width * SHEET_UP; c.height = img.height * SHEET_UP;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
  for (let i = 3; i < px.length; i += 4) {
    // keep bright, solid pixels (the limbs); drop the dim baked-in halo
    const v = px[i] / 255 * Math.max(px[i - 3], px[i - 2], px[i - 1]) / 255;
    const t = clamp((v - 0.45) / 0.3, 0, 1);                   // smoothstep 0.45 -> 0.75
    px[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  g.putImageData(d, 0, 0);
  return c;
}

const Sprites = {
  frames: window.SPRITE_FRAMES,
  cache: {},
  SCALE: 3.0,
  newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  // Recolor the sheet: keep luminance & alpha, swap hue/saturation for the fighter's colour.
  tinted(color) {
    const key = 't' + color;
    if (this.cache[key]) return this.cache[key];
    const a = IMG.sprites, c = this.newCanvas(a.width, a.height), g = c.getContext('2d');
    g.drawImage(a, 0, 0);
    if (color) {
      g.globalCompositeOperation = 'color'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.25; g.fillRect(0, 0, c.width, c.height);
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(a, 0, 0);
    }
    return (this.cache[key] = c);
  },
  glow(color) {
    const key = 'g' + color;
    if (this.cache[key]) return this.cache[key];
    const src = this.tinted(color), c = this.newCanvas(src.width, src.height), g = c.getContext('2d');
    // blur via the shadow trick (works in every browser, unlike ctx.filter)
    g.shadowColor = color || '#3ff0ff'; g.shadowBlur = 9 * SHEET_UP; g.shadowOffsetX = 8000;
    g.drawImage(src, -8000, 0); g.drawImage(src, -8000, 0);
    return (this.cache[key] = c);
  },
  white() {
    if (this.cache.white) return this.cache.white;
    const a = IMG.sprites, c = this.newCanvas(a.width, a.height), g = c.getContext('2d');
    g.drawImage(a, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    return (this.cache.white = c);
  },
  dark() {
    if (this.cache.dark) return this.cache.dark;
    const a = IMG.sprites, c = this.newCanvas(a.width, a.height), g = c.getContext('2d');
    g.drawImage(a, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#05010f'; g.fillRect(0, 0, c.width, c.height);
    return (this.cache.dark = c);
  },
  frameCount(anim) { return (this.frames[anim] || this.frames.idle).length; },
  // Draws a frame with its feet anchored at (x, y).
  draw(g, anim, idx, x, y, facing, color, opt = {}) {
    const list = this.frames[anim] || this.frames.idle;
    const f = list[clamp(Math.floor(idx), 0, list.length - 1)];
    const [fw, fh, ax, ay] = [f[2], f[3], f[4], f[5]], U = SHEET_UP;
    const fx = f[0] * U, fy = f[1] * U, sw = fw * U, sh = fh * U;   // source rect in the upscaled sheet
    const s = (opt.scale || 1) * this.SCALE;
    g.save();
    g.translate(x, y);
    if (opt.rot) g.rotate(opt.rot);
    g.scale(facing * s * (opt.sx || 1), s * (opt.sy || 1));   // sx/sy: squash & stretch
    const alpha = opt.alpha === undefined ? 1 : opt.alpha;
    if (opt.silhouette) {
      g.globalAlpha = alpha; g.drawImage(opt.silhouette === 'white' ? this.white() : this.dark(), fx, fy, sw, sh, -ax, -ay, fw, fh);
      g.restore(); return;
    }
    if (opt.glow !== false) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (opt.glowAmt || 0.9);
      const p = 10;
      g.drawImage(this.glow(color), fx - p * U, fy - p * U, sw + p * 2 * U, sh + p * 2 * U, -ax - p, -ay - p, fw + p * 2, fh + p * 2);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = alpha;
    g.drawImage(this.tinted(color), fx, fy, sw, sh, -ax, -ay, fw, fh);
    if (opt.flash) { g.globalAlpha = opt.flash; g.drawImage(this.white(), fx, fy, sw, sh, -ax, -ay, fw, fh); }
    g.restore();
  },
};

// ------------------------------------------------------------- effects
const FX = {
  parts: [], rings: [], texts: [], slashes: [], lines: [], stars: [],
  clear() { this.parts.length = this.rings.length = this.texts.length = this.slashes.length = this.lines.length = this.stars.length = 0; },
  spark(x, y, color, n = 10, power = 1, dir = 0) {
    for (let i = 0; i < n; i++) {
      const a = dir ? Math.atan2(0, dir) + rand(-1.1, 1.1) : rand(0, Math.PI * 2);
      const sp = rand(3, 9) * power;
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(14, 26), max: 26, color, size: rand(2, 4.5) * Math.min(2, power), streak: true, grav: 0.05 });
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  },
  dust(x, y, n = 6, color = 'rgba(200,150,255,0.6)') {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + rand(-20, 20), y, vx: rand(-2.5, 2.5), vy: rand(-2.5, -0.5), life: rand(14, 24), max: 24, color, size: rand(3, 7), streak: false, grav: -0.02 });
  },
  ring(x, y, color, r0 = 10, r1 = 90, life = 18, width = 6) { this.rings.push({ x, y, color, r0, r1, life, max: life, width }); },
  // four-point flash at a hit's contact point
  star(x, y, color, size = 30, life = 7) { this.stars.push({ x, y, color, size, life, max: life, ang: rand(0, Math.PI / 2) }); },
  slash(x, y, r, a0, a1, color, life = 10, width = 14) { this.slashes.push({ x, y, r, a0, a1, color, life, max: life, width }); },
  text(x, y, str, color = '#fff', size = 34, life = 50) { this.texts.push({ x, y, str, color, size, life, max: life }); },
  speedLine(x, y, ang, color) { this.lines.push({ x, y, ang, len: rand(60, 160), life: 10, max: 10, color }); },
  update() {
    for (const p of this.parts) { p.x += p.vx; p.y += p.vy; p.vy += p.grav; p.vx *= 0.94; p.vy *= 0.94; p.life--; }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const r of this.rings) r.life--; this.rings = this.rings.filter(r => r.life > 0);
    for (const s of this.slashes) s.life--; this.slashes = this.slashes.filter(s => s.life > 0);
    for (const s of this.stars) s.life--; this.stars = this.stars.filter(s => s.life > 0);
    for (const t of this.texts) { t.life--; t.y -= 0.8; } this.texts = this.texts.filter(t => t.life > 0);
    for (const l of this.lines) l.life--; this.lines = this.lines.filter(l => l.life > 0);
  },
  draw(g) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const l of this.lines) {
      g.globalAlpha = l.life / l.max * 0.6; g.strokeStyle = l.color; g.lineWidth = 3;
      g.beginPath(); g.moveTo(l.x, l.y); g.lineTo(l.x + Math.cos(l.ang) * l.len, l.y + Math.sin(l.ang) * l.len); g.stroke();
    }
    for (const s of this.slashes) {
      const t = 1 - s.life / s.max;
      g.globalAlpha = (1 - t) * 0.95; g.strokeStyle = s.color; g.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        g.lineWidth = s.width * (1 - t) * (k ? 0.35 : 1); if (k) g.strokeStyle = '#fff';
        g.beginPath(); g.arc(s.x, s.y, s.r * (0.9 + t * 0.2), s.a0, lerp(s.a0, s.a1, Math.min(1, t * 3 + 0.4)), s.a1 < s.a0); g.stroke();
      }
    }
    for (const s of this.stars) {
      const t = 1 - s.life / s.max, len = s.size * (0.6 + t * 0.6), w = s.size * 0.16 * (1 - t);
      for (const [col, k] of [[s.color, 1], ['#ffffff', 0.55]]) {
        g.globalAlpha = (1 - t) * (k === 1 ? 0.9 : 1); g.fillStyle = col;
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          const a = s.ang + i * Math.PI / 2, L = len * k * (i % 2 ? 0.6 : 1);
          g.moveTo(s.x, s.y);
          g.lineTo(s.x + Math.cos(a - 0.5) * w * k, s.y + Math.sin(a - 0.5) * w * k);
          g.lineTo(s.x + Math.cos(a) * L, s.y + Math.sin(a) * L);
          g.lineTo(s.x + Math.cos(a + 0.5) * w * k, s.y + Math.sin(a + 0.5) * w * k);
        }
        g.fill();
      }
    }
    for (const r of this.rings) {
      const t = 1 - r.life / r.max;
      g.globalAlpha = 1 - t; g.strokeStyle = r.color; g.lineWidth = r.width * (1 - t) + 1;
      g.beginPath(); g.arc(r.x, r.y, lerp(r.r0, r.r1, 1 - Math.pow(1 - t, 3)), 0, Math.PI * 2); g.stroke();
    }
    for (const p of this.parts) {
      g.globalAlpha = p.life / p.max; g.fillStyle = p.color; g.strokeStyle = p.color;
      if (p.streak) { g.lineWidth = p.size; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 2.5, p.y - p.vy * 2.5); g.stroke(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.size, 0, Math.PI * 2); g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
    for (const t of this.texts) {
      const a = Math.min(1, t.life / 15), pop = t.life > t.max - 6 ? 1 + (t.life - (t.max - 6)) * 0.08 : 1;
      g.globalAlpha = a;
      neonText(g, t.str, t.x, t.y, t.size * pop, t.color, 'center');
    }
    g.restore();
  },
};

// ------------------------------------------------------------- UI text
const FONT_HEAD = "'Exo 2', 'Arial Black', Impact, sans-serif";
function font(size, weight = 800, italic = true) { return `${italic ? 'italic ' : ''}${weight} ${Math.round(size)}px ${FONT_HEAD}`; }
function neonText(g, str, x, y, size, color = '#fff', align = 'left', opts = {}) {
  g.save();
  g.font = font(size, opts.weight || 800, opts.italic !== false);
  g.textAlign = align; g.textBaseline = opts.baseline || 'middle';
  if (opts.glow !== false) { g.shadowColor = opts.glowColor || color; g.shadowBlur = opts.blur || size * 0.45; }
  if (opts.stroke) { g.lineWidth = opts.stroke; g.strokeStyle = opts.strokeColor || 'rgba(10,0,30,0.9)'; g.strokeText(str, x, y); }
  g.fillStyle = color; g.fillText(str, x, y);
  if (opts.glow !== false && !opts.noCore) { g.shadowBlur = 0; g.globalAlpha *= 0.55; g.fillStyle = '#fff'; g.fillText(str, x, y); }
  g.restore();
}
function plainText(g, str, x, y, size, color = '#dcd4ff', align = 'left', weight = 500, italic = true) {
  g.save(); g.font = font(size, weight, italic); g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(str, x, y); g.restore();
}
// Draws a name, prefixed with the [DEDICATED] tag in DEDICATED_COLOR when earned.
// neon = use neonText styling (HUD); otherwise plainText with the given weight.
function nameText(g, name, dedicated, x, y, size, color, align = 'left', opts = {}) {
  const weight = opts.weight || (opts.neon ? 800 : 500);
  const draw = (s, xx, col) => opts.neon ? neonText(g, s, xx, y, size, col, 'left', Object.assign({}, opts, { glowColor: col === DEDICATED_COLOR ? col : opts.glowColor })) : plainText(g, s, xx, y, size, col, 'left', weight);
  if (!dedicated) return opts.neon ? neonText(g, name, x, y, size, color, align, opts) : plainText(g, name, x, y, size, color, align, weight);
  const tag = DEDICATED_TAG + ' ';
  g.save(); g.font = font(size, weight, true);
  const tw = g.measureText(tag).width, total = tw + g.measureText(name).width;
  g.restore();
  const x0 = align === 'right' ? x - total : align === 'center' ? x - total / 2 : x;
  draw(tag, x0, DEDICATED_COLOR);
  draw(name, x0 + tw, color);
}
function wrapText(g, str, x, y, maxW, lineH, size, color, weight = 500) {
  g.save(); g.font = font(size, weight, true);
  const words = str.split(' '); let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { plainText(g, line, x, yy, size, color, 'left', weight); line = w; yy += lineH; }
    else line = test;
  }
  if (line) plainText(g, line, x, yy, size, color, 'left', weight);
  g.restore();
  return yy + lineH;
}
// Skewed neon panel in the style of the menu art
function neonPanel(g, x, y, w, h, color = '#b06cff', opts = {}) {
  const sk = opts.skew === undefined ? 18 : opts.skew;
  g.save();
  g.beginPath();
  g.moveTo(x + sk, y); g.lineTo(x + w, y); g.lineTo(x + w - sk, y + h); g.lineTo(x, y + h); g.closePath();
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, opts.fillTop || 'rgba(40,18,90,0.86)'); grad.addColorStop(1, opts.fillBot || 'rgba(16,6,44,0.92)');
  g.fillStyle = grad; g.fill();
  g.shadowColor = color; g.shadowBlur = opts.selected ? 26 : 12;
  g.strokeStyle = color; g.lineWidth = opts.selected ? 3.5 : 2; g.stroke();
  if (opts.selected) { g.shadowBlur = 0; g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1; g.stroke(); }
  g.restore();
}
function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// --------------------------------------------------------------- camera
class Camera {
  constructor() { this.x = 0; this.y = -260; this.zoom = 0.8; this.tx = 0; this.ty = -260; this.tz = 0.8; this.shakeT = 0; this.shakeMag = 0; this.sx = 0; this.sy = 0; this.letterbox = 0; this.lbTarget = 0; this.tilt = 0; }
  shake(mag, frames) { if (!Save.data.options.shake) return; this.shakeMag = Math.max(this.shakeMag, mag); this.shakeT = Math.max(this.shakeT, frames); }
  // Frame a set of points, with optional cinematic focus pair (attacker + locked target).
  frame(points, focus, stage) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const pts = focus ? focus.pts : points;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y - 140); maxY = Math.max(maxY, p.y); }
    if (!isFinite(minX)) return;
    const pad = focus ? 260 : 420;
    const spanX = maxX - minX + pad * 2, spanY = maxY - minY + pad * 1.2;
    let z = Math.min(W / spanX, H / spanY);
    z = clamp(z, 0.5, focus ? 1.0 + focus.intensity * 0.35 : 1.05);
    this.tz = z;
    this.tx = (minX + maxX) / 2;
    this.ty = (minY + maxY) / 2 - 40;
    this.lbTarget = focus && focus.intensity > 0.6 ? 1 : 0;
    // keep the stage in view
    const halfW = W / 2 / this.tz;
    this.tx = clamp(this.tx, stage.left - 120 + halfW, stage.right + 120 - halfW);
    if (stage.right - stage.left + 240 < halfW * 2) this.tx = (stage.left + stage.right) / 2;
    this.ty = Math.min(this.ty, -0.3 * H / this.tz);
  }
  update(snap) {
    const k = snap ? 1 : 0.12;
    this.x = lerp(this.x, this.tx, k); this.y = lerp(this.y, this.ty, k); this.zoom = lerp(this.zoom, this.tz, snap ? 1 : 0.07);
    this.letterbox = lerp(this.letterbox, this.lbTarget, 0.08);
    if (this.shakeT > 0) { this.shakeT--; this.sx = rand(-1, 1) * this.shakeMag; this.sy = rand(-1, 1) * this.shakeMag; if (this.shakeT <= 0) this.shakeMag = 0; }
    else { this.sx = this.sy = 0; }
  }
  apply(g) { g.setTransform(this.zoom, 0, 0, this.zoom, W / 2 - this.x * this.zoom + this.sx, H / 2 - this.y * this.zoom + this.sy); }
  toScreen(wx, wy) { return { x: (wx - this.x) * this.zoom + W / 2, y: (wy - this.y) * this.zoom + H / 2 }; }
}
