'use strict';
// =====================================================================
//  NEON CLASH — fighters, projectiles, hazards
// =====================================================================

const MAX_FALL = 15, FAST_FALL = 22, HITSTUN_FALL = 20;
// Which frame of an n-frame attack to show at moveT. The strike pose lines up with the
// active (hitbox) frames: windup eases in so the pose snaps into the hit, the strike pose
// holds while the hitbox is out, then recovery eases back out.
function attackFrame(n, t, m) {
  if (n <= 1) return 0;
  const strike = Math.max(1, Math.ceil(n * 0.55) - 1);
  if (t < m.st) return Math.min(strike - 1, Math.floor(Math.pow(t / m.st, 1.6) * strike));
  if (t < m.st + m.ac) return strike;
  const rest = n - 1 - strike;
  if (rest <= 0) return strike;
  const p = clamp((t - m.st - m.ac) / Math.max(1, m.rc), 0, 1);
  return strike + 1 + Math.min(rest - 1, Math.floor((1 - (1 - p) * (1 - p)) * rest));
}
const HEAVY_CATS = new Set(['heavy', 'launcher', 'special', 'super']);
const ACTIONABLE = new Set(['idle', 'walk', 'run', 'air', 'wallcling', 'land']);
const IN_COMBO_STATES = new Set(['hitstun', 'knockdown', 'dizzy', 'grabbed']);

function buildMoves(def) {
  const moves = {};
  for (const k in BASE_MOVES) moves[k] = BASE_MOVES[k];
  const sp = SPECIALS[def.id];
  if (sp) for (const k in sp) moves[k] = sp[k];
  return moves;
}

class Fighter {
  constructor(def, o) {
    this.def = def;
    this.team = o.team;
    this.ctrl = o.ctrl;
    this.ai = o.ai || null;
    this.isPlayer = !!o.isPlayer;
    this.color = o.color !== undefined ? o.color : def.color;
    this.uiColor = o.uiColor || def.uiColor || '#ff5a5a';
    this.fxColor = this.color || '#3ff0ff';
    if (def.grunt) this.fxColor = '#ff4a4a';
    this.grunt = !!def.grunt;
    this.moves = buildMoves(def);
    this.maxHp = Math.round(def.hp * (o.hpMul || 1));
    this.label = o.label || def.name;
    this.scale = def.id === 'titan' ? 1.12 : def.id === 'zephyr' ? 0.95 : 1;
    this.reset(o.x || 0, o.facing || 1);
  }

  reset(x, facing) {
    Object.assign(this, {
      x, y: 0, vx: 0, vy: 0, facing, grounded: true, state: 'idle', stateT: 0,
      hp: this.maxHp, meter: this.meter || 0, stun: 0, style: 0, styleIdleT: 0, styleBest: 0,
      move: null, moveT: 0, instance: 0, hitList: new Set(), cancelOK: false, moveConnected: false, linkFrom: null, selfChainN: 0,
      hitstun: 0, invuln: 0, armorHits: 0, hitstop: 0, flash: 0, jumpsLeft: this.def.jumps, airdashLeft: this.def.airdashes,
      dashT: 0, airdashT: 0, adx: 0, ady: 0, dodgeT: 0, dodgeKind: '', perfectWindow: 0, parryT: 0, parryCd: 0,
      knockT: 0, dizzyT: 0, dizzyPending: false, frozenT: 0, resetT: 0, combo: null, lock: null, lockT: 0,
      wallSide: 0, wallT: 0, dropT: 0, slideT: 0, landLag: 0, fastfall: false, shortHopDone: false,
      history: [], trail: [], afterimage: 0, oncePerAir: new Set(), smashCharge: 0, chargeMove: null, chargeMul: 1,
      grabbing: null, grabbedBy: null, grabT: 0, grabTech: 0, countering: false, homing: null, dead: false, koT: 0,
      iaiMarks: [], superCine: null, platform: null, canTechGround: false, timeAcc: 0, lastHitBy: null, lastMoveHitBy: null,
    });
  }

  // ------------------------------------------------------------ helpers
  get alive() { return !this.dead; }
  get h() { return 128 * this.scale; }
  get skin() { return this.isPlayer && CHEATS.skin; }   // code-phone skin override (player 1 only)
  hurtbox() {
    if (this.state === 'knockdown' || (this.state === 'ko' && this.grounded)) return { x: this.x - 55, y: this.y - 42, w: 110, h: 42 };
    if (this.state === 'hitstun' && !this.grounded) return { x: this.x - 34, y: this.y - 115, w: 68, h: 110 };
    const w = 46 * this.scale;
    return { x: this.x - w / 2, y: this.y - this.h, w, h: this.h };
  }
  hitbox() {
    const m = this.move;
    if (!m || this.state !== 'attack' || m.noHitbox || !m.box) return null;
    const t = this.moveT;
    if (t < m.st || t >= m.st + m.ac) return null;
    const reach = ['light', 'heavy', 'air', 'dash', 'smash', 'launcher'].includes(m.cat) ? this.def.reach : (m.grab ? (this.def.grabRange || 1) : 1);
    const [ox, oy, bw, bh] = m.box;
    const w = bw * reach, hh = bh * Math.min(reach, 1.15);
    const x = this.facing > 0 ? this.x + ox : this.x - ox - w;
    return { x, y: this.y + oy - (hh - bh) / 2, w, h: hh };
  }
  lockTarget() { return this.lock && this.lock.alive && !this.lock.dead ? this.lock : null; }
  inCombo() { return IN_COMBO_STATES.has(this.state) || this.resetT > 0 || this.frozenT > 0; }
  setState(s) { this.state = s; this.stateT = 0; }
  faceToward(e) { if (e) this.facing = e.x >= this.x ? 1 : -1; }
  nearestEnemy() {
    let best = null, bd = Infinity;
    for (const e of MATCH.enemiesOf(this)) { const d = Math.abs(e.x - this.x) + Math.abs(e.y - this.y) * 0.5; if (d < bd) { bd = d; best = e; } }
    return best;
  }
  addMeter(v) { this.meter = clamp(this.meter + v, 0, 200); }
  styleRank() { return styleRankIndex(this.style); }
  addStyle(pts) {
    this.style = Math.min(STYLE_MAX, this.style + pts);
    this.styleIdleT = 0;
    this.styleBest = Math.max(this.styleBest, this.style);
  }
  speedMul() { return this.def.id === 'blaze' && this.styleRank() >= 2 ? 1.15 : 1; }

  // ------------------------------------------------------------- update
  update() {
    if (this.hitstop > 0) { this.hitstop--; return; }
    this.stateT++;
    if (this.invuln > 0) this.invuln--;
    if (this.parryT > 0) this.parryT--;
    if (this.parryCd > 0) this.parryCd--;
    if (this.flash > 0) this.flash--;
    if (this.dropT > 0) this.dropT--;
    if (this.slideT > 0) this.slideT--;
    if (this.afterimage > 0) this.afterimage--;
    if (this.perfectWindow > 0) this.perfectWindow--;
    if (this.resetT > 0) this.resetT--;
    if (this.lockT > 0 && --this.lockT === 0 && !this.isPlayer) this.lock = null;
    if (this.lock && (this.lock.dead || !this.lock.alive)) this.lock = null;
    this.styleIdleT++;
    if (this.styleIdleT > 100) this.style = Math.max(0, this.style - 5);
    if (!this.inCombo() && this.state !== 'hitstun') this.stun = Math.max(0, this.stun - 0.25);
    this.history.push({ x: this.x, y: this.y }); if (this.history.length > 60) this.history.shift();

    if (this.dead) { this.updateKO(); return; }
    if (this.frozenT > 0) { this.frozenT--; this.vx *= 0.8; this.vy = 0; if (this.frozenT === 0) FX.spark(this.x, this.y - 70, '#d8fbff', 14, 1.2); return; }

    const S = this.state;
    if (S === 'hitstun') this.updateHitstun();
    else if (S === 'knockdown') this.updateKnockdown();
    else if (S === 'getup') { this.invuln = Math.max(this.invuln, 2); if (this.stateT > 22) this.setState('idle'); }
    else if (S === 'dizzy') { if (--this.dizzyT <= 0) { this.stun = 0; this.setState('idle'); } }
    else if (S === 'grabbed') this.updateGrabbed();
    else if (S === 'grabbing') this.updateGrabbing();
    else if (S === 'parried') { if (this.stateT > 30) this.setState(this.grounded ? 'idle' : 'air'); }
    else if (S === 'burst') { this.invuln = 2; if (this.stateT > 28) this.setState(this.grounded ? 'idle' : 'air'); }
    else if (S === 'supercine') this.updateSuperCine();
    else if (S === 'ko') { /* handled above */ }
    else this.updateControl();

    if (this.state !== 'supercine' && this.state !== 'grabbed') this.physics();
    const strikeTrail = this.state === 'attack' && this.move && (this.move.cat === 'heavy' || this.move.cat === 'launcher') && this.moveT >= this.move.st - 2 && this.moveT < this.move.st + this.move.ac + 2;
    if (this.afterimage > 0 || strikeTrail || this.state === 'airdash' || this.state === 'dash' || (this.state === 'attack' && this.move.cat === 'super')) {
      if (this.stateT % 2 === 0) { const [a, fr] = this.anim(); this.trail.push({ x: this.x, y: this.y, a, fr, facing: this.facing, life: 14 }); }
    }
    for (const t of this.trail) t.life--;
    this.trail = this.trail.filter(t => t.life > 0);
  }

