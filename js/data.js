'use strict';
// =====================================================================
//  NEON CLASH — data: moves, characters, challenges, ranks, progression
// =====================================================================
//
// Move fields (frames at 60fps):
//   st/ac/rc   startup / active / recovery
//   box        [forward offset, y from feet (negative = up), w, h]
//   kb         [x (along facing), y (negative = up)]
//   dmg hs     damage, hitstun      stun  dizzy-gauge build
//   flags      launch wallBounce groundBounce otg carry reset air ground grab unblockable smashable
//   multi      re-hit every N active frames
//   hooks      onStart(f) onFrame(f, t) onGrab(f, v)
//   airVariant overrides merged in when the move is started airborne

function M(id, o) {
  return Object.assign({
    id, name: id, anim: 'light', fr: [0, 3], st: 5, ac: 3, rc: 10, dmg: 30, hs: 16, kb: [2, 0], box: [20, -110, 60, 40],
    stun: 5, hitstop: 5, power: 1, cat: 'normal',
  }, o);
}

// ---------------------------------------------------------- shared moveset
const BASE_MOVES = {
  // ---- ground lights (3-hit chain) + directional lights
  L1: M('L1', { name: 'Jab', fr: [0, 3], st: 4, ac: 3, rc: 9, dmg: 30, hs: 17, kb: [2, 0], box: [18, -110, 62, 42], stun: 4, cat: 'light', chain: 'L2' }),
  L2: M('L2', { name: 'Cross', fr: [4, 7], st: 5, ac: 3, rc: 10, dmg: 34, hs: 18, kb: [2.5, 0], box: [20, -105, 66, 42], stun: 4, cat: 'light', chain: 'L3' }),
  L3: M('L3', { name: 'Spin Kick', fr: [8, 13], st: 6, ac: 4, rc: 15, dmg: 50, hs: 21, kb: [7, -4], box: [18, -115, 78, 52], stun: 6, cat: 'light', slash: true, hitstop: 7 }),
  UL: M('UL', { name: 'Rising Jab', anim: 'launcher', fr: [0, 4], st: 5, ac: 4, rc: 14, dmg: 40, hs: 24, kb: [1.5, -12], box: [5, -175, 62, 105], stun: 5, cat: 'light' }),
  DL: M('DL', { name: 'Sweep', anim: 'dash', fr: [1, 3], st: 6, ac: 4, rc: 16, dmg: 40, hs: 26, kb: [3, -8], box: [14, -48, 82, 44], stun: 6, otg: true, cat: 'light' }),
  // ---- heavies (hold through startup to charge into a Smash)
  K: M('K', { name: 'Breaker', anim: 'heavy', fr: [0, 5], st: 9, ac: 4, rc: 18, dmg: 80, hs: 25, kb: [13, -4], box: [20, -125, 92, 72], stun: 10, wallBounce: true, smashable: 'SMASH_S', cat: 'heavy', slash: true, hitstop: 9, power: 2.2 }),
  LAUNCH: M('LAUNCH', { name: 'Launcher', anim: 'launcher', fr: [0, 7], st: 8, ac: 4, rc: 17, dmg: 60, hs: 34, kb: [1, -21], box: [2, -185, 72, 160], stun: 8, launch: true, smashable: 'SMASH_U', cat: 'launcher', hitstop: 8, power: 2 }),
  CRASH: M('CRASH', { name: 'Crash Kick', anim: 'heavy', fr: [2, 5], st: 10, ac: 4, rc: 19, dmg: 70, hs: 30, kb: [2, 11], box: [18, -110, 84, 112], stun: 8, groundBounce: true, otg: true, smashable: 'SMASH_D', cat: 'heavy', hitstop: 9, power: 2.2 }),
  SMASH_S: M('SMASH_S', { name: 'Side Smash', anim: 'heavy', fr: [2, 5], st: 4, ac: 5, rc: 26, dmg: 130, hs: 34, kb: [21, -7], box: [18, -135, 115, 85], stun: 18, wallBounce: true, cat: 'smash', slash: true, hitstop: 13, power: 3.5 }),
  SMASH_U: M('SMASH_U', { name: 'Up Smash', anim: 'launcher', fr: [2, 7], st: 4, ac: 5, rc: 26, dmg: 120, hs: 42, kb: [0, -27], box: [-25, -215, 95, 200], stun: 16, launch: true, cat: 'smash', hitstop: 12, power: 3.5 }),
  SMASH_D: M('SMASH_D', { name: 'Down Smash', anim: 'heavy', fr: [3, 5], st: 4, ac: 5, rc: 26, dmg: 110, hs: 38, kb: [5, -18], box: [-100, -64, 200, 64], stun: 16, otg: true, launch: true, cat: 'smash', hitstop: 12, power: 3.2 }),
  // ---- dash attacks
  DASH_L: M('DASH_L', { name: 'Rush Strike', anim: 'run', fr: [2, 5], st: 4, ac: 7, rc: 14, dmg: 45, hs: 22, kb: [9, -5], box: [15, -115, 72, 62], stun: 6, cat: 'dash', onFrame(f, t) { if (t < 11) f.vx = f.facing * 12; } }),
  DASH_K: M('DASH_K', { name: 'Rising Knee', anim: 'launcher', fr: [2, 6], st: 6, ac: 5, rc: 20, dmg: 70, hs: 30, kb: [8, -17], box: [10, -160, 70, 120], stun: 8, launch: true, cat: 'dash', hitstop: 8, power: 2, onFrame(f, t) { if (t < 11) f.vx = f.facing * 10; } }),
  // ---- aerials
  AIR_L1: M('AIR_L1', { name: 'Air Jab', anim: 'air', fr: [0, 3], st: 4, ac: 3, rc: 9, dmg: 30, hs: 19, kb: [2, -4.5], box: [14, -125, 70, 62], stun: 4, air: true, carry: true, cat: 'air', chain: 'AIR_L2' }),
  AIR_L2: M('AIR_L2', { name: 'Air Combo', anim: 'air', fr: [3, 6], st: 5, ac: 4, rc: 10, dmg: 35, hs: 21, kb: [3, -5], box: [14, -125, 74, 66], stun: 4, air: true, carry: true, cat: 'air', slash: true }),
  AIR_K: M('AIR_K', { name: 'Meteor Arc', anim: 'air', fr: [2, 6], st: 8, ac: 4, rc: 16, dmg: 70, hs: 26, kb: [14, -6], box: [14, -135, 96, 82], stun: 9, air: true, wallBounce: true, cat: 'air', slash: true, hitstop: 9, power: 2.2 }),
  AIR_UK: M('AIR_UK', { name: 'Sky Launcher', anim: 'launcher', fr: [3, 6], st: 7, ac: 4, rc: 15, dmg: 60, hs: 30, kb: [1, -18], box: [0, -205, 74, 115], stun: 8, air: true, launch: true, cat: 'launcher', power: 2 }),
  AIR_DK: M('AIR_DK', { name: 'Spike', anim: 'air', fr: [4, 6], st: 9, ac: 4, rc: 18, dmg: 80, hs: 30, kb: [2, 18], box: [-5, -95, 88, 98], stun: 9, air: true, groundBounce: true, otg: true, cat: 'air', hitstop: 11, power: 2.8, onHitSelf(f) { f.vy = -7; } }),
  RESET: M('RESET', { name: 'Reset Kick', anim: 'air', fr: [1, 3], st: 5, ac: 3, rc: 12, dmg: 22, hs: 14, kb: [2, -9], box: [10, -120, 70, 66], stun: 2, air: true, reset: true, cat: 'air' }),
  // ---- grabs & throws
  GRAB: M('GRAB', { name: 'Grab', anim: 'light', fr: [0, 2], st: 5, ac: 3, rc: 24, box: [5, -125, 56, 100], grab: true, unblockable: true, ground: true, cat: 'grab' }),
  AIR_GRAB: M('AIR_GRAB', { name: 'Air Grab', anim: 'air', fr: [0, 2], st: 5, ac: 4, rc: 20, box: [5, -135, 60, 110], grab: true, unblockable: true, air: true, cat: 'grab' }),
  THROW_F: M('THROW_F', { name: 'Forward Throw', anim: 'heavy', fr: [3, 5], dmg: 70, hs: 30, kb: [15, -6], wallBounce: true, cat: 'throw', power: 2.4, hitstop: 10 }),
  THROW_B: M('THROW_B', { name: 'Back Throw', anim: 'heavy', fr: [3, 5], dmg: 75, hs: 30, kb: [14, -8], wallBounce: true, cat: 'throw', power: 2.4, hitstop: 10 }),
  THROW_U: M('THROW_U', { name: 'Up Throw', anim: 'launcher', fr: [3, 7], dmg: 55, hs: 36, kb: [0, -22], launch: true, cat: 'throw', power: 2.2, hitstop: 10 }),
  THROW_D: M('THROW_D', { name: 'Down Throw', anim: 'heavy', fr: [4, 5], dmg: 60, hs: 32, kb: [1, 12], groundBounce: true, cat: 'throw', power: 2.4, hitstop: 10 }),
  // ---- counters & super
  COUNTER: M('COUNTER', { name: 'Counter', anim: 'special', fr: [1, 1], st: 2, ac: 0, rc: 34, noHitbox: true, counterStance: { from: 2, to: 24, strike: 'COUNTER_STRIKE' }, cat: 'counter' }),
  COUNTER_STRIKE: M('COUNTER_STRIKE', { name: 'Counter Strike', anim: 'heavy', fr: [3, 5], st: 2, ac: 5, rc: 16, dmg: 90, hs: 42, kb: [4, -19], box: [0, -150, 110, 140], stun: 15, launch: true, cat: 'counter', slash: true, hitstop: 12, power: 3 }),
  SUPER: M('SUPER', { name: 'Neon Overdrive', anim: 'dash', fr: [3, 8], st: 8, ac: 14, rc: 24, dmg: 40, hs: 70, kb: [2, -2], box: [10, -140, 100, 120], stun: 0, cat: 'super', unblockable: false, power: 3, invuln: [0, 10], onFrame(f, t) { if (t >= 8 && t < 22) f.vx = f.facing * 22; } }),
  // ---- grunt (red shade minions)
  G_ATK: M('G_ATK', { name: 'Shade Swipe', anim: 'e_attack', fr: [0, 5], st: 13, ac: 4, rc: 20, dmg: 45, hs: 16, kb: [6, -3], box: [15, -115, 70, 60], stun: 5, cat: 'heavy', slash: true }),
};

