'use strict';
// =====================================================================
//  NEON CLASH — match: combat resolution, freestyle combo engine,
//  modes, stage rendering, HUD
// =====================================================================

let MATCH = null;
const DMG_SCALE = 0.7;      // global damage tuning

function makeStage() {
  return {
    left: -1150, right: 1150,
    platforms: [{ x: -620, y: -250, w: 330 }, { x: 290, y: -250, w: 330 }, { x: -190, y: -470, w: 380 }],
  };
}

// --------------------------------------------------------- backdrop (2.5D)
const Backdrop = {
  layers: null,
  build() {
    const mk = (w, h) => Sprites.newCanvas(w, h);
    // sky + sun
    const sky = mk(W * 1.4, H), g = sky.getContext('2d');
    let gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#0b0322'); gr.addColorStop(0.45, '#2a0b4f'); gr.addColorStop(0.62, '#5a1667'); gr.addColorStop(1, '#14052c');
    g.fillStyle = gr; g.fillRect(0, 0, sky.width, H);
    for (let i = 0; i < 220; i++) { g.globalAlpha = rand(0.2, 0.9); g.fillStyle = '#fff'; g.fillRect(rand(0, sky.width), rand(0, H * 0.55), rand(1, 2.4), rand(1, 2.4)); }
    g.globalAlpha = 1;
    const sx = sky.width / 2, sy = H * 0.5, sr = 260;
    const glow = g.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 2.2);
    glow.addColorStop(0, 'rgba(255,60,200,0.45)'); glow.addColorStop(1, 'rgba(255,60,200,0)');
    g.fillStyle = glow; g.fillRect(0, 0, sky.width, H);
    const sun = g.createLinearGradient(0, sy - sr, 0, sy + sr);
    sun.addColorStop(0, '#ffd25a'); sun.addColorStop(0.45, '#ff5fa2'); sun.addColorStop(1, '#c41aff');
    g.save(); g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.clip();
    g.fillStyle = sun; g.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) { const yy = sy + 20 + i * 26; g.fillRect(sx - sr, yy, sr * 2, 3 + i * 1.6); }
    g.restore();
    // clouds
    g.fillStyle = 'rgba(40,10,70,0.75)';
    for (let i = 0; i < 9; i++) { const cx = rand(0, sky.width), cy = rand(H * 0.2, H * 0.48); g.beginPath(); g.ellipse(cx, cy, rand(80, 200), rand(8, 16), 0, 0, Math.PI * 2); g.fill(); }
    // mountains
    const mtn = mk(W * 1.6, H), m = mtn.getContext('2d');
    for (const [col, base, amp] of [['#2b0d55', H * 0.62, 150], ['#1d0840', H * 0.66, 110]]) {
      m.fillStyle = col; m.beginPath(); m.moveTo(0, H);
      for (let x = 0; x <= mtn.width; x += 40) m.lineTo(x, base - Math.abs(Math.sin(x * 0.004 + amp) * amp) - Math.sin(x * 0.013) * 25);
      m.lineTo(mtn.width, H); m.closePath(); m.fill();
    }
    // city skyline (echoes the menu art: tall spires, halo ring, lit windows)
    const city = mk(W * 1.8, H), c = city.getContext('2d');
    const baseY = H * 0.7;
    const building = (x, w, h, col) => {
      c.fillStyle = col; c.fillRect(x, baseY - h, w, h);
      for (let yy = baseY - h + 10; yy < baseY - 8; yy += 14) for (let xx = x + 6; xx < x + w - 6; xx += 12) {
        if (Math.random() < 0.35) { c.fillStyle = pick(['#3ff0ff', '#ff4fd8', '#7f8cff', '#ffe14a']); c.globalAlpha = rand(0.4, 0.9); c.fillRect(xx, yy, 5, 6); c.globalAlpha = 1; }
      }
      c.fillStyle = 'rgba(63,240,255,0.5)'; c.fillRect(x, baseY - h, w, 2);
    };
    for (let i = 0; i < 70; i++) { const w = rand(40, 110); building(rand(0, city.width), w, rand(60, 240), '#120634'); }
    for (let k = 0; k < 3; k++) {
      const tx = city.width * (0.2 + k * 0.3);
      building(tx, 90, 420, '#160840'); building(tx + 25, 40, 520, '#1b0a4c');
      c.fillStyle = '#1b0a4c'; c.fillRect(tx + 42, baseY - 640, 6, 130);
      c.strokeStyle = 'rgba(255,220,255,0.85)'; c.lineWidth = 3; c.shadowColor = '#ff7bf0'; c.shadowBlur = 12;
      c.beginPath(); c.ellipse(tx + 45, baseY - 420, 120, 18, 0, 0, Math.PI * 2); c.stroke(); c.shadowBlur = 0;
    }
    for (let i = 0; i < 50; i++) { const w = rand(30, 80); building(rand(0, city.width), w, rand(30, 120), '#0d0428'); }
    this.layers = { sky, mtn, city };
  },
  draw(g, cam) {
    if (!this.layers) this.build();
    const { sky, mtn, city } = this.layers;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const vy = clamp(-cam.y - 300, -400, 400);
    g.drawImage(sky, -(sky.width - W) / 2 - cam.x * 0.02, vy * 0.05);
    g.drawImage(mtn, -(mtn.width - W) / 2 - cam.x * 0.06, vy * 0.12 + 40);
    // horizon & floor in screen space
    const gy = cam.toScreen(0, 0).y;
    const horizon = gy - 230 * cam.zoom;
    g.drawImage(city, -(city.width - W) / 2 - cam.x * 0.14 * cam.zoom, horizon - H * 0.7 + 8);
    const fl = g.createLinearGradient(0, horizon, 0, H);
    fl.addColorStop(0, '#2a0a4a'); fl.addColorStop(0.25, '#1a0636'); fl.addColorStop(1, '#0a0218');
    g.fillStyle = fl; g.fillRect(0, horizon, W, H - horizon);
    // horizon glow
    const hg = g.createLinearGradient(0, horizon - 30, 0, horizon + 30);
    hg.addColorStop(0, 'rgba(255,80,220,0)'); hg.addColorStop(0.5, 'rgba(255,80,220,0.7)'); hg.addColorStop(1, 'rgba(255,80,220,0)');
    g.fillStyle = hg; g.fillRect(0, horizon - 30, W, 60);
    // perspective grid
    g.save(); g.globalCompositeOperation = 'lighter';
    const vpX = W / 2;
    g.strokeStyle = 'rgba(255,60,220,0.35)'; g.lineWidth = 1.5;
    const depth = gy - horizon;
    for (let k = -40; k <= 40; k++) {
      const wx = k * 150;
      const sxg = cam.toScreen(wx, 0).x;
      const top = vpX + (sxg - vpX) * 0.25;
      const bot = sxg + (sxg - top) * ((H - gy) / Math.max(1, depth));
      if (Math.max(top, bot, sxg) < -200 || Math.min(top, bot, sxg) > W + 200) continue;
      g.beginPath(); g.moveTo(top, horizon); g.lineTo(bot, H); g.stroke();
    }
    for (let i = 1; i < 16; i++) {
      const t = i / 16, y = horizon + (H - horizon) * t * t;
      g.globalAlpha = 0.25 + t * 0.6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
    }
    g.globalAlpha = 1;
    g.restore();
  },
};

// ======================================================================= Match
class Match {
  constructor(cfg) {
    MATCH = this;
    this.cfg = cfg; this.mode = cfg.mode;
    this.stage = makeStage();
    this.fighters = []; this.projectiles = []; this.hazards = [];
    this.frame = 0; this.cam = new Camera();
    this.state = 'intro'; this.stateT = 0;
    this.round = 1; this.wins = [0, 0]; this.roundsToWin = cfg.roundsToWin || 2;
    this.timerOn = ['versus', 'ranked', 'local'].includes(this.mode);
    this.timer = 99 * 60;
    this.neonTime = 0; this.neonOwner = null; this.slowmo = 0; this.cinematic = null;
    this.flashA = 0; this.flashColor = '#fff'; this.impact = 0;
    this.comboDisp = new Map(); this.toasts = [];
    this.log = []; this.lastCombo = null; this.frameInfo = null;
    this.session = { maxHits: 0, maxDmg: 0, bestStyle: 0, parries: 0, perfects: 0, newLinks: [], dmgDealt: 0, kos: 0, resets: 0, challengeCounts: {} };
    this.wave = 0; this.waveT = 0;
    this.training = { dummy: cfg.dummy || 'stand', tech: 'random', infiniteMeter: false, hp: true };
    this.challenge = cfg.challenge || null; this.challengeDone = false;
    this.result = null;
    FX.clear();
    this.setup();
    this.cam.update(true);
  }