  // ------------------------------------------------------ player control
  updateControl() {
    const c = this.ctrl, H = c.held, P = c.pressed;
    const dirX = (H.right ? 1 : 0) - (H.left ? 1 : 0);
    const S = this.state;

    if (P.lock && this.isPlayer) MATCH.cycleLock(this);

    // ---- attack state: cancels, chains, smash charge
    if (S === 'attack') {
      this.updateAttack(dirX);
      if (this.isPlayer && CHEATS.power) {
        for (let i = 0; i < 4 && this.state === 'attack' && this.move; i++) {
          const m = this.move, t = this.moveT;
          if (t >= m.st && t < m.st + m.ac) break;
          this.updateAttack(dirX);
        }
      }
      return;
    }
    if (S === 'charge') { this.updateCharge(); return; }
    if (S === 'guard' || S === 'guardstun') { this.updateGuard(dirX); return; }
    if (S === 'dodge') { this.updateDodge(); return; }
    if (S === 'land') { if (this.stateT >= Math.max(4, this.landLag)) { this.landLag = 0; this.setState('idle'); } else { if (this.tryActions(dirX, true)) return; return; } }
    if (S === 'airdash') { this.updateAirdash(); if (this.state === 'airdash' && this.airdashT > 3 && this.tryAttack()) return; return; }
    if (S === 'dash') {
      this.dashT++;
      this.vx = this.facing * this.def.run * 1.7 * this.speedMul();
      if (this.dashT % 3 === 0) FX.dust(this.x - this.facing * 20, this.y, 2);
      if (this.tryActions(dirX)) return;
      if (this.dashT >= 13) this.setState(dirX ? 'run' : 'idle');
      return;
    }
    if (this.tryActions(dirX)) return;

    // ---- movement
    if (this.grounded) {
      if (dirX !== 0) {
        if (this.state !== 'run' && this.state !== 'walk') this.setState('walk');
        // keep moving forward for ~0.3s and the walk breaks into a run
        const lt = this.lockTarget();
        if (this.state === 'walk' && this.stateT >= 18 && (!lt || dirX === sgn(lt.x - this.x))) this.setState('run');
        const sp = (this.state === 'run' ? this.def.run : this.def.walk) * this.speedMul();
        this.vx = lerp(this.vx, dirX * sp, 0.35);
        if (!this.lockTarget() || this.state === 'run') this.facing = dirX;
        else this.faceToward(this.lockTarget());
        if (this.state === 'run' && this.stateT % 6 === 0) FX.dust(this.x - this.facing * 20, this.y, 1);
      } else {
        if (this.state === 'walk' || this.state === 'run') this.setState('idle');
        if (this.lockTarget()) this.faceToward(this.lockTarget());
      }
      if (H.down && P.down && this.platform) { this.dropT = 14; this.grounded = false; this.platform = null; this.y += 3; this.setState('air'); }
    } else {
      // air drift
      const cap = this.def.airSpeed * this.speedMul();
      if (dirX !== 0) this.vx = clamp(this.vx + dirX * 0.85, -Math.max(cap, Math.abs(this.vx) * 0.98), Math.max(cap, Math.abs(this.vx) * 0.98));
      else this.vx *= 0.97;
      if (this.state === 'air') {
        if (!this.shortHopDone && !H.jump && this.vy < -6 && this.stateT < 12) { this.vy *= 0.55; this.shortHopDone = true; }
        if (P.down && this.vy > -3 && !this.fastfall) { this.fastfall = true; this.vy = FAST_FALL; FX.speedLine(this.x, this.y - 140, -Math.PI / 2, this.fxColor); }
        // wall cling
        if (this.wallSide && dirX === this.wallSide && this.vy > 0) { this.setState('wallcling'); this.wallT = 0; this.facing = -this.wallSide; }
      }
      if (this.state === 'wallcling') {
        this.wallT++; this.vy = Math.min(this.vy, 2.5); this.facing = -this.wallSide;
        if (!this.wallSide || dirX !== this.wallSide || this.wallT > 80 || H.down) this.setState('air');
      }
    }
  }

  // Jump, dash, guard, attacks. Returns true if an action started.
  tryActions(dirX, landing) {
    const c = this.ctrl, H = c.held, P = c.pressed;
    // super
    if (this.meter >= 100 && (P.super || (P.heavy && H.special) || (P.special && H.heavy))) { this.meter -= 100; this.startMove('SUPER'); return true; }
    // guard / parry / dodge
    if (P.guard) {
      const dirY = (H.down ? 1 : 0) - (H.up ? 1 : 0);
      if (this.grounded && (dirX !== 0 || H.down)) { this.startDodge(dirX, H.down && !dirX ? 'spot' : 'roll'); return true; }
      if (!this.grounded && (dirX !== 0 || dirY !== 0)) { this.startDodge(dirX, 'air', dirY); return true; }
      if (this.parryCd <= 0) { this.parryT = 8; this.parryCd = 24; }
      if (this.grounded) { this.setState('guard'); this.vx = 0; this.faceToward(this.lockTarget() || this.nearestEnemy()); return true; }
    }
    if (P.counter) { this.startMove(this.moves.COUNTER ? 'COUNTER' : 'L1'); return true; }
    if (this.tryAttack()) return true;
    if (landing) return false;
    // jump
    if (P.jump || c.buffered('jump', 4)) {
      if (this.state === 'wallcling') { this.wallJump(); c.consume('jump'); return true; }
      if (this.grounded) { this.jump(false); c.consume('jump'); return true; }
      if (this.wallSide && this.state === 'air') { this.wallJump(); c.consume('jump'); return true; }
      if (this.jumpsLeft > 0) { this.jump(true); c.consume('jump'); return true; }
    }
    // dash / air dash
    if (P.dash) {
      if (this.grounded) { if (dirX) this.facing = dirX; this.setState('dash'); this.dashT = 0; Sound.dash(); FX.dust(this.x, this.y, 5); return true; }
      if (this.airdashLeft > 0) { this.startAirdash(); return true; }
    }
    return false;
  }

  tryAttack() {
    const c = this.ctrl, H = c.held;
    const id = this.chooseAttack();
    if (!id) return false;
    return this.startMove(id);
  }

