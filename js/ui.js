'use strict';
// =====================================================================
//  NEON CLASH — screens & menus (main menu is the provided key art,
//  made interactive with hotspots over its baked-in buttons)
// =====================================================================

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function polyPath(g, poly) { g.beginPath(); poly.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
// ------------------------------------------------------------- code phone
// Up + Down arrows together opens it. Type digits, Enter to submit, Esc to close.
const PHONE_CODES = {
  '124816': () => { CHEATS.power = !CHEATS.power; return CHEATS.power ? ['POWER MODE ON', '#ffe14a', '100x damage · fast attacks'] : ['POWER MODE OFF', '#ff4f6d', 'Back to normal']; },
  '705394': () => { CHEATS.skin = CHEATS.skin ? null : 'gunslinger'; return CHEATS.skin ? ['GUNSLINGER SKIN ON', '#ffe14a', 'Your fighter has a new look'] : ['GUNSLINGER SKIN OFF', '#ff4f6d', 'Back to normal']; },
};
const Phone = {
  open: false, code: '', msg: '', msgCol: '#fff', msgT: 0, keys: [],
  update() {
    if (!this.open) {
      const combo = keysDown.has('ArrowUp') && keysDown.has('ArrowDown') && (keysPressed.has('ArrowUp') || keysPressed.has('ArrowDown'));
      if (!combo) return false;
      this.open = true; this.code = ''; this.msg = ''; Sound.confirm(); keysDown.clear();
      return true;
    }
    if (this.msgT > 0) this.msgT--;
    for (const k of keysPressed) {
      const d = /^(?:Digit|Numpad)(\d)$/.exec(k);
      if (d) this.press(d[1]);
      else if (k === 'Backspace') this.press('del');
      else if (k === 'Enter' || k === 'NumpadEnter') this.press('ok');
      else if (k === 'Escape') { this.open = false; Sound.back(); keysDown.clear(); return true; }
    }
    if (mouse.clicked) {
      const hit = this.keys.find(b => inRect(mouse.x, mouse.y, b));
      if (hit) this.press(hit.v);
      else if (!inRect(mouse.x, mouse.y, this.body)) { this.open = false; Sound.back(); }
    }
    return true;
  },
  press(v) {
    if (v === 'del') { this.code = this.code.slice(0, -1); Sound.back(); return; }
    if (v === 'ok') {
      const fn = PHONE_CODES[this.code];
      if (fn) { const [t, c, s] = fn(); App.toast(t, c, s); Sound.rankUp(); this.msg = 'ACCEPTED'; this.msgCol = '#5dffa0'; }
      else { Sound.back(); this.msg = 'INVALID CODE'; this.msgCol = '#ff4f6d'; }
      this.msgT = 90; this.code = '';
      return;
    }
    if (this.code.length < 12) { this.code += v; Sound.blip(); }
  },
  draw(g) {
    if (!this.open) return;
    g.save();
    g.fillStyle = 'rgba(5,1,15,0.6)'; g.fillRect(0, 0, W, H);
    const pw = 380, ph = 680, px = W / 2 - pw / 2, py = H / 2 - ph / 2;
    this.body = { x: px, y: py, w: pw, h: ph };
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    // body
    rr(px, py, pw, ph, 46); g.fillStyle = '#120a2e'; g.shadowColor = '#b06cff'; g.shadowBlur = 30; g.fill();
    g.shadowBlur = 0; g.lineWidth = 3; g.strokeStyle = '#b06cff'; g.stroke();
    rr(W / 2 - 50, py + 18, 100, 14, 7); g.fillStyle = '#05010f'; g.fill();   // notch
    // screen
    const sx = px + 24, sy = py + 50, sw = pw - 48, sh = 130;
    rr(sx, sy, sw, sh, 18); g.fillStyle = '#05010f'; g.fill(); g.strokeStyle = 'rgba(63,240,255,0.5)'; g.lineWidth = 1.5; g.stroke();
    plainText(g, 'ENTER CODE', W / 2, sy + 28, 16, '#9d93c7', 'center', 700);
    const shown = this.code || (this.msgT > 0 ? '' : '_');
    neonText(g, this.msgT > 0 && !this.code ? this.msg : shown, W / 2, sy + 82, this.msgT > 0 && !this.code ? 30 : 46, this.msgT > 0 && !this.code ? this.msgCol : '#3ff0ff', 'center');
    // keypad
    const labels = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
    const kw = 92, kh = 92, gap = 18, kx0 = W / 2 - (kw * 3 + gap * 2) / 2, ky0 = sy + sh + 30;
    this.keys = labels.map((v, i) => ({ v, x: kx0 + (i % 3) * (kw + gap), y: ky0 + Math.floor(i / 3) * (kh + gap), w: kw, h: kh }));
    for (const b of this.keys) {
      const hov = inRect(mouse.x, mouse.y, b);
      const col = b.v === 'ok' ? '#5dffa0' : b.v === 'del' ? '#ff4f6d' : '#3ff0ff';
      g.beginPath(); g.arc(b.x + kw / 2, b.y + kh / 2, kw / 2, 0, Math.PI * 2);
      g.fillStyle = hov ? 'rgba(63,240,255,0.18)' : 'rgba(255,255,255,0.06)'; g.fill();
      g.strokeStyle = col; g.lineWidth = 2; g.stroke();
      neonText(g, b.v === 'del' ? '⌫' : b.v === 'ok' ? '✓' : b.v, b.x + kw / 2, b.y + kh / 2 + 2, b.v.length > 1 ? 32 : 38, col, 'center', { italic: false, blur: 6 });
    }
    plainText(g, 'Digits · Enter submit · Backspace delete · Esc close', W / 2, py + ph - 26, 13, '#7d73a7', 'center', 600, false);
    g.restore();
  },
};

function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

// ------------------------------------------------------------------- App
const App = {
  screen: null, t: 0, toasts: [], blurBg: null,
  init() {
    const small = Sprites.newCanvas(W / 12, H / 12);
    small.getContext('2d').drawImage(IMG.menu, 0, 0, small.width, small.height);
    const bg = Sprites.newCanvas(W, H), g = bg.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(small, 0, 0, W, H);
    g.fillStyle = 'rgba(8,2,26,0.62)'; g.fillRect(0, 0, W, H);
    this.blurBg = bg;
    Backdrop.build();
    const q = new URLSearchParams(location.search);
    if (q.get('demo')) { this.go(new MatchScreen({ mode: 'demo', p1: q.get('p1') || 'volt', p2: q.get('p2') || 'blaze', p2Color: '#ff4d6d', cpuLevel: 4, demo: true, freezeAt: +q.get('freeze') || 0 })); return; }
    if (q.get('mode')) { this.go(new MatchScreen({ mode: q.get('mode'), p1: q.get('p1') || 'volt', p2: q.get('p2') || 'titan', cpuLevel: 3, dummy: q.get('dummy') || 'stand' })); return; }
    if (q.get('fuzz')) { this.go(new FuzzScreen(q.get('fuzz'))); return; }
    if (q.get('screen') === 'select') { this.go(new CharSelect({ purpose: 'casual' })); return; }
    this.go(new MainMenu());
  },
  go(s) { this.screen = s; if (s.enter) s.enter(); },
  update() {
    this.t++;
    if (Phone.update()) { for (const t of this.toasts) t.t--; this.toasts = this.toasts.filter(t => t.t > 0); return; }
    this.screen.update(menuInput());
    for (const t of this.toasts) t.t--;
    this.toasts = this.toasts.filter(t => t.t > 0);
  },
  draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.screen.draw(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    Phone.draw(ctx);
    let y = H - 150;
    for (const t of this.toasts) {
      const a = Math.min(1, t.t / 20);
      ctx.globalAlpha = a;
      neonPanel(ctx, W / 2 - 300, y - 34, 600, t.sub ? 74 : 54, t.color, { skew: 14 });
      neonText(ctx, t.text, W / 2, y - 8 + (t.sub ? 0 : 6), 26, t.color, 'center');
      if (t.sub) plainText(ctx, t.sub, W / 2, y + 22, 18, '#ece6ff', 'center');
      ctx.globalAlpha = 1; y -= 90;
    }
  },
  toast(text, color = '#3ff0ff', sub = '') { this.toasts.push({ text, color, sub, t: 220 }); if (this.toasts.length > 3) this.toasts.shift(); },
  bg(g) { g.drawImage(this.blurBg, 0, 0); },
  header(g, title, sub) {
    neonText(g, title, 70, 80, 58, '#ffffff', 'left', { glowColor: '#b06cff', stroke: 3 });
    if (sub) plainText(g, sub, 74, 128, 22, '#cfc3ff');
    g.save(); g.strokeStyle = '#b06cff'; g.shadowColor = '#b06cff'; g.shadowBlur = 12; g.lineWidth = 2;
    g.beginPath(); g.moveTo(70, 150); g.lineTo(W - 70, 150); g.stroke(); g.restore();
  },
  footer(g, hints) { plainText(g, hints, 70, H - 36, 20, '#a99ddb'); },

  startMatch(cfg) { this.go(new MatchScreen(cfg)); },

  // ---------------------------------------------------------- events
  onEvent(e, match) {
    const isP = (e.type === 'combo' && e.att && e.att.isPlayer) || (e.type === 'parry' && e.by.isPlayer) || (e.type === 'perfect' && e.by.isPlayer) ||
      (e.type === 'ko' && e.by.isPlayer) || (e.type === 'dizzy' && e.victim.team !== 0 && match.p1.isPlayer) || (e.type === 'style' && e.f.isPlayer) ||
      e.type === 'links' || e.type === 'tier' || (e.type === 'brawl');
    if (!isP) return;
    if (e.type === 'style') Save.data.stats.bestStyle = Math.max(Save.data.stats.bestStyle, e.rank);
    for (const c of CHALLENGES) {
      if (Save.data.challenges[c.id]) continue;
      if (!c.test(e)) continue;
      if (c.count) {
        const sc = match ? match.session.challengeCounts : {};
        sc[c.id] = (sc[c.id] || 0) + 1;
        if (sc[c.id] < c.count) continue;
      }
      this.completeChallenge(c, match);
    }
  },
  completeChallenge(c, match) {
    Save.data.challenges[c.id] = true;
    Save.data.gems += c.reward;
    Save.save();
    this.toast('CHALLENGE COMPLETE', '#5dffa0', `${c.name}   +${c.reward} gems`);
    Sound.rankUp();
    if (match && match.challenge && match.challenge.id === c.id) match.challengeDone = true;
  },

  // ------------------------------------------------------- rewards
  matchFinished(result) {
    const rw = this.computeRewards(result);
    this.go(new ResultsScreen(result, rw));
  },
  computeRewards(r) {
    const m = r.match, s = m.session, p1 = m.p1, d = Save.data;
    const rw = { xp: 0, gems: 0, rpDelta: 0, levelUps: [], unlocks: [], tierBefore: null, tierAfter: null, newLinks: s.newLinks.length };
    if (r.mode === 'demo') return rw;
    rw.xp = 120 + Math.round(s.dmgDealt * 0.12) + styleRankIndex(p1.styleBest) * 40 + s.newLinks.length * 20 + s.maxHits * 4 + (r.won ? 200 : 0);
    rw.gems = r.won ? 60 : 20;
    if (r.mode === 'brawl') { rw.xp += r.waves * 60; rw.gems = 15 + r.waves * 15; d.stats.brawlBest = Math.max(d.stats.brawlBest, r.waves); }
    if (r.mode === 'ranked') {
      rw.tierBefore = tierFor(d.rank.rp);
      rw.rpDelta = r.won ? 25 + (p1.styleBest >= 850 ? 10 : 0) + (m.wins[1] === 0 ? 5 : 0) + Math.min(15, d.rank.streak * 3) : -15;
      d.rank.rp = Math.max(0, d.rank.rp + rw.rpDelta);
      if (r.won) { d.rank.wins++; d.rank.streak++; } else { d.rank.losses++; d.rank.streak = 0; }
      d.rank.best = Math.max(d.rank.best, d.rank.rp);
      rw.tierAfter = tierFor(d.rank.rp);
      rw.gems += 30;
      this.onEvent({ type: 'tier', rp: d.rank.rp }, m);
    }
    if (r.mode !== 'local') { d.stats.matches++; if (r.won) d.stats.wins++; }
    d.gems += rw.gems;
    const cid = m.cfg.p1;
    const mb = Math.floor((d.mastery[cid] || 0) / MASTERY_STEP);
    d.mastery[cid] = (d.mastery[cid] || 0) + Math.round(rw.xp * 0.8);
    rw.masteryUp = Math.floor(d.mastery[cid] / MASTERY_STEP) > mb;
    this.grantXP(rw.xp, rw);
    Save.save();
    return rw;
  },
  grantXP(xp, rw = { levelUps: [], unlocks: [] }) {
    const d = Save.data;
    d.xp += xp;
    while (d.xp >= xpForLevel(d.level)) {
      d.xp -= xpForLevel(d.level); d.level++;
      rw.levelUps.push(d.level); d.gems += 100;
      const r = LEVEL_REWARDS[d.level];
      if (r && r.char && !d.unlocked[r.char]) { d.unlocked[r.char] = true; rw.unlocks.push(ROSTER_BY_ID[r.char].name); }
      if (r && r.gems) d.gems += r.gems;
    }
    return rw;
  },
};

// ============================================================= Main menu
const MENU_ITEMS = [
  { id: 'play', poly: [[48, 182], [540, 182], [572, 231], [540, 280], [30, 280]] },
  { id: 'characters', y: [298, 372] }, { id: 'training', y: [389, 463] }, { id: 'lab', y: [480, 554] },
  { id: 'challenges', y: [573, 648] }, { id: 'progression', y: [665, 741] }, { id: 'options', y: [758, 834] },
].map(it => it.poly ? it : Object.assign(it, { poly: [[54, it.y[0]], [530, it.y[0]], [510, it.y[1]], [34, it.y[1]]] }));
const PROFILE_POLY = [[1068, 30], [1500, 30], [1486, 78], [1054, 78]];
const CARD_POLY = [[968, 753], [1494, 753], [1494, 939], [952, 939], [952, 770]];

class MainMenu {
  constructor() { this.sel = 0; this.slide = 0; this.slideT = 0; this.embers = []; }
  enter() { Sound.startMusic(); }
  activate(id) {
    Sound.confirm();
    switch (id) {
      case 'play': App.go(new PlayMenu()); break;
      case 'characters': App.go(new CharSelect({ purpose: 'browse' })); break;
      case 'training': App.go(new CharSelect({ purpose: 'training' })); break;
      case 'lab': App.go(new CharSelect({ purpose: 'lab' })); break;
      case 'challenges': App.go(new ChallengesScreen()); break;
      case 'progression': App.go(new ProgressionScreen()); break;
      case 'options': App.go(new OptionsScreen()); break;
    }
  }
  openSlide() {
    if (this.slide === 0) App.go(new CharSelect({ purpose: 'ranked' }));
    else if (this.slide === 1) App.go(new CharSelect({ purpose: 'lab' }));
    else App.go(new ChallengesScreen());
    Sound.confirm();
  }
  update(inp) {
    this.slideT++;
    if (this.slideT > 420) { this.slide = (this.slide + 1) % 3; this.slideT = 0; }
    if (inp.up) { this.sel = (this.sel + MENU_ITEMS.length - 1) % MENU_ITEMS.length; Sound.blip(); }
    if (inp.down) { this.sel = (this.sel + 1) % MENU_ITEMS.length; Sound.blip(); }
    if (inp.left) { this.slide = (this.slide + 2) % 3; this.slideT = 0; Sound.blip(); }
    if (inp.right) { this.slide = (this.slide + 1) % 3; this.slideT = 0; Sound.blip(); }
    if (inp.confirm) this.activate(MENU_ITEMS[this.sel].id);
    if (mouse.moved) MENU_ITEMS.forEach((it, i) => { if (pointInPoly(mouse.x, mouse.y, it.poly) && this.sel !== i) { this.sel = i; Sound.blip(); } });
    if (mouse.clicked) {
      MENU_ITEMS.forEach(it => { if (pointInPoly(mouse.x, mouse.y, it.poly)) this.activate(it.id); });
      if (inRect(mouse.x, mouse.y, { x: 940, y: 815, w: 50, h: 60 })) { this.slide = (this.slide + 2) % 3; this.slideT = 0; Sound.blip(); }
      else if (inRect(mouse.x, mouse.y, { x: 1460, y: 815, w: 50, h: 60 })) { this.slide = (this.slide + 1) % 3; this.slideT = 0; Sound.blip(); }
      else if (pointInPoly(mouse.x, mouse.y, CARD_POLY)) this.openSlide();
      if (pointInPoly(mouse.x, mouse.y, PROFILE_POLY)) renamePlayer();
    }
    if (Math.random() < 0.25) this.embers.push({ x: rand(0, W), y: H + 10, vy: -rand(0.5, 1.8), vx: rand(-0.3, 0.3), life: rand(300, 700), c: pick(['#ff4fd8', '#3ff0ff', '#b06cff']) });
    for (const e of this.embers) { e.x += e.vx; e.y += e.vy; e.life--; }
    this.embers = this.embers.filter(e => e.life > 0 && e.y > -10);
  }
  draw(g) {
    g.drawImage(IMG.menu, 0, 0, W, H);
    // embers
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const e of this.embers) { g.globalAlpha = Math.min(1, e.life / 120) * 0.6; g.fillStyle = e.c; g.fillRect(e.x, e.y, 2, 2); }
    g.restore();
    // buttons: dim the others, light up the selected one
    MENU_ITEMS.forEach((it, i) => {
      if (i !== this.sel) { g.save(); polyPath(g, it.poly); g.fillStyle = 'rgba(8,2,26,0.42)'; g.fill(); g.restore(); return; }
      g.save();
      polyPath(g, it.poly);
      g.shadowColor = '#3ff0ff'; g.shadowBlur = 26; g.strokeStyle = '#7ff6ff'; g.lineWidth = 3; g.stroke();
      g.clip();
      const sweep = ((App.t * 9) % 900) - 150;
      const gr = g.createLinearGradient(sweep, 0, sweep + 140, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.restore();
    });
    this.drawProfile(g);
    this.drawCard(g);
  }
  drawProfile(g) {
    const d = Save.data;
    g.save();
    polyPath(g, PROFILE_POLY);
    const gr = g.createLinearGradient(0, 30, 0, 78); gr.addColorStop(0, '#1d0d45'); gr.addColorStop(1, '#130830');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(176,108,255,0.6)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(1137, 36); g.lineTo(1131, 74); g.moveTo(1366, 36); g.lineTo(1360, 74); g.stroke();
    // avatar
    g.fillStyle = '#e8e4ff'; g.beginPath(); g.arc(1097, 46, 9, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(1097, 70, 16, 10, 0, Math.PI, 0); g.fill();
    g.restore();
    { const nm = playerName(); let sz = 22; g.save(); while (sz > 12) { g.font = font(sz, 700, true); if (g.measureText(nm).width <= 205) break; sz--; } g.restore();
      nameText(g, d.name, d.dedicated, 1152, 44, sz, '#ffffff', 'left', { weight: 700 }); }
    plainText(g, `Lv. ${d.level}`, 1152, 66, 16, '#cfc3ff', 'left', 600);
    const need = xpForLevel(d.level), fr = clamp(d.xp / need, 0, 1);
    g.save(); g.strokeStyle = '#b06cff'; g.lineWidth = 1.5; g.strokeRect(1206, 61, 136, 8);
    g.fillStyle = '#c86bff'; g.shadowColor = '#c86bff'; g.shadowBlur = 8; g.fillRect(1206, 61, 136 * fr, 8); g.restore();
    // gem
    g.save(); g.translate(1398, 54); g.fillStyle = '#4fb8ff'; g.shadowColor = '#4fb8ff'; g.shadowBlur = 12;
    g.beginPath(); g.moveTo(0, -14); g.lineTo(10, -4); g.lineTo(6, 14); g.lineTo(-6, 14); g.lineTo(-10, -4); g.closePath(); g.fill(); g.restore();
    plainText(g, d.gems.toLocaleString(), 1488, 54, 26, '#ffffff', 'right', 700);
  }
  drawCard(g) {
    const s = this.slide;
    if (s !== 0) {
      g.save(); polyPath(g, CARD_POLY);
      const gr = g.createLinearGradient(952, 753, 1494, 939); gr.addColorStop(0, '#241052'); gr.addColorStop(1, '#120632');
      g.fillStyle = gr; g.fill(); g.clip();
      g.globalCompositeOperation = 'lighter';
      const col = s === 1 ? '#3ff0ff' : '#5dffa0';
      const rg = g.createRadialGradient(1360, 850, 10, 1360, 850, 200); rg.addColorStop(0, hexToRgba(col, 0.35)); rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(950, 750, 550, 200);
      g.restore();
      // pill
      g.save(); g.fillStyle = '#b13cff'; g.beginPath(); g.moveTo(1020, 762); g.lineTo(1138, 762); g.lineTo(1130, 784); g.lineTo(1012, 784); g.closePath(); g.fill(); g.restore();
      plainText(g, s === 1 ? 'COMBO LAB' : 'CHALLENGES', 1074, 773, 15, '#fff', 'center', 800);
      if (s === 1) {
        neonText(g, 'FREESTYLE', 1006, 815, 40, '#ffffff', 'left', { glowColor: '#3ff0ff' });
        neonText(g, 'ENGINE', 1006, 858, 40, '#ffffff', 'left', { glowColor: '#3ff0ff' });
        plainText(g, `${Object.keys(Save.data.links).length} combo links discovered.`, 990, 893, 19, '#e6ddff');
        plainText(g, 'Find new ones!', 990, 916, 19, '#e6ddff');
        const t = App.t;
        Sprites.draw(g, 'launcher', Math.floor(t / 8) % 8, 1300, 905, 1, null, { scale: 0.9 });
        Sprites.draw(g, 'knockback', 1 + Math.floor(t / 10) % 3, 1400, 870 - Math.abs(Math.sin(t * 0.04)) * 40, -1, '#ff4d6d', { scale: 0.9 });
      } else {
        const done = Object.keys(Save.data.challenges).length;
        neonText(g, `${done} / ${CHALLENGES.length}`, 1006, 815, 40, '#ffffff', 'left', { glowColor: '#5dffa0' });
        neonText(g, 'TRIALS', 1006, 858, 40, '#ffffff', 'left', { glowColor: '#5dffa0' });
        plainText(g, 'Complete trials and earn gems', 990, 893, 19, '#e6ddff');
        plainText(g, 'to unlock new fighters.', 990, 916, 19, '#e6ddff');
        const t = App.t;
        Sprites.draw(g, 'air', Math.floor(t / 7) % 7, 1310, 900, 1, '#5dffa0', { scale: 0.9 });
        Sprites.draw(g, 'hit', Math.floor(t / 9) % 3, 1410, 905, -1, '#ff4d6d', { scale: 0.9 });
      }
      neonText(g, '‹', 962, 845, 50, '#ffffff', 'center', { italic: false });
      neonText(g, '›', 1484, 845, 50, '#ffffff', 'center', { italic: false });
    }
    // dots (redrawn on every slide so they track the carousel)
    g.save(); g.fillStyle = '#140830'; g.fillRect(1172, 925, 100, 16); g.restore();
    for (let i = 0; i < 3; i++) {
      g.save(); g.fillStyle = i === s ? '#ff4fd8' : 'rgba(255,255,255,0.35)'; g.shadowColor = '#ff4fd8'; g.shadowBlur = i === s ? 10 : 0;
      g.fillRect(1182 + i * 24, 930, i === s ? 18 : 12, 6); g.restore();
    }
  }
}

function renamePlayer() {
  const n = prompt('Player name', Save.data.name);
  const c = n ? cleanName(n).slice(0, 14) : '';
  if (c) { Save.data.name = c; Save.save(); }
  keysDown.clear();
}

// ---------------------------------------------------------- list screens
function drawMenuButton(g, x, y, w, h, title, sub, selected, color = '#b06cff') {
  neonPanel(g, x, y, w, h, selected ? '#3ff0ff' : color, { selected, skew: 20 });
  g.save(); g.font = font(36); const tw = g.measureText(title).width; g.restore();
  const size = Math.min(36, 36 * (w - 70) / Math.max(1, tw));
  neonText(g, title, x + 40, y + (sub ? h * 0.38 : h * 0.5), size, '#ffffff', 'left', { glowColor: selected ? '#3ff0ff' : '#b06cff', blur: selected ? 16 : 6 });
  if (sub) plainText(g, sub, x + 44, y + h * 0.72, 20, '#d9d0ff');
}
class ListScreen {
  constructor() { this.sel = 0; this.rects = []; }
  items() { return []; }
  back() { Sound.back(); App.go(new MainMenu()); }
  updateList(inp) {
    const items = this.items();
    if (inp.up) { this.sel = (this.sel + items.length - 1) % items.length; Sound.blip(); }
    if (inp.down) { this.sel = (this.sel + 1) % items.length; Sound.blip(); }
    if (mouse.moved) this.rects.forEach((r, i) => { if (inRect(mouse.x, mouse.y, r) && this.sel !== i) { this.sel = i; Sound.blip(); } });
    if (inp.back) { this.back(); return; }
    let act = inp.confirm;
    if (mouse.clicked && this.rects.some((r, i) => inRect(mouse.x, mouse.y, r) && i === this.sel)) act = true;
    if (act && items[this.sel]) { Sound.confirm(); items[this.sel].go(); }
  }
}

class PlayMenu extends ListScreen {
  items() {
    const t = tierFor(Save.data.rank.rp);
    return [
      { title: 'CASUAL', sub: '1v1 against the CPU — pick both fighters', go: () => App.go(new CharSelect({ purpose: 'casual' })), info: 'Best of three rounds against a CPU fighter of your choice. Set the CPU level with Tab on the opponent screen. Great for trying combos against someone who fights back.' },
      { title: 'BRAWL', sub: 'Survive endless waves of shades', go: () => App.go(new CharSelect({ purpose: 'brawl' })), info: 'Red shade minions pour in, wave after wave, with a rival fighter every third wave. Use Tab to switch lock-on targets and juggle crowds. Best: ' + Save.data.stats.brawlBest + ' waves.' },
      { title: 'RANKED', sub: `Season 1 · ${t.name} · ${Save.data.rank.rp} RP`, go: () => App.go(new CharSelect({ purpose: 'ranked' })), info: `Climb from Bronze to Neon. Wins earn RP (bonus for style and win streaks), losses cost 15. CPU opponents get sharper every tier. Record: ${Save.data.rank.wins}W – ${Save.data.rank.losses}L.` },
      { title: 'LOCAL VERSUS', sub: 'Two players · player 2 uses a gamepad', go: () => { if (padCount() < 1) App.toast('NO GAMEPAD FOUND', '#ff4f6d', 'Plug in a controller and press a button on it'); App.go(new CharSelect({ purpose: 'local' })); }, info: 'Player 1 uses the keyboard (or the first gamepad if two are connected). Player 2 needs a gamepad. Press any button on the pad first so the browser detects it.' },
      { title: 'BACK', sub: '', go: () => this.back(), info: '' },
    ];
  }
  update(inp) { this.updateList(inp); }
  draw(g) {
    App.bg(g); App.header(g, 'PLAY', 'Choose how you want to fight');
    const items = this.items(); this.rects = [];
    items.forEach((it, i) => { const r = { x: 70, y: 190 + i * 140, w: 640, h: 116 }; this.rects.push(r); drawMenuButton(g, r.x, r.y, r.w, r.h, it.title, it.sub, i === this.sel); });
    const it = items[this.sel];
    if (it && it.info) { neonPanel(g, 780, 190, 680, 400, '#ff4fd8', { skew: 20 }); neonText(g, it.title, 820, 240, 40, '#ff4fd8'); wrapText(g, it.info, 820, 300, 600, 34, 22, '#ece6ff'); }
    App.footer(g, 'Enter / click: select     Esc: back');
  }
}

// ------------------------------------------------------- character select
class CharSelect {
  constructor(cfg) {
    this.cfg = cfg; this.purpose = cfg.purpose; this.stage = 'p1';
    this.idx = Math.max(0, ROSTER.findIndex(c => c.id === Save.data.selected));
    this.p1 = null; this.p1Color = null; this.cpuLevel = Save.data.options.cpuLevel; this.t = 0; this.rects = [];
    this.palIdx = {};
  }
  isRandomSlot() { return this.stage === 'p2' && this.idx === ROSTER.length; }
  title() {
    if (this.purpose === 'browse') return ['CHARACTERS', 'Unlock fighters, check their kits and pick palettes'];
    if (this.stage === 'p2') return this.purpose === 'local' ? ['PLAYER 2', 'Player 2 picks a fighter'] : ['OPPONENT', 'Choose who you fight — or go random'];
    const m = { casual: 'CASUAL', brawl: 'BRAWL', ranked: 'RANKED', local: 'PLAYER 1', training: 'TRAINING', lab: 'COMBO LAB', challenge: 'CHALLENGE' }[this.purpose] || '';
    return [m, 'Select your fighter'];
  }
  unlocked(c) { return !!Save.data.unlocked[c.id]; }
  palettesFor(c) {
    const lv = Math.floor((Save.data.mastery[c.id] || 0) / MASTERY_STEP);
    return c.palettes.map((p, i) => ({ color: p, ok: i === 0 || lv >= i * 2 }));
  }
  colorFor(c) {
    const i = this.palIdx[c.id] !== undefined ? this.palIdx[c.id] : (Save.data.palette[c.id] || 0);
    const pals = this.palettesFor(c);
    return pals[i] && pals[i].ok ? pals[i].color : c.color;
  }
  cyclePalette(c) {
    const pals = this.palettesFor(c);
    let i = this.palIdx[c.id] !== undefined ? this.palIdx[c.id] : (Save.data.palette[c.id] || 0);
    for (let k = 0; k < pals.length; k++) { i = (i + 1) % pals.length; if (pals[i].ok) break; }
    this.palIdx[c.id] = i; Save.data.palette[c.id] = i; Save.save(); Sound.blip();
  }
  update(inp) {
    this.t++;
    const n = ROSTER.length + (this.stage === 'p2' && this.purpose !== 'local' ? 1 : 0);
    if (inp.left) { this.idx = (this.idx + n - 1) % n; Sound.blip(); }
    if (inp.right) { this.idx = (this.idx + 1) % n; Sound.blip(); }
    if (inp.up || inp.down) { this.idx = (this.idx + 5) % n; if (this.idx >= n) this.idx = n - 1; Sound.blip(); }
    const c = ROSTER[this.idx];
    if (inp.tab) {
      if (this.stage === 'p2' && this.purpose !== 'local') { this.cpuLevel = this.cpuLevel % 5 + 1; Sound.blip(); }
      else if (c && this.unlocked(c)) this.cyclePalette(c);
    }
    if (mouse.moved) this.rects.forEach((r, i) => { if (inRect(mouse.x, mouse.y, r.r) && r.i !== undefined && this.idx !== r.i) { this.idx = r.i; Sound.blip(); } });
    let act = inp.confirm;
    if (mouse.clicked) {
      for (const r of this.rects) {
        if (!inRect(mouse.x, mouse.y, r.r)) continue;
        if (r.action === 'palette') { this.palIdx[r.c.id] = r.p; Save.data.palette[r.c.id] = r.p; Save.save(); Sound.blip(); }
        else if (r.action === 'cpu') { this.cpuLevel = clamp(this.cpuLevel + r.d, 1, 5); Sound.blip(); }
        else if (r.action === 'confirm') act = true;
        else if (r.i === this.idx) act = true;
      }
    }
    if (inp.back) {
      Sound.back();
      if (this.stage === 'p2') { this.stage = 'p1'; this.idx = ROSTER.findIndex(x => x.id === this.p1); return; }
      App.go(['casual', 'brawl', 'ranked', 'local'].includes(this.purpose) ? new PlayMenu() : this.purpose === 'challenge' ? new ChallengesScreen() : new MainMenu());
      return;
    }
    if (act) this.confirm();
  }
  confirm() {
    const c = ROSTER[this.idx];
    if (this.isRandomSlot()) { return this.launch(pick(ROSTER), null); }
    if (!this.unlocked(c)) {
      const u = c.unlock || {};
      if (u.gems && Save.data.gems >= u.gems) {
        Save.data.gems -= u.gems; Save.data.unlocked[c.id] = true; Save.save();
        App.toast(`${c.name} UNLOCKED`, c.uiColor, `-${u.gems} gems`); Sound.rankUp();
      } else { Sound.back(); App.toast('LOCKED', '#ff4f6d', unlockText(c)); }
      return;
    }
    Sound.confirm();
    if (this.purpose === 'browse') { Save.data.selected = c.id; Save.save(); App.toast(`${c.name} SET AS MAIN`, c.uiColor); return; }
    if (this.stage === 'p1') {
      this.p1 = c.id; this.p1Color = this.colorFor(c); Save.data.selected = c.id; Save.save();
      if (this.purpose === 'casual' || this.purpose === 'local') { this.stage = 'p2'; this.idx = (this.idx + 1) % ROSTER.length; return; }
      if (this.purpose === 'ranked') {
        const t = tierFor(Save.data.rank.rp);
        const opp = pick(ROSTER.filter(x => x.id !== c.id));
        return this.launch(opp, null, t.cpu + (Save.data.rank.rp >= 2500 ? 0.5 : 0));
      }
      return this.launch(null, null);
    }
    this.launch(c, this.colorFor(c));
  }
  launch(opp, oppColor, level) {
    const p = this.purpose;
    let p2Color = oppColor;
    if (opp && (p2Color === this.p1Color || (opp.id === this.p1))) p2Color = opp.palettes[1] || '#ff4d6d';
    const base = { p1: this.p1, p1Color: this.p1Color, p2: opp && opp.id, p2Color: p2Color === null && opp ? (opp.color === this.p1Color ? '#ff4d6d' : opp.color) : p2Color };
    if (p === 'casual') { Save.data.options.cpuLevel = this.cpuLevel; Save.save(); App.startMatch(Object.assign(base, { mode: 'versus', cpuLevel: this.cpuLevel })); }
    else if (p === 'ranked') App.startMatch(Object.assign(base, { mode: 'ranked', cpuLevel: level }));
    else if (p === 'local') App.startMatch(Object.assign(base, { mode: 'local' }));
    else if (p === 'brawl') App.startMatch(Object.assign(base, { mode: 'brawl' }));
    else if (p === 'training') App.startMatch(Object.assign(base, { mode: 'training', p2: 'volt' }));
    else if (p === 'lab') App.startMatch(Object.assign(base, { mode: 'lab', p2: 'volt' }));
    else if (p === 'challenge') App.startMatch(Object.assign(base, { mode: 'challenge', p2: 'volt', challenge: this.cfg.challenge }));
  }
  draw(g) {
    App.bg(g);
    const [ti, sub] = this.title(); App.header(g, ti, sub);
    this.rects = [];
    const n = ROSTER.length + (this.stage === 'p2' && this.purpose !== 'local' ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const col = i % 5, row = Math.floor(i / 5);
      const x = 70 + col * 158 - row * 0, y = 190 + row * 236;
      const r = { x, y, w: 146, h: 218 };
      this.rects.push({ r, i });
      const sel = i === this.idx;
      if (i === ROSTER.length) {
        neonPanel(g, x, y, r.w, r.h, sel ? '#3ff0ff' : '#b06cff', { selected: sel, skew: 12 });
        neonText(g, '?', x + 73, y + 95, 90, '#ffffff', 'center'); neonText(g, 'RANDOM', x + 73, y + 192, 22, '#fff', 'center');
        continue;
      }
      const c = ROSTER[i], ok = this.unlocked(c);
      neonPanel(g, x, y, r.w, r.h, sel ? '#3ff0ff' : c.uiColor, { selected: sel, skew: 12 });
      const anim = sel ? 'run' : 'idle';
      const fr = (this.t / (sel ? 4 : 8) + i * 2) % 7;
      if (ok) Sprites.draw(g, anim, fr, x + 73, y + 165, 1, this.colorFor(c), { scale: 1.05 });
      else { Sprites.draw(g, 'idle', 0, x + 73, y + 165, 1, null, { silhouette: 'dark', scale: 1.05 }); neonText(g, '🔒', x + 73, y + 95, 34, '#fff', 'center', { glow: false }); }
      neonText(g, c.name, x + 73, y + 194, 22, ok ? '#ffffff' : '#8d84b8', 'center', { blur: 6 });
    }
    if (this.stage === 'p2' && this.purpose !== 'local') {
      const y = 680;
      neonPanel(g, 70, y, 760, 90, '#ff4fd8', { skew: 16 });
      neonText(g, 'CPU LEVEL', 110, y + 45, 30, '#ff4fd8');
      neonText(g, '‹', 380, y + 45, 46, '#fff', 'center', { italic: false }); this.rects.push({ r: { x: 355, y: y + 15, w: 50, h: 60 }, action: 'cpu', d: -1 });
      for (let k = 1; k <= 5; k++) { g.save(); g.fillStyle = k <= this.cpuLevel ? '#ff4fd8' : 'rgba(255,255,255,0.15)'; g.shadowColor = '#ff4fd8'; g.shadowBlur = k <= this.cpuLevel ? 12 : 0; g.fillRect(420 + (k - 1) * 58, y + 30, 46, 30); g.restore(); }
      neonText(g, '›', 735, y + 45, 46, '#fff', 'center', { italic: false }); this.rects.push({ r: { x: 710, y: y + 15, w: 50, h: 60 }, action: 'cpu', d: 1 });
      plainText(g, 'Tab: change level', 110, y + 120, 18, '#a99ddb');
    }
    if (this.idx < ROSTER.length) this.drawDetail(g, ROSTER[this.idx]);
    else { neonPanel(g, 880, 190, 600, 640, '#b06cff', { skew: 20 }); neonText(g, 'RANDOM', 1180, 420, 64, '#fff', 'center'); plainText(g, 'Any fighter from the full roster.', 1180, 480, 22, '#d9d0ff', 'center'); }
    const verb = this.purpose === 'browse' ? 'set as main / unlock' : 'select';
    App.footer(g, `Arrows / mouse: choose     Enter: ${verb}     Tab: ${this.stage === 'p2' && this.purpose !== 'local' ? 'CPU level' : 'palette'}     Esc: back`);
  }
  drawDetail(g, c) {
    const x = 880, y = 190, ok = this.unlocked(c);
    neonPanel(g, x, y, 600, 760, c.uiColor, { skew: 20 });
    const showcase = ['idle', 'run', 'light', 'heavy', 'launcher', 'air', 'special', 'dash'];
    const k = Math.floor(this.t / 70) % showcase.length, anim = showcase[k];
    const nfr = Sprites.frameCount(anim);
    if (ok) Sprites.draw(g, anim, (this.t / 6) % nfr, x + 150, y + 330, 1, this.colorFor(c), { scale: 2.0 });
    else Sprites.draw(g, 'idle', 0, x + 150, y + 330, 1, null, { silhouette: 'dark', scale: 2.0 });
    neonText(g, c.name, x + 290, y + 60, 56, c.uiColor, 'left', { stroke: 3 });
    g.save(); g.fillStyle = hexToRgba(c.uiColor, 0.25); g.fillRect(x + 292, y + 96, 220, 30); g.restore();
    plainText(g, c.archetype.toUpperCase(), x + 302, y + 111, 18, '#fff', 'left', 800);
    const labels = ['POWER', 'SPEED', 'AIR', 'DEFENSE', 'TECHNIQUE'];
    labels.forEach((l, i) => {
      plainText(g, l, x + 292, y + 158 + i * 30, 16, '#d9d0ff', 'left', 700);
      for (let s = 0; s < 5; s++) { g.save(); g.fillStyle = s < c.stats[i] ? c.uiColor : 'rgba(255,255,255,0.12)'; g.shadowColor = c.uiColor; g.shadowBlur = s < c.stats[i] ? 8 : 0; g.fillRect(x + 410 + s * 32, y + 150 + i * 30, 26, 14); g.restore(); }
    });
    let yy = y + 360;
    yy = wrapText(g, c.tagline, x + 36, yy, 530, 26, 19, '#ece6ff');
    neonText(g, `PASSIVE · ${c.passive.name}`, x + 36, yy + 10, 20, '#ffe14a'); yy += 38;
    yy = wrapText(g, c.passive.desc, x + 36, yy, 530, 24, 17, '#d9d0ff');
    const sp = SPECIALS[c.id];
    neonText(g, 'SPECIALS', x + 36, yy + 10, 20, c.uiColor); yy += 40;
    plainText(g, `L: ${sp.SP_N.name}    ↑L: ${sp.SP_U.name}    ↓L: ${sp.SP_D.name}`, x + 36, yy, 17, '#ece6ff', 'left', 600); yy += 34;
    neonText(g, 'SIGNATURE ROUTE', x + 36, yy + 6, 20, c.uiColor); yy += 34;
    yy = wrapText(g, c.combos, x + 36, yy, 530, 24, 17, '#ece6ff');
    // palettes + mastery
    const mlv = Math.floor((Save.data.mastery[c.id] || 0) / MASTERY_STEP);
    plainText(g, `MASTERY ${mlv}`, x + 36, y + 720, 18, '#ffe14a', 'left', 800);
    this.palettesFor(c).forEach((p, i) => {
      const r = { x: x + 220 + i * 70, y: y + 702, w: 54, h: 36 };
      g.save(); g.fillStyle = p.color || '#3ff0ff'; g.globalAlpha = p.ok ? 1 : 0.2; g.shadowColor = p.color || '#3ff0ff'; g.shadowBlur = this.colorFor(c) === p.color ? 18 : 0; g.fillRect(r.x, r.y, r.w, r.h);
      if (this.colorFor(c) === p.color) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6); }
      g.restore();
      if (!p.ok) plainText(g, `M${i * 2}`, r.x + 27, r.y + 18, 14, '#fff', 'center', 800);
      if (p.ok && ok) this.rects.push({ r, action: 'palette', c, p: i });
    });
    if (!ok) { neonPanel(g, x + 290, y + 270, 280, 70, '#ff4f6d', { skew: 12 }); plainText(g, unlockText(c), x + 430, y + 305, 17, '#fff', 'center', 700); }
  }
}
function unlockText(c) {
  const u = c.unlock || {};
  const parts = [];
  if (u.level) parts.push(`Reach level ${u.level}`);
  if (u.gems) parts.push(`${u.gems} gems${Save.data.gems >= u.gems ? ' (Enter to buy)' : ''}`);
  return parts.join('  or  ');
}

