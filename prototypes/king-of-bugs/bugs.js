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
    turret:     { name: 'Debugger Turret',   cost: 3, color: '#389aa3' },
    firewall:   { name: 'Firewall',          cost: 2, color: '#e06f3b' },
    breakpoint: { name: 'Breakpoint',        cost: 2, color: '#d95363' },
    gc:         { name: 'Garbage Collector', cost: 3, color: '#62a84b' },
    pit:        { name: 'Null Pit',          cost: 1, color: '#7c6a58' },
    spike:      { name: 'Unit Test Spike',   cost: 1, color: '#a663b8' },
  };
  const ORDER = ['turret', 'firewall', 'breakpoint', 'gc', 'pit', 'spike'];
  const isGround = k => k !== 'turret';
  const MONO = "'Arial Rounded MT Bold', 'Hiragino Maru Gothic ProN', 'Trebuchet MS', ui-rounded, system-ui, sans-serif";
  const CODE_FONT = "'Cascadia Mono', Consolas, 'Courier New', monospace";

  // ---- Level model ------------------------------------------------------------------
  // A level is [{k, c, r}]: kind, column, row. Ground traps always sit on the walking row.
  // ---- Stages: block heights per column (tiles) plus pre-installed traps nobody can remove -----
  // Column 0 (spawn) and 11 (goal) stay flat. fixed items use the same {k, c, r} as player traps.
  const G = GROUND;
  // No fixed firewalls: its burn window is about as long as a jump is high, so which attempts can pass depends on timing.
  // Every stage is checked solvable by the bot with an empty player level (see tests/unit/stages).
  const STAGES = [
    { name: 'Training Meadow', h: [0,0,0,0,0,0,0,0,0,0,0,0], fixed: [], theme: null },
    { name: 'Garden Steps',    h: [0,0,0,1,1,0,0,0,0,0,0,0], fixed: [{ k: 'spike', c: 8, r: G }],
      theme: { sky: '#e3f0d4', hillFar: '#cfe5a8', hillNear: '#a9d681' } },
    { name: 'Hilltop',         h: [0,0,1,1,2,2,1,0,0,0,0,0], fixed: [{ k: 'spike', c: 9, r: G }],
      theme: { sky: '#fbe3cf', hillFar: '#e8cf9f', hillNear: '#cdbf7d' } },
    { name: 'Canyon',          h: [0,0,0,2,2,0,0,2,2,0,0,0], fixed: [{ k: 'spike', c: 4, r: G }, { k: 'turret', c: 11, r: 3 }],
      theme: { sky: '#f7d3b0', hillFar: '#e0a77a', hillNear: '#c98557' } },
    { name: 'Server Gauntlet', h: [0,0,2,2,0,0,0,2,2,0,0,0], fixed: [{ k: 'gc', c: 7, r: G }, { k: 'spike', c: 9, r: G }, { k: 'turret', c: 11, r: 3 }],
      theme: { sky: '#2d3b5c', hillFar: '#44567e', hillNear: '#566b94' } },
  ];
  let STAGE = STAGES[0];
  const setStage = i => { STAGE = STAGES[i] || STAGES[0]; };
  const T = x => STAGE.h[Math.min(11, Math.max(0, Math.floor(x)))]; // block height under x (or column x)
  const all = level => (STAGE.fixed.length ? STAGE.fixed.concat(level) : level);
  const isFixed = (c, r) => STAGE.fixed.some(f => f.c === c && f.r === r);

  function clean(level, budget) {
    const out = [], seen = new Set(STAGE.fixed.map(f => f.c + ',' + f.r)); let spent = 0;
    for (const it of level || []) {
      if (!it || !KINDS[it.k]) continue;
      const c = it.c | 0, r = isGround(it.k) ? GROUND : it.r | 0;
      if (c < 1 || c > 11 || r < 0 || r > GROUND) continue;
      if (isGround(it.k) && c > 10) continue;
      if (it.k === 'turret' && c === 11 && r > 5) continue; // the Release Build sits on column 11
      if (it.k === 'pit' && T(c) > 0) continue;              // no hole in a block
      if (!isGround(it.k) && GROUND - r < T(c)) continue;    // inside a block
      const key = c + ',' + r;
      if (seen.has(key) || spent + KINDS[it.k].cost > budget) continue;
      seen.add(key); spent += KINDS[it.k].cost; out.push({ k: it.k, c, r });
    }
    return out;
  }
  const cost = level => level.reduce((a, it) => a + KINDS[it.k].cost, 0);

  // ---- Simulation -------------------------------------------------------------------
  function newBug() { return { t0: 0, turned: 0, x: 0.5, h: 0, vh: 0, dir: 1, freeze: 0, imm: 0, inv: 0.8, deaths: 0, cleared: false, leg: 0 }; }
  function surfL(L, x) { // height of the surface under x; -Infinity over a pit
    let s = T(x);
    for (const it of L) {
      if (it.k === 'pit' && Math.abs(x - it.c - 0.5) < 0.32) return -Infinity;
      if (it.k === 'turret' && it.r === GROUND && Math.abs(x - it.c - 0.5) < 0.8) s = Math.max(s, 1); // a turret on the floor is a 1-tile wall
    }
    return s;
  }
  const surf = (level, x) => surfL(all(level), x);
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
  function hazard(L, b, t) { // the reason the bug dies here, or null; a breakpoint freezes instead
    for (const it of L) {
      const dx = Math.abs(b.x - it.c - 0.5), up = b.h - T(it.c); // up: height above the block the trap stands on
      if (it.k === 'spike' && dx < 0.35 && up < 0.45) return 'AssertionError: expected true';
      if (it.k === 'firewall' && dx < 0.32 && up < tune.fire_height && fireOn(t, it)) return 'SegFault: core dumped';
      if (it.k === 'gc') { const gx = gcX(t, it); if (Math.abs(b.x - gx) < 0.5 && b.h - T(gx) < 0.65) return 'OutOfMemoryError: heap swept'; }
      if (it.k === 'turret') for (const u of bullets(it, t)) if (Math.abs(u.x - b.x) < 0.4 && u.y > b.h - 0.1 && u.y < b.h + 0.8) return 'NullReferenceException at line ' + (100 + it.c * 7 + it.r);
      if (it.k === 'breakpoint' && dx < 0.45 && up < 0.3 && b.freeze <= 0 && b.imm <= 0) { b.freeze = tune.freeze_time; b.imm = tune.freeze_time + 0.5; return 'freeze'; }
    }
    return null;
  }
  // One step. Returns null or a list of events: jump, freeze, clear, die {why, x, h}.
  function step(level, b, t, dt, tap) {
    const L = all(level);
    let ev = null;
    const add = e => (ev || (ev = [])).push(e);
    if (b.inv > 0) b.inv -= dt;
    if (b.imm > 0) b.imm -= dt;
    const g = 2 * tune.jump_height / (tune.jump_apex * tune.jump_apex), v0 = 2 * tune.jump_height / tune.jump_apex;
    let gh = surfL(L, b.x);
    if (b.freeze > 0) b.freeze -= dt;
    else {
      if (tap && gh > -Infinity && b.h <= gh + 0.001 && b.vh <= 0) { b.vh = v0; add({ t: 'jump' }); }
      const px = b.x;
      b.x += b.dir * tune.walk_speed * dt; b.leg += dt * tune.walk_speed;
      if (b.h < T(b.x) - 0.15) { b.x = px; b.dir = -b.dir; b.turned++; } // a block taller than the bug turns it round
    }
    for (const it of L) if (it.k === 'turret' && it.r === GROUND && b.h < 0.9 && Math.abs(b.x - it.c - 0.5) < 0.8) {
      if (b.x < it.c + 0.5) { b.dir = -1; b.x = it.c - 0.3; } else { b.dir = 1; b.x = it.c + 1.3; }
    }
    if (b.x < 0.35) { b.x = 0.35; b.dir = 1; } else if (b.x > 11.65) { b.x = 11.65; b.dir = -1; }
    gh = surfL(L, b.x);
    b.vh -= g * dt;
    const nh = b.h + b.vh * dt;
    if (gh > -Infinity && nh <= gh && b.h >= gh - 0.15) { b.h = gh; b.vh = 0; } else b.h = nh;
    if (Math.abs(b.x - 11.5) < 0.45 && b.h < 1.8) { b.cleared = true; add({ t: 'clear' }); return ev; }
    let why = b.h < -1 ? 'NullPointerException: pit' : b.inv <= 0 ? hazard(L, b, t - b.t0) : null;
    if (why === 'freeze') { add({ t: 'freeze' }); why = null; }
    if (why) {
      add({ t: 'die', why, x: b.x, h: Math.max(b.h, 0) });
      b.deaths++; b.t0 = t; b.x = 0.5; b.h = 0; b.vh = 0; b.dir = 1; b.freeze = 0; b.imm = 0; b.inv = tune.spawn_inv;
    }
    return ev;
  }

  // ---- Bot: looks ahead, picks the middle of the first safe take-off window --------------
  function plan(level, b, t) {
    const dt = 1 / 60, n = Math.round(tune.bot_horizon / dt); // the same step as the real run: a coarser one under-jumps
    const test = d => {
      const s = { ...b }; let tt = t, tapped = false, land = null;
      for (let i = 0; i < n; i++, tt += dt) {
        const ev = step(level, s, tt, dt, !tapped && tt - t >= d - 1e-9);
        if (ev) for (const e of ev) { if (e.t === 'jump') tapped = true; if (e.t === 'die') return false; if (e.t === 'clear') return true; }
        if (s.turned > b.turned) return false; // bounced off a block: not a way through
        // a jump counts once it lands safe with a short run-up: the next jump is planned from there
        if (tapped && land == null && s.vh <= 0 && s.h <= surf(level, s.x) + 0.001) land = tt;
        if (land != null && tt - land >= 0.25) return true;
      }
      return true;
    };
    if (test(Infinity)) return null;
    const ok = [];
    for (let d = 0; d <= 1.5; d += 1 / 30) { if (test(d)) ok.push(d); else if (ok.length) break; }
    return ok.length ? ok[ok.length >> 1] : null;
  }
  function botTick(level, b, t, m, noise) { // m: the bot's own memory {tj, n, rand}
    if (m.t0 !== b.t0) { m.t0 = b.t0; m.tj = null; } // respawned: a jump planned for the old attempt is void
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

  // ---- Drawing: Animal Crossing x Paper-Craft / Sticker cutouts (never an emoji) ---------
  const poly = (ctx, p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };

  const PAL = {
    kraft: '#d9c3a3',
    cream: '#f2e8d2',
    ivory: '#fffaf0',
    parchment: '#f7edd9',
    cocoa: '#4a3728',
    taupe: '#826d59',
    border: '#d4be9b',
    shadow: 'rgba(76, 54, 34, 0.22)',
    shadowDeep: 'rgba(76, 54, 34, 0.30)',
    sky: '#d8f0ec',
    hillFar: '#bce2b3',
    hillNear: '#98cf8d',
    grass: '#7ac576',
    grassHi: '#9ee094',
    grassSh: '#599e57',
    soil: '#c99666',
    soilDot: '#b58050',
    teal: '#2e8575',
    leaf: '#63b469',
    honey: '#f2be49',
    amberInk: '#b57114',
    coral: '#de5f6a',
    sticker: '#fffdf6',
  };

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  let grainCanvas = null;
  const grainCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function getGrainCanvas() {
    if (grainCanvas) return grainCanvas;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    if (!g) return null;
    for (let i = 0; i < 420; i++) {
      const x = hash(i * 3 + 1) * 128, y = hash(i * 3 + 2) * 128;
      const dark = hash(i * 3 + 3) > 0.45;
      g.fillStyle = dark ? 'rgba(92, 68, 44, 0.055)' : 'rgba(255, 252, 244, 0.08)';
      g.fillRect(x, y, 1.3, 1.3);
    }
    g.lineWidth = 0.8;
    for (let i = 0; i < 48; i++) {
      const x = hash(i * 5 + 901) * 128, y = hash(i * 5 + 902) * 128;
      const a = hash(i * 5 + 903) * Math.PI * 2, len = 4 + hash(i * 5 + 904) * 8;
      g.strokeStyle = i % 2 === 0 ? 'rgba(92, 68, 44, 0.045)' : 'rgba(255, 252, 244, 0.065)';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
    }
    grainCanvas = c;
    return c;
  }
  function grain(ctx) {
    if (grainCache && grainCache.has(ctx)) return grainCache.get(ctx);
    const c = getGrainCanvas();
    const p = c && ctx.createPattern ? ctx.createPattern(c, 'repeat') : null;
    if (grainCache && p) grainCache.set(ctx, p);
    return p;
  }
  function fillGrain(ctx, x, y, w, h, alpha = 1) {
    const p = grain(ctx);
    if (!p) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = p;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function roundPath(ctx, x, y, w, h, r) {
    const cr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    ctx.moveTo(x + cr, y);
    ctx.lineTo(x + w - cr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + cr);
    ctx.lineTo(x + w, y + h - cr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - cr, y + h);
    ctx.lineTo(x + cr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - cr);
    ctx.lineTo(x, y + cr);
    ctx.quadraticCurveTo(x, y, x + cr, y);
    ctx.closePath();
  }

  function tornStrip(ctx, x, y, w, h, o = {}) {
    const step = o.step || 12, amp = o.amp == null ? 2.4 : o.amp, seedOff = o.seed || 0;
    const topTear = !!o.top, botTear = !!o.bottom;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (topTear) {
      for (let px = step; px < w; px += step) {
        const dy = (hash(seedOff + px * 0.37) - 0.5) * 2 * amp;
        ctx.lineTo(x + px, y + dy);
      }
    }
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h);
    if (botTear) {
      for (let px = w - step; px > 0; px -= step) {
        const dy = (hash(seedOff + 500 + px * 0.41) - 0.5) * 2 * amp;
        ctx.lineTo(x + px, y + h + dy);
      }
    }
    ctx.lineTo(x, y + h);
    ctx.closePath();
    if (o.shadow) {
      ctx.shadowColor = o.shadowColor || PAL.shadow;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = o.shadowY != null ? o.shadowY : o.shadow;
      ctx.shadowBlur = Math.abs(o.shadow) * 1.8;
    }
    ctx.fillStyle = o.fill || PAL.ivory;
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    if (o.grain !== false) {
      ctx.clip();
      fillGrain(ctx, x, y - amp - 2, w, h + amp * 2 + 4, 0.9);
    }
    ctx.restore();
  }

  function washiTape(ctx, cx, cy, w = 66, h = 20, angle = -0.06, color = '#a8dec5') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.globalAlpha *= 0.78;
    const hw = w / 2, hh = h / 2, teeth = 4, dt = h / teeth;
    ctx.beginPath();
    ctx.moveTo(-hw, -hh);
    ctx.lineTo(hw, -hh);
    for (let i = 0; i < teeth; i++) {
      ctx.lineTo(hw - (i % 2 === 0 ? 3.5 : 0), -hh + (i + 0.5) * dt);
      ctx.lineTo(hw, -hh + (i + 1) * dt);
    }
    ctx.lineTo(-hw, hh);
    for (let i = teeth; i > 0; i--) {
      ctx.lineTo(-hw + (i % 2 === 1 ? 3.5 : 0), -hh + (i - 0.5) * dt);
      ctx.lineTo(-hw, -hh + (i - 1) * dt);
    }
    ctx.closePath();
    ctx.shadowColor = 'rgba(76, 54, 34, 0.14)';
    ctx.shadowOffsetY = 2; ctx.shadowBlur = 3;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.45)';
    ctx.lineWidth = 2;
    for (let sx = -hw - 12; sx < hw + 12; sx += 9) {
      ctx.beginPath(); ctx.moveTo(sx, -hh); ctx.lineTo(sx + 8, hh); ctx.stroke();
    }
    ctx.restore();
  }

  function card(ctx, x, y, w, h, o = {}) {
    const fill = o.fill || PAL.ivory, stroke = o.stroke === undefined ? PAL.border : o.stroke;
    const r = o.r == null ? 16 : o.r, sh = o.shadow == null ? 5 : o.shadow;
    const lw = o.lineWidth == null ? 2.5 : o.lineWidth;
    ctx.save();
    if (sh > 0) {
      ctx.shadowColor = PAL.shadow;
      ctx.shadowOffsetX = sh * 0.45;
      ctx.shadowOffsetY = sh;
      ctx.shadowBlur = sh * 1.6;
    }
    roundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    if (o.grain !== false) {
      ctx.save();
      roundPath(ctx, x, y, w, h, r);
      ctx.clip();
      fillGrain(ctx, x, y, w, h, 0.9);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + r * 0.5, y + 1.5); ctx.lineTo(x + w - r * 0.5, y + 1.5); ctx.stroke();
      ctx.restore();
    }
    if (stroke) {
      roundPath(ctx, x, y, w, h, r);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
    if (o.stitch) {
      const ins = o.stitchInset == null ? 6 : o.stitchInset;
      roundPath(ctx, x + ins, y + ins, w - ins * 2, h - ins * 2, Math.max(4, r - ins));
      ctx.strokeStyle = o.stitchColor || 'rgba(180, 152, 118, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    if (o.tape) washiTape(ctx, x + w / 2, y + 1, o.tapeW || 68, 18, o.tapeAngle == null ? -0.04 : o.tapeAngle, o.tape);
  }

  function pill(ctx, x, y, w, h, fill, stroke, shadow = 3) {
    ctx.save();
    if (shadow > 0) {
      ctx.shadowColor = PAL.shadow;
      ctx.shadowOffsetX = shadow * 0.35;
      ctx.shadowOffsetY = shadow;
      ctx.shadowBlur = shadow * 1.4;
    }
    roundPath(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function leaf(ctx, x, y, s, angle = -0.3, fill = '#6bc474') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(-0.08 * s, 0.42 * s);
      ctx.quadraticCurveTo(-0.46 * s, 0.14 * s, -0.34 * s, -0.26 * s);
      ctx.quadraticCurveTo(-0.14 * s, -0.58 * s, 0.04 * s, -0.56 * s);
      ctx.quadraticCurveTo(0.32 * s, -0.5 * s, 0.38 * s, -0.14 * s);
      // classic Animal Crossing cozy leaf notch
      ctx.lineTo(0.16 * s, -0.02 * s);
      ctx.lineTo(0.36 * s, 0.08 * s);
      ctx.quadraticCurveTo(0.28 * s, 0.38 * s, -0.04 * s, 0.42 * s);
      ctx.closePath();
    };
    ctx.save();
    ctx.shadowColor = PAL.shadow;
    ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 2.2; ctx.shadowBlur = 3;
    trace();
    ctx.strokeStyle = PAL.sticker;
    ctx.lineWidth = Math.max(2.5, s * 0.16);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.stroke();
    ctx.fillStyle = PAL.sticker; ctx.fill();
    ctx.restore();
    // stem
    ctx.strokeStyle = '#53995b';
    ctx.lineWidth = Math.max(1.5, s * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-0.05 * s, 0.36 * s); ctx.quadraticCurveTo(-0.12 * s, 0.56 * s, -0.22 * s, 0.62 * s); ctx.stroke();
    // leaf fill
    trace();
    ctx.fillStyle = fill; ctx.fill();
    // soft vein crease
    ctx.strokeStyle = 'rgba(255, 253, 246, 0.55)';
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath(); ctx.moveTo(-0.03 * s, 0.34 * s); ctx.quadraticCurveTo(0.02 * s, -0.04 * s, 0.03 * s, -0.4 * s); ctx.stroke();
    ctx.restore();
  }

  function stickerPath(ctx, traceFn, rimW, shadowOn = true) {
    ctx.save();
    if (shadowOn) {
      ctx.shadowColor = 'rgba(72, 48, 28, 0.28)';
      ctx.shadowOffsetX = 1.5;
      ctx.shadowOffsetY = 2.5;
      ctx.shadowBlur = 3.5;
    }
    traceFn(ctx);
    ctx.strokeStyle = PAL.sticker;
    ctx.lineWidth = rimW;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = PAL.sticker;
    ctx.fill();
    ctx.restore();
  }

  const Paper = { PAL, hash, grain, fillGrain, roundPath, tornStrip, washiTape, card, pill, leaf, stickerPath };

  function beetle(ctx, x, y, s, dir, leg, o = {}) { // x center, y the feet
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    const traceSticker = () => {
      ctx.beginPath();
      ctx.ellipse(-0.08 * s, -0.3 * s, 0.38 * s, 0.35 * s, 0, Math.PI, 2 * Math.PI);
      ctx.lineTo(0.51 * s, -0.3 * s);
      ctx.arc(0.36 * s, -0.3 * s, 0.16 * s, 0, Math.PI * 0.85);
      ctx.lineTo(0.38 * s, -0.03 * s);
      ctx.lineTo(-0.28 * s, -0.03 * s);
      ctx.closePath();
    };
    if (s >= 22) {
      stickerPath(ctx, traceSticker, Math.max(3, s * 0.11), true);
    }
    // cozy rounded legs
    ctx.strokeStyle = '#634632'; ctx.lineWidth = Math.max(1.5, s * 0.065); ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const lx = (-0.2 + i * 0.17) * s, sw = Math.sin(leg * 7 + i * 2.1) * 0.08 * s;
      ctx.beginPath(); ctx.moveTo(lx, -0.28 * s); ctx.lineTo(lx + sw, -0.03 * s); ctx.stroke();
    }
    // curved antennae with cute bobble tips
    ctx.strokeStyle = '#634632'; ctx.lineWidth = Math.max(1.2, s * 0.045);
    ctx.beginPath(); ctx.moveTo(0.32 * s, -0.48 * s); ctx.quadraticCurveTo(0.48 * s, -0.78 * s, 0.61 * s, -0.76 * s);
    ctx.moveTo(0.36 * s, -0.47 * s); ctx.quadraticCurveTo(0.58 * s, -0.64 * s, 0.68 * s, -0.58 * s); ctx.stroke();
    ctx.fillStyle = o.frozen ? '#9bd7f2' : '#f2be49';
    ctx.beginPath(); ctx.arc(0.61 * s, -0.76 * s, Math.max(1.5, s * 0.045), 0, Math.PI * 2);
    ctx.arc(0.68 * s, -0.58 * s, Math.max(1.5, s * 0.045), 0, Math.PI * 2); ctx.fill();

    // layered flat craft-paper shell
    const shellTop = o.frozen ? '#bce5f7' : '#5cc8bd';
    const shellLow = o.frozen ? '#8acae8' : '#41a89e';
    ctx.save();
    ctx.beginPath(); ctx.ellipse(-0.08 * s, -0.3 * s, 0.36 * s, 0.34 * s, 0, Math.PI, 2 * Math.PI); ctx.closePath();
    ctx.fillStyle = shellTop; ctx.fill();
    ctx.clip();
    ctx.fillStyle = shellLow;
    ctx.fillRect(-0.5 * s, -0.42 * s, 0.9 * s, 0.18 * s);
    // soft paper sheen crescent
    ctx.fillStyle = 'rgba(255, 253, 246, 0.35)';
    ctx.beginPath(); ctx.ellipse(-0.14 * s, -0.53 * s, 0.22 * s, 0.07 * s, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // wing crease + cute paper spots
    ctx.strokeStyle = o.frozen ? '#528eb3' : '#2d7d74'; ctx.lineWidth = Math.max(1.2, s * 0.04);
    ctx.beginPath(); ctx.moveTo(-0.08 * s, -0.63 * s); ctx.lineTo(-0.08 * s, -0.31 * s); ctx.stroke();
    ctx.fillStyle = o.frozen ? '#fffdf6' : '#fff7e0';
    ctx.beginPath(); ctx.arc(-0.22 * s, -0.43 * s, 0.055 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = o.frozen ? '#e0f4fc' : '#f48982';
    ctx.beginPath(); ctx.arc(0.06 * s, -0.46 * s, 0.05 * s, 0, Math.PI * 2); ctx.fill();

    // friendly cocoa head
    ctx.fillStyle = '#4f3928'; ctx.beginPath(); ctx.ellipse(0.35 * s, -0.3 * s, 0.155 * s, 0.145 * s, 0, 0, 2 * Math.PI); ctx.fill();
    // rosy peach cheek
    ctx.fillStyle = '#f6a49a'; ctx.beginPath(); ctx.ellipse(0.32 * s, -0.23 * s, 0.055 * s, 0.035 * s, 0, 0, 2 * Math.PI); ctx.fill();
    // big bright eye
    ctx.fillStyle = '#fffdf6'; ctx.beginPath(); ctx.ellipse(0.39 * s, -0.34 * s, 0.068 * s, 0.076 * s, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#2d1e14'; ctx.beginPath(); ctx.ellipse(0.41 * s, -0.34 * s, 0.036 * s, 0.044 * s, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0.425 * s, -0.36 * s, 0.015 * s, 0, Math.PI * 2); ctx.fill();
    // tiny honey smile / mandible
    ctx.fillStyle = '#f2be49'; poly(ctx, [0.47 * s, -0.22 * s, 0.56 * s, -0.15 * s, 0.45 * s, -0.15 * s]); ctx.fill();
    ctx.restore();
  }

  function goal(ctx, cx, base, s, t, small) {
    const bob = small ? 0 : Math.sin(t * 3) * 0.04 * s, y = base - 0.05 * s + bob;
    ctx.save();
    const traceParcel = () => {
      ctx.beginPath();
      ctx.moveTo(cx - 0.34 * s, y);
      ctx.lineTo(cx - 0.34 * s, y - 0.5 * s);
      ctx.lineTo(cx - 0.2 * s, y - 0.64 * s);
      ctx.lineTo(cx + 0.02 * s, y - 0.64 * s);
      ctx.lineTo(cx + 0.05 * s, y - 0.78 * s);
      ctx.lineTo(cx + 0.18 * s, y - 0.64 * s);
      ctx.lineTo(cx + 0.44 * s, y - 0.64 * s);
      ctx.lineTo(cx + 0.44 * s, y - 0.14 * s);
      ctx.lineTo(cx + 0.3 * s, y);
      ctx.closePath();
    };
    stickerPath(ctx, traceParcel, Math.max(2.5, s * 0.1), !small);
    // kraft-gold gift parcel faces
    ctx.fillStyle = '#f6c95b'; poly(ctx, [cx - 0.34 * s, y, cx - 0.34 * s, y - 0.5 * s, cx + 0.3 * s, y - 0.5 * s, cx + 0.3 * s, y]); ctx.fill();
    ctx.fillStyle = '#fce293'; poly(ctx, [cx - 0.34 * s, y - 0.5 * s, cx - 0.2 * s, y - 0.64 * s, cx + 0.44 * s, y - 0.64 * s, cx + 0.3 * s, y - 0.5 * s]); ctx.fill();
    ctx.fillStyle = '#dca236'; poly(ctx, [cx + 0.3 * s, y, cx + 0.3 * s, y - 0.5 * s, cx + 0.44 * s, y - 0.64 * s, cx + 0.44 * s, y - 0.14 * s]); ctx.fill();
    // coral-red Animal Crossing parcel ribbon
    ctx.fillStyle = '#e26363';
    ctx.fillRect(cx - 0.07 * s, y - 0.5 * s, 0.11 * s, 0.5 * s);
    poly(ctx, [cx - 0.07 * s, y - 0.5 * s, cx + 0.07 * s, y - 0.64 * s, cx + 0.18 * s, y - 0.64 * s, cx + 0.04 * s, y - 0.5 * s]); ctx.fill();
    ctx.fillRect(cx - 0.34 * s, y - 0.3 * s, 0.64 * s, 0.09 * s);
    poly(ctx, [cx + 0.3 * s, y - 0.3 * s, cx + 0.44 * s, y - 0.44 * s, cx + 0.44 * s, y - 0.35 * s, cx + 0.3 * s, y - 0.21 * s]); ctx.fill();
    // two-loop paper bow on top
    ctx.fillStyle = '#ec7575';
    ctx.beginPath(); ctx.ellipse(cx - 0.03 * s, y - 0.67 * s, 0.11 * s, 0.065 * s, -0.35, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 0.17 * s, y - 0.67 * s, 0.11 * s, 0.065 * s, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c84a4a';
    ctx.beginPath(); ctx.arc(cx + 0.07 * s, y - 0.63 * s, 0.055 * s, 0, Math.PI * 2); ctx.fill();
    if (!small) {
      // little cream paper tag
      roundPath(ctx, cx - 0.3 * s, y - 0.42 * s, 0.22 * s, 0.16 * s, 0.03 * s);
      ctx.fillStyle = '#fffaf0'; ctx.fill();
      ctx.fillStyle = '#59381f'; ctx.font = 'bold ' + Math.round(s * 0.12) + 'px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('v1.0', cx - 0.19 * s, y - 0.34 * s);
    }
    ctx.restore();
  }

  function turret(ctx, cx, cy, s) { // cell center; barrel points left
    ctx.save();
    stickerPath(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(cx - 0.32 * s, cy + 0.45 * s);
      ctx.lineTo(cx - 0.22 * s, cy + 0.18 * s);
      ctx.lineTo(cx - 0.5 * s, cy + 0.08 * s);
      ctx.lineTo(cx - 0.5 * s, cy - 0.12 * s);
      ctx.lineTo(cx - 0.28 * s, cy - 0.12 * s);
      ctx.lineTo(cx - 0.28 * s, cy - 0.28 * s);
      ctx.lineTo(cx + 0.32 * s, cy - 0.28 * s);
      ctx.lineTo(cx + 0.32 * s, cy + 0.2 * s);
      ctx.lineTo(cx + 0.4 * s, cy + 0.45 * s);
      ctx.closePath();
    }, Math.max(2.5, s * 0.1), true);
    // wooden-kraft tripod base
    ctx.fillStyle = '#a97c50'; poly(ctx, [cx - 0.32 * s, cy + 0.45 * s, cx - 0.2 * s, cy + 0.18 * s, cx + 0.3 * s, cy + 0.18 * s, cx + 0.4 * s, cy + 0.45 * s]); ctx.fill();
    ctx.fillStyle = '#8a613b'; ctx.fillRect(cx - 0.16 * s, cy + 0.25 * s, 0.36 * s, 0.08 * s);
    // rounded pastel-teal turret head
    roundPath(ctx, cx - 0.28 * s, cy - 0.28 * s, 0.6 * s, 0.48 * s, 0.1 * s);
    ctx.fillStyle = '#54b5b8'; ctx.fill();
    roundPath(ctx, cx - 0.28 * s, cy - 0.04 * s, 0.6 * s, 0.24 * s, 0.08 * s);
    ctx.fillStyle = '#3c9499'; ctx.fill();
    // chunky brown-kraft barrel + honey-gold cuff
    roundPath(ctx, cx - 0.5 * s, cy - 0.12 * s, 0.32 * s, 0.2 * s, 0.06 * s);
    ctx.fillStyle = '#7d5738'; ctx.fill();
    ctx.fillStyle = '#f2c14e'; ctx.fillRect(cx - 0.5 * s, cy - 0.12 * s, 0.07 * s, 0.2 * s);
    // cream-mint viewfinder lens
    roundPath(ctx, cx - 0.06 * s, cy - 0.2 * s, 0.28 * s, 0.13 * s, 0.05 * s);
    ctx.fillStyle = '#ddf6f2'; ctx.fill();
    ctx.strokeStyle = '#2d767a'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.stroke();
    ctx.restore();
  }

  function bullet(ctx, x, y, s) {
    ctx.save();
    // dashed cream-gold paper motion trail
    ctx.strokeStyle = 'rgba(242, 190, 73, 0.65)';
    ctx.lineWidth = Math.max(1.5, s * 0.05);
    ctx.setLineDash([s * 0.09, s * 0.07]);
    ctx.beginPath(); ctx.moveTo(x + 0.12 * s, y); ctx.lineTo(x + 0.44 * s, y); ctx.stroke();
    ctx.setLineDash([]);
    // folded paper dart with sticker rim
    stickerPath(ctx, () => poly(ctx, [x - 0.16 * s, y, x + 0.02 * s, y - 0.11 * s, x + 0.14 * s, y, x + 0.02 * s, y + 0.11 * s]), Math.max(2, s * 0.08), true);
    ctx.fillStyle = '#f6c445'; poly(ctx, [x - 0.16 * s, y, x + 0.02 * s, y - 0.11 * s, x + 0.14 * s, y]); ctx.fill();
    ctx.fillStyle = '#dfa026'; poly(ctx, [x - 0.16 * s, y, x + 0.14 * s, y, x + 0.02 * s, y + 0.11 * s]); ctx.fill();
    ctx.restore();
  }

  function firewall(ctx, cx, base, s, on, t) {
    ctx.save();
    // cozy stone/brick craft hearth base
    roundPath(ctx, cx - 0.34 * s, base - 0.18 * s, 0.68 * s, 0.18 * s, 0.05 * s);
    ctx.fillStyle = '#9e7356'; ctx.fill();
    ctx.fillStyle = '#c89b79';
    for (let i = 0; i < 3; i++) {
      roundPath(ctx, cx - 0.3 * s + i * 0.21 * s, base - 0.15 * s, 0.17 * s, 0.09 * s, 0.03 * s);
      ctx.fill();
    }
    if (on) {
      const f = Math.sin(t * 22) * 0.04 * s;
      const traceFlame = () => poly(ctx, [cx - 0.28 * s, base - 0.17 * s, cx - 0.2 * s, base - 1.2 * s + f, cx - 0.08 * s, base - 0.72 * s, cx + 0.02 * s, base - 1.9 * s - f, cx + 0.14 * s, base - 0.9 * s, cx + 0.26 * s, base - 1.4 * s + f, cx + 0.3 * s, base - 0.17 * s]);
      stickerPath(ctx, traceFlame, Math.max(2.5, s * 0.1), true);
      ctx.fillStyle = '#ed7342'; traceFlame(); ctx.fill();
      ctx.fillStyle = '#f8a542'; poly(ctx, [cx - 0.2 * s, base - 0.17 * s, cx - 0.12 * s, base - 1.0 * s - f, cx - 0.02 * s, base - 0.62 * s, cx + 0.06 * s, base - 1.38 * s + f, cx + 0.2 * s, base - 0.17 * s]); ctx.fill();
      ctx.fillStyle = '#fde06b'; poly(ctx, [cx - 0.12 * s, base - 0.17 * s, cx - 0.03 * s, base - 0.78 * s + f, cx + 0.04 * s, base - 0.48 * s, cx + 0.11 * s, base - 0.88 * s - f, cx + 0.15 * s, base - 0.17 * s]); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(224, 111, 59, 0.55)';
      ctx.lineWidth = Math.max(1.2, s * 0.03);
      ctx.setLineDash([s * 0.08, s * 0.08]);
      roundPath(ctx, cx - 0.3 * s, base - 1.9 * s, 0.6 * s, 1.72 * s, 0.08 * s);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f59f5b';
      ctx.beginPath(); ctx.arc(cx - 0.12 * s, base - 0.22 * s, 0.035 * s, 0, Math.PI * 2);
      ctx.arc(cx + 0.08 * s, base - 0.24 * s, 0.03 * s, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function breakpoint(ctx, cx, base, s, t) {
    ctx.save();
    // pastel coral-pink ground zone with stitched dashed border
    roundPath(ctx, cx - 0.45 * s, base - 0.3 * s, 0.9 * s, 0.3 * s, 0.06 * s);
    ctx.fillStyle = 'rgba(226, 99, 108, 0.18)'; ctx.fill();
    ctx.strokeStyle = '#d95363'; ctx.lineWidth = Math.max(1.2, s * 0.035); ctx.setLineDash([s * 0.1, s * 0.07]);
    ctx.stroke(); ctx.setLineDash([]);
    // wooden craft-stick post
    ctx.fillStyle = '#a87951';
    roundPath(ctx, cx - 0.04 * s, base - 0.9 * s, 0.08 * s, 0.62 * s, 0.03 * s); ctx.fill();
    // white-rimmed octagonal coral-red paper pause sign
    const k = 0.21 * s, cy = base - 0.98 * s, a = 0.4142 * k;
    const traceOct = () => poly(ctx, [cx - a, cy - k, cx + a, cy - k, cx + k, cy - a, cx + k, cy + a, cx + a, cy + k, cx - a, cy + k, cx - k, cy + a, cx - k, cy - a]);
    stickerPath(ctx, traceOct, Math.max(2.5, s * 0.1), true);
    ctx.fillStyle = '#e25d6b'; traceOct(); ctx.fill();
    // rounded cream pause bars
    ctx.fillStyle = PAL.ivory;
    roundPath(ctx, cx - 0.095 * s, cy - 0.1 * s, 0.065 * s, 0.2 * s, 0.025 * s); ctx.fill();
    roundPath(ctx, cx + 0.03 * s, cy - 0.1 * s, 0.065 * s, 0.2 * s, 0.025 * s); ctx.fill();
    ctx.restore();
  }

  function gc(ctx, x, base, s, t) {
    ctx.save();
    stickerPath(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(x - 0.44 * s, base - 0.78 * s);
      ctx.lineTo(x + 0.44 * s, base - 0.78 * s);
      ctx.lineTo(x + 0.44 * s, base - 0.66 * s);
      ctx.lineTo(x + 0.34 * s, base - 0.15 * s);
      ctx.lineTo(x + 0.16 * s, base - 0.15 * s);
      ctx.arc(x, base - 0.14 * s, 0.18 * s, 0, Math.PI);
      ctx.lineTo(x - 0.34 * s, base - 0.15 * s);
      ctx.lineTo(x - 0.44 * s, base - 0.66 * s);
      ctx.closePath();
    }, Math.max(2.5, s * 0.1), true);
    // meadow-green craft-paper bin
    poly(ctx, [x - 0.4 * s, base - 0.7 * s, x + 0.4 * s, base - 0.7 * s, x + 0.32 * s, base - 0.16 * s, x - 0.32 * s, base - 0.16 * s]);
    ctx.fillStyle = '#6db55b'; ctx.fill();
    poly(ctx, [x - 0.36 * s, base - 0.42 * s, x + 0.36 * s, base - 0.42 * s, x + 0.32 * s, base - 0.16 * s, x - 0.32 * s, base - 0.16 * s]);
    ctx.fillStyle = '#529642'; ctx.fill();
    // overhanging lid
    roundPath(ctx, x - 0.44 * s, base - 0.79 * s, 0.88 * s, 0.12 * s, 0.04 * s);
    ctx.fillStyle = '#9cd685'; ctx.fill();
    // 3 cream vertical slats
    ctx.fillStyle = 'rgba(255, 250, 240, 0.75)';
    for (let i = -1; i <= 1; i++) {
      roundPath(ctx, x + i * 0.2 * s - 0.03 * s, base - 0.6 * s, 0.06 * s, 0.32 * s, 0.025 * s);
      ctx.fill();
    }
    // spinning scalloped brush wheel
    const w = 0.16 * s, wy = base - 0.14 * s, a = t * 6;
    ctx.fillStyle = '#f2be49'; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? w * 0.72 : w * 1.15, an = a + i * Math.PI / 4; ctx.lineTo(x + Math.cos(an) * r, wy + Math.sin(an) * r); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#529642'; ctx.beginPath(); ctx.arc(x, wy, w * 0.42, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function spike(ctx, cx, base, s) {
    ctx.save();
    stickerPath(ctx, () => {
      ctx.beginPath();
      ctx.moveTo(cx - 0.4 * s, base);
      ctx.lineTo(cx - 0.4 * s, base - 0.09 * s);
      for (let i = 0; i < 3; i++) {
        const x = cx - 0.36 * s + i * 0.24 * s;
        ctx.lineTo(x + 0.12 * s, base - 0.46 * s);
        ctx.lineTo(x + 0.24 * s, base - 0.09 * s);
      }
      ctx.lineTo(cx + 0.4 * s, base - 0.09 * s);
      ctx.lineTo(cx + 0.4 * s, base);
      ctx.closePath();
    }, Math.max(2.5, s * 0.09), true);
    // warm plum cardstock base strip
    roundPath(ctx, cx - 0.4 * s, base - 0.09 * s, 0.8 * s, 0.09 * s, 0.03 * s);
    ctx.fillStyle = '#8b569e'; ctx.fill();
    // 3 origami paper-cut spikes (lit left facet + shaded right facet)
    for (let i = 0; i < 3; i++) {
      const x = cx - 0.36 * s + i * 0.24 * s;
      ctx.fillStyle = '#c584d8';
      poly(ctx, [x, base - 0.09 * s, x + 0.12 * s, base - 0.46 * s, x + 0.12 * s, base - 0.09 * s]); ctx.fill();
      ctx.fillStyle = '#a663b8';
      poly(ctx, [x + 0.12 * s, base - 0.09 * s, x + 0.12 * s, base - 0.46 * s, x + 0.24 * s, base - 0.09 * s]); ctx.fill();
    }
    ctx.restore();
  }

  function pit(ctx, cx, floorY, s) { // recessed cut-paper hole over the floor row
    ctx.save();
    // deep warm walnut cavity
    ctx.fillStyle = '#5f4837';
    poly(ctx, [cx - 0.45 * s, floorY, cx + 0.45 * s, floorY, cx + 0.38 * s, floorY + s, cx - 0.38 * s, floorY + s]); ctx.fill();
    // top overhang shadow lip
    ctx.fillStyle = '#4a3728';
    poly(ctx, [cx - 0.45 * s, floorY, cx + 0.45 * s, floorY, cx + 0.42 * s, floorY + s * 0.22, cx - 0.42 * s, floorY + s * 0.22]); ctx.fill();
    // torn-kraft inner trim + dashed scissor-cut lines
    ctx.strokeStyle = '#dec9ac'; ctx.lineWidth = Math.max(1.2, s * 0.035); ctx.setLineDash([s * 0.09, s * 0.06]);
    ctx.beginPath(); ctx.moveTo(cx - 0.45 * s, floorY); ctx.lineTo(cx - 0.38 * s, floorY + s);
    ctx.moveTo(cx + 0.45 * s, floorY); ctx.lineTo(cx + 0.38 * s, floorY + s); ctx.stroke(); ctx.setLineDash([]);
    if (s >= 30) {
      ctx.fillStyle = '#ebd9be'; ctx.font = 'bold ' + Math.round(s * 0.2) + 'px ' + MONO;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('null', cx, floorY + s * 0.56);
    }
    ctx.restore();
  }

  const CODE = ['for (bug of release) {', '  if (qa.test(bug)) continue;', '  ship(build);', '} // TODO: fix flaky', 'assert(level.isFair());', 'try { run(); } catch (e) {', '  log(e.stack);', '}', 'const KING = findBug();'];

  function cloudCutout(ctx, cx, cy, s) {
    ctx.save();
    ctx.shadowColor = 'rgba(76, 54, 34, 0.14)';
    ctx.shadowOffsetY = 2.5; ctx.shadowBlur = 4;
    ctx.fillStyle = PAL.sticker;
    ctx.beginPath();
    ctx.arc(cx - 0.38 * s, cy + 0.08 * s, 0.26 * s, 0, Math.PI * 2);
    ctx.arc(cx - 0.06 * s, cy - 0.06 * s, 0.34 * s, 0, Math.PI * 2);
    ctx.arc(cx + 0.3 * s, cy + 0.06 * s, 0.27 * s, 0, Math.PI * 2);
    ctx.rect(cx - 0.38 * s, cy + 0.05 * s, 0.68 * s, 0.29 * s);
    ctx.fill();
    ctx.restore();
  }

  function backdrop(ctx, x0, y0, ts) {
    const w = COLS * ts, h = ROWS * ts;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
    const th = STAGE.theme || PAL;
    ctx.fillStyle = th.sky;
    ctx.fillRect(x0, y0, w, h);
    if (ts >= 24) fillGrain(ctx, x0, y0, w, h, 0.75);

    // 3 fluffy paper-cut clouds
    cloudCutout(ctx, x0 + w * 0.18, y0 + h * 0.2, ts * 0.85);
    cloudCutout(ctx, x0 + w * 0.55, y0 + h * 0.14, ts * 0.72);
    cloudCutout(ctx, x0 + w * 0.84, y0 + h * 0.24, ts * 0.8);

    // far pastel green rolling paper hill
    const gy = y0 + GROUND * ts + ts;
    ctx.save();
    ctx.shadowColor = 'rgba(76, 54, 34, 0.13)';
    ctx.shadowOffsetY = -2; ctx.shadowBlur = 4;
    ctx.fillStyle = th.hillFar;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, gy);
    ctx.quadraticCurveTo(x0 + w * 0.24, gy - h * 0.28, x0 + w * 0.54, gy - h * 0.14);
    ctx.quadraticCurveTo(x0 + w * 0.82, gy - h * 0.3, x0 + w + 4, gy - h * 0.1);
    ctx.lineTo(x0 + w + 4, gy + 4); ctx.lineTo(x0 - 4, gy + 4); ctx.closePath();
    ctx.fill();
    ctx.restore();

    // near pastel green rolling paper hill
    ctx.save();
    ctx.shadowColor = 'rgba(76, 54, 34, 0.15)';
    ctx.shadowOffsetY = -2; ctx.shadowBlur = 4;
    ctx.fillStyle = th.hillNear;
    ctx.beginPath();
    ctx.moveTo(x0 - 4, gy);
    ctx.quadraticCurveTo(x0 + w * 0.16, gy - h * 0.1, x0 + w * 0.42, gy - h * 0.18);
    ctx.quadraticCurveTo(x0 + w * 0.72, gy - h * 0.06, x0 + w + 4, gy - h * 0.2);
    ctx.lineTo(x0 + w + 4, gy + 4); ctx.lineTo(x0 - 4, gy + 4); ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (ts >= 24) {
      // faint sepia sketchbook code lines & craft-notebook grid
      ctx.fillStyle = 'rgba(105, 84, 62, 0.13)';
      ctx.font = Math.round(ts * 0.3) + 'px ' + CODE_FONT;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      CODE.forEach((l, i) => ctx.fillText((i + 1) + '  ' + l, x0 + ts * 0.3, y0 + ts * (0.6 + i * 0.62)));
      ctx.strokeStyle = 'rgba(118, 96, 72, 0.12)'; ctx.lineWidth = 1; ctx.beginPath();
      for (let c = 1; c < COLS; c++) { ctx.moveTo(x0 + c * ts, y0); ctx.lineTo(x0 + c * ts, y0 + h); }
      for (let r = 1; r < ROWS; r++) { ctx.moveTo(x0, y0 + r * ts); ctx.lineTo(x0 + w, y0 + r * ts); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draws a whole level. o: {mini, bug, skip} (skip: no bug, e.g. the editor).
  function drawLevel(ctx, level, b, t, x0, y0, ts, o = {}) {
    if (b) t -= b.t0; // traps restart with the bug: bullets, fire and the collector follow this attempt's clock
    backdrop(ctx, x0, y0, ts);
    const L = all(level), fy = y0 + 7 * ts, lw = COLS * ts;
    // layered craft-paper soil floor
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, fy, lw, ts); ctx.clip();
    ctx.fillStyle = PAL.soil; ctx.fillRect(x0, fy, lw, ts);
    if (ts >= 16) {
      ctx.fillStyle = PAL.soilDot;
      for (let c = 0; c < COLS; c++) {
        const bx = x0 + (c + 0.35) * ts, by = fy + ts * 0.62;
        roundPath(ctx, bx - ts * 0.11, by - ts * 0.08, ts * 0.22, ts * 0.16, ts * 0.06); ctx.fill();
        roundPath(ctx, x0 + (c + 0.72) * ts, fy + ts * 0.44, ts * 0.14, ts * 0.12, ts * 0.05); ctx.fill();
      }
      fillGrain(ctx, x0, fy, lw, ts, 0.8);
    }
    // torn-edge meadow grass paper strip with cast shadow
    const gh = Math.max(4, ts * 0.26);
    tornStrip(ctx, x0, fy, lw, gh, {
      fill: PAL.grass, bottom: true, step: Math.max(6, ts * 0.28), amp: Math.max(1, ts * 0.045),
      seed: 17, shadow: Math.max(1.5, ts * 0.05), shadowColor: 'rgba(76, 54, 34, 0.22)', grain: ts >= 20,
    });
    ctx.fillStyle = PAL.grassHi; ctx.fillRect(x0, fy, lw, Math.max(1.5, ts * 0.06));
    ctx.restore();

    for (let c = 0; c < COLS;) { // raised blocks, one slab per run of equal height
      const hh = STAGE.h[c]; if (!hh) { c++; continue; }
      let e = c; while (e + 1 < COLS && STAGE.h[e + 1] === hh) e++;
      const bx = x0 + c * ts, bw = (e - c + 1) * ts, by = fy - hh * ts;
      ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, hh * ts); ctx.clip();
      ctx.fillStyle = PAL.soil; ctx.fillRect(bx, by, bw, hh * ts);
      if (ts >= 16) {
        fillGrain(ctx, bx, by, bw, hh * ts, 0.8); ctx.fillStyle = PAL.soilDot;
        for (let i = c; i <= e; i++) for (let j = 0; j < hh; j++) { roundPath(ctx, x0 + (i + 0.3) * ts, by + (j + 0.6) * ts, ts * 0.22, ts * 0.16, ts * 0.06); ctx.fill(); }
      }
      tornStrip(ctx, bx, by, bw, Math.max(4, ts * 0.26), { fill: PAL.grass, bottom: true, step: Math.max(6, ts * 0.28), amp: Math.max(1, ts * 0.045), seed: 17 + c, shadow: Math.max(1.5, ts * 0.05), shadowColor: 'rgba(76, 54, 34, 0.22)', grain: ts >= 20 });
      ctx.fillStyle = PAL.grassHi; ctx.fillRect(bx, by, bw, Math.max(1.5, ts * 0.06));
      ctx.restore();
      c = e + 1;
    }
    for (const it of L) if (it.k === 'pit') pit(ctx, x0 + (it.c + 0.5) * ts, fy, ts);
    goal(ctx, x0 + 11.5 * ts, fy, ts, t, o.mini);
    // cream-and-mint paper-cut start mat at col 0
    ctx.save();
    ctx.fillStyle = PAL.sticker;
    poly(ctx, [x0 + 0.5 * ts, fy - 0.04 * ts, x0 + 0.09 * ts, fy - 0.31 * ts, x0 + 0.91 * ts, fy - 0.31 * ts]); ctx.fill();
    ctx.fillStyle = '#89d4ae';
    poly(ctx, [x0 + 0.5 * ts, fy - 0.08 * ts, x0 + 0.16 * ts, fy - 0.27 * ts, x0 + 0.84 * ts, fy - 0.27 * ts]); ctx.fill();
    ctx.restore();

    for (const it of L) {
      const cx = x0 + (it.c + 0.5) * ts, gy = fy - T(it.c) * ts; // gy: top of the block this trap stands on
      if (it.k === 'turret') { turret(ctx, cx, y0 + (it.r + 0.5) * ts, ts); for (const u of bullets(it, t)) bullet(ctx, x0 + u.x * ts, fy - (GROUND + 1 - it.r - 0.5) * ts, ts); }
      else if (it.k === 'firewall') firewall(ctx, cx, gy, ts, fireOn(t, it), t);
      else if (it.k === 'breakpoint') breakpoint(ctx, cx, gy, ts, t);
      else if (it.k === 'spike') spike(ctx, cx, gy, ts);
      else if (it.k === 'gc') gc(ctx, x0 + gcX(t, it) * ts, fy - T(gcX(t, it)) * ts, ts, t);
    }
    if (ts >= 14) for (const it of STAGE.fixed) { // a pushpin marks what is pre-installed
      const px = x0 + (it.c + 0.86) * ts, py = (it.k === 'turret' ? y0 + it.r * ts : fy - (T(it.c) + 1) * ts) + 0.16 * ts;
      ctx.save(); ctx.shadowColor = 'rgba(76, 54, 34, 0.3)'; ctx.shadowOffsetY = 1.5; ctx.shadowBlur = 2;
      ctx.fillStyle = '#e4585a'; ctx.beginPath(); ctx.arc(px, py, 0.085 * ts, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(px - 0.025 * ts, py - 0.03 * ts, 0.03 * ts, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    if (b) {
      const blink = b.inv > 0 && Math.floor(t * 12) % 2 === 0;
      beetle(ctx, x0 + b.x * ts, fy - b.h * ts, ts, b.dir, b.leg, { glow: !o.mini, frozen: b.freeze > 0, alpha: blink ? 0.45 : 1 });
      if (b.freeze > 0) {
        const px = x0 + b.x * ts, py = fy - b.h * ts - 0.92 * ts;
        pill(ctx, px - 0.2 * ts, py - 0.18 * ts, 0.4 * ts, 0.36 * ts, '#dff4fc', PAL.sticker, 2);
        ctx.fillStyle = '#3c85ad';
        roundPath(ctx, px - 0.1 * ts, py - 0.1 * ts, 0.065 * ts, 0.2 * ts, 0.02 * ts); ctx.fill();
        roundPath(ctx, px + 0.035 * ts, py - 0.1 * ts, 0.065 * ts, 0.2 * ts, 0.02 * ts); ctx.fill();
      }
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
    else if (kind === 'pit') {
      ctx.fillStyle = PAL.soil; ctx.fillRect(cx - s * 0.7, base, s * 1.4, s * 0.5);
      ctx.fillStyle = PAL.grass; ctx.fillRect(cx - s * 0.7, base, s * 1.4, s * 0.13);
      pit(ctx, cx, base, s * 0.5);
    }
  }
  return { COLS, ROWS, GROUND, KINDS, ORDER, MONO, Paper, isGround, clean, cost, newBug, step, plan, botTick, solve, surf, drawLevel, figure,
    STAGES, setStage, isFixed, stageName: () => STAGE.name };
})();