  // Which move does the current input map to?
  chooseAttack(allowSame) {
    const c = this.ctrl, H = c.held;
    const air = !this.grounded;
    const cur = this.state === 'attack' ? this.move : null;
    const running = this.state === 'dash' || this.state === 'run';
    let btn = null;
    for (const b of ['special', 'grab', 'heavy', 'light']) if (c.buffered(b, 5)) { btn = b; break; }
    if (!btn) return null;
    let id = null;
    if (btn === 'light') {
      if (air) id = H.down ? 'RESET' : (cur && cur.chain && cur.id.startsWith('AIR_L') ? cur.chain : 'AIR_L1');
      else if (running) id = 'DASH_L';
      else if (H.up) id = 'UL';
      else if (H.down) id = 'DL';
      else id = cur && cur.chain && (cur.id === 'L1' || cur.id === 'L2') ? cur.chain : 'L1';
    } else if (btn === 'heavy') {
      if (air) id = H.up ? 'AIR_UK' : H.down ? 'AIR_DK' : 'AIR_K';
      else if (running) id = 'DASH_K';
      else id = H.up ? 'LAUNCH' : H.down ? 'CRASH' : 'K';
    } else if (btn === 'special') {
      id = H.up ? 'SP_U' : H.down ? 'SP_D' : 'SP_N';
    } else if (btn === 'grab') {
      id = air ? 'AIR_GRAB' : 'GRAB';
    }
    if (this.grunt) id = (btn === 'light' || btn === 'heavy') ? 'G_ATK' : null;
    if (!id || !this.moves[id]) { c.consume(btn); return null; }
    if (cur && cur.id === id && !cur.selfChain && !allowSame) return null;
    c.consume(btn);
    return id;
  }

  startMove(id) {
    let m = this.moves[id];
    if (!m) return false;
    if (m.ground && !this.grounded) return false;
    if (m.air && this.grounded) return false;
    if (m.oncePerAir && !this.grounded) { if (this.oncePerAir.has(id)) return false; this.oncePerAir.add(id); }
    const prev = this.state === 'attack' ? this.move : null;
    if (prev && prev.id === id) {
      if (!m.selfChain || this.selfChainN >= m.selfChain - 1) return false;
      this.selfChainN++;
    } else this.selfChainN = 0;
    if (!this.grounded && m.airVariant) m = Object.assign({}, m, m.airVariant);
    // link bookkeeping for the freestyle engine
    if (prev && this.cancelOK) this.linkFrom = prev.id;
    else if (!prev && !this.linkCarry) this.linkFrom = null;
    this.linkCarry = false;

    this.move = m; this.moveT = 0; this.instance++; this.hitList.clear(); this.cancelOK = false; this.moveConnected = false;
    this.setState('attack');
    this.countering = false; this.armorHits = m.armor ? 1 : 0;
    const tg = this.lockTarget();
    const dirX = (this.ctrl.held.right ? 1 : 0) - (this.ctrl.held.left ? 1 : 0);
    if (tg && Math.abs(tg.x - this.x) < 700 && m.cat !== 'throw') this.faceToward(tg);
    else if (dirX && !prev) this.facing = dirX;
    this.homing = null;
    if (tg && m.box && !m.grab && m.cat !== 'counter') {
      const dx = Math.abs(tg.x - this.x), dy = Math.abs(tg.y - this.y);
      if (dx < 420 && dy < 320) {
        const ideal = m.box[0] + m.box[2] * 0.45;
        this.homing = { tx: tg.x - this.facing * ideal, ty: tg.y + (m.launch && this.grounded ? 0 : 0), frames: m.st, tg, air: !this.grounded || !tg.grounded };
      }
    }
    if (!this.grounded) { this.vy = clamp(this.vy, -6, 3); this.fastfall = false; }
    else if (!['dash'].includes(m.cat)) this.vx *= 0.4;
    if (m.onStart) m.onStart(this);
    if (m.invuln) this.invuln = Math.max(this.invuln, m.invuln[1] - m.invuln[0]);
    for (const h of MATCH.hazards) if (h.type === 'echo' && h.owner === this) h.record(m);
    Sound.whoosh(m.power || 1);
    if (m.cat === 'super') { FX.ring(this.x, this.y - 70, this.fxColor, 10, 160, 24, 10); Sound.superStart(); MATCH.flash(this.fxColor, 0.35); MATCH.cam.shake(6, 10); }
    return true;
  }

  endMove() {
    const wasHit = this.moveConnected;
    this.move = null; this.homing = null; this.countering = false; this.armorHits = 0;
    this.setState(this.grounded ? 'idle' : 'air');
    if (!wasHit) this.linkFrom = null;
  }
  endMoveEarly(rc) { const m = this.move; if (m) this.moveT = Math.max(this.moveT, m.st + m.ac + m.rc - rc); }

  updateAttack(dirX) {
    const c = this.ctrl, P = c.pressed, H = c.held;
    const m = this.move, t = this.moveT;
    const total = m.st + m.ac + m.rc;

    // ---- freestyle cancels: once a move connects, almost anything goes
    if (this.cancelOK && t >= Math.min(m.st + 1, total - 1)) {
      if (this.meter >= 100 && (P.super || (P.heavy && H.special) || (P.special && H.heavy)) && m.cat !== 'super') { this.meter -= 100; this.startMove('SUPER'); return; }
      if (P.jump || c.buffered('jump', 3)) {
        if (this.wallSide && !this.grounded) { this.linkCarry = true; this.linkFrom = m.id; this.wallJump(); this.endCancel('jump'); return; }
        if (this.grounded || this.jumpsLeft > 0) { this.linkCarry = true; this.linkFrom = m.id; this.jump(!this.grounded); c.consume('jump'); this.endCancel('jump'); return; }
      }
      if (P.dash && (this.grounded || this.airdashLeft > 0)) {
        this.linkCarry = true; this.linkFrom = m.id; this.move = null;
        if (this.grounded) { this.setState('dash'); this.dashT = 0; if (dirX) this.facing = dirX; Sound.dash(); }
        else this.startAirdash();
        MATCH.noteCancel(this, 'dash');
        return;
      }
      const id = this.chooseAttack();
      if (id && this.startMove(id)) { MATCH.noteCancel(this, 'attack'); return; }
    } else if (m.chain && t >= m.st + m.ac - 1 && this.ctrl.buffered('light', 6)) {
      // target-combo chains (L1 > L2 > L3) work even on whiff
      const id = this.chooseAttack();
      if (id === m.chain) { this.startMove(id); return; }
    }
    // Glitch: whiff-cancel anything into Blink
    if (this.def.id === 'glitch' && m.id !== 'SP_N' && t >= m.st && P.special && !H.up && !H.down && this.meter >= 10 && !this.cancelOK) {
      this.meter -= 10; c.consume('special'); this.startMove('SP_N'); return;
    }

    // ---- smash charge: keep holding heavy through startup
    if (m.smashable && t === m.st - 2 && H.heavy && this.grounded) {
      const dir = H.up ? 'SMASH_U' : H.down ? 'SMASH_D' : 'SMASH_S';
      this.chargeMove = dir; this.smashCharge = 0; this.setState('charge');
      if (this.def.id === 'titan') this.armorHits = 1;
      return;
    }
    // ---- lock-on homing during startup
    const hm = this.homing;
    if (hm && t < hm.frames && hm.tg.alive) {
      hm.tx = hm.tg.x - this.facing * (m.box[0] + m.box[2] * 0.45);
      const ddx = hm.tx - this.x;
      if (Math.sign(ddx) === this.facing || Math.abs(ddx) < 30) this.x += clamp(ddx * 0.22, -13, 13);
      if (hm.air && !this.grounded) { this.y += clamp((hm.tg.y - this.y) * 0.25, -14, 14); this.vy *= 0.5; }
    }
    if (m.counterStance) this.countering = t >= m.counterStance.from && t <= m.counterStance.to;
    if (m.multi && t >= m.st && t < m.st + m.ac && (t - m.st) % m.multi === 0) this.hitList.clear();
    if (m.invuln && t >= m.invuln[0] && t <= m.invuln[1]) this.invuln = Math.max(this.invuln, 1);
    if (m.armor && t > m.armor[1]) this.armorHits = 0;
    if (m.onFrame) m.onFrame(this, t);
    if (m.slash && t === m.st) {
      const r = (m.box[2] * 0.6 + 30) * (m.cat === 'special' ? 1 : this.def.reach);
      const cy = this.y + m.box[1] + m.box[3] / 2;
      FX.slash(this.x + this.facing * 10, cy, r, this.facing > 0 ? -2.2 : -0.9, this.facing > 0 ? 0.9 : -4.1, this.fxColor, 12, 16);
    } else if (t === m.st && m.box && !m.grab && !m.noHitbox && m.cat !== 'counter' && m.cat !== 'special' && m.cat !== 'super') {
      // swoosh for melee attacks without a big slash: sweep up for launchers, down for low hits
      const heavy = HEAVY_CATS.has(m.cat) || (m.power || 1) >= 2;
      const top = m.box[1], bottom = m.box[1] + m.box[3];
      let a0 = -0.7, a1 = 0.5;                       // straight strike, facing right
      if (m.launch || top < -150) { a0 = 0.9; a1 = -1.6; }
      else if (bottom > -40) { a0 = -0.3; a1 = 1.3; }
      if (this.facing < 0) { a0 = Math.PI - a0; a1 = Math.PI - a1; }
      const r = m.box[2] * 0.55 + 22, cx = this.x + this.facing * (m.box[0] + m.box[2] * 0.25), cy = this.y + top + m.box[3] / 2;
      FX.slash(cx, cy, r, a0, a1, this.fxColor, heavy ? 10 : 7, heavy ? 13 : 7);
    }
    if (this.state !== 'attack' || this.move !== m) return;   // a hook changed state
    this.moveT++;
    if (this.moveT >= m.st + m.ac + m.rc) this.endMove();
  }
  endCancel(kind) { this.move = null; MATCH.noteCancel(this, kind); }

