'use strict';
// =====================================================================
//  NEON CLASH — CPU opponents, training dummies, shade minions
// =====================================================================

// Combo routes as tokens. J = jump cancel, D = dash cancel, A* = aerials.
const AI_GROUND_PLANS = [
  /* L1 */[['L', 'L', 'L'], ['L', 'L'], ['K']],
  /* L2 */[['L', 'L', 'L'], ['L', 'L', 'K'], ['DL', 'UK'], ['L', 'S']],
  /* L3 */[['L', 'L', 'UK', 'J', 'AL', 'AL', 'AK'], ['L', 'K', 'S'], ['DL', 'UK', 'J', 'AL', 'AL', 'ADK'], ['L', 'L', 'G']],
  /* L4 */[['L', 'L', 'K', 'D', 'L', 'UK', 'J', 'AL', 'AL', 'AUK', 'J', 'AL', 'ADK'], ['G'], ['L', 'UL', 'J', 'AL', 'AL', 'AK'], ['K', 'US', 'J', 'AL', 'ADK']],
  /* L5 */[['L', 'L', 'UK', 'J', 'AL', 'D', 'AL', 'AUK', 'J', 'AL', 'AL', 'AK', 'S'], ['K', 'US', 'J', 'AL', 'AL', 'ADK', 'DK'], ['DL', 'UK', 'J', 'AL', 'AL', 'RS', 'AL', 'AL', 'AUK', 'J', 'AL', 'ADK'], ['G']],
];
const AI_AIR_PLANS = [['AL', 'AL', 'AK'], ['AL', 'AL', 'AUK', 'J', 'AL', 'ADK'], ['AL', 'D', 'AL', 'AK'], ['AK', 'S']];

class AI {
  constructor(f, level) {
    this.f = f; this.level = level; this.plan = null; this.step = 0; this.wait = 0;
    this.react = 20; this.defCool = 30; this.blockT = 0; this.parryAt = null; this.pressT = {};
    this.dummy = null; this.grunt = false; this.cool = 30;
  }
  get L() { return clamp(Math.round(this.level), 1, 5); }

  wantsTech() {
    if (this.dummy) { const t = MATCH.training.tech; return t === 'always' || (t === 'random' && Math.random() < 0.5); }
    return Math.random() < [0.1, 0.25, 0.45, 0.6, 0.75][this.L - 1];
  }
  wantsResetTech() {
    if (this.dummy && this.dummy !== 'cpu') { const t = MATCH.training.tech; return t === 'always' ? Math.random() < 0.15 : t === 'random' ? Math.random() < 0.025 : false; }
    return Math.random() < 0.012 * this.L;
  }

  press(b) { if (this.pressT[b] === MATCH.frame - 1) return; this.f.ctrl.set(b, true); this.pressT[b] = MATCH.frame; }
  hold(b) { this.f.ctrl.set(b, true); }
  dir(x) { if (x < 0) this.hold('left'); else if (x > 0) this.hold('right'); }