// ------------------------------------------------------------ progression
class ProgressionScreen {
  update(inp) { if (inp.back || inp.confirm || mouse.clicked) { Sound.back(); App.go(new MainMenu()); } }
  draw(g) {
    const d = Save.data;
    App.bg(g); App.header(g, 'PROGRESSION', 'Levels, unlocks, mastery and records');
    neonPanel(g, 70, 190, 660, 330, '#b06cff', { skew: 20 });
    neonText(g, `LEVEL ${d.level}`, 120, 250, 60, '#ffffff', 'left', { glowColor: '#c86bff' });
    const need = xpForLevel(d.level);
    g.fillStyle = 'rgba(10,2,30,0.9)'; g.fillRect(120, 300, 560, 22);
    g.save(); g.fillStyle = '#c86bff'; g.shadowColor = '#c86bff'; g.shadowBlur = 12; g.fillRect(120, 300, 560 * d.xp / need, 22); g.restore();
    plainText(g, `${d.xp} / ${need} XP`, 120, 345, 20, '#d9d0ff');
    plainText(g, `${d.gems.toLocaleString()} gems`, 680, 345, 22, '#4fb8ff', 'right', 800);
    const t = tierFor(d.rank.rp);
    neonText(g, `RANKED: ${t.name}`, 120, 410, 34, t.color);
    plainText(g, `${d.rank.rp} RP   ·   ${d.rank.wins}W ${d.rank.losses}L   ·   best ${d.rank.best} RP`, 120, 455, 20, '#d9d0ff');
    // records
    neonPanel(g, 70, 545, 660, 420, '#3ff0ff', { skew: 20 });
    neonText(g, 'RECORDS', 120, 590, 30, '#3ff0ff');
    const st = d.stats;
    const rows = [['Matches played', st.matches], ['Wins', st.wins], ['Longest combo', st.bestHits + ' hits'], ['Biggest combo', st.bestDmg + ' dmg'],
      ['Best style', STYLE_RANKS[st.bestStyle].r], ['Combo links found', Object.keys(d.links).length], ['Parries', st.parries], ['Perfect dodges', st.perfects], ['Air resets', st.resets], ['Brawl best', st.brawlBest + ' waves'],
      ['Challenges', `${Object.keys(d.challenges).length} / ${CHALLENGES.length}`]];
    rows.forEach(([k, v], i) => { const cx = 120 + (i % 2) * 310, cy = 640 + Math.floor(i / 2) * 50; plainText(g, k, cx, cy, 18, '#cfc3ff'); plainText(g, String(v), cx + 270, cy, 20, '#fff', 'right', 800); });
    // unlock track
    neonPanel(g, 780, 190, 690, 340, '#ff4fd8', { skew: 20 });
    neonText(g, 'UNLOCK TRACK', 830, 235, 30, '#ff4fd8');
    Object.entries(LEVEL_REWARDS).forEach(([lv, r], i) => {
      const got = d.level >= +lv, cy = 285 + i * 34;
      plainText(g, `${got ? '✔' : '○'}  Level ${lv}`, 830, cy, 19, got ? '#5dffa0' : '#cfc3ff', 'left', 700);
      plainText(g, r.char ? `Unlock ${ROSTER_BY_ID[r.char].name}` : `+${r.gems} gems`, 1010, cy, 19, '#fff');
    });
    plainText(g, 'Every level: +100 gems   ·   Glitch, Echo and Ronin can also be bought with gems', 830, 510, 15, '#a99ddb');
    // mastery
    neonPanel(g, 780, 555, 690, 410, '#3ff0ff', { skew: 20 });
    neonText(g, 'CHARACTER MASTERY', 830, 598, 30, '#3ff0ff');
    ROSTER.forEach((c, i) => {
      const mx = d.mastery[c.id] || 0, lv = Math.floor(mx / MASTERY_STEP), fr = (mx % MASTERY_STEP) / MASTERY_STEP;
      const cx = 830 + (i % 2) * 320, cy = 645 + Math.floor(i / 2) * 60;
      plainText(g, c.name, cx, cy, 18, d.unlocked[c.id] ? c.uiColor : '#6d6496', 'left', 800);
      plainText(g, `M${lv}`, cx + 260, cy, 18, '#fff', 'right', 800);
      g.fillStyle = 'rgba(10,2,30,0.9)'; g.fillRect(cx, cy + 14, 260, 6); g.fillStyle = c.uiColor; g.fillRect(cx, cy + 14, 260 * fr, 6);
    });
    App.footer(g, 'Esc / click: back');
  }
}