  // ------------------------------------------------------------- setup
  setup() {
    const c = this.cfg;
    const p1ctrl = new KeyboardPadController(this.mode === 'local' && padCount() >= 2 ? 0 : (this.mode === 'local' ? -1 : 0), true);
    const p1 = new Fighter(ROSTER_BY_ID[c.p1], { team: 0, ctrl: c.demo ? new VirtualController() : p1ctrl, x: -300, facing: 1, color: c.p1Color, isPlayer: !c.demo, label: c.demo ? 'CPU' : Save.data.name });
    p1.dedicated = !c.demo && !!Save.data.dedicated;
    if (c.demo) p1.ai = new AI(p1, 4);
    this.fighters.push(p1);
    this.p1 = p1;
    if (['versus', 'ranked', 'local', 'demo'].includes(this.mode)) {
      const def = ROSTER_BY_ID[c.p2];
      let ctrl, ai = null;
      if (this.mode === 'local') ctrl = new KeyboardPadController(padCount() >= 2 ? 1 : 0, false);
      else { ctrl = new VirtualController(); }
      const p2 = new Fighter(def, { team: 1, ctrl, x: 300, facing: -1, color: c.p2Color, label: this.mode === 'local' ? 'PLAYER 2' : 'CPU' });
      if (this.mode !== 'local') { ai = new AI(p2, c.cpuLevel || 3); p2.ai = ai; }
      this.fighters.push(p2);
    } else if (this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge') {
      const def = ROSTER_BY_ID[c.p2 || 'volt'];
      const dummy = new Fighter(def, { team: 1, ctrl: new VirtualController(), x: 250, facing: -1, color: '#ff4d6d', label: 'DUMMY' });
      dummy.ai = new AI(dummy, 2); dummy.ai.dummy = this.training.dummy;
      if (this.challenge && this.challenge.setup === 'spar') { dummy.ai.dummy = 'cpu'; dummy.ai.level = 2; }
      if (this.mode === 'training') { dummy.maxHp = DUMMY_HITS; dummy.hp = DUMMY_HITS; dummy.isBigDummy = true; }
      this.fighters.push(dummy);
    } else if (this.mode === 'brawl') {
      this.state = 'fight'; this.waveT = 60;
    }
  }

  enemiesOf(f) { return this.fighters.filter(e => e.team !== f.team && !e.dead); }
  alivePlayers() { return this.fighters.filter(f => f.team === 0 && !f.dead); }
  addProjectile(p) { this.projectiles.push(p); }
  addHazard(h) { this.hazards.push(h); }
  flash(color, a) { this.flashColor = color; this.flashA = Math.max(this.flashA, a); }
  toast(text, color = '#fff', sub = '') { this.toasts.push({ text, sub, color, t: 150 }); if (this.toasts.length > 4) this.toasts.shift(); }
  event(e) {
    e.match = this;
    App.onEvent(e, this);
  }

  // ----------------------------------------------------------- update
  update() {
    this.frame++; this.stateT++;
    if (this.flashA > 0) this.flashA -= 0.03;
    if (this.impact > 0) this.impact--;
    for (const t of this.toasts) t.t--;
    this.toasts = this.toasts.filter(t => t.t > 0);
    for (const [k, v] of this.comboDisp) { v.t--; if (v.t <= 0) this.comboDisp.delete(k); }

    // AI thinks, controllers sample
    for (const f of this.fighters) { if (f.ai) f.ai.think(this); f.ctrl.update(); }

    if (this.state === 'intro') { this.updateIntro(); this.updateCamera(); FX.update(); return; }
    if (this.state === 'roundEnd' || this.state === 'matchEnd') this.updateRoundEnd();

    // KO slow motion: run the simulation every other frame
    if (this.slowmo > 0) { this.slowmo--; if (this.slowmo % 2 === 1 && Save.data.options.slowmo) { this.updateCamera(); FX.update(); return; } }

    if (this.cinematic) {
      this.cinematic.update();
      FX.update(); this.updateCamera(); return;
    }
    if (this.neonTime > 0) { this.neonTime--; if (this.neonTime === 0) this.neonOwner = null; }

    for (const f of this.fighters) {
      if (this.neonTime > 0 && this.neonOwner && f.team !== this.neonOwner.team) {
        f.timeAcc += 0.33; if (f.timeAcc < 1) continue; f.timeAcc -= 1;
      }
      if (this.state === 'intro') continue;
      f.update();
      if (f.resetT > 0 && f.state === 'air' && (f.ctrl.pressed.guard || (f.ai && f.ai.wantsResetTech()))) {
        f.resetT = 0; f.invuln = 12; FX.text(f.x, f.y - 170, 'AIR TECH', '#9fdcff', 24, 30); FX.ring(f.x, f.y - 70, '#9fdcff', 10, 80, 14, 4);
      }
    }
    for (const p of this.projectiles) { if (this.neonTime > 0 && this.neonOwner && p.team !== this.neonOwner.team && this.frame % 3) continue; p.update(); }
    for (const h of this.hazards) h.update();

    this.resolveAttacks();
    this.pushApart();

    // combos end when the victim is free
    for (const v of this.fighters) if (v.combo && !v.inCombo() && !v.dead) this.endCombo(v);

    this.projectiles = this.projectiles.filter(p => !p.dead);
    this.hazards = this.hazards.filter(h => !h.dead);
    this.fighters = this.fighters.filter(f => !f.remove);
    this.modeLogic();
    FX.update();
    this.updateCamera();
  }

  updateIntro() {
    const t = this.stateT;
    for (const f of this.fighters) { f.stateT++; }
    if (t === 1) { if (this.mode !== 'training' && this.mode !== 'lab' && this.mode !== 'challenge') Sound.superStart(); }
    const skip = this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge';
    if (t > (skip ? 20 : 110)) { this.state = 'fight'; this.stateT = 0; if (!skip) Sound.counter(); }
  }

  updateRoundEnd() {
    if (this.stateT === 150) {
      if (this.state === 'matchEnd') { this.finish(); return; }
      this.round++; this.resetRound();
    }
  }

  resetRound() {
    const [a, b] = this.fighters;
    a.reset(-300, 1); if (b) b.reset(300, -1);
    this.projectiles = []; this.hazards = []; FX.clear(); this.comboDisp.clear();
    this.timer = 99 * 60; this.state = 'intro'; this.stateT = 0; this.neonTime = 0; this.cinematic = null;
  }