  think(m) {
    const f = this.f;
    f.ctrl.clear();
    if (f.dead || m.state !== 'fight') return;
    if (this.dummy && this.dummy !== 'cpu') return this.dummyThink(m);
    if (this.grunt) return this.gruntThink(m);
    const t = f.lockTarget() || f.nearestEnemy();
    if (!t) return;
    if (!f.lockTarget()) { f.lock = t; f.lockT = 200; }
    const L = this.L;
    const dx = t.x - f.x, adx = Math.abs(dx), dy = t.y - f.y, toward = sgn(dx);

    // ---- being hit
    if (f.state === 'hitstun') {
      if (f.meter >= 50 && f.combo && f.combo.hits >= 10 - L && Math.random() < 0.025 * L) { this.hold('guard'); this.press('special'); }
      return;
    }
    if (f.state === 'grabbed') { if (Math.random() < 0.07 * L) this.press('grab'); return; }
    if (f.state === 'grabbing') { if (L >= 3) this.hold('up'); else this.press('light'); return; }
    if (['knockdown', 'getup', 'dizzy', 'parried', 'burst', 'supercine', 'ko'].includes(f.state)) return;

    // ---- defense
    if (this.defCool > 0) this.defCool--;
    const threat = t.state === 'attack' && t.move && !t.move.noHitbox && t.moveT < t.move.st && adx < 300 && Math.abs(dy) < 220 && sgn(-dx) === t.facing;
    const proj = m.projectiles.find(p => p.team !== f.team && Math.abs(p.x - f.x) < 240 && sgn(f.x - p.x) === sgn(p.vx) && Math.abs(p.y - (f.y - 70)) < 110);
    if ((threat || proj) && this.defCool <= 0 && !(this.plan && f.state === 'attack')) {
      this.defCool = [40, 30, 22, 16, 12][L - 1];
      const r = Math.random();
      // Total chance to defend climbs evenly: 25% / 40% / 55% / 70% / 85%
      const pParry = [0.02, 0.06, 0.12, 0.2, 0.28][L - 1], pDodge = [0.05, 0.09, 0.13, 0.17, 0.21][L - 1];
      const pCounter = [0.01, 0.03, 0.05, 0.07, 0.09][L - 1], pBlock = [0.17, 0.22, 0.25, 0.26, 0.27][L - 1];
      if (r < pParry && threat) this.parryAt = t;
      else if (r < pParry + pDodge) { this.hold('guard'); if (f.grounded) this.dir(-toward); else this.hold('up'); this.f.ctrl.buf.guard = -999; this.press('guard'); return; }
      else if (r < pParry + pDodge + pCounter && f.grounded && threat) { this.press('counter'); return; }
      else if (r < pParry + pDodge + pCounter + pBlock && f.grounded) this.blockT = 22;
      else if (proj && f.grounded && Math.random() < 0.4) { this.press('jump'); return; }
    }
    if (this.parryAt) {
      const a = this.parryAt;
      if (a.state === 'attack' && a.move && a.moveT >= a.move.st - 5) { this.press('guard'); this.parryAt = null; }
      else if (a.state !== 'attack') this.parryAt = null;
      return;
    }
    if (this.blockT > 0) { this.blockT--; this.hold('guard'); return; }

    // ---- combo plan
    if (this.plan && this.runPlan(t)) return;
    if (f.state === 'attack' || f.state === 'charge' || f.state === 'dodge') return;

    // super when it will connect
    if (f.meter >= 100 && adx < 260 && Math.abs(dy) < 100 && Math.random() < 0.01 * L && f.grounded) { this.press('super'); return; }

    const zoner = ['nova', 'volt', 'frost', 'zephyr'].includes(f.def.id);
    if (t.state === 'knockdown') { if (adx > 150) this.dir(toward); else if (Math.random() < 0.04 * L) { this.hold('down'); this.press(Math.random() < 0.5 ? 'heavy' : 'light'); } return; }

    if (adx > 420) {
      if (zoner && f.grounded && Math.random() < 0.012 * L) { this.press('special'); return; }
      this.dir(toward);
      if (f.grounded && Math.random() < 0.02 * L) this.press('dash');
      else if (f.grounded && Math.random() < 0.006) this.press('jump');
      return;
    }
    if (adx > 140 || Math.abs(dy) > 140) {
      if (!t.grounded && dy < -120 && f.grounded && adx < 260 && Math.random() < 0.05 * L) { this.press('jump'); return; }
      if (!f.grounded && Math.abs(dy) < 160 && adx < 240 && Math.random() < 0.1 * L) { this.startPlan(pick(AI_AIR_PLANS)); return; }
      this.dir(toward);
      if ((f.state === 'run' || f.state === 'dash') && adx < 230 && Math.random() < 0.03 + 0.05 * L) { this.press(Math.random() < 0.6 ? 'light' : 'heavy'); return; }
      const r = Math.random();
      if (r < 0.012 * L && f.grounded) this.press('dash');
      else if (r < 0.018 * L && f.grounded) this.press('jump');
      else if (r < 0.024 * L && zoner) this.press('special');
      return;
    }
    // ---- close range
    f.faceToward(t);
    if (this.react > 0) { this.react--; return; }
    this.react = [26, 20, 15, 11, 8][L - 1] + randi(0, 6);
    const r = Math.random(), pGrab = [0.05, 0.07, 0.09, 0.11, 0.13][L - 1], pWait = [0.04, 0.06, 0.08, 0.10, 0.12][L - 1];
    if (r < pGrab && f.grounded) { this.press('grab'); return; }
    if (r < pGrab + pWait && f.grounded) { this.blockT = 14; return; }
    this.startPlan(f.grounded ? pick(AI_GROUND_PLANS[L - 1]) : pick(AI_AIR_PLANS));
  }