// ------------------------------------------------------------ challenges
class ChallengesScreen extends ListScreen {
  constructor() { super(); this.scroll = 0; }
  items() {
    return CHALLENGES.map(c => ({ c, go: () => this.start(c) })).concat([{ c: null, go: () => this.back() }]);
  }
  start(c) {
    if (c.setup === 'lab' || c.setup === 'spar') App.go(new CharSelect({ purpose: 'challenge', challenge: c }));
    else if (c.setup === 'ranked') App.go(new CharSelect({ purpose: 'ranked' }));
    else if (c.setup === 'brawl') App.go(new CharSelect({ purpose: 'brawl' }));
    else App.go(new PlayMenu());
  }
  update(inp) { this.updateList(inp); }
  draw(g) {
    const done = Object.keys(Save.data.challenges).length;
    App.bg(g); App.header(g, 'CHALLENGES', `${done} / ${CHALLENGES.length} complete — each one pays out gems`);
    const items = this.items(); this.rects = [];
    const rowH = 41;
    items.forEach((it, i) => {
      const y = 170 + i * rowH, sel = i === this.sel;
      const r = { x: 70, y, w: 1390, h: rowH - 5 }; this.rects.push(r);
      if (sel) neonPanel(g, r.x, r.y, r.w, r.h, '#3ff0ff', { selected: true, skew: 8 });
      if (!it.c) { neonText(g, 'BACK', 100, y + 18, 22, '#fff'); return; }
      const c = it.c, ok = !!Save.data.challenges[c.id];
      plainText(g, ok ? '✔' : '○', 92, y + 18, 20, ok ? '#5dffa0' : '#8d84b8', 'left', 800);
      plainText(g, c.name, 124, y + 18, 20, ok ? '#5dffa0' : '#ffffff', 'left', 800);
      plainText(g, c.desc, 420, y + 18, 17, '#d9d0ff', 'left', 500);
      plainText(g, `${c.reward} gems`, 1430, y + 18, 18, '#4fb8ff', 'right', 800);
    });
    App.footer(g, 'Enter: play this challenge (staged in the Combo Lab where possible)     Esc: back');
  }
}