// ---------------------------------------------------- special-move helpers
function shoot(f, o) {
  const ang = o.ang || 0;
  const sp = o.speed || 14;
  MATCH.addProjectile(new Projectile(f, {
    x: f.x + f.facing * (o.ox || 55), y: f.y + (o.oy || -95),
    vx: Math.cos(ang) * sp * f.facing, vy: Math.sin(ang) * sp + (o.vy || 0),
    r: o.r || 20, life: o.life || 90, color: o.color || f.color,
    move: M(o.id || 'PROJ', Object.assign({ cat: 'special', dmg: 50, hs: 22, kb: [5, -5], stun: 6, hitstop: 6, power: 1.5 }, o.move || {})),
    homing: o.homing || 0, freeze: o.freeze, kind: o.kind || 'orb',
  }));
  Sound.projectile();
}
function targetOrAhead(f, ahead, range = 520) {
  const t = f.lockTarget();
  if (t && Math.abs(t.x - f.x) < range) return t.x;
  return f.x + f.facing * ahead;
}

// Each character's specials. Moves are cloned per fighter so hooks can keep state on the fighter.
const SPECIALS = {
  volt: {
    SP_N: M('SP_N', { name: 'Energy Strike', anim: 'special', fr: [0, 8], st: 15, ac: 0, rc: 16, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 13) shoot(f, { speed: 15, r: 24, move: { name: 'Energy Strike', dmg: 70, hs: 28, kb: [7, -7] } }); },
      airVariant: { name: 'Air Energy Strike', onFrame(f, t) { if (t === 13) shoot(f, { speed: 15, ang: 0.45, r: 22, move: { name: 'Air Energy Strike', dmg: 60, hs: 26, kb: [5, 6], groundBounce: true } }); } } }),
    SP_U: M('SP_U', { name: 'Rising Volt', anim: 'launcher', fr: [2, 7], st: 4, ac: 16, rc: 20, multi: 5, dmg: 28, hs: 26, kb: [1.5, -13], box: [0, -175, 72, 155], launch: true, invuln: [0, 9], oncePerAir: true, cat: 'special', power: 1.6,
      onFrame(f, t) { if (t === 4) { f.vy = -17; f.vx = f.facing * 3; } } }),
    SP_D: M('SP_D', { name: 'Volt Slide', anim: 'dash', fr: [2, 6], st: 6, ac: 12, rc: 16, dmg: 60, hs: 30, kb: [4, -14], box: [10, -60, 80, 60], launch: true, otg: true, cat: 'special',
      onFrame(f, t) { if (t >= 6 && t < 18) f.vx = f.facing * 16; },
      airVariant: { name: 'Volt Dive', box: [0, -80, 80, 90], kb: [3, 14], launch: false, groundBounce: true, power: 2.4, hitstop: 10,
        onFrame(f, t) { if (t >= 6) { f.vx = f.facing * 12; f.vy = 17; if (f.grounded) f.endMoveEarly(14); } } } }),
  },
  blaze: {
    SP_N: M('SP_N', { name: 'Flame Rush', anim: 'dash', fr: [2, 7], st: 5, ac: 10, rc: 14, dmg: 55, hs: 22, kb: [6, -5], box: [15, -120, 75, 70], selfChain: 3, cat: 'special', slash: true,
      onFrame(f, t) { if (t >= 5 && t < 15) { f.vx = f.facing * 18; if (!f.grounded) f.vy = 0; } } }),
    SP_U: M('SP_U', { name: 'Phoenix Kick', anim: 'launcher', fr: [2, 7], st: 5, ac: 20, rc: 18, multi: 4, dmg: 18, hs: 22, kb: [1, -11], box: [0, -180, 80, 160], launch: true, oncePerAir: true, invuln: [0, 6], cat: 'special',
      onFrame(f, t) { if (t === 5) { f.vy = -15; f.vx = f.facing * 2; } } }),
    SP_D: M('SP_D', { name: 'Ember Drop', anim: 'air', fr: [4, 6], st: 8, ac: 40, rc: 14, dmg: 70, hs: 28, kb: [2, 16], box: [-10, -70, 90, 80], groundBounce: true, otg: true, cat: 'special', power: 2.4,
      onStart(f) { if (f.grounded) { f.vy = -11; f.grounded = false; } },
      onFrame(f, t) {
        if (t >= 8) { f.vx = f.facing * 3; f.vy = 24; }
        if (t > 9 && f.grounded) { quake(f, f.x, 12, 30, { name: 'Ember Wave', dmg: 45, hs: 26, kb: [3, -12], launch: true, otg: true }); f.endMoveEarly(14); }
      } }),
  },
  titan: {
    SP_N: M('SP_N', { name: 'Quake Punch', anim: 'heavy', fr: [0, 5], st: 16, ac: 5, rc: 24, dmg: 120, hs: 32, kb: [18, -6], box: [20, -130, 112, 82], armor: [0, 16], wallBounce: true, cat: 'special', slash: true, power: 3.2, hitstop: 12 }),
    SP_U: M('SP_U', { name: 'Titan Uppercut', anim: 'launcher', fr: [0, 7], st: 10, ac: 6, rc: 26, dmg: 110, hs: 40, kb: [1, -24], box: [0, -210, 92, 195], armor: [0, 10], launch: true, oncePerAir: true, cat: 'special', power: 3,
      onFrame(f, t) { if (t === 10) f.vy = Math.min(f.vy, -10); } }),
    SP_D: M('SP_D', { name: 'Earthshaker', anim: 'heavy', fr: [3, 5], st: 18, ac: 0, rc: 22, noHitbox: true, cat: 'special',
      onFrame(f, t) {
        if (!f.grounded) { f.vy = 22; f.moveT = Math.min(f.moveT, 16); return; }
        if (t === 17) { for (const d of [-1, 1]) quake(f, f.x, 11 * d, 40, { name: 'Earthshaker', dmg: 70, hs: 30, kb: [2, -15], launch: true, otg: true }); MATCH.cam.shake(10, 12); }
      } }),
  },
  zephyr: {
    SP_N: M('SP_N', { name: 'Gale Slash', anim: 'special', fr: [0, 4], st: 8, ac: 0, rc: 12, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 7) shoot(f, { speed: 21, r: 16, life: 42, kind: 'blade', move: { name: 'Gale Slash', dmg: 40, hs: 20, kb: [3, -3] } }); },
      airVariant: { onFrame(f, t) { if (t === 7) shoot(f, { speed: 21, ang: 0.5, r: 16, life: 42, kind: 'blade', move: { name: 'Gale Slash', dmg: 40, hs: 22, kb: [3, 4] } }); } } }),
    SP_U: M('SP_U', { name: 'Cyclone', anim: 'launcher', fr: [2, 7], st: 6, ac: 24, rc: 18, multi: 4, dmg: 15, hs: 20, kb: [0, -6], box: [-30, -190, 130, 190], pull: true, oncePerAir: true, cat: 'special',
      onFrame(f, t) { if (t >= 6 && t < 30) { f.vy = -8; f.vx *= 0.8; } if (t % 3 === 0) FX.ring(f.x, f.y - 90, f.color, 20, 90, 12, 3); } }),
    SP_D: M('SP_D', { name: 'Tailwind', anim: 'dash', fr: [3, 8], st: 3, ac: 14, rc: 12, dmg: 50, hs: 30, kb: [-2, -13], box: [-20, -120, 80, 100], invuln: [0, 17], launch: true, cat: 'special',
      onFrame(f, t) { if (t >= 3 && t < 17) { f.vx = f.facing * 24; if (!f.grounded) f.vy = 0; f.afterimage = 6; } } }),
  },
  glitch: {
    SP_N: M('SP_N', { name: 'Blink', anim: 'dash', fr: [8, 10], st: 6, ac: 0, rc: 8, noHitbox: true, invuln: [0, 10], cat: 'special',
      onFrame(f, t) {
        if (t !== 5) return;
        FX.ring(f.x, f.y - 70, f.color, 10, 80, 14, 5);
        const tg = f.lockTarget();
        if (tg && Math.abs(tg.x - f.x) < 700) {
          const side = sgn(tg.x - f.x);
          f.x = tg.x + side * 85; f.y = tg.grounded ? f.y : tg.y; f.facing = -side;
          if (!tg.grounded) { f.grounded = false; f.vy = 0; }
        } else f.x += f.facing * 260;
        f.x = clamp(f.x, MATCH.stage.left + 30, MATCH.stage.right - 30);
        FX.ring(f.x, f.y - 70, f.color, 80, 10, 14, 5); Sound.dash();
      } }),
    SP_U: M('SP_U', { name: 'Data Spike', anim: 'special', fr: [0, 3], st: 10, ac: 0, rc: 14, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 8) MATCH.addHazard(new Pillar(f, targetOrAhead(f, 220, 600), 22, { name: 'Data Spike', dmg: 80, hs: 40, kb: [0, -22], launch: true, otg: true }, 'data')); } }),
    SP_D: M('SP_D', { name: 'Rewind', anim: 'dash', fr: [9, 10], st: 4, ac: 0, rc: 10, noHitbox: true, invuln: [0, 14], cat: 'special',
      onFrame(f, t) {
        if (t !== 3) return;
        if (f.meter < 25 || !f.history.length) { FX.text(f.x, f.y - 170, 'NO METER', '#aaa', 22); return; }
        f.meter -= 25;
        const h = f.history[0];
        FX.ring(f.x, f.y - 70, f.color, 70, 5, 14, 4);
        f.x = h.x; f.y = h.y; f.vx = f.vy = 0; f.grounded = h.y >= 0;
        f.afterimage = 20; FX.ring(f.x, f.y - 70, f.color, 5, 90, 18, 6); Sound.parry();
      } }),
  },
  nova: {
    SP_N: M('SP_N', { name: 'Star Shot', anim: 'special', fr: [0, 8], st: 14, ac: 0, rc: 18, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 12) for (const a of [-0.22, 0, 0.22]) shoot(f, { speed: 12, ang: a, r: 15, life: 70, kind: 'star', move: { name: 'Star Shot', dmg: 32, hs: 20, kb: [4, -6] } }); },
      airVariant: { name: 'Star Rain', onFrame(f, t) { if (t === 12) for (const a of [0.45, 0.8, 1.15]) shoot(f, { speed: 12, ang: a, r: 15, life: 70, kind: 'star', move: { name: 'Star Rain', dmg: 30, hs: 20, kb: [3, 4] } }); } } }),
    SP_U: M('SP_U', { name: 'Satellite', anim: 'special', fr: [0, 3], st: 8, ac: 0, rc: 12, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 6 && MATCH.hazards.filter(h => h.owner === f && h.type === 'satellite').length < 2) MATCH.addHazard(new Satellite(f)); } }),
    SP_D: M('SP_D', { name: 'Gravity Well', anim: 'special', fr: [2, 6], st: 12, ac: 0, rc: 16, noHitbox: true, cat: 'special',
      onFrame(f, t) {
        if (t !== 10) return;
        MATCH.hazards = MATCH.hazards.filter(h => !(h.owner === f && h.type === 'well'));
        const tg = f.lockTarget();
        const x = tg && Math.abs(tg.x - f.x) < 500 ? tg.x : f.x + f.facing * 240;
        MATCH.addHazard(new GravityWell(f, x, tg && !tg.grounded ? tg.y - 70 : f.y - 110));
      } }),
  },
  grip: {
    SP_N: M('SP_N', { name: 'Iron Claw', anim: 'light', fr: [2, 3], st: 8, ac: 10, rc: 22, box: [5, -130, 70, 110], grab: true, unblockable: true, cat: 'special',
      throwMove: M('CLAW_SLAM', { name: 'Claw Slam', anim: 'heavy', fr: [3, 5], dmg: 120, hs: 34, kb: [2, 13], groundBounce: true, cat: 'throw', power: 3, hitstop: 12 }),
      onFrame(f, t) { if (t >= 8 && t < 18) f.vx = f.facing * 14; } }),
    SP_U: M('SP_U', { name: 'Sky Suplex', anim: 'launcher', fr: [2, 7], st: 5, ac: 10, rc: 22, box: [0, -210, 80, 160], grab: true, grabAirOnly: true, unblockable: true, oncePerAir: true, cat: 'special',
      throwMove: M('SUPLEX', { name: 'Sky Suplex', anim: 'air', fr: [4, 6], dmg: 130, hs: 36, kb: [0, 19], groundBounce: true, cat: 'throw', power: 3.2, hitstop: 12 }),
      onFrame(f, t) { if (t === 5) { f.vy = -16; f.grounded = false; } } }),
    SP_D: M('SP_D', { name: 'Tackle', anim: 'run', fr: [1, 6], st: 6, ac: 16, rc: 20, box: [10, -120, 66, 110], grab: true, unblockable: true, armor: [0, 22], ground: true, cat: 'special',
      throwMove: M('TACKLE_THROW', { name: 'Tackle Drive', anim: 'heavy', fr: [3, 5], dmg: 90, hs: 30, kb: [16, -7], wallBounce: true, cat: 'throw', power: 2.8, hitstop: 10 }),
      onFrame(f, t) { if (t >= 6 && t < 22) f.vx = f.facing * 15; } }),
  },
  echo: {
    SP_N: M('SP_N', { name: 'Echo Clone', anim: 'special', fr: [0, 2], st: 6, ac: 0, rc: 10, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 5) { MATCH.hazards = MATCH.hazards.filter(h => !(h.owner === f && h.type === 'echo')); MATCH.addHazard(new EchoClone(f)); } } }),
    SP_U: M('SP_U', { name: 'Phase Rise', anim: 'dash', fr: [3, 6], st: 3, ac: 10, rc: 8, noHitbox: true, invuln: [0, 13], oncePerAir: true, cat: 'special',
      onFrame(f, t) {
        if (t === 3) { const tg = f.lockTarget(); f.vy = -16; f.vx = tg ? clamp((tg.x - f.x) / 14, -10, 10) : f.facing * 4; f.grounded = false; f.airdashLeft = Math.max(f.airdashLeft, 1); f.afterimage = 12; }
      } }),
    SP_D: M('SP_D', { name: 'Shatter', anim: 'special', fr: [5, 8], st: 8, ac: 0, rc: 16, noHitbox: true, cat: 'special',
      onFrame(f, t) {
        if (t !== 7) return;
        const clone = MATCH.hazards.find(h => h.owner === f && h.type === 'echo');
        const cx = clone ? clone.x : f.x, cy = clone ? clone.y - 70 : f.y - 70;
        if (clone) clone.dead = true;
        MATCH.addHazard(new Burst(f, cx, cy, clone ? 140 : 95, { name: 'Shatter', dmg: clone ? 90 : 55, hs: 40, kb: [3, -19], launch: true, otg: true }));
      } }),
  },
  frost: {
    SP_N: M('SP_N', { name: 'Ice Lance', anim: 'special', fr: [0, 8], st: 14, ac: 0, rc: 16, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 12) shoot(f, { speed: 15, r: 18, kind: 'lance', freeze: true, color: '#d8fbff', move: { name: 'Ice Lance', dmg: 50, hs: 22, kb: [4, -4] } }); },
      airVariant: { onFrame(f, t) { if (t === 12) shoot(f, { speed: 15, ang: 0.45, r: 18, kind: 'lance', freeze: true, color: '#d8fbff', move: { name: 'Ice Lance', dmg: 50, hs: 22, kb: [3, 4] } }); } } }),
    SP_U: M('SP_U', { name: 'Glacier', anim: 'special', fr: [0, 3], st: 12, ac: 0, rc: 16, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 10) MATCH.addHazard(new Pillar(f, targetOrAhead(f, 240), 16, { name: 'Glacier', dmg: 85, hs: 40, kb: [0, -21], launch: true, otg: true }, 'ice')); } }),
    SP_D: M('SP_D', { name: 'Ice Wall', anim: 'special', fr: [0, 3], st: 10, ac: 0, rc: 14, noHitbox: true, cat: 'special',
      onFrame(f, t) { if (t === 8) { MATCH.hazards = MATCH.hazards.filter(h => !(h.owner === f && h.type === 'icewall')); MATCH.addHazard(new IceWall(f, f.x + f.facing * 170)); } } }),
  },
  ronin: {
    SP_N: M('SP_N', { name: 'Iai Dash', anim: 'dash', fr: [3, 9], st: 6, ac: 12, rc: 24, dmg: 0, box: [-30, -130, 110, 120], noHitbox: true, invuln: [0, 18], cat: 'special',
      onStart(f) { f.iaiMarks = []; },
      onFrame(f, t) {
        if (t >= 6 && t < 18) {
          f.vx = f.facing * 26; if (!f.grounded) f.vy = 0; f.afterimage = 8;
          for (const e of MATCH.enemiesOf(f)) if (!f.iaiMarks.includes(e) && Math.abs(e.x - f.x) < 70 && Math.abs((e.y - 60) - (f.y - 60)) < 110 && !e.dead) f.iaiMarks.push(e);
        }
        if (t === 26) {
          const cut = M('IAI_CUT', { name: 'Iai Cut', dmg: 110, hs: 44, kb: [2, -19], launch: true, cat: 'special', power: 3.5, hitstop: 14 });
          for (const e of f.iaiMarks) { FX.slash(e.x, e.y - 70, 90, -2.6, 0.6, f.color, 14, 22); MATCH.applyHit(f, e, cut, { x: e.x, y: e.y - 70 }); }
          f.iaiMarks = [];
        }
      } }),
    SP_U: M('SP_U', { name: 'Crescent', anim: 'launcher', fr: [2, 7], st: 5, ac: 6, rc: 22, dmg: 80, hs: 36, kb: [3, -21], box: [0, -200, 105, 190], launch: true, invuln: [0, 6], oncePerAir: true, slash: true, cat: 'special', power: 2.6,
      onFrame(f, t) { if (t === 5) f.vy = -14; } }),
    SP_D: M('SP_D', { name: 'Mirror Stance', anim: 'special', fr: [1, 1], st: 2, ac: 0, rc: 30, noHitbox: true, counterStance: { from: 2, to: 28, strike: 'MIRROR_CUT' }, cat: 'counter' }),
    MIRROR_CUT: M('MIRROR_CUT', { name: 'Mirror Cut', anim: 'heavy', fr: [2, 5], st: 2, ac: 9, rc: 16, multi: 3, dmg: 45, hs: 30, kb: [10, -9], box: [0, -150, 130, 140], wallBounce: true, slash: true, cat: 'counter', power: 2.6, hitstop: 8 }),
  },
};