  updateCharge() {
    const H = this.ctrl.held;
    this.smashCharge++;
    this.flash = this.smashCharge % 8 < 4 ? 3 : 0;
    if (this.smashCharge % 10 === 0) FX.ring(this.x, this.y - 70, this.fxColor, 90, 20, 10, 3);
    if (!H.heavy || this.smashCharge >= 60) {
      this.chargeMul = 1 + this.smashCharge / 60 * 0.8;
      this.startMove(this.chargeMove);
    }
  }

  updateGuard(dirX) {
    const c = this.ctrl;
    if (this.state === 'guardstun') { if (--this.hitstun <= 0) this.setState(c.held.guard ? 'guard' : 'idle'); this.vx *= 0.85; return; }
    this.vx *= 0.7;
    if (!c.held.guard) { this.setState('idle'); return; }
    if (c.pressed.left || c.pressed.right) { this.startDodge(dirX, 'roll'); return; }
    if (c.pressed.down) { this.startDodge(0, 'spot'); return; }
    if (c.pressed.grab) { this.startMove('GRAB'); return; }
    if (c.pressed.jump) { this.jump(false); return; }
    this.faceToward(this.lockTarget() || this.nearestEnemy());
  }

  startDodge(dirX, kind, dirY = 0) {
    this.setState('dodge'); this.dodgeKind = kind; this.dodgeT = 0;
    this.perfectWindow = 9;
    if (kind === 'roll') { this.vx = (dirX || -this.facing) * 11; }
    if (kind === 'spot') this.vx = 0;
    if (kind === 'air') { const l = Math.hypot(dirX, dirY) || 1; this.adx = dirX / l; this.ady = dirY / l; if (this.airdashLeft > 0) this.airdashLeft--; }
    Sound.dash();
  }
  updateDodge() {
    this.dodgeT++;
    const k = this.dodgeKind;
    const dur = k === 'roll' ? 22 : k === 'spot' ? 18 : 20;
    if (this.dodgeT >= 2 && this.dodgeT <= dur - 6) this.invuln = Math.max(this.invuln, 1);
    if (k === 'roll') this.vx = this.dodgeT < 15 ? sgn(this.vx) * 10 : this.vx * 0.7;
    if (k === 'air' && this.dodgeT < 9) { this.vx = this.adx * 12; this.vy = this.ady * 12; }
    if (this.dodgeT >= dur) { this.setState(this.grounded ? 'idle' : 'air'); }
  }

  jump(double) {
    if (double) {
      this.jumpsLeft--; this.vy = -this.def.djump; FX.ring(this.x, this.y, this.fxColor, 10, 60, 14, 4);
      const dirX = (this.ctrl.held.right ? 1 : 0) - (this.ctrl.held.left ? 1 : 0);
      if (dirX) this.vx = dirX * this.def.airSpeed;
    } else {
      this.vy = -this.def.jump; this.jumpsLeft = this.def.jumps - 1; FX.dust(this.x, this.y, 6);
    }
    this.grounded = false; this.platform = null; this.fastfall = false; this.shortHopDone = double; this.move = null;
    this.setState('air'); Sound.jump();
  }
  wallJump() {
    const side = this.wallSide || (this.x < 0 ? -1 : 1);
    this.vx = -side * 11.5; this.vy = -16.5; this.facing = -side;
    this.jumpsLeft = Math.max(this.jumpsLeft, this.def.jumps - 1);
    this.airdashLeft = Math.max(this.airdashLeft, 1);
    this.move = null; this.setState('air'); this.shortHopDone = true; this.wallSide = 0;
    FX.ring(this.x + side * 20, this.y - 60, this.fxColor, 10, 70, 14, 4); Sound.jump();
    MATCH.noteWallJump(this);
  }
  startAirdash() {
    const H = this.ctrl.held;
    let dx = (H.right ? 1 : 0) - (H.left ? 1 : 0), dy = (H.down ? 1 : 0) - (H.up ? 1 : 0);
    const tg = this.lockTarget();
    if (!dx && !dy) {
      if (tg && dist(tg.x, tg.y, this.x, this.y) < 600) { dx = tg.x - this.x; dy = (tg.y - 30) - this.y; }
      else dx = this.facing;
    }
    const l = Math.hypot(dx, dy) || 1;
    this.adx = dx / l; this.ady = dy / l;
    if (Math.abs(this.adx) > 0.2) this.facing = sgn(this.adx);
    this.airdashLeft--; this.airdashT = 0; this.move = null;
    this.setState('airdash'); Sound.dash();
    FX.ring(this.x, this.y - 60, this.fxColor, 10, 70, 12, 4);
  }
  updateAirdash() {
    this.airdashT++;
    const sp = (this.def.id === 'zephyr' ? 19 : 16) * this.speedMul();
    if (this.airdashT <= 11) { this.vx = this.adx * sp; this.vy = this.ady * sp; }
    if (this.airdashT === 12) { this.vx *= 0.55; this.vy *= 0.35; this.setState('air'); this.shortHopDone = true; }
  }

  // ------------------------------------------------------- being hit
  updateHitstun() {
    const c = this.ctrl;
    // combo breaker
    if (this.meter >= 50 && ((c.pressed.guard && c.held.special) || (c.pressed.special && c.held.guard))) { MATCH.burst(this); return; }
    this.hitstun--;
    if (this.hitstun <= 0) {
      if (this.dizzyPending) { this.dizzyPending = false; this.dizzyT = 110; this.setState('dizzy'); MATCH.event({ type: 'dizzy', victim: this }); FX.text(this.x, this.y - 180, 'DIZZY!', '#ffe14a', 40); return; }
      this.setState(this.grounded ? 'idle' : 'air');
      this.shortHopDone = true;
    }
  }
  updateKnockdown() {
    this.vx *= 0.8;
    if (--this.knockT <= 0) { this.setState('getup'); this.invuln = 24; }
  }
  updateGrabbed() {
    const g = this.grabbedBy;
    if (!g || g.state !== 'grabbing') { this.setState(this.grounded ? 'idle' : 'air'); this.grabbedBy = null; return; }
    this.x = g.x + g.facing * 52; this.y = g.y; this.vx = this.vy = 0; this.facing = -g.facing;
    if (this.grabTech > 0) {
      this.grabTech--;
      if (this.ctrl.pressed.grab && !(g.grabMove && g.grabMove.throwMove)) MATCH.grabBreak(g, this);
    }
  }
  updateGrabbing() {
    const v = this.grabbing, c = this.ctrl;
    this.grabT++;
    if (!v || v.state !== 'grabbed') { this.grabbing = null; this.setState(this.grounded ? 'idle' : 'air'); return; }
    if (!this.grounded) { this.vy = 0; this.vx *= 0.8; }
    const dirX = (c.held.right ? 1 : 0) - (c.held.left ? 1 : 0);
    let throwId = null;
    if (this.grabMove && this.grabMove.throwMove) { if (this.grabT >= 8) throwId = 'CMD'; }
    else if (this.grabT >= 6) {
      if (c.held.up) throwId = 'THROW_U';
      else if (c.held.down) throwId = 'THROW_D';
      else if (dirX === -this.facing) throwId = 'THROW_B';
      else if (dirX === this.facing || c.pressed.light || c.pressed.heavy || this.grabT >= 26) throwId = 'THROW_F';
    }
    if (!throwId) return;
    let m = throwId === 'CMD' ? this.grabMove.throwMove : this.moves[throwId];
    if (throwId === 'THROW_B') { this.facing = -this.facing; v.x = this.x + this.facing * 52; }
    if (this.def.throwPower) m = Object.assign({}, m, { dmg: m.dmg * this.def.throwPower });
    this.grabbing = null;
    v.grabbedBy = null; v.state = 'hitstun';
    // the throw is a real move: it counts for links and can be cancelled
    this.move = m; this.moveT = m.st; this.instance++; this.hitList.clear(); this.setState('attack');
    this.move = Object.assign({}, m, { st: 0, ac: 1, rc: 18, box: null, noHitbox: true });
    MATCH.applyHit(this, v, m, { x: v.x, y: v.y - 70 });
    FX.slash(v.x, v.y - 70, 70, -1, 2, this.fxColor, 12, 14);
  }