// --------------------------------------------------------------- options
class OptionsScreen extends ListScreen {
  constructor() { super(); this.resetArm = false; this.showControls = false; }
  items() {
    const o = Save.data.options;
    const vol = k => ({ label: k[0], value: Math.round(o[k[1]] * 100) + '%', adj: d => { o[k[1]] = clamp(Math.round((o[k[1]] + d * 0.1) * 10) / 10, 0, 1); Sound.applyVolumes(); }, go: () => {} });
    const tog = (label, key) => ({ label, value: o[key] ? 'ON' : 'OFF', adj: () => { o[key] = !o[key]; }, go: () => { o[key] = !o[key]; } });
    return [
      vol(['MASTER VOLUME', 'master']), vol(['SFX VOLUME', 'sfx']), vol(['MUSIC VOLUME', 'music']),
      tog('SCREEN SHAKE', 'shake'), tog('SLOW-MO & NEON TIME', 'slowmo'),
      { label: 'CASUAL CPU LEVEL', value: String(o.cpuLevel), adj: d => { o.cpuLevel = clamp(o.cpuLevel + d, 1, 5); }, go: () => { o.cpuLevel = o.cpuLevel % 5 + 1; } },
      tog('SHOW HITBOXES (TRAINING)', 'hitboxes'), tog('FRAME DATA (TRAINING)', 'frameData'),
      { label: 'PLAYER NAME', value: Save.data.name, go: () => renamePlayer() },
      { label: 'CONTROLS', value: '', go: () => { this.showControls = true; } },
      { label: 'RESET PROGRESS', value: this.resetArm ? 'PRESS AGAIN TO CONFIRM' : '', go: () => { if (this.resetArm) { Save.reset(); App.toast('PROGRESS RESET', '#ff4f6d'); this.resetArm = false; } else this.resetArm = true; } },
      { label: 'BACK', value: '', go: () => this.back() },
    ];
  }
  back() { Save.save(); super.back(); }
  update(inp) {
    if (this.showControls) { if (inp.back || inp.confirm || mouse.clicked) { this.showControls = false; Sound.back(); } return; }
    const it = this.items()[this.sel];
    if ((inp.left || inp.right) && it.adj) { it.adj(inp.left ? -1 : 1); Sound.blip(); Save.save(); }
    if (this.sel !== 10) this.resetArm = false;
    this.updateList(inp);
  }
  draw(g) {
    App.bg(g); App.header(g, 'OPTIONS', 'Game, controls and settings');
    if (this.showControls) { drawControls(g); return; }
    const items = this.items(); this.rects = [];
    items.forEach((it, i) => {
      const y = 180 + i * 66, sel = i === this.sel, r = { x: 70, y, w: 1000, h: 56 }; this.rects.push(r);
      neonPanel(g, r.x, r.y, r.w, r.h, sel ? '#3ff0ff' : '#6b3fbf', { selected: sel, skew: 14 });
      neonText(g, it.label, 110, y + 28, 24, '#ffffff', 'left', { blur: sel ? 12 : 4 });
      if (it.value) plainText(g, (it.adj ? '‹  ' : '') + it.value + (it.adj ? '  ›' : ''), 1030, y + 28, 22, it.label === 'RESET PROGRESS' ? '#ff4f6d' : '#ffe14a', 'right', 800);
    });
    App.footer(g, 'Up/Down: choose     Left/Right: adjust     Enter: toggle     Esc: back');
  }
}
function drawControls(g) {
  neonPanel(g, 70, 180, 1390, 770, '#3ff0ff', { skew: 20 });
  neonText(g, 'KEYBOARD', 120, 225, 30, '#3ff0ff');
  CONTROLS_HELP.forEach(([k, v], i) => { plainText(g, k, 120, 275 + i * 40, 20, '#ece6ff', 'left', 600); plainText(g, v, 700, 275 + i * 40, 20, '#ffe14a', 'right', 800); });
  neonText(g, 'GAMEPAD', 790, 225, 30, '#ff4fd8');
  const pad = [['Jump', 'A'], ['Light / Heavy / Special', 'X / Y / B'], ['Grab', 'RB'], ['Guard · Parry · Dodge', 'LB'], ['Dash', 'RT'], ['Counter', 'LT'], ['Super', 'Y + B'], ['Lock-on switch', 'R3 / Select'], ['Pause', 'Start']];
  pad.forEach(([k, v], i) => { plainText(g, k, 790, 275 + i * 40, 20, '#ece6ff', 'left', 600); plainText(g, v, 1400, 275 + i * 40, 20, '#ffe14a', 'right', 800); });
  neonText(g, 'TECH', 790, 660, 26, '#ffe14a');
  const tech = ['Cancel any move that connects into any other move, a jump or a dash.', 'Hold Heavy through startup to charge a Smash.', 'Air dash into the floor to wavedash. Down in the air = fast fall.',
    'Down+Light in the air = Reset Kick: rehit before they tech for a fresh, unscaled combo.', 'Tap Guard just before a hit to parry. Dodge through an attack to trigger Neon Time.'];
  tech.forEach((t, i) => plainText(g, '• ' + t, 790, 700 + i * 34, 16, '#d9d0ff'));
}