// Moving ground shockwave used by a few specials
function quake(f, x, vx, life, move) {
  MATCH.addHazard(new Shockwave(f, x, vx, life, M('QUAKE', Object.assign({ cat: 'special', stun: 8, power: 2, hitstop: 8 }, move))));
}

// -------------------------------------------------------------- characters
// stats used by the UI are 1-5. Gameplay uses the raw numbers.
const ROSTER = [
  { id: 'volt', name: 'VOLT', color: null, uiColor: '#3ff0ff', archetype: 'All-Rounder', hp: 1000, weight: 1, walk: 5.6, run: 9.5, jump: 17, djump: 15.5, jumps: 2, airdashes: 1, airSpeed: 7, grav: 0.9, power: 1, reach: 1,
    unlock: null, stats: [3, 3, 3, 3, 3],
    tagline: 'The original neon striker. Fireballs, a reversal, and every tool in the book.',
    passive: { name: 'Overcharge', desc: 'Landing a launcher refreshes your air dash and double jump.' },
    combos: 'Launcher → jump → Air Jab ×2 → Sky Launcher → Energy Strike', palettes: [null, '#ffffff', '#7dff6b', '#ffcf3f'] },
  { id: 'blaze', name: 'BLAZE', color: '#ff7a2f', uiColor: '#ff7a2f', archetype: 'Rushdown', hp: 950, weight: 0.95, walk: 6, run: 10.5, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 7.5, grav: 0.95, power: 1.05, reach: 1,
    unlock: null, stats: [4, 4, 3, 2, 3],
    tagline: 'Never stops moving. Flame Rush chains into itself three times.',
    passive: { name: 'Heat', desc: 'At style rank B or higher you move 15% faster and hit 10% harder.' },
    combos: 'Flame Rush ×3 → Launcher → Phoenix Kick → Ember Drop', palettes: ['#ff7a2f', '#ff3355', '#ffd23f', '#ff8cf0'] },
  { id: 'titan', name: 'TITAN', color: '#a66bff', uiColor: '#a66bff', archetype: 'Heavyweight', hp: 1250, weight: 1.35, walk: 4.4, run: 7.5, jump: 16, djump: 13.5, jumps: 2, airdashes: 1, airSpeed: 5.5, grav: 1.0, power: 1.2, reach: 1.15,
    unlock: null, stats: [5, 1, 2, 5, 2],
    tagline: 'Armored hits, huge knockback, and quakes that sweep the floor.',
    passive: { name: 'Juggernaut', desc: 'Smash attacks absorb one hit while charging.' },
    combos: 'Crash Kick → Earthshaker → Titan Uppercut → Spike', palettes: ['#a66bff', '#6b8cff', '#ff6b9e', '#c0c0c0'] },
  { id: 'zephyr', name: 'ZEPHYR', color: '#5dffa0', uiColor: '#5dffa0', archetype: 'Speedster', hp: 850, weight: 0.8, walk: 6.5, run: 12, jump: 18, djump: 16, jumps: 3, airdashes: 2, airSpeed: 8.5, grav: 0.85, power: 0.9, reach: 0.95,
    unlock: { level: 3 }, stats: [2, 5, 5, 1, 3],
    tagline: 'Triple jump, double air dash, and a tornado that keeps people airborne.',
    passive: { name: 'Tailwind', desc: 'Air dashes are faster and refresh on every hit.' },
    combos: 'Air Jab → Air Dash → Air Combo → Cyclone → Tailwind cross-up', palettes: ['#5dffa0', '#3fd0ff', '#f0ff5d', '#ffffff'] },
  { id: 'glitch', name: 'GLITCH', color: '#ff3fd8', uiColor: '#ff3fd8', archetype: 'Technical', hp: 900, weight: 0.9, walk: 5.5, run: 10, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 7, grav: 0.9, power: 0.95, reach: 1,
    unlock: { gems: 600 }, stats: [3, 4, 3, 2, 5],
    tagline: 'Teleports behind targets and rewinds time. Blink cancels even whiffed attacks.',
    passive: { name: 'Desync', desc: 'Any attack can cancel into Blink, even on a whiff (costs 10 meter).' },
    combos: 'Heavy → Blink → Launcher → Data Spike → Blink → Air Jab', palettes: ['#ff3fd8', '#3fffd2', '#ffffff', '#ffe23f'] },
  { id: 'nova', name: 'NOVA', color: '#ffe14a', uiColor: '#ffe14a', archetype: 'Zoner', hp: 900, weight: 0.9, walk: 5, run: 9, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 6.5, grav: 0.85, power: 0.95, reach: 1,
    unlock: { level: 5 }, stats: [3, 2, 3, 3, 4],
    tagline: 'Stars, satellites, and a gravity well that drags victims into your combo.',
    passive: { name: 'Constellation', desc: 'Projectile hits refresh your jump and air dash.' },
    combos: 'Gravity Well → Air Jab ×2 → Star Rain → Satellite follow-up', palettes: ['#ffe14a', '#ff9d4a', '#b9a3ff', '#7affff'] },
  { id: 'grip', name: 'GRIP', color: '#ff5277', uiColor: '#ff5277', archetype: 'Grappler', hp: 1150, weight: 1.25, walk: 4.8, run: 8.5, jump: 16, djump: 14, jumps: 2, airdashes: 1, airSpeed: 6, grav: 1.0, power: 1.1, reach: 1.05, grabRange: 1.6, throwPower: 1.4,
    unlock: { level: 7 }, stats: [5, 2, 2, 4, 3],
    tagline: 'Command grabs on the ground and in the air. Can grab twice in one combo.',
    passive: { name: 'Iron Grip', desc: 'Longer grab range, throws deal 40% more damage, two grabs per combo.' },
    combos: 'Up Throw → Sky Suplex → Iron Claw → Tackle into the wall', palettes: ['#ff5277', '#ff9a3f', '#4fd1ff', '#d6ff4f'] },
  { id: 'echo', name: 'ECHO', color: '#e8e8ff', uiColor: '#e8e8ff', archetype: 'Puppeteer', hp: 900, weight: 0.9, walk: 5.4, run: 9.5, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 7, grav: 0.9, power: 0.95, reach: 1,
    unlock: { gems: 900 }, stats: [3, 3, 3, 2, 5],
    tagline: 'Leaves an echo clone that replays your attacks from another angle.',
    passive: { name: 'Afterimage', desc: 'Your clone repeats every attack you start within 70 frames of placing it.' },
    combos: 'Echo Clone → Launcher (clone launches too) → Air Combo → Shatter', palettes: ['#e8e8ff', '#9affff', '#ffa8f5', '#ffd6a8'] },
  { id: 'frost', name: 'FROST', color: '#9fdcff', uiColor: '#9fdcff', archetype: 'Controller', hp: 950, weight: 1, walk: 5.2, run: 9, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 6.5, grav: 0.9, power: 1, reach: 1,
    unlock: { level: 10 }, stats: [3, 3, 3, 4, 4],
    tagline: 'Freezes opponents solid and builds ice walls to bounce combos off mid-stage.',
    passive: { name: 'Permafrost', desc: 'Ice Walls give an extra wall bounce in every combo.' },
    combos: 'Ice Wall → Breaker (wall bounce) → Launcher → Ice Lance freeze → Glacier', palettes: ['#9fdcff', '#c7a6ff', '#a6ffd9', '#ffffff'] },
  { id: 'ronin', name: 'RONIN', color: '#ff2e63', uiColor: '#ff2e63', archetype: 'Blade Rushdown', hp: 950, weight: 0.95, walk: 5.8, run: 10.5, jump: 17, djump: 15, jumps: 2, airdashes: 1, airSpeed: 7, grav: 0.95, power: 1.05, reach: 1.4,
    unlock: { level: 15, gems: 1500 }, stats: [4, 4, 3, 3, 4],
    tagline: 'Long blade reach, a dash that cuts everything it passes, and a lethal counter stance.',
    passive: { name: 'Bushido', desc: 'Counter hits and counters deal 50% more damage.' },
    combos: 'Iai Dash → Crescent → Air Combo → Mirror Stance bait', palettes: ['#ff2e63', '#ffffff', '#ff9f1c', '#2ec4ff'] },
];
const ROSTER_BY_ID = Object.fromEntries(ROSTER.map(c => [c.id, c]));
const GRUNT_DEF = { id: 'shade', name: 'SHADE', color: null, hp: 230, weight: 0.85, walk: 3.6, run: 6.5, jump: 15, djump: 13, jumps: 1, airdashes: 0, airSpeed: 5, grav: 0.95, power: 0.7, reach: 1, grunt: true };

