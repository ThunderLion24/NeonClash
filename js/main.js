'use strict';
// =====================================================================
//  NEON CLASH — boot + fixed-timestep loop (60 simulation steps / sec)
// =====================================================================

const STEP = 1000 / 60;
let lastTime = performance.now(), acc = 0, booted = false, crashed = null;
let drawMs = 0, drawN = 0;   // average draw time, used to fall back to 1x resolution

function showCrash(err) {
  crashed = err;
  console.error(err);
  document.body.dataset.error = String(err && err.stack || err);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(10,0,20,0.9)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ff4f6d'; ctx.font = '28px monospace'; ctx.fillText('Something broke:', 60, 100);
  ctx.fillStyle = '#fff'; ctx.font = '18px monospace';
  String(err && err.stack || err).split('\n').slice(0, 20).forEach((l, i) => ctx.fillText(l, 60, 150 + i * 26));
}
addEventListener('error', e => showCrash(e.error || e.message));

function frame(now) {
  if (crashed) return;
  try {
    acc += Math.min(100, now - lastTime); lastTime = now;
    let steps = 0;
    while (acc >= STEP && steps < 4) {
      App.update();
      keysPressed.clear(); mouse.clicked = false; mouse.moved = false;
      acc -= STEP; steps++;
    }
    const t0 = performance.now();
    App.draw();
    drawMs = drawMs * 0.95 + (performance.now() - t0) * 0.05;
    if (++drawN > 120 && drawMs > 12 && RES_CAP > 1) { RES_CAP = 1; fitCanvas(); }
  } catch (e) { showCrash(e); return; }
  requestAnimationFrame(frame);
}

ctx.fillStyle = '#0b0322'; ctx.fillRect(0, 0, W, H);
neonText(ctx, 'NEON CLASH', W / 2, H / 2, 80, '#3ff0ff', 'center');
loadImages(() => Skins.load(() => {
  try { App.init(); booted = true; document.body.dataset.ready = '1'; requestAnimationFrame(frame); }
  catch (e) { showCrash(e); }
}));