// ---------------------------------------------------------------- match
class MatchScreen {
  constructor(cfg) { this.cfg = cfg; this.match = new Match(cfg); this.paused = false; this.psel = 0; this.view = null; this.rects = []; }
  enter() { Sound.startMusic(); }
  pauseItems() {
    const m = this.match, lab = ['training', 'lab', 'challenge'].includes(m.mode), o = Save.data.options;
    const items = [{ label: 'RESUME', go: () => { this.paused = false; } }];
    if (lab) {
      const dummies = ['stand', 'guard', 'jump', 'parry', 'cpu'];
      items.push({ label: 'DUMMY', value: m.training.dummy.toUpperCase(), go: () => { m.training.dummy = dummies[(dummies.indexOf(m.training.dummy) + 1) % dummies.length]; } });
      const techs = ['never', 'random', 'always'];
      items.push({ label: 'DUMMY TECH', value: m.training.tech.toUpperCase(), go: () => { m.training.tech = techs[(techs.indexOf(m.training.tech) + 1) % techs.length]; } });
      items.push({ label: 'HITBOXES', value: o.hitboxes ? 'ON' : 'OFF', go: () => { o.hitboxes = !o.hitboxes; Save.save(); } });
      items.push({ label: 'FRAME DATA', value: o.frameData ? 'ON' : 'OFF', go: () => { o.frameData = !o.frameData; Save.save(); } });
      items.push({ label: 'INFINITE METER', value: m.training.infiniteMeter ? 'ON' : 'OFF', go: () => { m.training.infiniteMeter = !m.training.infiniteMeter; } });
      items.push({ label: 'RESET POSITIONS', go: () => { m.resetPositions(); this.paused = false; } });
    }
    items.push({ label: 'MOVE LIST', go: () => { this.view = 'moves'; } });
    items.push({ label: 'CONTROLS', go: () => { this.view = 'controls'; } });
    items.push({ label: m.mode === 'ranked' ? 'FORFEIT (COUNTS AS LOSS)' : 'QUIT TO MENU', go: () => this.quit() });
    return items;
  }
  quit() {
    const m = this.match;
    if (m.mode === 'ranked') { m.wins = [0, m.roundsToWin]; m.finish(); return; }
    if (m.mode === 'brawl' && m.wave > 1) { m.finish(); return; }
    Save.save(); Sound.back(); App.go(new MainMenu());
  }
  update(inp) {
    const m = this.match;
    const padStart = (() => { const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.buttons[9] && p.buttons[9].pressed) return true; return false; })();
    if (padStart && !this.padStartHeld) inp.pause = true;
    this.padStartHeld = padStart;
    if (this.paused) {
      if (this.view) { if (inp.back || inp.confirm || inp.pause || mouse.clicked) { this.view = null; Sound.back(); } return; }
      const items = this.pauseItems();
      if (inp.up) { this.psel = (this.psel + items.length - 1) % items.length; Sound.blip(); }
      if (inp.down) { this.psel = (this.psel + 1) % items.length; Sound.blip(); }
      if (mouse.moved) this.rects.forEach((r, i) => { if (inRect(mouse.x, mouse.y, r)) this.psel = i; });
      let act = inp.confirm;
      if (mouse.clicked && this.rects.some(r => inRect(mouse.x, mouse.y, r))) act = true;
      if (act) { Sound.confirm(); items[this.psel].go(); }
      if (inp.pause) { this.paused = false; Sound.back(); }
      return;
    }
    if (inp.pause && m.mode !== 'demo') { this.paused = true; this.psel = 0; Sound.blip(); return; }
    if (this.cfg.freezeAt && m.frame >= this.cfg.freezeAt) return;   // test hook: hold a frame for screenshots
    m.update();
  }
  draw(g) {
    this.match.draw(g);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const m = this.match;
    if (!this.paused && m.frame < 600 && m.mode !== 'demo' && Save.data.stats.matches < 5) {
      g.globalAlpha = Math.min(1, (600 - m.frame) / 60);
      plainText(g, 'J light · K heavy · L special · I grab · Space jump · Shift dash · O guard/parry · P counter · Tab lock · Esc pause', W / 2, H - 120, 18, '#ece6ff', 'center', 600);
      g.globalAlpha = 1;
    }
    if (!this.paused) return;
    g.fillStyle = 'rgba(6,2,20,0.72)'; g.fillRect(0, 0, W, H);
    if (this.view === 'controls') { drawControls(g); return; }
    if (this.view === 'moves') { drawMoveList(g, m.p1.def); return; }
    neonText(g, 'PAUSED', W / 2, 150, 70, '#ffffff', 'center', { glowColor: '#b06cff', stroke: 3 });
    const items = this.pauseItems(); this.rects = [];
    items.forEach((it, i) => {
      const y = 230 + i * 70, r = { x: W / 2 - 330, y, w: 660, h: 58 }; this.rects.push(r);
      const sel = i === this.psel;
      neonPanel(g, r.x, r.y, r.w, r.h, sel ? '#3ff0ff' : '#6b3fbf', { selected: sel, skew: 14 });
      neonText(g, it.label, r.x + 40, y + 29, 24, '#fff', 'left', { blur: sel ? 12 : 4 });
      if (it.value) plainText(g, it.value, r.x + r.w - 40, y + 29, 22, '#ffe14a', 'right', 800);
    });
  }
}
function drawMoveList(g, def) {
  neonPanel(g, 70, 120, 1390, 840, def.uiColor, { skew: 20 });
  neonText(g, `${def.name} — MOVE LIST`, 120, 170, 40, def.uiColor);
  const sp = SPECIALS[def.id];
  const cols = [
    ['GROUND', [['J ×3', 'Jab › Cross › Spin Kick'], ['↑J', 'Rising Jab (anti-air pop)'], ['↓J', 'Sweep (hits downed foes)'], ['K', 'Breaker (wall bounce)'], ['↑K', 'Launcher'], ['↓K', 'Crash Kick (ground bounce)'], ['Hold K', 'Side / Up / Down Smash'], ['Dash + J / K', 'Rush Strike / Rising Knee'], ['I', 'Grab → ←/→/↑/↓ throws']]],
    ['AIR', [['J ×2', 'Air Jab › Air Combo (carries foe)'], ['K', 'Meteor Arc (wall bounce)'], ['↑K', 'Sky Launcher'], ['↓K', 'Spike (ground bounce)'], ['↓J', 'Reset Kick (air reset)'], ['I', 'Air Grab'], ['Shift', 'Air dash (8-way, homes on lock)'], ['↓', 'Fast fall · drop through platforms']]],
    ['SPECIAL & DEFENSE', [['L', sp.SP_N.name], ['↑L', sp.SP_U.name], ['↓L', sp.SP_D.name], ['C / K+L', 'Neon Overdrive (100 meter)'], ['O hold', 'Guard'], ['O tap', 'Parry (8 frames)'], ['O + dir', 'Roll / spot / air dodge (perfect = Neon Time)'], ['P', 'Counter stance'], ['O + L in hitstun', 'Combo Breaker (50 meter)']]],
  ];
  cols.forEach(([title, rows], ci) => {
    const x = 120 + ci * 460;
    neonText(g, title, x, 240, 26, '#ffe14a');
    rows.forEach(([k, v], i) => { plainText(g, k, x, 290 + i * 62, 20, '#ffffff', 'left', 800); plainText(g, v, x, 316 + i * 62, 16, '#d9d0ff', 'left', 500); });
  });
  plainText(g, `Passive — ${def.passive.name}: ${def.passive.desc}`, 120, 900, 18, '#ffe14a', 'left', 600);
}