// --------------------------------------------------------------- style
const STYLE_RANKS = [
  { r: 'D', name: 'DECENT', at: 0, color: '#8fa0ff' },
  { r: 'C', name: 'CRISP', at: 120, color: '#5dffa0' },
  { r: 'B', name: 'BRUTAL', at: 300, color: '#3ff0ff' },
  { r: 'A', name: 'AWESOME', at: 550, color: '#ffe14a' },
  { r: 'S', name: 'STYLISH', at: 850, color: '#ff9d3f' },
  { r: 'SS', name: 'SPECTACULAR', at: 1250, color: '#ff4fd8' },
  { r: 'SSS', name: 'SUPERNOVA', at: 1750, color: '#ffffff' },
];
const STYLE_MAX = 2300;
function styleRankIndex(v) { let i = 0; for (let k = 0; k < STYLE_RANKS.length; k++) if (v >= STYLE_RANKS[k].at) i = k; return i; }

// ---------------------------------------------------------------- ranked
const TIERS = [
  { name: 'BRONZE', rp: 0, color: '#d08b5b', cpu: 2 },
  { name: 'SILVER', rp: 300, color: '#d7e0ff', cpu: 3 },
  { name: 'GOLD', rp: 700, color: '#ffd04a', cpu: 3 },
  { name: 'PLATINUM', rp: 1200, color: '#7ff7e6', cpu: 4 },
  { name: 'DIAMOND', rp: 1800, color: '#7fb0ff', cpu: 5 },
  { name: 'NEON', rp: 2500, color: '#ff4fd8', cpu: 5 },
];
function tierFor(rp) { let t = TIERS[0]; for (const x of TIERS) if (rp >= x.rp) t = x; return t; }

