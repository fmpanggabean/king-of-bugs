// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do 10 to 40 students stay hooked through build, raid and results in 20 minutes?
// Date: 2026-11-30
// Shared by the host screen (index.html) and the phone controller (phone.html):
// level model, the deterministic simulation, the solver bot, and every figure's drawing.
// Traps depend only on the raid clock t, so a level plays the same on any screen.
'use strict';
var Bugs = (function () {
  const COLS = 12, ROWS = 8, GROUND = 6; // row 6 is where the bug walks, row 7 is the floor
  const KINDS = {
    turret:     { name: 'Debugger Turret',   cost: 3, color: '#22d3ee' },
    firewall:   { name: 'Firewall',          cost: 2, color: '#fb923c' },
    breakpoint: { name: 'Breakpoint',        cost: 2, color: '#f43f5e' },
    gc:         { name: 'Garbage Collector', cost: 3, color: '#a3e635' },
    pit:        { name: 'Null Pit',          cost: 1, color: '#94a3b8' },
    spike:      { name: 'Unit Test Spike',   cost: 1, color: '#e879f9' },
  };
  const ORDER = ['turret', 'firewall', 'breakpoint', 'gc', 'pit', 'spike'];
  const isGround = k => k !== 'turret';
  const MONO = "Consolas, 'Courier New', monospace";

  // ---- Level model ------------------------------------------------------------------
  // A level is [{k, c, r}]: kind, column, row. Ground traps always sit on the walking row.
  function clean(level, budget) {
    const out = [], seen = new Set(); let spent = 0;
    for (const it of level || []) {
      if (!it || !KINDS[it.k]) continue;
      const c = it.c | 0, r = isGround(it.k) ? GROUND : it.r | 0;
      if (c < 1 || c > 11 || r < 0 || r > GROUND) continue;
      if (isGround(it.k) && c > 10) continue;
      if (it.k === 'turret' && c === 11 && r > 5) continue; // the Release Build sits on column 11
      const key = c + ',' + r;
      if (seen.has(key) || spent + KINDS[it.k].cost > budget) continue;
      seen.add(key); spent += KINDS[it.k].cost; out.push({ k: it.k, c, r });
    }
    return out;
  }
  const cost = level => level.reduce((a, it) => a + KINDS[it.k].cost, 0);

  // ---- Simulation -------------------------------------------------------------------
  function newBug() { return { x: 0.5, h: 0, vh: 0, dir: 1, freeze: 0, imm: 0, inv: 0.8, deaths: 0, cleared: false, leg: 0 }; }
  function surf(level, x) { // height of the surface under x; -Infinity over a pit
    let s = 0;
    for (const it of level) {
      if (it.k === 'pit' && Math.abs(x - it.c - 0.5) < 0.32) return -Infinity;
      if (it.k === 'turret' && it.r === GROUND && Math.abs(x - it.c - 0.5) < 0.8) s = 1; // a turret on the floor is a 1-tile wall
    }
    return s;
  }
  const fireOn = (t, it) => (t + it.c * 0.43) % tune.fire_period < tune.fire_on;
  function gcX(t, it) {
    const range = Math.min(tune.gc_range, 10 - it.c);
    return it.c + 0.5 + range * (0.5 - 0.5 * Math.cos(2 * Math.PI * (t / tune.gc_period + it.c * 0.13)));
  }
  function bullets(it, t) {
    const P = tune.turret_period, V = tune.bullet_speed, out = [];
    for (let a = (t + it.c * 0.37) % P; a * V < it.c + 1.6; a += P) out.push({ x: it.c + 0.3 - a * V, y: GROUND - it.r + 0.5 });
    return out;
  }
  function hazard(level, b, t) { // the reason the bug dies here, or null; a breakpoint freezes instead
    for (const it of level) {
      const dx = Math.abs(b.x - it.c - 0.5);
      if (it.k === 'spike' && dx < 0.35 && b.h < 0.45) return 'AssertionError: expected true';
      if (it.k === 'firewall' && dx < 0.32 && b.h < tune.fire_height && fireOn(t, it)) return 'SegFault: core dumped';
      if (it.k === 'gc' && Math.abs(b.x - gcX(t, it)) < 0.5 && b.h < 0.65) return 'OutOfMemoryError: heap swept';
      if (it.k === 'turret') for (const u of bullets(it, t)) if (Math.abs(u.x - b.x) < 0.4 && u.y > b.h - 0.1 && u.y < b.h + 0.8) return 'NullReferenceException at line ' + (100 + it.c * 7 + it.r);
      if (it.k === 'breakpoint' && dx < 0.45 && b.h < 0.3 && b.freeze <= 0 && b.imm <= 0) { b.freeze = tune.freeze_time; b.imm = tune.freeze_time + 0.5; return 'freeze'; }
    }
    return null;
  }
  // One step. Returns null or a list of events: jump, freeze, clear, die {why, x, h}.
  function step(level, b, t, dt, tap) {
    let ev = null;
    const add = e => (ev || (ev = [])).push(e);
    if (b.inv > 0) b.inv -= dt;
    if (b.imm > 0) b.imm -= dt;
    const g = 2 * tune.jump_height / (tune.jump_apex * tune.jump_apex), v0 = 2 * tune.jump_height / tune.jump_apex;
    let gh = surf(level, b.x);
    if (b.freeze > 0) b.freeze -= dt;
    else {
      if (tap && gh > -Infinity && b.h <= gh + 0.001 && b.vh <= 0) { b.vh = v0; add({ t: 'jump' }); }
      b.x += b.dir * tune.walk_speed * dt; b.leg += dt * tune.walk_speed;
    }
    for (const it of level) if (it.k === 'turret' && it.r === GROUND && b.h < 0.9 && Math.abs(b.x - it.c - 0.5) < 0.8) {
      if (b.x < it.c + 0.5) { b.dir = -1; b.x = it.c - 0.3; } else { b.dir = 1; b.x = it.c + 1.3; }
    }
    if (b.x < 0.35) { b.x = 0.35; b.dir = 1; } else if (b.x > 11.65) { b.x = 11.65; b.dir = -1; }
    gh = surf(level, b.x);
    b.vh -= g * dt;
    const nh = b.h + b.vh * dt;
    if (gh > -Infinity && nh <= gh && b.h >= gh - 0.15) { b.h = gh; b.vh = 0; } else b.h = nh;
    if (Math.abs(b.x - 11.5) < 0.45 && b.h < 1.8) { b.cleared = true; add({ t: 'clear' }); return ev; }
    let why = b.h < -1 ? 'NullPointerException: pit' : b.inv <= 0 ? hazard(level, b, t) : null;
    if (why === 'freeze') { add({ t: 'freeze' }); why = null; }
    if (why) {
      add({ t: 'die', why, x: b.x, h: Math.max(b.h, 0) });
      b.deaths++; b.x = 0.5; b.h = 0; b.vh = 0; b.dir = 1; b.freeze = 0; b.imm = 0; b.inv = tune.spawn_inv;
    }
    return ev;
  }

  // ---- Bot: looks ahead, picks the middle of the first safe take-off window --------------
  function plan(level, b, t) {
    const dt = 1 / 30, n = Math.round(tune.bot_horizon / dt);
    const test = d => {
      const s = { ...b }; let tt = t, tapped = false;
      for (let i = 0; i < n; i++, tt += dt) {
        const ev = step(level, s, tt, dt, !tapped && tt - t >= d - 1e-9);
        if (ev) for (const e of ev) { if (e.t === 'jump') tapped = true; if (e.t === 'die') return false; if (e.t === 'clear') return true; }
      }
      return true;
    };
    if (test(Infinity)) return null;
    const ok = [];
    for (let d = 0; d <= 1.5; d += 1 / 20) { if (test(d)) ok.push(d); else if (ok.length) break; }
    return ok.length ? ok[ok.length >> 1] : null;
  }
  function botTick(level, b, t, m, noise) { // m: the bot's own memory {tj, n, rand}
    if (b.freeze > 0 || b.vh > 0 || b.h > surf(level, b.x) + 0.001) { m.tj = null; return false; }
    if (m.tj == null && (m.n = (m.n || 0) + 1) % 4 === 1) {
      const d = plan(level, b, t);
      if (d != null) m.tj = t + d + (noise && m.rand ? (m.rand() + m.rand() + m.rand() - 1.5) * 1.6 * noise : 0);
    }
    if (m.tj != null && t >= m.tj) { m.tj = null; return true; }
    return false;
  }
  function solve(level, limit) { // a perfect bot runs the level; {ok, time, deaths}
    const b = newBug(), m = {}; let t = 0;
    while (t < limit) {
      const tap = botTick(level, b, t, m, 0);
      step(level, b, t, 1 / 60, tap); t += 1 / 60;
      if (b.cleared) return { ok: true, time: t, deaths: b.deaths };
    }
    return { ok: false, time: t, deaths: b.deaths };
  }

  // ---- Drawing: every figure is a path, never an emoji -------------------------------------
  const poly = (ctx, p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };

  function beetle(ctx, x, y, s, dir, leg, o = {}) { // x center, y the feet
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.strokeStyle = '#0e7490'; ctx.lineWidth = Math.max(1, s * 0.05);
    for (let i = 0; i < 3; i++) {
      const lx = (-0.2 + i * 0.17) * s, sw = Math.sin(leg * 7 + i * 2.1) * 0.08 * s;
      ctx.beginPath(); ctx.moveTo(lx, -0.3 * s); ctx.lineTo(lx + sw, -0.02 * s); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0.32 * s, -0.5 * s); ctx.quadraticCurveTo(0.5 * s, -0.8 * s, 0.62 * s, -0.78 * s);
    ctx.moveTo(0.36 * s, -0.5 * s); ctx.quadraticCurveTo(0.6 * s, -0.66 * s, 0.7 * s, -0.6 * s); ctx.stroke();
    if (o.glow) { ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = s * 0.35; }
    const g = ctx.createLinearGradient(0, -0.7 * s, 0, -0.25 * s); g.addColorStop(0, o.frozen ? '#e0f2fe' : '#67e8f9'); g.addColorStop(1, o.frozen ? '#7dd3fc' : '#0891b2');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(-0.08 * s, -0.3 * s, 0.36 * s, 0.34 * s, 0, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#164e63'; ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath(); ctx.moveTo(-0.08 * s, -0.64 * s); ctx.lineTo(-0.08 * s, -0.3 * s); ctx.stroke();
    ctx.fillStyle = '#164e63'; poly(ctx, [-0.22 * s, -0.46 * s, -0.17 * s, -0.4 * s, -0.22 * s, -0.34 * s, -0.27 * s, -0.4 * s]); ctx.fill();
    poly(ctx, [0.06 * s, -0.5 * s, 0.11 * s, -0.44 * s, 0.06 * s, -0.38 * s, 0.01 * s, -0.44 * s]); ctx.fill();
    ctx.fillStyle = '#083344'; ctx.beginPath(); ctx.ellipse(0.36 * s, -0.3 * s, 0.15 * s, 0.14 * s, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0.4 * s, -0.34 * s, 0.06 * s, 0.07 * s, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.ellipse(0.42 * s, -0.34 * s, 0.03 * s, 0.04 * s, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#fbbf24'; poly(ctx, [0.48 * s, -0.2 * s, 0.56 * s, -0.12 * s, 0.46 * s, -0.14 * s]); ctx.fill();
    ctx.restore();
  }
  function goal(ctx, cx, base, s, t, small) {
    const bob = small ? 0 : Math.sin(t * 3) * 0.04 * s, y = base - 0.05 * s + bob;
    ctx.save();
    if (!small) { ctx.shadowColor = '#fbbf24'; ctx.shadowBlur = s * 0.4; }
    ctx.fillStyle = '#f59e0b'; poly(ctx, [cx - 0.34 * s, y, cx - 0.34 * s, y - 0.5 * s, cx + 0.3 * s, y - 0.5 * s, cx + 0.3 * s, y]); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde68a'; poly(ctx, [cx - 0.34 * s, y - 0.5 * s, cx - 0.2 * s, y - 0.64 * s, cx + 0.44 * s, y - 0.64 * s, cx + 0.3 * s, y - 0.5 * s]); ctx.fill();
    ctx.fillStyle = '#b45309'; poly(ctx, [cx + 0.3 * s, y, cx + 0.3 * s, y - 0.5 * s, cx + 0.44 * s, y - 0.64 * s, cx + 0.44 * s, y - 0.14 * s]); ctx.fill();
    ctx.fillStyle = '#92400e'; ctx.fillRect(cx - 0.08 * s, y - 0.5 * s, 0.12 * s, 0.5 * s);
    if (!small) { ctx.fillStyle = '#451a03'; ctx.font = 'bold ' + Math.round(s * 0.14) + 'px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('v1.0', cx - 0.2 * s, y - 0.25 * s); }
    ctx.restore();
  }
  function turret(ctx, cx, cy, s) { // cell center; barrel points left
    ctx.fillStyle = '#334155'; poly(ctx, [cx - 0.3 * s, cy + 0.46 * s, cx - 0.2 * s, cy + 0.2 * s, cx + 0.3 * s, cy + 0.2 * s, cx + 0.4 * s, cy + 0.46 * s]); ctx.fill();
    ctx.fillStyle = '#475569'; ctx.fillRect(cx - 0.28 * s, cy - 0.28 * s, 0.6 * s, 0.5 * s);
    ctx.fillStyle = '#1e293b'; ctx.fillRect(cx - 0.5 * s, cy - 0.12 * s, 0.3 * s, 0.2 * s);
    ctx.fillStyle = '#22d3ee'; ctx.fillRect(cx - 0.5 * s, cy - 0.12 * s, 0.06 * s, 0.2 * s);
    ctx.fillStyle = '#22d3ee'; poly(ctx, [cx - 0.06 * s, cy - 0.2 * s, cx + 0.24 * s, cy - 0.2 * s, cx + 0.24 * s, cy - 0.08 * s, cx - 0.06 * s, cy - 0.08 * s]); ctx.fill();
  }
  function bullet(ctx, x, y, s) {
    ctx.fillStyle = '#fbbf24'; poly(ctx, [x - 0.14 * s, y, x, y - 0.1 * s, x + 0.12 * s, y, x, y + 0.1 * s]); ctx.fill();
    ctx.fillStyle = 'rgba(251,191,36,0.35)'; poly(ctx, [x + 0.12 * s, y, x + 0.4 * s, y - 0.05 * s, x + 0.4 * s, y + 0.05 * s]); ctx.fill();
  }
  function firewall(ctx, cx, base, s, on, t) {
    ctx.fillStyle = '#44403c'; ctx.fillRect(cx - 0.3 * s, base - 0.16 * s, 0.6 * s, 0.16 * s);
    ctx.fillStyle = '#292524'; for (let i = 0; i < 3; i++) ctx.fillRect(cx - 0.3 * s + i * 0.2 * s, base - 0.16 * s, 0.18 * s, 0.06 * s);
    if (on) {
      const f = Math.sin(t * 22) * 0.04 * s;
      ctx.fillStyle = '#ea580c'; poly(ctx, [cx - 0.28 * s, base - 0.16 * s, cx - 0.2 * s, base - 1.2 * s + f, cx - 0.08 * s, base - 0.7 * s, cx + 0.02 * s, base - 1.9 * s - f, cx + 0.14 * s, base - 0.9 * s, cx + 0.26 * s, base - 1.4 * s + f, cx + 0.3 * s, base - 0.16 * s]); ctx.fill();
      ctx.fillStyle = '#fde047'; poly(ctx, [cx - 0.14 * s, base - 0.16 * s, cx - 0.04 * s, base - 0.9 * s - f, cx + 0.04 * s, base - 0.5 * s, cx + 0.12 * s, base - 1.0 * s + f, cx + 0.18 * s, base - 0.16 * s]); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(251,146,60,0.45)'; ctx.setLineDash([s * 0.08, s * 0.08]); ctx.strokeRect(cx - 0.3 * s, base - 1.9 * s, 0.6 * s, 1.74 * s); ctx.setLineDash([]);
    }
  }
  function breakpoint(ctx, cx, base, s, t) {
    ctx.fillStyle = 'rgba(244,63,94,0.22)'; ctx.fillRect(cx - 0.45 * s, base - 0.3 * s, 0.9 * s, 0.3 * s);
    ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.setLineDash([s * 0.1, s * 0.07]); ctx.strokeRect(cx - 0.45 * s, base - 0.3 * s, 0.9 * s, 0.3 * s); ctx.setLineDash([]);
    ctx.fillStyle = '#7f1d1d'; ctx.fillRect(cx - 0.03 * s, base - 0.9 * s, 0.06 * s, 0.6 * s);
    const k = 0.2 * s, cy = base - 0.98 * s, a = 0.4142 * k;
    ctx.fillStyle = '#f43f5e'; poly(ctx, [cx - a, cy - k, cx + a, cy - k, cx + k, cy - a, cx + k, cy + a, cx + a, cy + k, cx - a, cy + k, cx - k, cy + a, cx - k, cy - a]); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(cx - 0.09 * s, cy - 0.1 * s, 0.06 * s, 0.2 * s); ctx.fillRect(cx + 0.03 * s, cy - 0.1 * s, 0.06 * s, 0.2 * s);
  }
  function gc(ctx, x, base, s, t) {
    ctx.fillStyle = '#365314'; poly(ctx, [x - 0.4 * s, base - 0.7 * s, x + 0.4 * s, base - 0.7 * s, x + 0.32 * s, base - 0.16 * s, x - 0.32 * s, base - 0.16 * s]); ctx.fill();
    ctx.fillStyle = '#a3e635'; ctx.fillRect(x - 0.44 * s, base - 0.78 * s, 0.88 * s, 0.1 * s);
    ctx.fillStyle = '#1a2e05'; for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 0.2 * s - 0.03 * s, base - 0.6 * s, 0.06 * s, 0.34 * s);
    const w = 0.16 * s, wy = base - 0.14 * s, a = t * 6; // brush wheel, eight teeth
    ctx.fillStyle = '#84cc16'; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? w * 0.7 : w * 1.15, an = a + i * Math.PI / 4; ctx.lineTo(x + Math.cos(an) * r, wy + Math.sin(an) * r); }
    ctx.closePath(); ctx.fill();
  }
  function spike(ctx, cx, base, s) {
    ctx.fillStyle = '#581c87'; ctx.fillRect(cx - 0.4 * s, base - 0.08 * s, 0.8 * s, 0.08 * s);
    ctx.fillStyle = '#e879f9';
    for (let i = 0; i < 3; i++) { const x = cx - 0.36 * s + i * 0.24 * s; poly(ctx, [x, base - 0.08 * s, x + 0.12 * s, base - 0.46 * s, x + 0.24 * s, base - 0.08 * s]); ctx.fill(); }
    ctx.fillStyle = '#fdf4ff'; for (let i = 0; i < 3; i++) { const x = cx - 0.36 * s + i * 0.24 * s; poly(ctx, [x + 0.1 * s, base - 0.4 * s, x + 0.12 * s, base - 0.46 * s, x + 0.14 * s, base - 0.4 * s]); ctx.fill(); }
  }
  function pit(ctx, cx, floorY, s) { // drawn over the floor row: the hole itself
    ctx.fillStyle = '#020617'; poly(ctx, [cx - 0.45 * s, floorY, cx + 0.45 * s, floorY, cx + 0.38 * s, floorY + s, cx - 0.38 * s, floorY + s]); ctx.fill();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.setLineDash([s * 0.08, s * 0.06]);
    ctx.beginPath(); ctx.moveTo(cx - 0.45 * s, floorY); ctx.lineTo(cx - 0.38 * s, floorY + s); ctx.moveTo(cx + 0.45 * s, floorY); ctx.lineTo(cx + 0.38 * s, floorY + s); ctx.stroke(); ctx.setLineDash([]);
    if (s >= 30) { ctx.fillStyle = '#64748b'; ctx.font = Math.round(s * 0.2) + 'px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('null', cx, floorY + s * 0.5); }
  }
  const CODE = ['for (bug of release) {', '  if (qa.test(bug)) continue;', '  ship(build);', '} // TODO: fix flaky', 'assert(level.isFair());', 'try { run(); } catch (e) {', '  log(e.stack);', '}', 'const KING = findBug();'];
  function backdrop(ctx, x0, y0, ts) {
    ctx.fillStyle = '#0a0f1f'; ctx.fillRect(x0, y0, COLS * ts, ROWS * ts);
    if (ts >= 24) {
      ctx.fillStyle = 'rgba(148,163,184,0.09)'; ctx.font = Math.round(ts * 0.3) + 'px ' + MONO; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      CODE.forEach((l, i) => ctx.fillText((i + 1) + '  ' + l, x0 + ts * 0.3, y0 + ts * (0.6 + i * 0.62)));
      ctx.strokeStyle = '#141c33'; ctx.lineWidth = 1; ctx.beginPath();
      for (let c = 1; c < COLS; c++) { ctx.moveTo(x0 + c * ts, y0); ctx.lineTo(x0 + c * ts, y0 + ROWS * ts); }
      for (let r = 1; r < ROWS; r++) { ctx.moveTo(x0, y0 + r * ts); ctx.lineTo(x0 + COLS * ts, y0 + r * ts); }
      ctx.stroke();
    }
  }
  // Draws a whole level. o: {mini, bug, skip} (skip: no bug, e.g. the editor).
  function drawLevel(ctx, level, b, t, x0, y0, ts, o = {}) {
    backdrop(ctx, x0, y0, ts);
    const fy = y0 + 7 * ts;
    ctx.fillStyle = '#111c36'; ctx.fillRect(x0, fy, COLS * ts, ts);
    ctx.fillStyle = '#22d3ee'; ctx.fillRect(x0, fy, COLS * ts, Math.max(2, ts * 0.06));
    for (const it of level) if (it.k === 'pit') pit(ctx, x0 + (it.c + 0.5) * ts, fy, ts);
    goal(ctx, x0 + 11.5 * ts, fy, ts, t, o.mini);
    ctx.fillStyle = 'rgba(34,211,238,0.18)'; poly(ctx, [x0 + 0.5 * ts, fy - 0.05 * ts, x0 + 0.1 * ts, fy - 0.3 * ts, x0 + 0.9 * ts, fy - 0.3 * ts]); ctx.fill(); // start pad
    for (const it of level) {
      const cx = x0 + (it.c + 0.5) * ts;
      if (it.k === 'turret') { turret(ctx, cx, y0 + (it.r + 0.5) * ts, ts); for (const u of bullets(it, t)) bullet(ctx, x0 + u.x * ts, fy - (GROUND + 1 - it.r - 0.5) * ts, ts); }
      else if (it.k === 'firewall') firewall(ctx, cx, fy, ts, fireOn(t, it), t);
      else if (it.k === 'breakpoint') breakpoint(ctx, cx, fy, ts, t);
      else if (it.k === 'spike') spike(ctx, cx, fy, ts);
      else if (it.k === 'gc') gc(ctx, x0 + gcX(t, it) * ts, fy, ts, t);
    }
    if (b) {
      const blink = b.inv > 0 && Math.floor(t * 12) % 2 === 0;
      beetle(ctx, x0 + b.x * ts, fy - b.h * ts, ts, b.dir, b.leg, { glow: !o.mini, frozen: b.freeze > 0, alpha: blink ? 0.45 : 1 });
      if (b.freeze > 0) { ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x0 + b.x * ts - 0.14 * ts, fy - b.h * ts - 0.95 * ts, 0.1 * ts, 0.26 * ts); ctx.fillRect(x0 + b.x * ts + 0.04 * ts, fy - b.h * ts - 0.95 * ts, 0.1 * ts, 0.26 * ts); }
    }
  }
  // One figure on its own (the figures scene and the phone's trap buttons): cx center, base the feet.
  function figure(ctx, kind, cx, base, s, t) {
    if (kind === 'bug') beetle(ctx, cx, base, s, 1, t, { glow: true });
    else if (kind === 'goal') goal(ctx, cx, base, s, t);
    else if (kind === 'bullet') bullet(ctx, cx, base - 0.5 * s, s);
    else if (kind === 'turret') turret(ctx, cx, base - 0.5 * s, s);
    else if (kind === 'firewall') firewall(ctx, cx, base, s, true, t);
    else if (kind === 'breakpoint') breakpoint(ctx, cx, base, s, t);
    else if (kind === 'gc') gc(ctx, cx, base, s, t);
    else if (kind === 'spike') spike(ctx, cx, base, s);
    else if (kind === 'pit') { ctx.fillStyle = '#111c36'; ctx.fillRect(cx - s * 0.7, base, s * 1.4, s * 0.5); pit(ctx, cx, base, s * 0.5); }
  }
  return { COLS, ROWS, GROUND, KINDS, ORDER, MONO, isGround, clean, cost, newBug, step, plan, botTick, solve, surf, drawLevel, figure };
})();