// --------------------------------------------------------------- results
class ResultsScreen extends ListScreen {
  constructor(result, rw) { super(); this.r = result; this.rw = rw; this.t = 0; if (result.won) Sound.rankUp(); }
  items() {
    const r = this.r, cfg = r.match.cfg;
    const again = r.mode === 'ranked' ? 'NEXT MATCH' : 'REMATCH';
    return [
      { title: again, go: () => { if (r.mode === 'ranked') { const opp = pick(ROSTER.filter(x => x.id !== cfg.p1)); App.startMatch(Object.assign({}, cfg, { p2: opp.id, p2Color: opp.color, cpuLevel: tierFor(Save.data.rank.rp).cpu })); } else App.startMatch(cfg); } },
      { title: 'CHARACTER SELECT', go: () => App.go(new CharSelect({ purpose: r.mode === 'versus' ? 'casual' : r.mode })) },
      { title: 'MAIN MENU', go: () => App.go(new MainMenu()) },
    ];
  }
  back() { Sound.back(); App.go(new MainMenu()); }
  update(inp) { this.t++; this.updateList(inp); }
  draw(g) {
    const r = this.r, rw = this.rw, m = r.match, s = m.session;
    App.bg(g);
    const title = r.mode === 'brawl' ? 'BRAWL OVER' : r.mode === 'local' ? (r.won ? 'PLAYER 1 WINS' : 'PLAYER 2 WINS') : r.won ? 'VICTORY' : 'DEFEAT';
    neonText(g, title, W / 2, 120, 96, r.won ? '#3ff0ff' : '#ff4f6d', 'center', { stroke: 4 });
    Sprites.draw(g, r.won ? 'launcher' : 'getup', r.won ? Math.min(6, this.t / 6) : 1, 250, 700, 1, m.p1.color, { scale: 2.2 });
    neonPanel(g, 470, 200, 480, 520, '#3ff0ff', { skew: 18 });
    neonText(g, 'MATCH STATS', 510, 245, 30, '#3ff0ff');
    const rows = [['Longest combo', `${s.maxHits} hits`], ['Biggest combo', `${s.maxDmg} dmg`], ['Total damage', s.dmgDealt], ['Best style', STYLE_RANKS[styleRankIndex(r.styleBest)].r],
      ['Parries', s.parries], ['Perfect dodges', s.perfects], ['Air resets', s.resets], ['New combo links', s.newLinks.length]];
    if (r.mode === 'brawl') rows.unshift(['Waves cleared', r.waves]);
    rows.forEach(([k, v], i) => { plainText(g, k, 510, 300 + i * 44, 20, '#d9d0ff'); plainText(g, String(v), 910, 300 + i * 44, 22, '#fff', 'right', 800); });
    neonPanel(g, 990, 200, 480, 520, '#ff4fd8', { skew: 18 });
    neonText(g, 'REWARDS', 1030, 245, 30, '#ff4fd8');
    let y = 300;
    if (r.mode !== 'demo') {
      plainText(g, `+${rw.xp} XP`, 1030, y, 26, '#c86bff', 'left', 800); y += 44;
      plainText(g, `+${rw.gems} gems`, 1030, y, 26, '#4fb8ff', 'left', 800); y += 44;
      if (r.mode === 'ranked') {
        plainText(g, `${rw.rpDelta >= 0 ? '+' : ''}${rw.rpDelta} RP  →  ${Save.data.rank.rp} RP`, 1030, y, 24, rw.rpDelta >= 0 ? '#5dffa0' : '#ff4f6d', 'left', 800); y += 40;
        neonText(g, rw.tierAfter.name, 1030, y + 6, 34, rw.tierAfter.color); y += 50;
        if (rw.tierBefore.name !== rw.tierAfter.name) { neonText(g, rw.tierAfter.rp > rw.tierBefore.rp ? 'PROMOTED!' : 'DEMOTED', 1030, y, 28, '#ffe14a'); y += 44; }
      }
      for (const lv of rw.levelUps) { neonText(g, `LEVEL UP → ${lv}`, 1030, y, 26, '#ffe14a'); y += 40; }
      for (const u of rw.unlocks) { neonText(g, `UNLOCKED: ${u}`, 1030, y, 26, '#5dffa0'); y += 40; }
      if (rw.masteryUp) { neonText(g, 'MASTERY UP — new palette?', 1030, y, 22, '#3ff0ff'); y += 36; }
    }
    const items = this.items(); this.rects = [];
    items.forEach((it, i) => { const rr = { x: 470 + i * 340, y: 790, w: 320, h: 80 }; this.rects.push(rr); drawMenuButton(g, rr.x, rr.y, rr.w, rr.h, it.title, '', i === this.sel); });
    App.footer(g, 'Left/Right or Up/Down: choose     Enter: confirm');
  }
  updateList(inp) {
    if (inp.left) inp.up = true;
    if (inp.right) inp.down = true;
    super.updateList(inp);
  }
}