  // --------------------------------------------------------- hit logic
  resolveAttacks() {
    for (const a of this.fighters) {
      if (a.dead) continue;
      const hb = a.hitbox();
      if (!hb) continue;
      const m = a.move;
      for (const v of this.enemiesOf(a)) {
        if (a.hitList.has(v)) continue;
        if (!overlap(hb, v.hurtbox())) continue;
        a.hitList.add(v);
        if (m.grab) { this.tryGrab(a, v, m); if (a.state === 'grabbing') break; continue; }
        this.contact(a, v, m, hb, 'body', null);
        if (a.hitstop > 0 && m.cat === 'super' && this.cinematic) break;
      }
    }
    // projectiles
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const pb = p.box();
      for (const q of this.projectiles) {
        if (q === p || q.dead || q.team === p.team) continue;
        if (overlap(pb, q.box())) { p.dead = q.dead = true; FX.spark((p.x + q.x) / 2, (p.y + q.y) / 2, '#fff', 16, 1.4); Sound.hit(1.5); }
      }
      if (p.dead) continue;
      for (const v of this.fighters) {
        if (v.team === p.team || v.dead || p.hitList.has(v)) continue;
        if (!overlap(pb, v.hurtbox())) continue;
        p.hitList.add(v);
        this.contact(p.owner, v, p.move, pb, 'proj', p);
        if (!p.pierce) { p.dead = true; break; }
      }
    }
    // hazards
    for (const h of this.hazards) {
      for (const { box, move } of h.boxes()) {
        for (const v of this.fighters) {
          if (v.team === h.team || v.dead || h.hitList.has(v)) continue;
          if (!overlap(box, v.hurtbox())) continue;
          h.hitList.add(v);
          this.contact(h.owner, v, move, box, 'hazard', h);
        }
      }
    }
  }

  contact(a, v, m, box, src, obj) {
    const hb = v.hurtbox();
    const at = { x: (Math.max(box.x, hb.x) + Math.min(box.x + box.w, hb.x + hb.w)) / 2, y: (Math.max(box.y, hb.y) + Math.min(box.y + box.h, hb.y + hb.h)) / 2 };
    if (v.state === 'ko') return;
    if (v.invuln > 0 || v.state === 'getup' || v.state === 'burst') {
      if (v.state === 'dodge' && v.perfectWindow > 0 && this.neonTime <= 0) this.perfectDodge(v, a);
      return;
    }
    if (v.state === 'knockdown' && !m.otg) return;
    if (v.countering && src !== 'hazard') { this.triggerCounter(v, a, src, obj); return; }
    if (v.parryT > 0 && !m.unblockable) { this.parry(v, a, src, obj, at); return; }
    const srcX = src === 'body' ? a.x : obj.x;
    if ((v.state === 'guard' || v.state === 'guardstun') && !m.unblockable && sgn(srcX - v.x) === v.facing) { this.block(v, a, m, src, at); return; }
    if (v.armorHits > 0 && v.state !== 'hitstun') {
      v.armorHits--; v.hp -= (v.isBigDummy ? 1 : Math.round(m.dmg * 0.5 * DMG_SCALE)) * (a.isPlayer && CHEATS.power ? 100 : 1); v.flash = 6; v.hitstop = 6; if (src === 'body') a.hitstop = 6;
      FX.spark(at.x, at.y, '#ffb04a', 10, 1.2); FX.text(v.x, v.y - 170, 'ARMOR', '#ffb04a', 24, 30); Sound.block();
      if (v.hp <= 0) this.ko(v, a, m);
      return;
    }
    this.applyHit(a, v, m, at, { src, obj });
  }

  newCombo(a, v) {
    return { attacker: a, victim: v, hits: 0, dmg: 0, moves: [], unique: new Set(), uses: {}, lastInst: {}, wall: 0, ground: 0, airHits: 0, gravMul: 1,
      jumpRefresh: 0, dashRefresh: 0, cancels: 0, wallJumps: 0, grabs: 0, resetPending: false, fromReset: false, froze: false, dizzied: false,
      startFrame: this.frame, neonTime: this.neonTime > 0 && this.neonOwner === a, pendingWall: false, pendingGround: false, firstMove: null, launchSpin: false };
  }

  applyHit(a, v, m, at, opts = {}) {
    const src = opts.src || 'body';
    let cb = v.combo, fromReset = false;
    if (cb && cb.attacker !== a) { this.endCombo(v); cb = null; }
    if (cb && cb.resetPending) { fromReset = true; this.endCombo(v, true); cb = null; }
    if (!cb) { cb = v.combo = this.newCombo(a, v); cb.fromReset = fromReset; }
    const counterHit = cb.hits === 0 && v.state === 'attack' && v.move && (v.moveT < v.move.st || v.moveT >= v.move.st + v.move.ac) && m.cat !== 'super';

    // ---- staleness: repeating the same move in one combo decays it hard
    const instKey = a.instance + src + m.id;
    let uses = cb.uses[m.id] || 0;
    if (cb.lastInst[m.id] !== instKey) { cb.uses[m.id] = uses + 1; cb.lastInst[m.id] = instKey; }
    else uses = Math.max(0, uses - 1);
    const stale = Math.pow(0.78, uses);
    const scaling = Math.max(0.22, 1 - 0.055 * cb.hits);
    const chargeMul = m.cat === 'smash' ? a.chargeMul : 1;
    let dmg = m.dmg * DMG_SCALE * (a.def.power || 1) * stale * scaling * chargeMul;
    if (counterHit) dmg *= a.def.id === 'ronin' ? 1.5 : 1.2;
    if (m.cat === 'counter' && a.def.id === 'ronin') dmg *= 1.5;
    if (a.def.id === 'blaze' && a.styleRank() >= 2) dmg *= 1.1;
    const boosted = a.isPlayer && CHEATS.power;
    if (boosted) dmg *= 100;
    dmg = Math.max(1, Math.round(dmg));
    const lab = this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge';
    v.hp -= v.isBigDummy ? (boosted ? 100 : 1) : dmg;
    if (lab && v.team === 1 && this.training.hp && v.hp <= 0 && !v.isBigDummy) v.hp = 1;
    if (lab && v.team === 0 && v.hp <= 0) v.hp = 1;
    if (a.team === 0) this.session.dmgDealt += dmg;

    // ---- hitstun: decays with staleness and combo length
    let hs = m.hs * Math.pow(0.84, uses) * Math.max(0.5, 1 - cb.hits * 0.013) * (counterHit ? 1.35 : 1) * Math.min(1.3, chargeMul);
    if (opts.obj && opts.obj.freeze && !cb.froze) { cb.froze = true; v.frozenT = 55; FX.text(v.x, v.y - 190, 'FROZEN', '#d8fbff', 30); }

    // ---- knockback
    const twoSided = m.box && m.box[0] < 0;
    const dirX = src === 'proj' ? sgn(opts.obj.vx) : src === 'hazard' || twoSided ? (sgn(v.x - (opts.obj ? opts.obj.x || a.x : a.x)) || a.facing) : a.facing;
    if (!opts.noKb) {
      const kbMul = (0.85 + 0.55 * (1 - Math.max(0, v.hp) / v.maxHp)) / v.def.weight * Math.pow(0.9, uses) * chargeMul;
      v.vx = m.kb[0] * dirX * kbMul;
      v.vy = m.kb[1] * clamp(kbMul, 0.85, 1.2);
      if (m.carry && !a.grounded) { v.vy = Math.min(v.vy, -4.5); v.vx = a.vx * 0.6 + dirX * 2; }
      if (m.pull) { v.vx = (a.x - v.x) * 0.15; v.vy = Math.min(v.vy, (a.y - 40 - v.y) * 0.12 - 3); }
      if (m.kb[1] !== 0 || !v.grounded) { v.grounded = false; v.platform = null; if (v.y >= 0) v.y = -1; }
      cb.launchSpin = m.launch || Math.abs(m.kb[0]) > 12;
    }
    if (v.state === 'grabbing' && v.grabbing) { v.grabbing.grabbedBy = null; v.grabbing.setState('air'); v.grabbing = null; }
    v.move = null; v.homing = null; v.countering = false; v.armorHits = 0; v.parryT = 0;
    v.setState('hitstun'); v.hitstun = Math.max(6, Math.round(hs)); v.resetT = 0;
    if (m.reset) { cb.resetPending = true; v.resetT = 55; v.hitstun = Math.min(v.hitstun, 14); }
    if (m.wallBounce) cb.pendingWall = true;
    if (m.groundBounce) cb.pendingGround = true;
    if (!v.grounded) { cb.airHits++; cb.gravMul = 1 + 0.032 * cb.airHits; }
    const stop = (m.hitstop || 5) + (counterHit ? 4 : 0) + (m.cat === 'smash' ? 4 : 0);
    v.hitstop = stop; if (src === 'body') a.hitstop = stop;
    v.flash = 6;

    // ---- stun / dizzy
    if (m.stun) {
      v.stun += m.stun * (counterHit ? 1.5 : 1);
      if (v.stun >= 100 && !cb.dizzied) { cb.dizzied = true; v.dizzyPending = true; v.stun = 0; }
    }
    // ---- meter
    a.addMeter(dmg * 0.11 * (1 + a.styleRank() * 0.1));
    v.addMeter(dmg * 0.05);

    // ---- combo bookkeeping + freestyle links
    cb.hits++; cb.dmg += dmg; cb.unique.add(m.id);
    if (cb.hits === 1) cb.firstMove = m.id;
    cb.moves.push({ id: m.id, name: m.name, via: a.lastCancelKind || '', dmg });
    if (a.linkFrom && a.linkFrom !== m.id && src !== 'hazard') { this.recordLink(a, a.linkFrom, m.id); }
    a.linkFrom = null; a.lastCancelKind = '';

    // ---- style
    let pts = 12 + dmg * 0.12;
    if (uses === 0) pts += 25; else pts *= Math.pow(0.4, uses);
    if (cb.moves[cb.moves.length - 1].via) pts += 12;
    if (!v.grounded) pts += 8;
    if (counterHit) { pts += 40; FX.text(at.x, at.y - 60, 'COUNTER HIT', '#ffe14a', 26, 36); }
    if (fromReset && cb.hits === 1) { pts += 90; FX.text(v.x, v.y - 200, 'RESET!', '#ff4fd8', 36, 50); this.session.resets++; if (a.isPlayer) Save.data.stats.resets++; }
    if (cb.neonTime) pts += 10;
    const before = a.styleRank();
    a.addStyle(pts);
    const after = a.styleRank();
    if (after > before && a.isPlayer) { this.event({ type: 'style', rank: after, f: a }); if (after >= 4) Sound.rankUp(); }

    if (src === 'body' || (src === 'proj' && a.state === 'attack')) { a.moveConnected = true; a.cancelOK = true; }
    // ---- resource refresh keeps air combos alive
    if (!a.grounded && src === 'body') {
      if (a.jumpsLeft === 0 && cb.jumpRefresh < 3) { a.jumpsLeft = 1; cb.jumpRefresh++; }
      if (a.airdashLeft === 0 && cb.dashRefresh < (a.def.id === 'zephyr' ? 6 : 2)) { a.airdashLeft = 1; cb.dashRefresh++; }
    }
    if (m.launch && a.def.id === 'volt') { a.jumpsLeft = Math.max(a.jumpsLeft, 1); a.airdashLeft = Math.max(a.airdashLeft, 1); }
    if (src === 'proj' && a.def.id === 'nova') { a.jumpsLeft = Math.max(a.jumpsLeft, 1); a.airdashLeft = Math.max(a.airdashLeft, 1); }
    if (m.onHitSelf && src === 'body') m.onHitSelf(a);
    if (m.cat === 'grab' || m.cat === 'throw') cb.grabs = cb.grabs || 0;

    // ---- lock-on
    a.lock = v; a.lockT = 150;

    // ---- super: hand off to the cinematic
    if (m.id === 'SUPER' && m.cat === 'super' && src === 'body' && a.state === 'attack' && !a.superCine) this.startSuperCinematic(a, v);

    // ---- juice
    const power = (m.power || 1) * (counterHit ? 1.5 : 1);
    FX.spark(at.x, at.y, a.fxColor, 8 + power * 5, 0.6 + power * 0.4, dirX);
    FX.spark(at.x, at.y, '#ffffff', 4 + power * 2, 0.5 + power * 0.3, dirX);
    FX.star(at.x, at.y, a.fxColor, 24 + power * 14, 6 + Math.round(power));
    if (power >= 2) FX.ring(at.x, at.y, a.fxColor, 8, 40 + power * 22, 14, 5);
    if (power >= 3 || counterHit) { this.impact = 3; }
    if (m.launch) for (let i = 0; i < 5; i++) FX.speedLine(v.x + rand(-30, 30), v.y - rand(0, 120), Math.PI / 2, a.fxColor);
    this.cam.shake(Math.min(14, power * 2.6), 5 + power * 2);
    Sound.hit(power);
    this.comboDisp.set(a, { hits: cb.hits, dmg: cb.dmg, t: 110, moves: cb.moves.slice(-5), victim: v });
    if (this.mode === 'lab' || this.mode === 'challenge' || this.mode === 'training') this.frameInfo = this.frameDataFor(a, m, v);
    if (v.hp <= 0 && !v.dead) this.ko(v, a, m);
  }

  frameDataFor(a, m, v) {
    const total = m.st + m.ac + m.rc;
    const adv = Math.round(v.hitstun + v.hitstop - (m.ac + m.rc - (a.moveT - m.st)) - a.hitstop);
    return { name: m.name, st: m.st, ac: m.ac, rc: m.rc, total, adv, dmg: m.dmg, hs: m.hs };
  }

  endCombo(v, viaReset) {
    const cb = v.combo;
    v.combo = null;
    if (!cb) return;
    const a = cb.attacker;
    if (cb.hits >= 2) {
      const ev = { type: 'combo', att: a, hits: cb.hits, dmg: cb.dmg, airHits: cb.airHits, wall: cb.wall, ground: cb.ground, unique: cb.unique.size,
        fromReset: cb.fromReset, neonTime: cb.neonTime, firstMove: cb.firstMove, wallJumps: cb.wallJumps, cancels: cb.cancels, moves: cb.moves };
      if (a.isPlayer) {
        this.session.maxHits = Math.max(this.session.maxHits, cb.hits);
        this.session.maxDmg = Math.max(this.session.maxDmg, cb.dmg);
        const st = Save.data.stats;
        st.bestHits = Math.max(st.bestHits, cb.hits); st.bestDmg = Math.max(st.bestDmg, cb.dmg); st.totalHits += cb.hits;
        this.lastCombo = { hits: cb.hits, dmg: cb.dmg, moves: cb.moves, unique: cb.unique.size, wall: cb.wall, ground: cb.ground, t: this.frame };
        if (cb.hits >= 8) this.toast(`${cb.hits} HIT COMBO`, '#ffe14a', `${cb.dmg} damage · ${cb.unique.size} unique moves`);
      }
      this.event(ev);
    }
    if (viaReset) return;
  }

  recordLink(a, from, to) {
    if (!a.isPlayer) return;
    const key = from + '>' + to;
    if (Save.data.links[key]) return;
    Save.data.links[key] = 1;
    const count = Object.keys(Save.data.links).length;
    this.session.newLinks.push(key);
    const nm = id => (a.moves[id] && a.moves[id].name) || BASE_MOVES[id]?.name || id;
    this.toast('NEW LINK', '#3ff0ff', `${nm(from)}  →  ${nm(to)}   (+20 XP)`);
    Sound.link();
    this.event({ type: 'links', count });
  }
  noteCancel(f, kind) {
    f.lastCancelKind = kind;
    for (const v of this.fighters) if (v.combo && v.combo.attacker === f) v.combo.cancels++;
  }
  noteWallJump(f) { for (const v of this.fighters) if (v.combo && v.combo.attacker === f && v.inCombo()) v.combo.wallJumps++; }

  tryGrab(a, v, m) {
    if (v.state === 'knockdown' || v.state === 'grabbed' || v.invuln > 0 || v.state === 'getup') return;
    if (m.grabAirOnly && v.grounded) return;
    if (m.id === 'GRAB' && !v.grounded) return;
    if (m.id === 'AIR_GRAB' && v.grounded) return;
    const cb = v.combo;
    if (cb && cb.attacker === a && cb.grabs >= (a.def.id === 'grip' ? 2 : 1)) return;
    const comboGrab = !!(cb && cb.attacker === a && v.inCombo());
    if (cb && cb.attacker === a) cb.grabs++;
    else if (cb) this.endCombo(v);
    a.grabbing = v; a.grabMove = m; a.move = null; a.setState('grabbing'); a.grabT = 0; a.vx = 0;
    v.grabbedBy = a; v.move = null; v.setState('grabbed'); v.grabTech = comboGrab ? 0 : 12;
    if (!v.combo) { v.combo = this.newCombo(a, v); }
    a.lock = v; a.lockT = 150;
    FX.spark(v.x, v.y - 80, '#fff', 8, 1); Sound.block();
  }
  grabBreak(a, v) {
    a.grabbing = null; v.grabbedBy = null;
    a.setState(a.grounded ? 'idle' : 'air'); v.setState(v.grounded ? 'idle' : 'air');
    a.vx = -a.facing * 9; v.vx = a.facing * 9; v.combo = null;
    FX.text((a.x + v.x) / 2, a.y - 170, 'BREAK', '#ffffff', 28, 30); FX.ring((a.x + v.x) / 2, a.y - 70, '#fff', 10, 90, 14, 5); Sound.block();
  }
  block(v, a, m, src, at) {
    v.setState('guardstun'); v.hitstun = Math.round(m.hs * 0.55) + 2;
    v.vx = sgn(v.x - (src === 'body' ? a.x : at.x)) * 5;
    if (src === 'body') { a.vx = -a.facing * 3; a.hitstop = 4; a.cancelOK = true; }
    v.hitstop = 4; v.addMeter(m.dmg * 0.04);
    FX.spark(at.x, at.y, '#ffffff', 6, 0.8); FX.ring(at.x, at.y, '#bfe8ff', 6, 40, 8, 3); Sound.block();
  }
  parry(v, a, src, obj, at) {
    v.parryT = 0; v.parryCd = 0; v.invuln = 6;
    v.hitstop = 10;
    if (src === 'body') { a.hitstop = 10; a.move = null; a.setState('parried'); a.vx = -a.facing * 3; a.linkFrom = null; }
    else if (obj && obj.life !== undefined) obj.dead = true;
    v.addMeter(15); v.addStyle(80);
    FX.ring(at.x, at.y, '#ffffff', 10, 120, 18, 8); FX.spark(at.x, at.y, '#ffffff', 18, 1.6);
    FX.text(v.x, v.y - 180, 'PARRY!', '#ffffff', 36, 40);
    this.flash('#ffffff', 0.22); Sound.parry(); this.cam.shake(5, 6);
    if (v.isPlayer) { this.session.parries++; Save.data.stats.parries++; }
    this.event({ type: 'parry', by: v });
  }
  perfectDodge(v, a) {
    v.perfectWindow = 0;
    if (!Save.data.options.slowmo && !v.isPlayer) return;
    this.neonTime = 110; this.neonOwner = v;
    v.addStyle(80); v.addMeter(20);
    FX.text(v.x, v.y - 190, 'PERFECT!', '#ff4fd8', 38, 50); FX.ring(v.x, v.y - 70, '#ff4fd8', 10, 220, 30, 8);
    Sound.perfect(); this.flash('#b06cff', 0.25);
    if (v.isPlayer) { this.session.perfects++; Save.data.stats.perfects++; }
    this.event({ type: 'perfect', by: v });
  }
  triggerCounter(v, a, src, obj) {
    const strike = v.move && v.move.counterStance ? v.move.counterStance.strike : 'COUNTER_STRIKE';
    v.countering = false;
    FX.text(v.x, v.y - 190, 'COUNTER!', '#ffe14a', 38, 45); FX.ring(v.x, v.y - 70, '#ffe14a', 10, 160, 20, 8);
    Sound.counter(); this.slowmo = Math.max(this.slowmo, 16); this.flash('#ffe14a', 0.25);
    if (src === 'proj' && obj) {
      obj.owner = v; obj.team = v.team; obj.vx = -obj.vx * 1.3; obj.vy = -obj.vy; obj.hitList.clear(); obj.life = 90; obj.color = v.fxColor;
      v.endMove(); return;
    }
    v.x = clamp(a.x - a.facing * 75, this.stage.left + 30, this.stage.right - 30);
    v.y = a.y; v.grounded = a.grounded; v.vy = 0; v.facing = a.x >= v.x ? 1 : -1;
    v.trail.push({ x: v.x, y: v.y, a: 'dash', fr: 4, facing: v.facing, life: 14 });
    a.move = null; a.setState('parried'); a.stateT = 12; a.linkFrom = null;
    v.move = null; v.state = 'idle';
    v.startMove(strike); v.invuln = 14;
  }
  burst(v) {
    v.meter -= 50;
    this.endCombo(v);
    v.setState('burst'); v.hitstun = 0; v.invuln = 30; v.vx = 0; v.vy = Math.min(v.vy, -3); v.frozenT = 0; v.dizzyPending = false;
    for (const e of this.enemiesOf(v)) {
      if (dist(e.x, e.y, v.x, v.y) > 300) continue;
      e.move = null; e.setState('hitstun'); e.hitstun = 26; e.vx = sgn(e.x - v.x) * 13; e.vy = -8; e.grounded = false; e.platform = null; e.y = Math.min(e.y, -1);
    }
    FX.ring(v.x, v.y - 70, v.fxColor, 10, 300, 26, 14); FX.ring(v.x, v.y - 70, '#fff', 10, 220, 20, 6);
    FX.text(v.x, v.y - 200, 'BREAKER!', '#ffffff', 40, 50);
    this.flash(v.fxColor, 0.35); this.cam.shake(12, 14); Sound.counter(); Sound.hit(3);
  }
  bounceFX(v, label) {
    FX.text(v.x, v.y - 170, label, '#ffe14a', 30, 40);
    FX.ring(v.x, v.y - 70, '#ffe14a', 10, 110, 16, 6); FX.dust(v.x, v.y, 10);
    Sound.bounce(); this.cam.shake(8, 8); this.impact = 2;
    if (v.combo) v.combo.attacker.addStyle(35);
  }
  startSuperCinematic(a, v) {
    a.setState('supercine'); a.superCine = { victim: v, t: 0, hits: 0 }; a.move = null;
    this.cinematic = { attacker: a, victim: v, update: () => { a.update(); v.flash = Math.max(v.flash, 1); if (!a.superCine) this.cinematic = null; } };
    v.grounded = false; v.platform = null; v.y = Math.min(v.y, -40);
    FX.text(a.x, a.y - 220, 'NEON OVERDRIVE', a.fxColor, 46, 70);
    this.flash(a.fxColor, 0.5);
  }
  ko(v, a, m) {
    if (v.dead) return;
    const lab = this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge';
    if (v.isBigDummy) { this.dummyDefeated(v, a); return; }
    if (lab) { v.hp = 1; return; }
    v.dead = true; v.hp = 0; v.setState('ko'); v.koT = 0;
    v.vx = sgn(v.x - a.x) * 12; v.vy = -14; v.grounded = false; v.platform = null; if (v.y >= 0) v.y = -1;
    this.endCombo(v);
    if (a.team === 0) this.session.kos++;
    const isFinal = this.enemiesOf(a).length === 0 && !v.grunt;
    FX.ring(v.x, v.y - 70, a.fxColor, 10, 300, 40, 12); FX.spark(v.x, v.y - 70, a.fxColor, 40, 2.5);
    this.cam.shake(14, 20);
    if (!v.grunt || isFinal) { this.slowmo = 70; Sound.ko(); FX.text(v.x, v.y - 220, 'K.O.!', '#ffffff', 64, 80); this.flash('#ffffff', 0.4); }
    else Sound.hit(3);
    this.event({ type: 'ko', by: a, victim: v, move: m && m.cat === 'super' ? 'SUPER' : (m && m.id) });
  }

  dummyDefeated(v, a) {
    const first = !Save.data.dedicated;
    if (first) { Save.data.dedicated = true; Save.save(); if (this.p1) this.p1.dedicated = true; }
    FX.ring(v.x, v.y - 70, a.fxColor, 10, 300, 40, 12); FX.spark(v.x, v.y - 70, a.fxColor, 40, 2.5);
    this.cam.shake(14, 20); this.slowmo = 70; Sound.ko(); this.flash('#ffffff', 0.4);
    FX.text(v.x, v.y - 220, 'K.O.!', '#ffffff', 64, 80);
    this.toast(first ? 'TAG UNLOCKED: [DEDICATED]' : 'DUMMY DOWN AGAIN', '#ffe14a', `${DUMMY_HITS.toLocaleString()} hits landed`);
    this.endCombo(v);
    v.hp = v.maxHp; v.dispHp = v.maxHp;
  }

  pushApart() {
    const fs = this.fighters.filter(f => !f.dead);
    for (let i = 0; i < fs.length; i++) for (let j = i + 1; j < fs.length; j++) {
      const a = fs[i], b = fs[j];
      if (a.invuln > 0 || b.invuln > 0 || a.state === 'grabbed' || b.state === 'grabbed' || a.state === 'supercine' || b.state === 'supercine') continue;
      if (a.state === 'knockdown' || b.state === 'knockdown') continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (Math.abs(dx) < 40 && Math.abs(dy) < 100) {
        const push = (40 - Math.abs(dx)) / 2 * (dx === 0 ? (a.facing) : sgn(dx));
        a.x -= push; b.x += push;
        a.x = clamp(a.x, this.stage.left + 22, this.stage.right - 22); b.x = clamp(b.x, this.stage.left + 22, this.stage.right - 22);
      }
    }
  }

  cycleLock(f) {
    const es = this.enemiesOf(f).sort((p, q) => Math.abs(p.x - f.x) - Math.abs(q.x - f.x));
    if (!es.length) return;
    const i = es.indexOf(f.lock);
    f.lock = es[(i + 1) % es.length]; f.lockT = 300;
    FX.ring(f.lock.x, f.lock.y - 70, '#ffffff', 90, 40, 14, 3); Sound.blip();
  }

  // -------------------------------------------------------- mode rules
  modeLogic() {
    if (this.state !== 'fight') return;
    const p1 = this.p1;
    if (this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge') {
      const d = this.fighters[1];
      if (this.training.infiniteMeter) p1.meter = 200;
      for (const f of this.fighters) {
        if (!f.isBigDummy && !f.inCombo() && f.hp < f.maxHp && this.training.hp) { f.refillT = (f.refillT || 0) + 1; if (f.refillT > 50) { f.hp = f.maxHp; f.refillT = 0; } }
        else f.refillT = 0;
      }
      if (d && d.ai) { d.ai.dummy = this.challenge && this.challenge.setup === 'spar' ? 'cpu' : this.training.dummy; }
      if (keysPressed.has('KeyR') || keysPressed.has('Backspace')) this.resetPositions();
      return;
    }
    if (this.mode === 'brawl') { this.brawlLogic(); return; }
    // versus / ranked / local
    if (this.timerOn && this.timer > 0) this.timer--;
    const [a, b] = this.fighters;
    let winner = -1;
    if (a.dead || b.dead) winner = a.dead && b.dead ? -2 : a.dead ? 1 : 0;
    else if (this.timerOn && this.timer <= 0) winner = a.hp / a.maxHp >= b.hp / b.maxHp ? 0 : 1;
    if (winner === -1) return;
    if (winner >= 0) this.wins[winner]++;
    const over = this.wins[0] >= this.roundsToWin || this.wins[1] >= this.roundsToWin;
    this.state = over ? 'matchEnd' : 'roundEnd'; this.stateT = 0;
    if (this.timer <= 0) FX.text(this.cam.x, this.cam.y - 100, 'TIME!', '#ffe14a', 70, 90);
  }
  resetPositions() {
    const [a, b] = this.fighters;
    const keepHp = b.isBigDummy ? b.hp : null;
    a.reset(-250, 1); b.reset(250, -1);
    if (keepHp !== null) b.hp = keepHp;
    a.meter = this.training.infiniteMeter ? 200 : a.meter;
    this.projectiles = []; this.hazards = []; this.comboDisp.clear();
    FX.ring(0, -70, '#fff', 10, 200, 16, 4);
  }
  brawlLogic() {
    const p1 = this.p1;
    if (p1.dead) { if (!this.brawlOver) { this.brawlOver = true; this.stateT = 0; this.state = 'matchEnd'; } return; }
    const enemies = this.enemiesOf(p1);
    if (enemies.length === 0) {
      if (this.waveT === 0 && this.wave > 0) {
        this.toast(`WAVE ${this.wave} CLEAR`, '#5dffa0', '+15% health');
        p1.hp = Math.min(p1.maxHp, p1.hp + p1.maxHp * 0.15);
        this.event({ type: 'brawl', waves: this.wave });
      }
      this.waveT++;
      if (this.waveT > 90) { this.waveT = 0; this.spawnWave(); }
    }
  }
  spawnWave() {
    this.wave++;
    const n = Math.min(7, 2 + this.wave);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      const g = new Fighter(GRUNT_DEF, { team: 1, ctrl: new VirtualController(), x: clamp(this.p1.x + side * rand(500, 900), this.stage.left + 60, this.stage.right - 60), facing: -side, color: '#ff3a4a', label: 'SHADE', hpMul: 1 + this.wave * 0.08 });
      g.ai = new AI(g, Math.min(5, 1 + Math.floor(this.wave / 2))); g.ai.grunt = true;
      g.y = -600 - i * 80; g.grounded = false; g.setState('air');
      this.fighters.push(g);
    }
    if (this.wave % 3 === 0) {
      const unlocked = ROSTER.filter(c => c.id !== this.cfg.p1);
      const def = pick(unlocked);
      const r = new Fighter(def, { team: 1, ctrl: new VirtualController(), x: this.p1.x > 0 ? this.stage.left + 200 : this.stage.right - 200, facing: 1, label: 'RIVAL ' + def.name, hpMul: 0.7 });
      r.ai = new AI(r, Math.min(5, 1 + Math.floor(this.wave / 3)));
      this.fighters.push(r);
      this.toast(`RIVAL: ${def.name}`, def.uiColor, 'A fighter joins the shades');
    }
    FX.text(this.p1.x, this.p1.y - 260, `WAVE ${this.wave}`, '#ff4fd8', 60, 80);
    Sound.superStart();
  }

  finish() {
    if (this.result) return;
    const p1 = this.p1;
    let won = false;
    if (this.mode === 'brawl') won = this.wave >= 3;
    else won = this.wins[0] > this.wins[1];
    this.result = { mode: this.mode, won, match: this, styleBest: p1.styleBest, waves: Math.max(0, this.wave - 1) };
    App.matchFinished(this.result);
  }

  // ---------------------------------------------------------- camera
  updateCamera() {
    const p1 = this.p1;
    const pts = [];
    for (const f of this.fighters) {
      if (f.dead && f.koT > 60) continue;
      if (this.mode === 'brawl' && Math.abs(f.x - p1.x) > 900) continue;
      pts.push({ x: f.x, y: f.y });
    }
    let focus = null;
    const lk = p1.lockTarget();
    if (lk && lk.combo && lk.combo.attacker === p1 && lk.combo.hits >= 3) {
      focus = { pts: [{ x: p1.x, y: p1.y }, { x: lk.x, y: lk.y }], intensity: clamp((lk.combo.hits - 2) / 12, 0, 1) };
    }
    if (this.cinematic) focus = { pts: [{ x: this.cinematic.victim.x, y: this.cinematic.victim.y }, { x: this.cinematic.attacker.x, y: this.cinematic.attacker.y }], intensity: 1.2 };
    this.cam.frame(pts, focus, this.stage);
    this.cam.update();
  }

  // ------------------------------------------------------------ draw
  draw(g) {
    Backdrop.draw(g, this.cam);
    this.cam.apply(g);
    this.drawStage(g);
    // shadows
    for (const f of this.fighters) {
      let gy = 0;
      for (const p of this.stage.platforms) if (f.x > p.x && f.x < p.x + p.w && f.y <= p.y + 1) { gy = p.y; break; }
      const hgt = Math.max(0, gy - f.y);
      const s = Math.max(0.3, 1 - hgt / 600);
      g.fillStyle = `rgba(0,0,0,${0.45 * s})`;
      g.beginPath(); g.ellipse(f.x, gy, 42 * s, 9 * s, 0, 0, Math.PI * 2); g.fill();
    }
    for (const h of this.hazards) h.draw(g);
    // lock-on reticle
    const lk = this.p1.lockTarget();
    if (lk && !this.p1.dead) {
      const r = 92 + Math.sin(this.frame * 0.15) * 4;
      g.save(); g.translate(lk.x, lk.y - 70); g.rotate(this.frame * 0.03);
      g.strokeStyle = lk.combo && lk.combo.attacker === this.p1 ? '#ff4fd8' : 'rgba(255,255,255,0.75)'; g.lineWidth = 3;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, r, i * Math.PI / 2 + 0.25, i * Math.PI / 2 + 1.2); g.stroke(); }
      g.restore();
    }
    const order = [...this.fighters].sort((p, q) => (p === this.p1) - (q === this.p1));
    for (const f of order) f.draw(g);
    for (const p of this.projectiles) p.draw(g);
    if (this.mode === 'brawl') {
      for (const f of this.fighters) {
        if (f.team === 0 || f.dead) continue;
        const w = f.grunt ? 70 : 110, y = f.y - f.h - 34;
        g.fillStyle = 'rgba(10,2,30,0.85)'; g.fillRect(f.x - w / 2, y, w, 7);
        g.fillStyle = f.grunt ? '#ff3a4a' : f.uiColor; g.fillRect(f.x - w / 2, y, w * clamp(f.hp / f.maxHp, 0, 1), 7);
        if (!f.grunt) plainText(g, f.label, f.x, y - 14, 16, f.uiColor, 'center', 800);
      }
    }
    FX.draw(g);
    if (Save.data.options.hitboxes && (this.mode === 'training' || this.mode === 'lab' || this.mode === 'challenge')) this.drawBoxes(g);

    g.setTransform(1, 0, 0, 1, 0, 0);
    // impact frame: a flash of inverted silhouettes, straight out of an anime
    if (this.impact > 0) {
      g.fillStyle = this.impact % 2 ? 'rgba(255,255,255,0.85)' : 'rgba(10,0,25,0.85)'; g.fillRect(0, 0, W, H);
      this.cam.apply(g);
      for (const f of this.fighters) { const [a, fr] = f.anim(); Sprites.draw(g, a, fr, f.x, f.y, f.facing, f.color, { silhouette: this.impact % 2 ? 'dark' : 'white', scale: f.scale }); }
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (this.neonTime > 0) {
      const a = Math.min(1, this.neonTime / 20) * 0.35;
      const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.9);
      vg.addColorStop(0, 'rgba(120,40,200,0)'); vg.addColorStop(1, `rgba(150,40,255,${a * 2})`);
      g.fillStyle = vg; g.fillRect(0, 0, W, H);
      neonText(g, 'NEON TIME', W / 2, 150, 34, '#ff4fd8', 'center');
    }
    if (this.flashA > 0) { g.globalAlpha = Math.max(0, this.flashA); g.fillStyle = this.flashColor; g.fillRect(0, 0, W, H); g.globalAlpha = 1; }
    const lb = this.cam.letterbox * 70;
    if (lb > 1) { g.fillStyle = '#000'; g.fillRect(0, 0, W, lb); g.fillRect(0, H - lb, W, lb); }
    HUD.draw(g, this);
  }

  drawStage(g) {
    const s = this.stage;
    // floor edge
    g.save();
    g.shadowColor = '#ff4fd8'; g.shadowBlur = 20; g.strokeStyle = '#ff7bf0'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(s.left - 400, 0); g.lineTo(s.right + 400, 0); g.stroke();
    // walls: glowing pylons
    for (const x of [s.left, s.right]) {
      const d = x < 0 ? -1 : 1;
      const gr = g.createLinearGradient(x, 0, x + d * 70, 0);
      gr.addColorStop(0, 'rgba(60,20,120,0.9)'); gr.addColorStop(1, 'rgba(10,2,30,0.95)');
      g.fillStyle = gr; g.shadowBlur = 0; g.fillRect(x - (d < 0 ? 70 : 0), -1500, 70, 1500);
      g.shadowColor = '#3ff0ff'; g.shadowBlur = 18; g.strokeStyle = '#3ff0ff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -1500); g.stroke();
      g.shadowBlur = 0; g.strokeStyle = 'rgba(63,240,255,0.25)';
      for (let y = -60; y > -1500; y -= 90) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + d * 70, y - 30); g.stroke(); }
    }
    // platforms with a little depth
    for (const p of s.platforms) {
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(70,25,140,0.75)';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 22, p.y - 16); g.lineTo(p.x + p.w + 22, p.y - 16); g.lineTo(p.x + p.w, p.y); g.closePath(); g.fill();
      g.fillStyle = 'rgba(20,6,50,0.9)'; g.fillRect(p.x, p.y, p.w, 16);
      g.shadowColor = '#b06cff'; g.shadowBlur = 16; g.strokeStyle = '#d6a8ff'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + p.w, p.y); g.stroke();
      g.strokeStyle = 'rgba(214,168,255,0.4)'; g.lineWidth = 1.5; g.shadowBlur = 0;
      g.beginPath(); g.moveTo(p.x + 22, p.y - 16); g.lineTo(p.x + p.w + 22, p.y - 16); g.stroke();
    }
    g.restore();
  }

  drawBoxes(g) {
    g.save(); g.lineWidth = 2;
    for (const f of this.fighters) {
      const hb = f.hurtbox(); g.strokeStyle = f.invuln > 0 ? 'rgba(255,255,255,0.6)' : 'rgba(80,160,255,0.9)'; g.strokeRect(hb.x, hb.y, hb.w, hb.h);
      const a = f.hitbox(); if (a) { g.fillStyle = 'rgba(255,40,80,0.35)'; g.fillRect(a.x, a.y, a.w, a.h); g.strokeStyle = '#ff2850'; g.strokeRect(a.x, a.y, a.w, a.h); }
    }
    for (const p of this.projectiles) { const b = p.box(); g.strokeStyle = '#ff2850'; g.strokeRect(b.x, b.y, b.w, b.h); }
    for (const h of this.hazards) for (const { box } of h.boxes()) { g.fillStyle = 'rgba(255,40,80,0.3)'; g.fillRect(box.x, box.y, box.w, box.h); }
    g.restore();
  }
}