  updateSuperCine() {
    const s = this.superCine, v = s.victim;
    s.t++;
    v.hitstun = Math.max(v.hitstun, 30); v.vx = v.vy = 0;
    if (s.t % 7 === 0 && s.hits < 9) {
      const ang = rand(0, Math.PI * 2);
      this.x = v.x + Math.cos(ang) * 120; this.y = Math.min(0, v.y + Math.sin(ang) * 90);
      this.facing = v.x >= this.x ? 1 : -1;
      this.trail.push({ x: this.x, y: this.y, a: 'dash', fr: 5, facing: this.facing, life: 18 });
      FX.slash(v.x, v.y - 70, 80 + rand(0, 40), ang, ang + 2.6, this.fxColor, 10, 18);
      FX.speedLine(v.x, v.y - 70, ang, this.fxColor);
      s.hits++;
      MATCH.applyHit(this, v, M('SUPER_HIT', { name: 'Overdrive', dmg: 24, hs: 40, kb: [0, 0], stun: 0, cat: 'super', hitstop: 2, power: 1.5 }), { x: v.x, y: v.y - 70 }, { noKb: true });
    }
    if (s.t >= 9 * 7 + 10) {
      this.x = v.x - 90 * this.facing; this.y = v.y;
      const fin = M('SUPER', { name: 'Neon Overdrive', dmg: 120, hs: 50, kb: [13, -20], wallBounce: true, launch: true, cat: 'super', hitstop: 18, power: 4 });
      MATCH.applyHit(this, v, fin, { x: v.x, y: v.y - 70 });
      FX.ring(v.x, v.y - 70, this.fxColor, 20, 260, 30, 12);
      MATCH.cinematic = null; this.superCine = null;
      this.grounded = this.y >= 0; this.vy = -4;
      this.setState(this.grounded ? 'idle' : 'air');
    }
  }

  updateKO() {
    this.koT++;
    if (this.grunt && this.koT > 70) this.remove = true;
  }

  // ------------------------------------------------------------ physics
  physics() {
    const st = this.state;
    let g = this.def.grav;
    if (st === 'airdash' || (st === 'dodge' && this.dodgeKind === 'air' && this.dodgeT < 9) || st === 'grabbing' || st === 'burst') g = 0;
    else if (st === 'attack' && !this.grounded) g *= this.move && this.move.cat === 'super' ? 0 : (this.move && this.move.onFrame ? 1 : 0.38);
    else if (st === 'hitstun' && this.combo) g *= this.combo.gravMul;
    else if (st === 'wallcling') g *= 0.3;
    else if (st === 'dizzy' || st === 'charge') g *= 1;
    if (!this.grounded) {
      const cap = this.fastfall ? FAST_FALL : st === 'hitstun' ? HITSTUN_FALL : st === 'attack' ? 6 : MAX_FALL;
      this.vy = Math.min(this.vy + g, Math.max(cap, this.vy));
      if (st === 'attack' && this.vy > 6 && !(this.move && this.move.onFrame)) this.vy = 6;
    } else {
      const fr = this.slideT > 0 ? 0.96 : ['walk', 'run', 'dash', 'dodge'].includes(st) ? 1 : st === 'hitstun' ? 0.88 : 0.78;
      if (fr < 1 && !(st === 'attack' && this.move && this.move.onFrame && this.moveT >= this.move.st && this.moveT < this.move.st + this.move.ac)) this.vx *= fr;
      if (st === 'attack' && this.move && !this.move.onFrame) this.vx *= 0.85;
    }
    const prevY = this.y;
    this.x += this.vx; this.y += this.vy;

    // ---- walls (stage edges + ice walls)
    const stg = MATCH.stage;
    this.wallSide = 0;
    const half = 22;
    if (this.x < stg.left + half) { this.hitWall(-1, stg.left + half, false); }
    else if (this.x > stg.right - half) { this.hitWall(1, stg.right - half, false); }
    for (const h of MATCH.hazards) {
      if (h.type !== 'icewall' || h.dead) continue;
      if (this.y - 20 < h.top || this.y - 120 > 0) continue;
      const side = this.x - this.vx < h.x ? -1 : 1;     // side we came from
      if (Math.abs(this.x - h.x) < half + h.w / 2) {
        this.hitWall(-side, h.x + side * (half + h.w / 2), true);
      }
    }

    // ---- ground & one-way platforms
    if (!this.grounded) {
      if (this.vy >= 0) {
        if (this.y >= 0) { this.y = 0; this.land(this.vy, null); }
        else if (this.dropT <= 0) {
          for (const p of stg.platforms) {
            if (this.x > p.x && this.x < p.x + p.w && prevY <= p.y && this.y >= p.y) { this.y = p.y; this.land(this.vy, p); break; }
          }
        }
      }
    } else {
      if (this.platform && (this.x < this.platform.x || this.x > this.platform.x + this.platform.w)) {
        this.grounded = false; this.platform = null;
        if (['idle', 'walk', 'run', 'land'].includes(this.state)) this.setState('air');
      }
      if (!this.platform) this.y = 0;
    }
  }

  hitWall(side, clampX, icy) {
    this.x = clampX;
    if (!this.grounded) this.wallSide = icy ? 0 : side;
    if (this.state === 'hitstun' && Math.abs(this.vx) > 7 && this.combo) {
      const cb = this.combo;
      const extra = icy && cb.attacker.def.id === 'frost' ? 1 : 0;
      const allowed = 1 + extra;
      const strong = cb.pendingWall || Math.abs(this.vx) > 16;
      if (strong && cb.wall < allowed) {
        cb.wall++; cb.pendingWall = false;
        this.vx = -this.vx * 0.55; this.vy = Math.min(this.vy, -9);
        this.hitstun = Math.max(this.hitstun, 26);
        MATCH.bounceFX(this, 'WALL BOUNCE', side);
        return;
      }
      if (strong) { this.vx = 0; this.vy = Math.max(this.vy, 2); FX.dust(this.x, this.y - 60, 6); MATCH.cam.shake(5, 6); return; }
    }
    this.vx = 0;
  }