  startPlan(p) { this.plan = p; this.step = 0; this.wait = 0; this.runPlan(this.f.lockTarget() || this.f.nearestEnemy()); }

  runPlan(t) {
    const f = this.f, plan = this.plan;
    if (!plan || this.step >= plan.length) { this.plan = null; return false; }
    const tok = plan[this.step], prev = plan[this.step - 1];
    if (f.state === 'grabbing') { this.hold(this.L >= 3 ? 'up' : 'right'); return true; }
    if (f.state === 'attack') {
      if (f.cancelOK) {
        if (this.wait-- > 0) return true;
        this.exec(tok, t); this.step++; this.wait = [8, 6, 4, 2, 1][this.L - 1];
        return true;
      }
      const m = f.move;
      if (m && f.moveT > m.st + m.ac + 1) {
        if (m.chain && tok === 'L') { this.exec(tok, t); this.step++; return true; }
        this.plan = null; return false;
      }
      return true;
    }
    const actionable = ACTIONABLE.has(f.state) || f.state === 'dash' || f.state === 'airdash';
    if (this.step === 0 || prev === 'J' || prev === 'D') {
      if ((prev === 'J' && f.stateT < 3) || (prev === 'D' && f.state === 'airdash' && f.airdashT < 4)) return true;
      if (actionable) { this.exec(tok, t); this.step++; return true; }
      return true;
    }
    this.plan = null; return false;
  }

  exec(tok, t) {
    const dx = t ? t.x - this.f.x : 0;
    switch (tok) {
      case 'L': case 'AL': this.press('light'); break;
      case 'UL': this.hold('up'); this.press('light'); break;
      case 'DL': this.hold('down'); this.press('light'); break;
      case 'K': case 'AK': this.press('heavy'); break;
      case 'UK': case 'AUK': this.hold('up'); this.press('heavy'); break;
      case 'DK': case 'ADK': this.hold('down'); this.press('heavy'); break;
      case 'S': this.press('special'); break;
      case 'US': this.hold('up'); this.press('special'); break;
      case 'DS': this.hold('down'); this.press('special'); break;
      case 'RS': this.hold('down'); this.press('light'); break;
      case 'G': this.press('grab'); break;
      case 'J': this.dir(sgn(dx) * (Math.abs(dx) > 60 ? 1 : 0)); this.press('jump'); break;
      case 'D': this.press('dash'); break;
    }
  }

  // Training dummy behaviours
  dummyThink(m) {
    const f = this.f, p = m.p1;
    if (f.state === 'grabbed' || f.state === 'hitstun') return;
    if (ACTIONABLE.has(f.state) && f.grounded) f.faceToward(p);
    switch (this.dummy) {
      case 'guard': if (f.grounded) this.hold('guard'); break;
      case 'jump': if (f.grounded && ACTIONABLE.has(f.state) && f.stateT > 6) this.press('jump'); break;
      case 'parry': {
        if (p.state === 'attack' && p.move && !p.move.noHitbox && p.moveT === Math.max(0, p.move.st - 3) && Math.abs(p.x - f.x) < 300) this.press('guard');
        break;
      }
    }
  }

  gruntThink(m) {
    const f = this.f;
    if (['hitstun', 'knockdown', 'getup', 'grabbed', 'dizzy', 'ko', 'parried'].includes(f.state)) return;
    const t = f.nearestEnemy();
    if (!t) return;
    const dx = t.x - f.x, adx = Math.abs(dx), toward = sgn(dx);
    if (this.cool > 0) this.cool--;
    for (const o of m.fighters) if (o !== f && o.grunt && !o.dead && Math.abs(o.x - f.x) < 50 && Math.abs(o.y - f.y) < 50) { this.dir(f.x < o.x ? -1 : 1); return; }
    if (f.state === 'attack') return;
    if (adx > 95 || Math.abs(t.y - f.y) > 120) {
      this.dir(toward);
      if (adx > 450 && f.grounded && Math.random() < 0.02) this.press('dash');
      if (t.y - f.y < -150 && f.grounded && Math.random() < 0.01 * this.L) this.press('jump');
    } else {
      f.faceToward(t);
      if (this.cool <= 0 && Math.random() < 0.03 + 0.012 * this.L) { this.press('light'); this.cool = 55 - this.L * 6; }
      else if (Math.random() < 0.01) this.dir(-toward);
    }
  }
}
