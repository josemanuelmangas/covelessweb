/* Célula de paletizado animada (dibujo propio en canvas) */
(function () {
  'use strict';
  var cv = document.getElementById('cellCanvas');
  if (!cv || !cv.getContext) return;
  var ctx = cv.getContext('2d');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var OR = '#f74005', OR2 = '#ff7a3d';

  // ---- mundo (unidades propias) ----
  var FLOOR = 560, BELT = 420, BOX_W = 70, BOX_H = 50, TOOL = 45;
  var PICK_X = 395, SH = { x: 640, y: 340 }, L1 = 270, L2 = 250;
  var PAL_X = 795, PAL_W = 310, PAL_TOP = FLOOR - 18, TRAVEL_Y = 235;
  var SLOTS = [830, 905, 980, 1055], LAYERS = 3;

  var W, H, s, ox, oy, dpr;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    s = Math.min(H / 660, Math.max(W / 1250, 0.52));
    ox = W > 1000 ? W - 1200 * s : W / 2 - 700 * s;
    oy = H - 630 * s;
  }

  // ---- estado ----
  var boxes = [], spawnT = 0, held = null;
  var pallet = { px: 0, boxes: [], state: 'ready', t: 0 };
  var tool = { x: PICK_X, y: 260 }, seq = [], busy = false, vac = 0;
  var stats = { n: 0, cycle: 0, lastPick: 0 }, clock = 0;

  function ease(k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function move(x, y, t) { seq.push({ x: x, y: y, t: t }); }
  function act(fn, t) { seq.push({ fn: fn, t: t || 0 }); }

  function nextSlot() {
    var i = pallet.boxes.length; if (i >= SLOTS.length * LAYERS) return null;
    var layer = Math.floor(i / SLOTS.length), col = i % SLOTS.length;
    if (layer % 2) col = SLOTS.length - 1 - col;
    return { x: SLOTS[col], y: PAL_TOP - BOX_H / 2 - layer * BOX_H };
  }

  function planCycle(box) {
    var slot = nextSlot(); busy = true;
    var pickY = BELT - BOX_H - TOOL, placeY = slot.y - BOX_H / 2 - TOOL;
    move(PICK_X, pickY, .42);
    act(function () { held = box; box.held = true; boxes.splice(boxes.indexOf(box), 1); vac = 1; }, .14);
    move(PICK_X, TRAVEL_Y, .34);
    move(slot.x, TRAVEL_Y, .78);
    move(slot.x, placeY, .38);
    act(function () {
      pallet.boxes.push({ x: slot.x - PAL_X, y: slot.y, hue: held.hue }); held = null; vac = 0;
      stats.n++; stats.cycle = clock - stats.lastPick; stats.lastPick = clock;
      if (pallet.boxes.length >= SLOTS.length * LAYERS) { pallet.state = 'out'; pallet.t = 0; }
    }, .14);
    move(slot.x, TRAVEL_Y, .3);
    move(PICK_X, 260, .72);
    act(function () { busy = false; });
  }

  var cur = null, from = null, el = 0;
  function update(dt) {
    clock += dt;
    // cinta
    spawnT -= dt;
    var last = boxes[boxes.length - 1];
    if (spawnT <= 0 && (!last || last.x > -120 + BOX_W + 30)) {
      boxes.push({ x: -160, hue: Math.random() }); spawnT = 1.5 + Math.random() * .6;
    }
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i], limit = i === 0 ? PICK_X : boxes[i - 1].x - BOX_W - 6;
      b.x = Math.min(limit, b.x + 150 * dt);
    }
    // palé
    if (pallet.state === 'out') {
      pallet.t += dt; pallet.px = 900 * ease(Math.min(1, pallet.t / 1.6));
      if (pallet.t >= 1.8) { pallet.state = 'in'; pallet.t = 0; pallet.boxes = []; }
    } else if (pallet.state === 'in') {
      pallet.t += dt; pallet.px = 900 * (1 - ease(Math.min(1, pallet.t / 1.4)));
      if (pallet.t >= 1.4) { pallet.state = 'ready'; pallet.px = 0; }
    }
    // robot
    if (!busy && !seq.length && pallet.state === 'ready' && boxes[0] && boxes[0].x >= PICK_X - .5) planCycle(boxes[0]);
    if (!cur && seq.length) { cur = seq.shift(); from = { x: tool.x, y: tool.y }; el = 0; }
    if (cur) {
      el += dt; var k = cur.t ? Math.min(1, el / cur.t) : 1;
      if (cur.fn) { if (k >= 1) { cur.fn(); cur = null; } }
      else {
        var e = ease(k); tool.x = from.x + (cur.x - from.x) * e; tool.y = from.y + (cur.y - from.y) * e;
        if (k >= 1) cur = null;
      }
    }
  }

  function ik(x, y) {
    var dx = x - SH.x, dy = y - SH.y, d = Math.min(Math.hypot(dx, dy), L1 + L2 - 1);
    var c2 = (d * d - L1 * L1 - L2 * L2) / (2 * L1 * L2), a2 = Math.acos(Math.max(-1, Math.min(1, c2)));
    var base = Math.atan2(dy, dx), best = null;
    [a2, -a2].forEach(function (q2) {
      var q1 = base - Math.atan2(L2 * Math.sin(q2), L1 + L2 * Math.cos(q2));
      var ex = SH.x + L1 * Math.cos(q1), ey = SH.y + L1 * Math.sin(q1);
      if (!best || ey < best.ey) best = { q1: q1, q2: q2, ex: ex, ey: ey };
    });
    return best;
  }

  // ---- dibujo ----
  function X(v) { return ox + v * s; } function Y(v) { return oy + v * s; }
  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

  function drawBox(cx, cy, hue, alpha) {
    var x = X(cx - BOX_W / 2), y = Y(cy - BOX_H / 2), w = BOX_W * s, h = BOX_H * s;
    var l = 52 + hue * 8;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'hsl(30,48%,' + (l + 6) + '%)'); g.addColorStop(1, 'hsl(28,45%,' + (l - 8) + '%)');
    ctx.fillStyle = g; rr(x, y, w, h, 3 * s); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + w * .44, y, w * .12, h);
    ctx.fillStyle = OR; ctx.fillRect(x + w * .12, y + h * .58, w * .22, h * .16);
    ctx.globalAlpha = 1;
  }

  function seg(x1, y1, x2, y2, wd, col) {
    ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = wd * s;
    ctx.beginPath(); ctx.moveTo(X(x1), Y(y1)); ctx.lineTo(X(x2), Y(y2)); ctx.stroke();
  }
  function joint(x, y, r) {
    ctx.fillStyle = '#1b222c'; ctx.beginPath(); ctx.arc(X(x), Y(y), r * s, 0, 7); ctx.fill();
    ctx.strokeStyle = OR2; ctx.lineWidth = 3 * s; ctx.stroke();
    ctx.fillStyle = '#9aa4b2'; ctx.beginPath(); ctx.arc(X(x), Y(y), r * .35 * s, 0, 7); ctx.fill();
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // rejilla técnica
    ctx.strokeStyle = 'rgba(255,255,255,.045)'; ctx.lineWidth = 1;
    var step = 40 * s;
    for (var gx = ((ox % step) + step) % step; gx < W; gx += step) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, Y(FLOOR)); ctx.stroke(); }
    for (var gy = Y(FLOOR); gy > 0; gy -= step) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    // suelo
    var fg = ctx.createLinearGradient(0, Y(FLOOR), 0, H);
    fg.addColorStop(0, 'rgba(247,64,5,.10)'); fg.addColorStop(.04, 'rgba(255,255,255,.04)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg; ctx.fillRect(0, Y(FLOOR), W, H - Y(FLOOR));
    ctx.strokeStyle = 'rgba(247,64,5,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, Y(FLOOR)); ctx.lineTo(W, Y(FLOOR)); ctx.stroke();
    // marcas de seguridad
    ctx.save(); ctx.beginPath(); ctx.rect(X(470), Y(FLOOR) + 2, 680 * s, 10 * s); ctx.clip();
    for (var hx = 470; hx < 1160; hx += 22) { ctx.fillStyle = (Math.floor(hx / 22) % 2) ? '#f5c400' : '#111'; ctx.beginPath(); ctx.moveTo(X(hx), Y(FLOOR) + 2); ctx.lineTo(X(hx + 11), Y(FLOOR) + 2); ctx.lineTo(X(hx + 1), Y(FLOOR) + 12 * s); ctx.lineTo(X(hx - 10), Y(FLOOR) + 12 * s); ctx.fill(); }
    ctx.restore();

    // cinta transportadora
    var bx0 = -400, bx1 = PICK_X + BOX_W / 2 + 18;
    ctx.fillStyle = '#2a323d'; ctx.fillRect(X(bx0), Y(BELT), (bx1 - bx0) * s, 16 * s);
    ctx.fillStyle = '#11161d'; ctx.fillRect(X(bx0), Y(BELT + 16), (bx1 - bx0) * s, 8 * s);
    var off = (clock * 150) % 30;
    ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 1;
    for (var r = bx0 + off; r < bx1; r += 30) { ctx.beginPath(); ctx.moveTo(X(r), Y(BELT + 2)); ctx.lineTo(X(r), Y(BELT + 14)); ctx.stroke(); }
    for (var lg = bx1 - 30; lg > bx0; lg -= 180) { ctx.fillStyle = '#1f2630'; ctx.fillRect(X(lg), Y(BELT + 24), 10 * s, (FLOOR - BELT - 24) * s); }
    // barrera fotoeléctrica
    var beamOn = boxes[0] && boxes[0].x >= PICK_X - 2;
    ctx.fillStyle = '#39424f'; ctx.fillRect(X(bx1 + 4), Y(BELT - 70), 6 * s, 70 * s);
    ctx.fillStyle = beamOn ? '#22e07a' : '#ff3b3b'; ctx.beginPath(); ctx.arc(X(bx1 + 7), Y(BELT - 74), 4 * s, 0, 7); ctx.fill();
    ctx.strokeStyle = beamOn ? 'rgba(34,224,122,.35)' : 'rgba(255,59,59,.25)'; ctx.setLineDash([4 * s, 4 * s]);
    ctx.beginPath(); ctx.moveTo(X(bx1 + 4), Y(BELT - 25)); ctx.lineTo(X(PICK_X - 60), Y(BELT - 25)); ctx.stroke(); ctx.setLineDash([]);
    boxes.forEach(function (b) { drawBox(b.x, BELT - BOX_H / 2, b.hue); });

    // palé
    var p = pallet.px;
    ctx.fillStyle = '#7a5532'; ctx.fillRect(X(PAL_X + p), Y(PAL_TOP), PAL_W * s, 6 * s);
    for (var k = 0; k < 4; k++) ctx.fillRect(X(PAL_X + p + k * (PAL_W - 22) / 3), Y(PAL_TOP + 6), 22 * s, 12 * s);
    ctx.fillStyle = '#5c3f24'; ctx.fillRect(X(PAL_X + p), Y(PAL_TOP + 6), PAL_W * s, 2 * s);
    pallet.boxes.forEach(function (b) { drawBox(PAL_X + b.x + p, b.y, b.hue); });
    // hueco siguiente (fantasma)
    var ns = nextSlot();
    if (ns && pallet.state === 'ready') {
      ctx.strokeStyle = 'rgba(247,64,5,' + (.35 + .25 * Math.sin(clock * 5)) + ')'; ctx.setLineDash([5 * s, 4 * s]); ctx.lineWidth = 1.5;
      ctx.strokeRect(X(ns.x - BOX_W / 2), Y(ns.y - BOX_H / 2), BOX_W * s, BOX_H * s); ctx.setLineDash([]);
    }

    // robot: pedestal
    var j = ik(tool.x, tool.y);
    ctx.fillStyle = '#1a2029'; rr(X(SH.x - 55), Y(FLOOR - 40), 110 * s, 40 * s, 4 * s); ctx.fill();
    ctx.fillStyle = '#252d38'; rr(X(SH.x - 38), Y(SH.y + 20), 76 * s, (FLOOR - 40 - SH.y - 20) * s, 6 * s); ctx.fill();
    ctx.fillStyle = OR; ctx.fillRect(X(SH.x - 38), Y(FLOOR - 70), 76 * s, 6 * s);
    // brazo
    var ex = j.ex, ey = j.ey;
    ctx.shadowColor = 'rgba(247,64,5,.45)'; ctx.shadowBlur = 24 * s;
    seg(SH.x, SH.y, ex, ey, 46, '#c93404'); seg(SH.x, SH.y, ex, ey, 38, OR);
    seg(ex, ey, tool.x, tool.y, 34, '#c93404'); seg(ex, ey, tool.x, tool.y, 27, OR);
    ctx.shadowBlur = 0;
    seg(SH.x, SH.y, ex, ey, 6, 'rgba(255,255,255,.25)');
    seg(ex, ey, tool.x, tool.y, 4, 'rgba(255,255,255,.22)');
    // cable
    ctx.strokeStyle = '#0d1117'; ctx.lineWidth = 4 * s; ctx.beginPath();
    ctx.moveTo(X(SH.x - 20), Y(SH.y + 30)); ctx.quadraticCurveTo(X((SH.x + ex) / 2 - 30), Y((SH.y + ey) / 2 + 40), X(ex - 10), Y(ey + 18)); ctx.stroke();
    joint(SH.x, SH.y, 34); joint(ex, ey, 25);
    // muñeca + herramienta de vacío
    seg(tool.x, tool.y, tool.x, tool.y + TOOL - 8, 12, '#8d97a5');
    ctx.fillStyle = '#39424f'; rr(X(tool.x - 32), Y(tool.y + TOOL - 10), 64 * s, 10 * s, 3 * s); ctx.fill();
    ctx.fillStyle = vac ? '#22e07a' : '#556070'; ctx.fillRect(X(tool.x - 26), Y(tool.y + TOOL - 1), 52 * s, 2 * s);
    joint(tool.x, tool.y, 15);
    if (held) drawBox(tool.x, tool.y + TOOL + BOX_H / 2, held.hue);

    // HUD
    ctx.font = '600 ' + Math.max(10, 11 * s) + 'px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(154,164,178,.9)'; ctx.textAlign = 'left';
    var hx0 = X(PAL_X), hy0 = Y(110);
    if (W > 700) {
      var deg = function (a) { return (a * 180 / Math.PI).toFixed(1).padStart(6, ' ') + '°'; };
      var lines = ['CÉLULA DE PALETIZADO · SIMULACIÓN', 'CAJAS     ' + String(stats.n).padStart(4, '0'), 'CICLO     ' + (stats.cycle ? stats.cycle.toFixed(1) : '--.-') + ' s', 'J1 ' + deg(-j.q1) + '   J2 ' + deg(-j.q2), 'VACÍO     ' + (vac ? 'ON' : 'OFF')];
      lines.forEach(function (t, i) { ctx.fillStyle = i ? 'rgba(220,226,234,.85)' : OR2; ctx.fillText(t, hx0, hy0 + i * 18 * Math.max(1, s)); });
    }
    // mira sobre el objetivo
    ctx.strokeStyle = 'rgba(247,64,5,.5)'; ctx.lineWidth = 1;
    var tx = X(tool.x), ty = Y(tool.y + TOOL + (held ? BOX_H : 0) + 6);
    ctx.beginPath(); ctx.moveTo(tx - 10, ty); ctx.lineTo(tx + 10, ty); ctx.moveTo(tx, ty - 4); ctx.lineTo(tx, ty + 10); ctx.stroke();
  }

  // ---- bucle ----
  var running = false, lastT = 0;
  function frame(t) {
    if (!running) return;
    var dt = Math.min(.05, (t - lastT) / 1000 || 0); lastT = t;
    update(dt); draw(); requestAnimationFrame(frame);
  }
  resize();
  window.addEventListener('resize', function () { resize(); if (!running) draw(); });
  // precalentar: unos segundos de simulación para que no empiece vacía
  for (var i = 0; i < 200; i++) update(1 / 30);
  draw();
  if (reduce) return;
  new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting && !running) { running = true; lastT = performance.now(); requestAnimationFrame(frame); }
      else if (!e.isIntersecting) running = false;
    });
  }).observe(cv);
})();