  land(vyImpact, platform) {
    this.grounded = true; this.platform = platform;
    this.jumpsLeft = this.def.jumps; this.airdashLeft = this.def.airdashes; this.oncePerAir.clear(); this.fastfall = false;
    this.vy = 0;
    const st = this.state;
    if (st === 'air' || st === 'wallcling') { this.setState('land'); this.landLag = 3; Sound.land(); FX.dust(this.x, this.y, 4); }
    else if (st === 'airdash') { this.setState('idle'); this.slideT = 12; this.vx *= 1.15; FX.dust(this.x, this.y, 8); if (Math.abs(this.vx) > 6) FX.text(this.x, this.y - 30, 'WAVEDASH', this.fxColor, 18, 30); }
    else if (st === 'attack') {
      const m = this.move;
      if (m && m.onFrame && (m.id === 'SP_D' || m.cat === 'super')) return;   // dive specials handle landing themselves
      if (m && (m.air || m.cat === 'special' || m.cat === 'launcher')) { this.move = null; this.setState('land'); this.landLag = 6; FX.dust(this.x, this.y, 3); }
    }
    else if (st === 'dodge' && this.dodgeKind === 'air') { this.setState('land'); this.landLag = 8; }
    else if (st === 'hitstun') {
      const cb = this.combo;
      if (cb && cb.pendingGround && cb.ground < 1) {
        cb.ground++; cb.pendingGround = false;
        this.grounded = false; this.platform = null;
        this.vy = -Math.max(12, vyImpact * 0.65); this.vx *= 0.6;
        this.hitstun = Math.max(this.hitstun, 28);
        MATCH.bounceFX(this, 'GROUND BOUNCE', 0);
        return;
      }
      if (vyImpact > 6.5 || this.hardKD) {
        this.hardKD = false;
        if (this.ctrl.buffered('guard', 10) || (this.ai && this.ai.wantsTech())) {
          this.setState('getup'); this.invuln = 20; this.hitstun = 0; this.vx = (this.x < 0 ? 1 : -1) * 8;
          FX.text(this.x, this.y - 150, 'TECH', '#9fdcff', 24, 30); FX.dust(this.x, this.y, 6);
        } else {
          this.setState('knockdown'); this.knockT = 34; this.hitstun = 0; this.vx *= 0.4;
          FX.dust(this.x, this.y, 10); Sound.land();
        }
      }
    }
    else if (st === 'ko') { this.vx *= 0.5; FX.dust(this.x, this.y, 8); }
  }

  // ------------------------------------------------------------- render
  anim() {
    const p = this.grunt ? 'e_' : '';
    const t = this.stateT, st = this.state;
    const g = (a, f) => this.grunt ? gruntAnim(a, f, t) : [a, f];
    switch (st) {
      case 'idle': return g('idle', (t / 7) % 7);
      case 'walk': return g('walk', (t / 5) % 7);
      case 'run': return g('run', (t / 4) % 7);
      case 'dash': return g('dash', clamp(t / 1.3, 0, 10));
      case 'air': case 'land': {
        if (st === 'land') return g('jump', 6);
        const f = this.vy < -9 ? 1 : this.vy < -2 ? 2 : this.vy < 4 ? 3 : this.vy < 10 ? 4 : 5;
        return g('jump', f);
      }
      case 'wallcling': return g('jump', 0);
      case 'airdash': return g('dash', 3 + (t / 2) % 6);
      case 'attack': {
        const m = this.move;
        return g(m.anim, m.fr[0] + attackFrame(m.fr[1] - m.fr[0] + 1, this.moveT, m));
      }
      case 'charge': return g('heavy', 1);
      case 'guard': case 'guardstun': return g('hit', 0);
      case 'dodge': return g('dash', 2 + (t / 2) % 5);
      case 'hitstun': return this.grounded ? g('hit', Math.min(2, t / 3)) : g('knockback', 1 + Math.floor(t / 5) % 3);
      case 'knockdown': return g('getup', 0);
      case 'getup': return g('getup', Math.min(3, t / 6));
      case 'dizzy': return g('hit', 2);
      case 'grabbed': return g('hit', 1);
      case 'grabbing': return g('light', 2);
      case 'parried': return g('hit', 2);
      case 'burst': return g('special', 4);
      case 'supercine': return g('dash', 5);
      case 'ko': return this.grounded ? g('getup', 0) : g('knockback', 2);
    }
    return g('idle', 0);
  }

  // Visual-only squash, stretch and lean (never touches hitboxes). Returns [sx, sy, rot].
  juice() {
    const st = this.state, t = this.stateT, F = this.facing;
    let sx = 1, sy = 1, rot = 0;
    if (st === 'idle') sy = 1 + Math.sin(MATCH.frame * 0.07 + this.x * 0.01) * 0.012;           // breathing
    else if (st === 'run') rot = F * 0.07;
    else if (st === 'dash' || st === 'airdash') rot = F * 0.12;
    else if (st === 'air') { const k = clamp(Math.abs(this.vy) / 18, 0, 1) * 0.1; sy = 1 + k; sx = 1 - k * 0.6; }
    else if (st === 'land') { const k = 0.16 * (1 - clamp(t / 6, 0, 1)); sy = 1 - k; sx = 1 + k * 0.8; }
    else if (st === 'hitstun' && t < 8) { const k = 1 - t / 8; rot = -F * 0.16 * k; sx = 1 - 0.06 * k; sy = 1 + 0.04 * k; }
    else if (st === 'attack' && this.move) {
      const m = this.move, mt = this.moveT, h = HEAVY_CATS.has(m.cat) || (m.power || 1) >= 2 ? 1.6 : 1;
      if (mt < m.st) { const p = mt / m.st; sy = 1 - 0.05 * p * h; sx = 1 + 0.03 * p * h; rot = -F * 0.04 * p * h; }   // wind up: crouch back
      else if (mt < m.st + 3) { const q = 1 - (mt - m.st) / 3; sx = 1 + 0.08 * q * h; sy = 1 - 0.04 * q; rot = F * 0.06 * q * h; }   // strike: lunge forward
    }
    // quick squeeze when turning around instead of an instant flip
    if (this._lastFacing === undefined) this._lastFacing = F;
    if (F !== this._lastFacing) { this._lastFacing = F; this._turnAt = MATCH.frame; }
    const tt = MATCH.frame - (this._turnAt === undefined ? -99 : this._turnAt);
    if (tt < 5) sx *= 0.35 + 0.65 * tt / 5;
    return [sx, sy, rot];
  }

  draw(gx) {
    const [anim, fr] = this.anim();
    // afterimages
    for (const tr of this.trail) {
      const o = { alpha: tr.life / 14 * 0.45, scale: this.scale, glowAmt: 0.6 };
      if (!(this.skin && Skins.draw(gx, this.skin, tr.x, tr.y, tr.facing, this.color, o))) Sprites.draw(gx, tr.a, tr.fr, tr.x, tr.y, tr.facing, this.color, o);
    }
    let alpha = 1;
    if (this.state === 'dodge' && this.invuln > 0) alpha = 0.45;
    if (this.state === 'getup' && this.stateT % 4 < 2) alpha = 0.6;
    if (this.dead && this.grunt) alpha = Math.max(0, 1 - this.koT / 70);
    let ox = 0;
    if (this.state === 'charge' || this.state === 'dizzy') ox = Math.sin(MATCH.frame * 1.7) * (this.state === 'charge' ? 2 : 3);
    if (this.hitstop > 0 && this.state === 'hitstun') ox = rand(-3, 3);
    let rot = 0;
    if (this.state === 'hitstun' && !this.grounded && this.combo && this.combo.launchSpin) rot = Math.sin(this.stateT * 0.3) * 0.25;
    // aura when super is ready
    if (this.meter >= 100 && !this.dead && MATCH.frame % 3 === 0) FX.parts.push({ x: this.x + rand(-25, 25), y: this.y - rand(10, 130), vx: 0, vy: -rand(1, 3), life: 18, max: 18, color: this.fxColor, size: rand(2, 4), streak: false, grav: 0 });
    const [sx, sy, lean] = this.juice();
    const so = { alpha, scale: this.scale, flash: this.flash > 0 ? 0.7 : 0, rot: rot + lean, sx, sy };
    if (!(this.skin && Skins.draw(gx, this.skin, this.x + ox, this.y, this.facing, this.color, so))) Sprites.draw(gx, anim, fr, this.x + ox, this.y, this.facing, this.color, so);

    // state overlays
    gx.save();
    gx.globalCompositeOperation = 'lighter';
    if (this.state === 'guard' || this.state === 'guardstun') {
      gx.strokeStyle = hexToRgba(this.fxColor.length === 7 ? this.fxColor : '#3ff0ff', 0.8); gx.lineWidth = 4;
      gx.beginPath(); gx.arc(this.x + this.facing * 8, this.y - 68, 78, this.facing > 0 ? -1.2 : Math.PI - 1.2 + 0.0001, this.facing > 0 ? 1.2 : Math.PI + 1.2); gx.stroke();
    }
    if (this.parryT > 0) { gx.globalAlpha = this.parryT / 8; gx.strokeStyle = '#fff'; gx.lineWidth = 3; gx.beginPath(); gx.arc(this.x, this.y - 68, 70, 0, Math.PI * 2); gx.stroke(); }
    if (this.countering) { gx.globalAlpha = 0.5 + 0.3 * Math.sin(MATCH.frame * 0.6); gx.strokeStyle = '#ffe14a'; gx.lineWidth = 4; gx.beginPath(); gx.arc(this.x, this.y - 68, 82, 0, Math.PI * 2); gx.stroke(); }
    if (this.armorHits > 0 && this.state === 'attack' || this.state === 'charge' && this.armorHits) { gx.globalAlpha = 0.35; gx.fillStyle = '#ffb04a'; gx.beginPath(); gx.ellipse(this.x, this.y - 68, 50, 80, 0, 0, Math.PI * 2); gx.fill(); }
    gx.restore();
    if (this.frozenT > 0) {
      gx.save(); gx.globalAlpha = 0.55; gx.fillStyle = '#bff4ff'; gx.strokeStyle = '#ffffff'; gx.lineWidth = 2;
      gx.beginPath(); gx.moveTo(this.x - 45, this.y - 140); gx.lineTo(this.x + 40, this.y - 155); gx.lineTo(this.x + 52, this.y - 10); gx.lineTo(this.x - 50, this.y); gx.closePath(); gx.fill(); gx.stroke(); gx.restore();
    }
    if (this.state === 'dizzy') {
      for (let i = 0; i < 3; i++) {
        const a = MATCH.frame * 0.12 + i * 2.1;
        neonText(gx, '★', this.x + Math.cos(a) * 34, this.y - 150 + Math.sin(a) * 8, 20, '#ffe14a', 'center');
      }
    }
  }
}