// ======================================================================== HUD
const HUD = {
  draw(g, m) {
    const [a, b] = m.fighters;
    const p1 = m.p1;
    const versus = ['versus', 'ranked', 'local', 'demo'].includes(m.mode);
    this.healthBar(g, p1, 40, 40, 1, m);
    if (versus || m.mode === 'training' || m.mode === 'lab' || m.mode === 'challenge') { const o = m.fighters.find(f => f !== p1 && f.team === 1 && !f.grunt && f.label !== 'SHADE') || m.fighters[1]; if (o) this.healthBar(g, o, W - 40, 40, -1, m); }
    // timer / round pips
    if (versus) {
      neonPanel(g, W / 2 - 64, 28, 128, 78, '#b06cff', { skew: 14 });
      neonText(g, m.timerOn ? String(Math.ceil(m.timer / 60)) : '∞', W / 2, 68, 46, '#ffffff', 'center');
      for (let i = 0; i < m.roundsToWin; i++) {
        this.pip(g, W / 2 - 100 - i * 26, 120, i < m.wins[0], p1.uiColor);
        this.pip(g, W / 2 + 100 + i * 26, 120, i < m.wins[1], m.fighters[1].uiColor);
      }
    }
    if (m.mode === 'brawl') {
      neonText(g, `WAVE ${Math.max(1, m.wave)}`, W / 2, 62, 40, '#ff4fd8', 'center');
      plainText(g, `${m.enemiesOf(p1).length} enemies left`, W / 2, 100, 20, '#dcd4ff', 'center');
      // grunt health pips over heads are drawn in world space by fighters; list rivals
    }
    // meters
    this.meterBar(g, p1, 40, H - 70, 1);
    if (versus && m.fighters[1]) this.meterBar(g, m.fighters[1], W - 40, H - 70, -1);
    // style meter (player)
    this.styleMeter(g, p1, m);
    // combo counters
    for (const [f, d] of m.comboDisp) this.comboCounter(g, f, d, f === p1 || f.team === 0 ? 1 : -1, m);
    // toasts
    let ty = 180;
    for (const t of m.toasts) {
      const a = Math.min(1, t.t / 20) * Math.min(1, (150 - t.t) / 8 + 0.2);
      g.globalAlpha = a;
      neonText(g, t.text, W / 2, ty, 30, t.color, 'center');
      if (t.sub) plainText(g, t.sub, W / 2, ty + 30, 20, '#ece6ff', 'center');
      g.globalAlpha = 1; ty += t.sub ? 70 : 44;
    }
    // intro & round text
    if (m.state === 'intro' && !['training', 'lab', 'challenge'].includes(m.mode)) {
      const t = m.stateT;
      if (t < 70) neonText(g, m.mode === 'brawl' ? 'BRAWL' : `ROUND ${m.round}`, W / 2, H / 2 - 60, 90 + Math.max(0, 20 - t) * 3, '#ffffff', 'center', { stroke: 6 });
      else neonText(g, 'FIGHT!', W / 2, H / 2 - 60, 120 + Math.max(0, 80 - t) * 4, '#ff4fd8', 'center', { stroke: 8 });
    }
    if (m.state === 'roundEnd' || m.state === 'matchEnd') {
      if (m.stateT > 40) {
        let txt = 'DRAW';
        if (m.mode === 'brawl') txt = `${Math.max(0, m.wave - 1)} WAVES CLEARED`;
        else if (m.fighters[0].dead !== m.fighters[1].dead || m.timer <= 0) txt = (m.wins[0] > m.wins[1] || (m.state === 'roundEnd' && !m.fighters[0].dead && m.fighters[1].dead)) ? `${m.p1.label} WINS` : `${m.fighters[1].label} WINS`;
        if (m.state === 'matchEnd' && m.mode !== 'brawl') txt = m.wins[0] > m.wins[1] ? (m.mode === 'local' ? 'PLAYER 1 WINS' : 'VICTORY') : (m.mode === 'local' ? 'PLAYER 2 WINS' : 'DEFEAT');
        neonText(g, txt, W / 2, H / 2 - 40, 84, m.wins[0] >= m.wins[1] ? '#3ff0ff' : '#ff4f6d', 'center', { stroke: 6 });
      }
    }
    if (['training', 'lab', 'challenge'].includes(m.mode)) this.labPanel(g, m);
    if (m.mode === 'demo') neonText(g, 'DEMO', W / 2, H - 40, 26, '#ffffff', 'center');
  },
  pip(g, x, y, on, col) {
    g.save(); g.translate(x, y); g.rotate(Math.PI / 4);
    g.fillStyle = on ? col : 'rgba(40,20,80,0.8)'; g.strokeStyle = col; g.lineWidth = 2; g.shadowColor = col; g.shadowBlur = on ? 14 : 0;
    g.fillRect(-8, -8, 16, 16); g.strokeRect(-8, -8, 16, 16); g.restore();
  },
  healthBar(g, f, x, y, dir, m) {
    const w = 560, h = 34;
    const x0 = dir > 0 ? x : x - w;
    neonPanel(g, x0 - 10, y - 10, w + 20, 96, f.uiColor, { skew: 16 });
    // portrait
    const px = dir > 0 ? x0 + 34 : x0 + w - 34;
    Sprites.draw(g, f.grunt ? 'e_idle' : 'idle', 0, px, y + 78, dir, f.color, { scale: 0.62, glowAmt: 0.7 });
    const bx = dir > 0 ? x0 + 70 : x0 + 10, bw = w - 80;
    g.fillStyle = 'rgba(10,2,30,0.9)'; g.fillRect(bx, y + 32, bw, h);
    f.dispHp = f.dispHp === undefined ? f.hp : lerp(f.dispHp, f.hp, f.inCombo() ? 0.01 : 0.06);
    const frac = clamp(f.hp / f.maxHp, 0, 1), trail = clamp(f.dispHp / f.maxHp, 0, 1);
    const fill = (fr, col) => { const ww = bw * fr; g.fillStyle = col; g.fillRect(dir > 0 ? bx : bx + bw - ww, y + 32, ww, h); };
    fill(trail, '#ff3a6a');
    const gr = g.createLinearGradient(bx, 0, bx + bw, 0);
    gr.addColorStop(0, f.uiColor); gr.addColorStop(1, '#ffffff');
    g.save(); g.shadowColor = f.uiColor; g.shadowBlur = 14; fill(frac, gr); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5; g.strokeRect(bx, y + 32, bw, h);
    // stun gauge
    g.fillStyle = 'rgba(10,2,30,0.9)'; g.fillRect(bx, y + 70, bw * 0.6, 6);
    g.fillStyle = f.stun > 70 ? '#ff4f4f' : '#ffe14a';
    const sw = bw * 0.6 * clamp(f.stun / 100, 0, 1); g.fillRect(dir > 0 ? bx : bx + bw * 0.6 - sw + bw * 0.4 * 0, y + 70, sw, 6);
    nameText(g, f.label + (f.label !== f.def.name && !f.grunt ? ` · ${f.def.name}` : ''), !!f.dedicated, dir > 0 ? bx : bx + bw, y + 14, 22, '#ffffff', dir > 0 ? 'left' : 'right', { neon: true, blur: 6 });
  },
  meterBar(g, f, x, y, dir) {
    const w = 360, h = 18;
    const x0 = dir > 0 ? x : x - w;
    neonPanel(g, x0 - 8, y - 30, w + 16, 58, '#b06cff', { skew: 12 });
    for (let i = 0; i < 2; i++) {
      const sx = x0 + 4 + i * (w / 2), sw = w / 2 - 10;
      g.fillStyle = 'rgba(10,2,30,0.9)'; g.fillRect(sx, y, sw, h);
      const fr = clamp((f.meter - i * 100) / 100, 0, 1);
      g.save(); g.fillStyle = fr >= 1 ? (MATCH.frame % 20 < 10 ? '#ffffff' : f.uiColor) : f.uiColor; g.shadowColor = f.uiColor; g.shadowBlur = fr >= 1 ? 18 : 6;
      g.fillRect(dir > 0 ? sx : sx + sw - sw * fr, y, sw * fr, h); g.restore();
    }
    neonText(g, f.meter >= 100 ? 'OVERDRIVE READY' : 'FLUX', dir > 0 ? x0 + 4 : x0 + w - 4, y - 14, 16, f.meter >= 100 ? '#ffe14a' : '#d6c8ff', dir > 0 ? 'left' : 'right', { blur: 4 });
  },
  styleMeter(g, f, m) {
    const ri = f.styleRank();
    if (f.style < 20) return;
    const R = STYLE_RANKS[ri], next = STYLE_RANKS[ri + 1];
    const x = W - 210, y = 300;
    const pop = f.styleIdleT < 8 ? 1 + (8 - f.styleIdleT) * 0.03 : 1;
    g.save(); g.globalAlpha = clamp(f.style / 60, 0.3, 1);
    neonText(g, R.r, x, y, 110 * pop, R.color, 'center', { stroke: 5 });
    neonText(g, R.name, x, y + 72, 26, R.color, 'center');
    const frac = next ? (f.style - R.at) / (next.at - R.at) : 1;
    g.fillStyle = 'rgba(10,2,30,0.8)'; g.fillRect(x - 90, y + 96, 180, 8);
    g.fillStyle = R.color; g.fillRect(x - 90, y + 96, 180 * clamp(frac, 0, 1), 8);
    g.restore();
  },
  comboCounter(g, f, d, side, m) {
    const x = side > 0 ? 70 : W - 70, y = 300;
    const a = Math.min(1, d.t / 25);
    g.save(); g.globalAlpha = a;
    const al = side > 0 ? 'left' : 'right';
    neonText(g, String(d.hits), x, y, 96, f.uiColor, al, { stroke: 5 });
    neonText(g, 'HITS', x + side * (String(d.hits).length * 52 + 14), y + 18, 34, '#ffffff', al);
    plainText(g, `${d.dmg} DMG`, x, y + 66, 26, '#ffe14a', al, 800);
    let yy = y + 106;
    for (const mv of d.moves) {
      const label = (mv.via === 'jump' ? '⤴ ' : mv.via === 'dash' ? '⇢ ' : mv.via ? '› ' : '') + mv.name;
      plainText(g, label, x, yy, 19, '#e6ddff', al, 600); yy += 26;
    }
    g.restore();
  },
  labPanel(g, m) {
    const x = 40, y = 150;
    neonPanel(g, x - 10, y, 400, m.mode === 'training' ? 230 : 470, '#3ff0ff', { skew: 10 });
    const title = m.mode === 'lab' ? 'COMBO LAB' : m.mode === 'challenge' ? 'CHALLENGE' : 'TRAINING';
    neonText(g, title, x + 14, y + 30, 26, '#3ff0ff');
    let yy = y + 66;
    if (m.mode === 'challenge' && m.challenge) {
      yy = wrapText(g, m.challenge.name + ' — ' + m.challenge.desc, x + 14, yy, 360, 24, 18, '#ffffff', 700);
      if (m.challengeDone) { neonText(g, 'COMPLETE!', x + 14, yy + 6, 28, '#5dffa0'); yy += 40; }
      else if (m.challenge.count) { plainText(g, `${m.session.challengeCounts[m.challenge.id] || 0} / ${m.challenge.count}`, x + 14, yy + 4, 20, '#ffe14a', 'left', 700); yy += 30; }
      yy += 6;
    }
    plainText(g, `Dummy: ${m.challenge && m.challenge.setup === 'spar' ? 'SPARRING CPU' : m.training.dummy.toUpperCase()}   ·   Tech: ${m.training.tech.toUpperCase()}`, x + 14, yy, 17, '#cfc6f5'); yy += 26;
    plainText(g, `Links discovered: ${Object.keys(Save.data.links).length}   (this session +${m.session.newLinks.length})`, x + 14, yy, 17, '#cfc6f5'); yy += 26;
    const fi = m.frameInfo;
    if (fi && (Save.data.options.frameData || m.mode !== 'training')) {
      plainText(g, `${fi.name}: ${fi.st}f startup · ${fi.ac} active · ${fi.rc} recovery`, x + 14, yy, 17, '#ffe14a'); yy += 24;
      plainText(g, `On hit: ${fi.adv >= 0 ? '+' : ''}${fi.adv}   damage ${fi.dmg}   hitstun ${fi.hs}`, x + 14, yy, 17, '#ffe14a'); yy += 26;
    }
    if (m.mode !== 'training' && m.lastCombo) {
      const c = m.lastCombo;
      neonText(g, `LAST: ${c.hits} hits · ${c.dmg} dmg`, x + 14, yy + 8, 20, '#ff4fd8'); yy += 36;
      const list = c.moves.slice(-9);
      for (const mv of list) { plainText(g, `${mv.via === 'jump' ? '⤴' : mv.via === 'dash' ? '⇢' : mv.via ? '›' : '•'} ${mv.name}  (${mv.dmg})`, x + 20, yy, 16, '#e6ddff'); yy += 21; }
    }
    plainText(g, 'R: reset positions   ·   Esc: settings / quit', x + 14, y + (m.mode === 'training' ? 210 : 452), 15, '#9d93c7');
  },
};