// ------------------------------------------------- automated stress test
// narabs.html?fuzz=1 — random inputs vs a level-5 CPU, cycling every
// character and mode. Used to shake out runtime errors; not a game mode.
class FuzzScreen {
  constructor() { this.i = 0; this.frames = 0; this.next(); }
  next() {
    const modes = ['versus', 'brawl', 'lab', 'versus', 'challenge'];
    const a = ROSTER[this.i % ROSTER.length], b = ROSTER[(this.i * 3 + 1) % ROSTER.length];
    const mode = modes[this.i % modes.length];
    this.m = new Match({ mode, p1: a.id, p2: b.id, p2Color: '#ff4d6d', cpuLevel: 5, dummy: 'cpu', challenge: mode === 'challenge' ? CHALLENGES[this.i % CHALLENGES.length] : null });
    this.m.finish = () => { this.m.result = {}; };
    this.ctrl = new VirtualController(); this.m.p1.ctrl = this.ctrl;
    this.i++; this.t = 0;
    document.body.dataset.fuzz = this.i + ':' + mode + ':' + a.id + 'v' + b.id;
  }
  update() {
    this.t++; this.frames++;
    this.ctrl.clear();
    for (const b of BUTTONS) if (Math.random() < (b === 'left' || b === 'right' ? 0.35 : 0.09)) this.ctrl.set(b, true);
    if (this.t % 240 === 0) for (const f of this.m.fighters) f.meter = 200;
    for (let k = 0; k < 3; k++) this.m.update();
    document.body.dataset.frames = this.frames;
    if (this.t > 700 || this.m.result) this.next();
  }
  draw(g) { this.m.draw(g); }
}