// Grunt sprite rows only cover idle/walk/run/attack/hit/knockback/getup.
function gruntAnim(a, f, t) {
  switch (a) {
    case 'idle': return ['e_idle', f];
    case 'walk': return ['e_walk', f];
    case 'run': case 'dash': return ['e_run', (t / 4) % 7];
    case 'e_attack': return ['e_attack', f];
    case 'hit': return ['e_hit', Math.min(2, f)];
    case 'knockback': return ['e_knockback', Math.min(3, f)];
    case 'getup': return ['e_getup', Math.min(3, f)];
    case 'jump': return ['e_knockback', 0];
    default: return ['e_idle', 0];
  }
}

// ================================================================ projectiles
class Projectile {
  constructor(owner, o) {
    Object.assign(this, o);
    this.owner = owner; this.team = owner.team; this.age = 0; this.dead = false; this.hitList = new Set(); this.trail = [];
    this.facing = sgn(this.vx || owner.facing);
  }
  box() { return { x: this.x - this.r, y: this.y - this.r, w: this.r * 2, h: this.r * 2 }; }
  update() {
    this.age++;
    if (this.homing) {
      const t = this.owner.lockTarget() || this.owner.nearestEnemy();
      if (t) {
        const a = Math.atan2(t.y - 70 - this.y, t.x - this.x), sp = Math.hypot(this.vx, this.vy);
        const cur = Math.atan2(this.vy, this.vx);
        let d = a - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        const na = cur + clamp(d, -this.homing, this.homing);
        this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
      }
    }
    this.trail.push({ x: this.x, y: this.y }); if (this.trail.length > 8) this.trail.shift();
    this.x += this.vx; this.y += this.vy;
    const s = MATCH.stage;
    if (--this.life <= 0 || this.x < s.left - 50 || this.x > s.right + 50 || this.y > 10 || this.y < -1400) {
      this.dead = true; FX.spark(this.x, Math.min(this.y, 0), this.color, 6, 0.8);
    }
    for (const h of MATCH.hazards) {
      if (h.type === 'icewall' && h.owner.team !== this.team && Math.abs(this.x - h.x) < h.w / 2 + this.r && this.y > h.top) { this.dead = true; FX.spark(this.x, this.y, '#d8fbff', 8); }
    }
  }
  draw(g) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const c = this.color || '#3ff0ff';
    for (let i = 0; i < this.trail.length; i++) {
      const p = this.trail[i], a = i / this.trail.length;
      g.globalAlpha = a * 0.35; g.fillStyle = c;
      g.beginPath(); g.arc(p.x, p.y, this.r * a, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    if (this.kind === 'blade') {
      g.strokeStyle = c; g.lineWidth = 7; g.shadowColor = c; g.shadowBlur = 18;
      g.beginPath(); g.arc(this.x - this.facing * 10, this.y, this.r * 1.6, -1.1, 1.1); g.stroke();
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
    } else if (this.kind === 'star') {
      g.translate(this.x, this.y); g.rotate(this.age * 0.25); g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 16;
      g.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? this.r * 0.45 : this.r * 1.3, a = i * Math.PI / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill();
    } else if (this.kind === 'lance') {
      g.translate(this.x, this.y); g.rotate(Math.atan2(this.vy, this.vx)); g.fillStyle = c; g.shadowColor = '#9fdcff'; g.shadowBlur = 16;
      g.beginPath(); g.moveTo(this.r * 2.2, 0); g.lineTo(0, -this.r * 0.6); g.lineTo(-this.r * 1.8, 0); g.lineTo(0, this.r * 0.6); g.closePath(); g.fill();
    } else {
      const gr = g.createRadialGradient(this.x, this.y, 0, this.x, this.y, this.r * 1.9);
      gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(this.x, this.y, this.r * 1.9, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
}

// ==================================================================== hazards
// A hazard owns hitboxes that are resolved like attacks.
class Hazard {
  constructor(owner, type) { this.owner = owner; this.team = owner.team; this.type = type; this.age = 0; this.dead = false; this.hitList = new Set(); }
  boxes() { return []; }       // [{box, move}]
  update() { this.age++; }
  draw() {}
}
class Pillar extends Hazard {
  constructor(owner, x, delay, move, style) { super(owner, 'pillar'); this.x = x; this.delay = delay; this.move = M('PILLAR', Object.assign({ cat: 'special', stun: 10, power: 2.5, hitstop: 10 }, move)); this.style = style; }
  update() { this.age++; if (this.age === this.delay) { MATCH.cam.shake(5, 8); FX.spark(this.x, -10, this.owner.fxColor, 16, 1.4); Sound.hit(2); } if (this.age > this.delay + 16) this.dead = true; }
  boxes() { return this.age >= this.delay && this.age < this.delay + 8 ? [{ box: { x: this.x - 36, y: -250, w: 72, h: 250 }, move: this.move }] : []; }
  draw(g) {
    const c = this.style === 'ice' ? '#bff4ff' : this.owner.fxColor;
    g.save(); g.globalCompositeOperation = 'lighter';
    if (this.age < this.delay) {
      g.globalAlpha = 0.4 + 0.4 * Math.sin(this.age * 0.8); g.strokeStyle = c; g.lineWidth = 3;
      g.beginPath(); g.ellipse(this.x, 0, 40, 9, 0, 0, Math.PI * 2); g.stroke();
    } else {
      const k = this.age - this.delay, hgt = Math.min(250, k * 60) * (k > 10 ? Math.max(0, 1 - (k - 10) / 6) : 1);
      g.globalAlpha = 0.85; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 24;
      if (this.style === 'ice') { g.beginPath(); g.moveTo(this.x - 34, 0); g.lineTo(this.x - 12, -hgt); g.lineTo(this.x + 6, -hgt * 0.85); g.lineTo(this.x + 34, 0); g.closePath(); g.fill(); }
      else for (let i = 0; i < 6; i++) g.fillRect(this.x - 30 + (i % 2) * 14, -hgt * (i + 1) / 6, 46 - (i % 3) * 8, hgt / 6 - 3);
    }
    g.restore();
  }
}
class Shockwave extends Hazard {
  constructor(owner, x, vx, life, move) { super(owner, 'wave'); this.x = x; this.vx = vx; this.life = life; this.move = move; }
  update() { this.age++; this.x += this.vx; if (this.age > this.life || this.x < MATCH.stage.left || this.x > MATCH.stage.right) this.dead = true; if (this.age % 3 === 0) FX.dust(this.x, 0, 2, hexToRgba('#ffb04a', 0.6)); }
  boxes() { return [{ box: { x: this.x - 32, y: -70, w: 64, h: 70 }, move: this.move }]; }
  draw(g) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = this.owner.fxColor; g.shadowColor = this.owner.fxColor; g.shadowBlur = 20;
    g.globalAlpha = 0.8 * (1 - this.age / this.life);
    g.beginPath(); g.moveTo(this.x - 36, 0); g.quadraticCurveTo(this.x, -95, this.x + 36 * sgn(this.vx), 0); g.closePath(); g.fill(); g.restore();
  }
}
class Burst extends Hazard {
  constructor(owner, x, y, r, move) {
    super(owner, 'burst'); this.x = x; this.y = y; this.r = r; this.move = M('BURST', Object.assign({ cat: 'special', stun: 10, power: 3, hitstop: 12 }, move));
    FX.ring(x, y, owner.fxColor, 10, r * 1.4, 24, 12); FX.spark(x, y, owner.fxColor, 26, 2); MATCH.cam.shake(10, 12); Sound.hit(3);
  }
  update() { this.age++; if (this.age > 5) this.dead = true; }
  boxes() { return [{ box: { x: this.x - this.r, y: this.y - this.r, w: this.r * 2, h: this.r * 2 }, move: this.move }]; }
}
class Satellite extends Hazard {
  constructor(owner) { super(owner, 'satellite'); this.x = owner.x; this.y = owner.y - 190; this.shots = 0; }
  update() {
    this.age++;
    const o = this.owner;
    this.x = lerp(this.x, o.x - o.facing * 50, 0.08); this.y = lerp(this.y, o.y - 200 + Math.sin(this.age * 0.1) * 12, 0.08);
    if ((this.age === 45 || this.age === 85) && !o.dead) {
      const t = o.lockTarget() || o.nearestEnemy();
      if (t) {
        const a = Math.atan2(t.y - 70 - this.y, t.x - this.x);
        MATCH.addProjectile(new Projectile(o, { x: this.x, y: this.y, vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, r: 14, life: 80, color: o.fxColor, kind: 'star', homing: 0.05,
          move: M('SATELLITE', { name: 'Satellite Shot', cat: 'special', dmg: 35, hs: 22, kb: [3, -7], stun: 5, power: 1.2 }) }));
        Sound.projectile();
      }
    }
    if (this.age > 110) this.dead = true;
  }
  draw(g) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(this.x, this.y); g.rotate(this.age * 0.08);
    g.strokeStyle = this.owner.fxColor; g.lineWidth = 3; g.shadowColor = this.owner.fxColor; g.shadowBlur = 16;
    g.beginPath(); g.arc(0, 0, 16, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(-28, 0); g.lineTo(28, 0); g.moveTo(0, -28); g.lineTo(0, 28); g.stroke(); g.restore();
  }
}
class GravityWell extends Hazard {
  constructor(owner, x, y) { super(owner, 'well'); this.x = x; this.y = y; this.move = M('WELL', { name: 'Gravity Well', cat: 'special', dmg: 12, hs: 22, kb: [0, -1], stun: 3, hitstop: 2, power: 0.8 }); }
  update() {
    this.age++;
    for (const e of MATCH.enemiesOf(this.owner)) {
      const dx = this.x - e.x, dy = this.y - (e.y - 60), d = Math.hypot(dx, dy);
      if (d < 320 && d > 10 && !e.dead) {
        const k = e.inCombo() ? 0.09 : 0.035;
        e.vx += dx / d * k * 10; e.vy += dy / d * k * 10 * (e.grounded ? 0 : 1);
        if (e.inCombo()) { e.vx *= 0.9; e.vy *= 0.9; }
      }
    }
    if (this.age % 16 === 0) this.hitList.clear();
    if (this.age > 110) this.dead = true;
  }
  boxes() { return [{ box: { x: this.x - 60, y: this.y - 60, w: 120, h: 120 }, move: this.move }]; }
  draw(g) {
    g.save(); g.globalCompositeOperation = 'lighter';
    const c = this.owner.fxColor, a = Math.min(1, (110 - this.age) / 20);
    for (let i = 0; i < 4; i++) {
      g.globalAlpha = 0.5 * a; g.strokeStyle = c; g.lineWidth = 3;
      g.beginPath(); g.arc(this.x, this.y, 30 + ((this.age * 3 + i * 40) % 160), 0, Math.PI * 2); g.stroke();
    }
    const gr = g.createRadialGradient(this.x, this.y, 0, this.x, this.y, 50);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(this.x, this.y, 50, 0, Math.PI * 2); g.fill(); g.restore();
  }
}
class IceWall extends Hazard {
  constructor(owner, x) { super(owner, 'icewall'); this.x = clamp(x, MATCH.stage.left + 120, MATCH.stage.right - 120); this.w = 36; this.top = -290; FX.spark(this.x, -100, '#bff4ff', 20, 1.4); Sound.parry(); }
  update() { this.age++; if (this.age > 220) this.dead = true; }
  draw(g) {
    const grow = Math.min(1, this.age / 8), fade = Math.min(1, (220 - this.age) / 25);
    g.save(); g.globalAlpha = 0.75 * fade; g.fillStyle = 'rgba(190,240,255,0.55)'; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
    g.shadowColor = '#9fdcff'; g.shadowBlur = 22;
    const h = -this.top * grow;
    g.beginPath(); g.moveTo(this.x - 20, 0); g.lineTo(this.x - 16, -h); g.lineTo(this.x + 4, -h - 18); g.lineTo(this.x + 20, -h + 6); g.lineTo(this.x + 18, 0); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
}
// Echo's clone repeats every move Echo starts (within its recording window) 24 frames later.
class EchoClone extends Hazard {
  constructor(owner) { super(owner, 'echo'); this.x = owner.x; this.y = owner.y; this.facing = owner.facing; this.queue = []; this.cur = null; this.t = 0; FX.ring(this.x, this.y - 70, owner.fxColor, 80, 10, 16, 4); }
  record(m) { if (this.age < 70 && m.box && !m.grab && m.cat !== 'super' && m.cat !== 'special') this.queue.push({ m, at: this.age + 24 }); }
  update() {
    this.age++;
    if (!this.cur && this.queue.length && this.queue[0].at <= this.age) {
      this.cur = this.queue.shift().m; this.t = 0; this.hitList.clear();
      const tg = this.owner.lockTarget(); if (tg) this.facing = tg.x >= this.x ? 1 : -1;
    }
    if (this.cur) { this.t++; const m = this.cur; if (m.multi && this.t >= m.st && (this.t - m.st) % m.multi === 0) this.hitList.clear(); if (this.t >= m.st + m.ac + m.rc) this.cur = null; }
    if (this.age > 170 && !this.cur) this.dead = true;
  }
  boxes() {
    const m = this.cur;
    if (!m || this.t < m.st || this.t >= m.st + m.ac) return [];
    const [ox, oy, bw, bh] = m.box;
    return [{ box: { x: this.facing > 0 ? this.x + ox : this.x - ox - bw, y: this.y + oy, w: bw, h: bh }, move: Object.assign({}, m, { id: 'ECHO_' + m.id, name: 'Echo ' + m.name, dmg: m.dmg * 0.7 }) }];
  }
  draw(g) {
    const m = this.cur;
    let anim = 'idle', fr = (this.age / 7) % 7;
    if (m) { const n = m.fr[1] - m.fr[0] + 1; anim = m.anim; fr = m.fr[0] + Math.min(n - 1, Math.floor(this.t / (m.st + m.ac + m.rc) * n)); }
    const a = 0.45 * Math.min(1, (190 - this.age) / 30);
    Sprites.draw(g, anim, fr, this.x, this.y, this.facing, this.owner.color, { alpha: a, scale: this.owner.scale });
  }
}