// ------------------------------------------------------------ progression
function xpForLevel(l) { return 600 + 250 * (l - 1); }
const LEVEL_REWARDS = { 3: { char: 'zephyr' }, 5: { char: 'nova' }, 7: { char: 'grip' }, 10: { char: 'frost' }, 12: { gems: 500 }, 15: { char: 'ronin' }, 20: { gems: 1000 } };
const MASTERY_STEP = 800;      // mastery xp per mastery level; palettes unlock at mastery 2, 4, 6

// -------------------------------------------------------------- challenges
// test(ev) runs on game events. setup tells Challenge mode how to stage it.
const CHALLENGES = [
  { id: 'c5', name: 'First Steps', desc: 'Land a 5-hit combo.', reward: 100, setup: 'lab', test: e => e.type === 'combo' && e.hits >= 5 },
  { id: 'c10', name: 'Double Digits', desc: 'Land a 10-hit combo.', reward: 150, setup: 'lab', test: e => e.type === 'combo' && e.hits >= 10 },
  { id: 'c20', name: 'Anime Fight Scene', desc: 'Land a 20-hit combo.', reward: 300, setup: 'lab', test: e => e.type === 'combo' && e.hits >= 20 },
  { id: 'air6', name: 'Sky Dancer', desc: 'Land 6 hits on an airborne target in one combo.', reward: 200, setup: 'lab', test: e => e.type === 'combo' && e.airHits >= 6 },
  { id: 'bounce', name: 'Bounce House', desc: 'Wall bounce AND ground bounce in the same combo.', reward: 250, setup: 'lab', test: e => e.type === 'combo' && e.wall >= 1 && e.ground >= 1 },
  { id: 'reset', name: 'Fresh Start', desc: 'Air reset (↓+Light in the air), then land 3+ hits in the new combo.', reward: 250, setup: 'lab', test: e => e.type === 'combo' && e.fromReset && e.hits >= 3 },
  { id: 'variety', name: 'Freestyler', desc: 'Use 8 different moves in one combo.', reward: 300, setup: 'lab', test: e => e.type === 'combo' && e.unique >= 8 },
  { id: 'sss', name: 'Supernova', desc: 'Reach SSS style rank.', reward: 400, setup: 'lab', test: e => e.type === 'style' && e.rank >= 6 },
  { id: 'dizzy', name: 'Seeing Stars', desc: 'Fill an opponent’s stun gauge until they’re dizzy.', reward: 200, setup: 'lab', test: e => e.type === 'dizzy' },
  { id: 'parry3', name: 'Mirror Mind', desc: 'Parry 3 attacks in one session (tap Guard right before a hit).', reward: 250, setup: 'spar', count: 3, test: e => e.type === 'parry' },
  { id: 'perfect', name: 'Neon Time', desc: 'Perfect-dodge an attack, then land a 5-hit combo during Neon Time.', reward: 300, setup: 'spar', test: e => e.type === 'combo' && e.neonTime && e.hits >= 5 },
  { id: 'counter', name: 'Read You Like a Book', desc: 'Land a Counter, then follow it with 3+ more hits.', reward: 250, setup: 'spar', test: e => e.type === 'combo' && e.firstMove === 'COUNTER_STRIKE' && e.hits >= 4 },
  { id: 'wallrun', name: 'Parkour', desc: 'Wall-jump in the middle of a combo and keep it going.', reward: 200, setup: 'lab', test: e => e.type === 'combo' && e.wallJumps >= 1 && e.hits >= 6 },
  { id: 'super', name: 'Neon Overdrive', desc: 'Finish an opponent with your super.', reward: 300, setup: 'any', test: e => e.type === 'ko' && e.move === 'SUPER' },
  { id: 'links25', name: 'Link Hunter', desc: 'Discover 25 different combo links.', reward: 300, setup: 'lab', test: e => e.type === 'links' && e.count >= 25 },
  { id: 'links75', name: 'Combo Scientist', desc: 'Discover 75 different combo links.', reward: 600, setup: 'lab', test: e => e.type === 'links' && e.count >= 75 },
  { id: 'gold', name: 'Gold Standard', desc: 'Reach Gold in Ranked.', reward: 500, setup: 'ranked', test: e => e.type === 'tier' && e.rp >= 700 },
  { id: 'brawl5', name: 'Shade Storm', desc: 'Survive 5 waves in Brawl.', reward: 400, setup: 'brawl', test: e => e.type === 'brawl' && e.waves >= 5 },
];

const CONTROLS_HELP = [
  ['Move', 'A / D  (W/S aim up & down)'], ['Jump · Double jump', 'Space'], ['Light', 'J'], ['Heavy (hold = Smash)', 'K'],
  ['Special', 'L'], ['Grab', 'I'], ['Guard · Parry (tap) · Dodge (+dir)', 'O'], ['Dash · Air dash', 'Shift'],
  ['Counter', 'P'], ['Super (100 meter)', 'C  or  K+L'], ['Combo Breaker', 'O + L while being hit'], ['Switch lock-on target', 'Tab / Q'],
  ['Pause', 'Esc'],
];
