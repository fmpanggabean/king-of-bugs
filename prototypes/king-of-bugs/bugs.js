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
    turret:     { name: 'Debugger Turret',   cost: 3, color: '#3ee8d8' },
    firewall:   { name: 'Firewall',          cost: 2, color: '#ff7a45' },
    breakpoint: { name: 'Breakpoint',        cost: 2, color: '#ff5d7a' },
    gc:         { name: 'Garbage Collector', cost: 3, color: '#5df06a' },
    pit:        { name: 'Null Pit',          cost: 1, color: '#8a6f52' },
    spike:      { name: 'Unit Test Spike',   cost: 1, color: '#b06bff' },
  };
  const ORDER = ['turret', 'firewall', 'breakpoint', 'gc', 'pit', 'spike'];
  const isGround = k => k !== 'turret';
  const MONO = "'Consolas', 'Courier New', ui-monospace, monospace";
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
      theme: { sky: '#12271e', hillFar: '#1c3a2a', hillNear: '#285038' } },
    { name: 'Hilltop',         h: [0,0,1,1,2,2,1,0,0,0,0,0], fixed: [{ k: 'spike', c: 9, r: G }],
      theme: { sky: '#2b2113', hillFar: '#45331d', hillNear: '#5c4526' } },
    { name: 'Canyon',          h: [0,0,0,2,2,0,0,2,2,0,0,0], fixed: [{ k: 'spike', c: 4, r: G }, { k: 'turret', c: 11, r: 3 }],
      theme: { sky: '#2b1613', hillFar: '#452a1c', hillNear: '#5c3a26' } },
    { name: 'Server Gauntlet', h: [0,0,2,2,0,0,0,2,2,0,0,0], fixed: [{ k: 'gc', c: 7, r: G }, { k: 'spike', c: 9, r: G }, { k: 'turret', c: 11, r: 3 }],
      theme: { sky: '#101828', hillFar: '#1c2a48', hillNear: '#2a3c66' } },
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

  // ---- Drawing: 8-bit pixel-art "code editor" world (axis-aligned rects only) -------------
  const poly = (ctx, p) => { ctx.beginPath(); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); ctx.closePath(); };

  const PAL = {
    kraft: '#141a26',      // deep editor background
    cream: '#1b2334',      // page canvas
    ivory: '#232c42',      // panels
    parchment: '#1a2130',  // mini levels
    cocoa: '#e8f0ff',      // primary ink (light on dark)
    taupe: '#8fa3c8',      // secondary ink
    border: '#3d4c6e',
    shadow: 'rgba(0, 0, 0, 0.38)',
    shadowDeep: 'rgba(0, 0, 0, 0.55)',
    sky: '#171e30',
    hillFar: '#243254',
    hillNear: '#2f4370',
    grass: '#2f9e57',
    grassHi: '#46c46e',
    grassSh: '#1e6f3c',
    soil: '#5a4634',
    soilDot: '#6d5741',
    teal: '#3ee8d8',
    leaf: '#5df06a',
    honey: '#ffc94d',
    amberInk: '#ffc94d',
    coral: '#ff5d7a',
    sticker: '#e8f0ff',
  };

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  // One "fat pixel": every sprite is built on this coarse grid.
  const PX = s => Math.max(2, Math.round(s / 12));
  const pq = (v, u) => Math.round(v / u) * u;

  // Dither texture replaces the old paper grain.
  let grainCanvas = null;
  const grainCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function getGrainCanvas() {
    if (grainCanvas) return grainCanvas;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = 'rgba(0, 0, 0, 0.10)';
    for (let y = 0; y < 8; y += 2) for (let x = 0; x < 8; x += 2) g.fillRect(x, y, 1, 1);
    g.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let y = 1; y < 8; y += 2) for (let x = 1; x < 8; x += 2) g.fillRect(x, y, 1, 1);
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

  // Run-length blitter: art rows of chars, each char a color key ('.' = transparent).
  function blit(ctx, ox, oy, u, art, map, flip) {
    for (let r = 0; r < art.length; r++) {
      let row = art[r];
      if (flip) row = row.split('').reverse().join('');
      let c = 0;
      while (c < row.length) {
        const col = map[row[c]];
        if (!col) { c++; continue; }
        let w = 1;
        while (c + w < row.length && row[c + w] === row[c]) w++;
        ctx.fillStyle = col;
        ctx.fillRect(Math.round(ox) + c * u, Math.round(oy) + r * u, w * u, u);
        c += w;
      }
    }
  }

  // Tiny 3x5 pixel font for in-world labels and titles.
  const GLYPHS = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110',
    E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101',
    I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
    M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100',
    Q: '010101101010001', R: '110101110110101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101101111101', X: '101101010101101',
    Y: '101101010010010', Z: '111001010100111', 0: '111101101101111', 1: '010110010010111',
    2: '111001111100111', 3: '111001011001111', 4: '101101111001001', 5: '111100111001111',
    6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111',
    ' ': '000000000000000', '.': '000000000000010', '!': '010010010000010', '+': '000010111010000',
    '-': '000000111000000', ':': '000010000010000', '/': '001001010100100', '>': '100010001010100',
    '?': '110001010000010', '%': '101001010100101', '(': '010100100100010', ')': '010001001001010',
  };
  function pxText(ctx, str, x, y, cell, color, align) {
    cell = Math.max(1, Math.round(cell));
    const w = str.length * 4 * cell - cell;
    let ox = Math.round(x);
    if (align === 'center') ox = Math.round(x - w / 2);
    else if (align === 'right') ox = Math.round(x - w);
    const oy = Math.round(y);
    ctx.fillStyle = color || PAL.cocoa;
    for (let i = 0; i < str.length; i++) {
      const g = GLYPHS[String(str[i] || ' ').toUpperCase()] || GLYPHS['?'];
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++)
        if (g[r * 3 + c] === '1') ctx.fillRect(ox + (i * 4 + c) * cell, oy + r * cell, cell, cell);
    }
    return w;
  }

  function roundPath(ctx, x, y, w, h, r) { // stepped pixel corners instead of curves
    const n = Math.max(0, Math.min(Math.round(r / 2), Math.floor(Math.abs(w) / 2) - 1, Math.floor(Math.abs(h) / 2) - 1));
    ctx.beginPath();
    ctx.moveTo(x + n, y); ctx.lineTo(x + w - n, y);
    ctx.lineTo(x + w, y + n); ctx.lineTo(x + w, y + h - n);
    ctx.lineTo(x + w - n, y + h); ctx.lineTo(x + n, y + h);
    ctx.lineTo(x, y + h - n); ctx.lineTo(x, y + n);
    ctx.closePath();
  }

  function tornStrip(ctx, x, y, w, h, o = {}) { // pixel strip: hard shadow + stepped torn edge
    const u = Math.max(2, Math.round((o.step || 12) / 4));
    const topTear = !!o.top, botTear = !!o.bottom;
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (o.shadow) {
      const dy = Math.max(1, Math.round(o.shadowY != null ? o.shadowY : o.shadow));
      ctx.fillStyle = o.shadowColor || PAL.shadow;
      ctx.fillRect(x, y + dy, w, h + (botTear ? u : 0));
      if (topTear) ctx.fillRect(x, y - u + dy, w, h + u);
    }
    ctx.fillStyle = o.fill || PAL.ivory;
    ctx.fillRect(x, y, w, h);
    if (topTear) for (let px = 0; px < w; px += u * 2) if (hash((o.seed || 0) + px * 0.37) > 0.5) ctx.fillRect(x + px, y - u, Math.min(u * 2, w - px), u);
    if (botTear) for (let px = 0; px < w; px += u * 2) if (hash((o.seed || 0) + 500 + px * 0.41) > 0.5) ctx.fillRect(x + px, y + h, Math.min(u * 2, w - px), u);
    if (o.grain !== false) fillGrain(ctx, x, y - (topTear ? u : 0), w, h + (topTear ? u : 0) + (botTear ? u : 0), 0.8);
  }

  function washiTape(ctx, cx, cy, w = 66, h = 20, angle = -0.06, color = '#3ee8d8') {
    // pixel tape: flat strip, hard shadow, notched ends (angle ignored)
    const x = Math.round(cx - w / 2), y = Math.round(cy - h / 2), u = 3;
    ctx.save();
    ctx.globalAlpha *= 0.85;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fillRect(x, y + 2, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    for (let i = 0; i < w; i += u * 2) { ctx.fillRect(x + i, y, u, u); ctx.fillRect(x + i, y + h - u, u, u); }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x, y, w, u);
    ctx.restore();
  }

  function card(ctx, x, y, w, h, o = {}) {
    const fill = o.fill || PAL.ivory, stroke = o.stroke === undefined ? PAL.border : o.stroke;
    const r = o.r == null ? 16 : o.r, sh = o.shadow == null ? 5 : o.shadow;
    const lw = o.lineWidth == null ? 3 : o.lineWidth;
    ctx.save();
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (sh > 0) { // hard offset shadow, no blur
      ctx.fillStyle = o.shadowColor || PAL.shadowDeep;
      ctx.fillRect(x + Math.max(2, Math.round(sh * 0.6)), y + Math.max(3, sh), w, h);
    }
    roundPath(ctx, x, y, w, h, r);
    ctx.fillStyle = fill; ctx.fill();
    if (o.grain !== false) {
      ctx.save();
      roundPath(ctx, x, y, w, h, r);
      ctx.clip();
      fillGrain(ctx, x, y, w, h, 0.9);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(x, y, w, 3); // top highlight bar
      ctx.restore();
    }
    if (stroke) { roundPath(ctx, x, y, w, h, r); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    if (o.stitch) {
      const ins = o.stitchInset == null ? 6 : o.stitchInset;
      roundPath(ctx, x + ins, y + ins, w - ins * 2, h - ins * 2, Math.max(4, r - ins));
      ctx.strokeStyle = o.stitchColor || 'rgba(143, 163, 200, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
    if (o.tape) washiTape(ctx, x + w / 2, y + 1, o.tapeW || 68, 18, o.tapeAngle, o.tape);
  }

  function pill(ctx, x, y, w, h, fill, stroke, shadow = 3) {
    card(ctx, x, y, w, h, { fill, stroke, r: h / 2, shadow, lineWidth: 2.5, grain: false, shadowColor: PAL.shadowDeep });
  }

  function leaf(ctx, x, y, s, angle = -0.3, fill = '#5df06a') { // pixel leaf sprite; angle ignored
    const u = Math.max(2, Math.round(s / 8));
    blit(ctx, x - 4 * u, y - 4 * u, u, [
      '...GG...',
      '..GGGG..',
      '.GGGGGG.',
      '.GGWGGG.',
      '..GGGG..',
      '...GG...',
      '..D.....',
      '.D......',
    ], { G: fill, W: '#b6ffbd', D: '#2f7d3f' });
  }

  function stickerPath(ctx, traceFn, rimW, shadowOn = true) {
    // kept for compatibility: hard outline, no blur
    ctx.save();
    traceFn(ctx);
    ctx.strokeStyle = PAL.sticker;
    ctx.lineWidth = rimW;
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.fillStyle = PAL.sticker; ctx.fill();
    ctx.restore();
  }

  const Paper = { PAL, hash, grain, fillGrain, roundPath, tornStrip, washiTape, card, pill, leaf, stickerPath, pxText, blit, PX };

  const SHELL = { K: '#10141f', T: '#3ee8d8', S: '#21a89a', W: '#ffffff', R: '#ff5d7a', H: '#ffc94d', E: '#10141f' };
  const SHELL_FROZEN = { K: '#10141f', T: '#9bd7f2', S: '#6fb6d8', W: '#ffffff', R: '#e0f4fc', H: '#ffc94d', E: '#10141f' };
  const BEETLE_BODY = [
    '..........H.H.',
    '....KKKK..H.H.',
    '..KKTTTTKKHH..',
    '.KTTTTTTTTKKK.',
    'KTWTTTTTTTHEK.',
    'KTTRTTTTTTHHHK',
    'KSTTTTTTTTKHK.',
    '.KSSSSSSSSK...',
    '.KKSSSSSSK....',
  ];
  const BEETLE_LEGS = [[
    '..K.K...K.K...',
    '..K.K...K.K...',
    '.KK.KK..KK.KK.',
  ], [
    '...K.K..K.K...',
    '..K..K...K.K..',
    '.K..KK...KK.K.',
  ]];

  function beetle(ctx, x, y, s, dir, leg, o = {}) { // x center, y the feet
    const u = PX(s);
    const art = BEETLE_BODY.concat(BEETLE_LEGS[Math.floor(leg * 9) % 2]);
    ctx.save();
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.fillStyle = PAL.shadow; // hard ground shadow
    ctx.fillRect(Math.round(x - 6 * u), Math.round(y - u), 12 * u, u);
    blit(ctx, x - 7 * u, y - (art.length - 1) * u, u, art, o.frozen ? SHELL_FROZEN : SHELL, dir < 0);
    ctx.restore();
  }

  function goal(ctx, cx, base, s, t, small) {
    const u = PX(s);
    const bob = small ? 0 : Math.round(Math.sin(t * 3) * 1.5) * u;
    const y = Math.round(base) - u + bob; // parcel bottom
    const w = 12 * u, h = 9 * u;
    const x = Math.round(cx - w / 2);
    ctx.save();
    ctx.fillStyle = PAL.shadow;
    ctx.fillRect(x + u, y - h + u, w, h);
    ctx.fillStyle = '#d99a1f'; ctx.fillRect(x, y - h, w, h);
    ctx.fillStyle = '#ffc94d'; ctx.fillRect(x, y - h, w, h - 2 * u);
    ctx.fillStyle = '#ffe28a'; ctx.fillRect(x, y - h, w, u);
    ctx.fillStyle = '#ff5d7a'; // ribbon cross
    ctx.fillRect(x + 5 * u, y - h, 2 * u, h);
    ctx.fillRect(x, y - h + 4 * u, w, u);
    ctx.fillRect(x + 3 * u, y - h - 2 * u, 3 * u, 2 * u); // pixel bow
    ctx.fillRect(x + 6 * u, y - h - 2 * u, 3 * u, 2 * u);
    ctx.fillRect(x + 5 * u, y - h - 3 * u, 2 * u, u);
    ctx.fillStyle = '#ffe9a3';
    ctx.fillRect(x + 4 * u, y - h - 2 * u, u, u);
    ctx.fillRect(x + 7 * u, y - h - 2 * u, u, u);
    if (!small && Math.floor(t * 3) % 2 === 0) { // blinking star pixel
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + u, y - h + u, u, u);
    }
    if (!small) { // v1.0 tag
      const cell = Math.max(2, Math.round(s * 0.03));
      ctx.fillStyle = PAL.ivory;
      ctx.fillRect(x + u, y - h + 6 * u, 11 * cell, 7 * cell);
      pxText(ctx, 'V1.0', x + u + cell, y - h + 6 * u + cell, cell, '#10141f');
    }
    ctx.restore();
  }

  function turret(ctx, cx, cy, s) { // cell center; barrel points left
    const u = PX(s);
    const x = pq(cx, u), y = pq(cy, u);
    ctx.save();
    ctx.fillStyle = PAL.shadow;
    ctx.fillRect(x - 6 * u, y + 4 * u, 12 * u, u);
    ctx.fillStyle = '#10141f'; // pixel tripod
    ctx.fillRect(x - 5 * u, y + 2 * u, 10 * u, u);
    ctx.fillRect(x - 5 * u, y + 3 * u, 2 * u, 2 * u);
    ctx.fillRect(x + 3 * u, y + 3 * u, 2 * u, 2 * u);
    ctx.fillRect(x - u, y + 2 * u, 2 * u, 2 * u);
    ctx.fillStyle = '#7d5738'; // barrel
    ctx.fillRect(x - 7 * u, y - u, 5 * u, 2 * u);
    ctx.fillStyle = '#ffc94d'; // cuff
    ctx.fillRect(x - 7 * u, y - u, u, 2 * u);
    ctx.fillStyle = '#10141f'; // head outline
    ctx.fillRect(x - 3 * u, y - 3 * u, 7 * u, 6 * u);
    ctx.fillStyle = '#3ee8d8';
    ctx.fillRect(x - 2 * u, y - 2 * u, 5 * u, 4 * u);
    ctx.fillStyle = '#21a89a';
    ctx.fillRect(x - 2 * u, y, 5 * u, u);
    ctx.fillStyle = '#10141f'; // lens ring
    ctx.fillRect(x - 2 * u, y - 2 * u, 3 * u, 3 * u);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - u, y - u, u, u);
    ctx.fillStyle = '#e8f0ff';
    ctx.fillRect(x + 2 * u, y - 2 * u, u, u);
    ctx.restore();
  }

  function bullet(ctx, x, y, s) {
    const u = PX(s);
    const px = Math.round(x), py = Math.round(y);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 201, 77, 0.6)'; // dashed trail (dart flies left)
    ctx.fillRect(px + 3 * u, py - u, u, u);
    ctx.fillRect(px + 5 * u, py - u, u, u);
    ctx.fillStyle = '#d99a1f';
    ctx.fillRect(px - 2 * u, py - u, 3 * u, 2 * u);
    ctx.fillStyle = '#ffc94d';
    ctx.fillRect(px - 2 * u, py - u, 3 * u, u);
    ctx.fillStyle = '#ffe28a'; // nose
    ctx.fillRect(px - 3 * u, py - u, u, u);
    ctx.restore();
  }

  function pixelFlame(ctx, cx, baseY, s, t) { // staircase flame, 2 frames
    const u = PX(s);
    const fx = Math.round(cx / u) * u;
    const flick = Math.floor(t * 16) % 2;
    const prof = flick ? [18, 15, 10, 5] : [16, 14, 11, 4];
    const cols = ['#ff7a45', '#ffc94d', '#ffe9a3'];
    for (let l = 0; l < 3; l++) {
      ctx.fillStyle = cols[l];
      for (let i = -3; i <= 3; i++) {
        const d = Math.abs(i);
        const h = prof[d] - l * 3 - (d === 3 ? 1 : 0);
        if (h <= 0) continue;
        ctx.fillRect(fx + i * u - (u >> 1), baseY - h * u, u, h * u);
      }
    }
  }

  function firewall(ctx, cx, base, s, on, t) {
    const u = PX(s);
    const x = pq(cx, u), y = pq(base, u);
    ctx.save();
    ctx.fillStyle = '#10141f'; // brick hearth base
    ctx.fillRect(x - 4 * u, y - 2 * u, 8 * u, 2 * u);
    ctx.fillStyle = '#8a4a2e';
    ctx.fillRect(x - 3 * u, y - u, 6 * u, u);
    ctx.fillStyle = '#b06a42';
    ctx.fillRect(x - 3 * u, y - u, 2 * u, u);
    if (on) pixelFlame(ctx, x, y - 2 * u, s, t);
    else { // cold chimney: dashed outline + embers
      ctx.strokeStyle = 'rgba(255, 122, 69, 0.5)';
      ctx.lineWidth = Math.max(1, Math.round(u / 3));
      ctx.setLineDash([u, u]);
      ctx.strokeRect(x - 3 * u + 0.5, y - 2 * u - 18 * u + 0.5, 6 * u, 18 * u);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff7a45';
      ctx.fillRect(x - 2 * u, y - 3 * u, u, u);
      ctx.fillRect(x + u, y - 3 * u, u, u);
    }
    ctx.restore();
  }

  function breakpoint(ctx, cx, base, s, t) {
    const u = PX(s);
    const x = pq(cx, u), y = pq(base, u);
    ctx.save();
    ctx.fillStyle = 'rgba(255, 93, 122, 0.14)'; // ground zone
    ctx.fillRect(x - 5 * u, y - 2 * u, 10 * u, 2 * u);
    ctx.fillStyle = '#ff5d7a';
    for (let i = 0; i < 10; i += 2) ctx.fillRect(x - 5 * u + i * u, y - 2 * u, u, u); // dashed edge
    ctx.fillStyle = '#10141f'; // post
    ctx.fillRect(x - (u >> 1), y - 7 * u, u, 5 * u);
    const cy2 = y - 8 * u; // pixel octagon pause sign
    ctx.fillStyle = '#10141f';
    ctx.fillRect(x - 2 * u, cy2 - 3 * u, 4 * u, u);
    ctx.fillRect(x - 3 * u, cy2 - 2 * u, 6 * u, 4 * u);
    ctx.fillRect(x - 2 * u, cy2 + 2 * u, 4 * u, u);
    ctx.fillStyle = '#ff5d7a';
    ctx.fillRect(x - u, cy2 - 2 * u, 2 * u, u);
    ctx.fillRect(x - 2 * u, cy2 - u, 4 * u, 2 * u);
    ctx.fillRect(x - u, cy2 + u, 2 * u, u);
    ctx.fillStyle = PAL.ivory; // pause bars
    ctx.fillRect(x - 2 * u, cy2 - u, u, 2 * u);
    ctx.fillRect(x + u, cy2 - u, u, 2 * u);
    ctx.restore();
  }

  function gc(ctx, x, base, s, t) {
    const u = PX(s);
    const px = pq(x, u), y = pq(base, u);
    ctx.save();
    ctx.fillStyle = PAL.shadow;
    ctx.fillRect(px - 5 * u, y - u, 10 * u, u);
    ctx.fillStyle = '#10141f'; // bin body outline
    ctx.fillRect(px - 4 * u, y - 6 * u, 8 * u, 5 * u);
    ctx.fillStyle = '#5df06a';
    ctx.fillRect(px - 3 * u, y - 5 * u, 6 * u, 4 * u);
    ctx.fillStyle = '#2f9e57';
    ctx.fillRect(px - 3 * u, y - 2 * u, 6 * u, u);
    ctx.fillStyle = 'rgba(232, 240, 255, 0.85)'; // 3 slats
    for (let i = -1; i <= 1; i++) ctx.fillRect(px + i * 2 * u - (u >> 1), y - 5 * u, u, 3 * u);
    ctx.fillStyle = '#10141f'; // lid
    ctx.fillRect(px - 5 * u, y - 8 * u, 10 * u, u);
    ctx.fillStyle = '#46c46e';
    ctx.fillRect(px - 4 * u, y - 8 * u, 8 * u, u);
    const wf = Math.floor(t * 8) % 2; // 2-frame spinning wheel
    const wx = px - u - (u >> 1), wy = y - 2 * u;
    ctx.fillStyle = '#10141f';
    ctx.fillRect(wx, wy - u, 3 * u, 3 * u);
    ctx.fillStyle = '#ffc94d';
    const cells = wf ? [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]] : [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]];
    for (const [cx0, cy0] of cells) ctx.fillRect(wx + cx0 * u, wy - u + cy0 * u, u, u);
    ctx.restore();
  }

  function spike(ctx, cx, base, s) {
    const u = PX(s);
    const x = pq(cx, u), y = pq(base, u);
    ctx.save();
    ctx.fillStyle = '#10141f'; // base strip
    ctx.fillRect(x - 5 * u, y - u, 11 * u, u);
    for (let i = 0; i < 3; i++) { // 3 staircase pyramids
      const tx = x - 5 * u + i * 4 * u;
      ctx.fillStyle = '#b06bff';
      ctx.fillRect(tx + u, y - 4 * u, u, u);
      ctx.fillRect(tx, y - 3 * u, 3 * u, 2 * u);
      ctx.fillStyle = '#7b3fb8';
      ctx.fillRect(tx + 2 * u, y - 3 * u, u, 2 * u);
    }
    ctx.restore();
  }

  function pit(ctx, cx, floorY, s) { // recessed pixel hole over the floor row
    const u = PX(s);
    const x = pq(cx, u), y = pq(floorY, u);
    const w = 9 * u, depth = Math.round(s);
    ctx.save();
    ctx.fillStyle = '#0b0e16'; // the void
    ctx.fillRect(x - (w >> 1), y, w, depth);
    ctx.fillStyle = '#1a2130'; // top lip shade
    ctx.fillRect(x - (w >> 1), y, w, 2 * u);
    ctx.fillStyle = '#3d4c6e'; // side trims
    ctx.fillRect(x - (w >> 1), y, u, depth);
    ctx.fillRect(x + (w >> 1) - u, y, u, depth);
    if (s >= 30) pxText(ctx, 'NULL', x, y + depth * 0.42, Math.max(2, Math.round(s * 0.045)), '#8fa3c8', 'center');
    ctx.restore();
  }

  const CODE = ['for (bug of release) {', '  if (qa.test(bug)) continue;', '  ship(build);', '} // TODO: fix flaky', 'assert(level.isFair());', 'try { run(); } catch (e) {', '  log(e.stack);', '}', 'const KING = findBug();'];

  function cloudCutout(ctx, cx, cy, s) { // blocky pixel cloud
    const u = PX(s);
    const x = Math.round(cx - 4 * u), y = Math.round(cy - u);
    ctx.fillStyle = '#26314d';
    ctx.fillRect(x, y, 8 * u, 2 * u);
    ctx.fillRect(x + u, y - u, 6 * u, u);
    ctx.fillStyle = '#3d4c6e';
    ctx.fillRect(x + u, y - u, 6 * u, u);
  }

  function steppedHill(ctx, x0, gy, w, u, color, seed, amp) { // staircase silhouette hills
    ctx.fillStyle = color;
    const cols = Math.ceil(w / u) + 1;
    for (let i = 0; i < cols; i++) {
      const n = hash(seed + i * 0.83) * 0.55 + hash(seed + Math.floor(i / 5) * 1.71) * 0.45;
      const hh = Math.max(u, Math.round(n * amp / u) * u);
      ctx.fillRect(x0 + i * u, gy - hh, u, hh + u);
    }
  }

  function backdrop(ctx, x0, y0, ts) {
    const w = COLS * ts, h = ROWS * ts, u = PX(ts);
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
    const th = STAGE.theme || PAL;
    ctx.fillStyle = th.sky;
    ctx.fillRect(x0, y0, w, h);
    if (ts >= 24) fillGrain(ctx, x0, y0, w, h, 0.75);

    cloudCutout(ctx, x0 + w * 0.18, y0 + h * 0.2, ts * 0.85);
    cloudCutout(ctx, x0 + w * 0.55, y0 + h * 0.14, ts * 0.72);
    cloudCutout(ctx, x0 + w * 0.84, y0 + h * 0.24, ts * 0.8);

    const gy = y0 + GROUND * ts + ts;
    steppedHill(ctx, x0, gy, w, u * 2, th.hillFar, 91, h * 0.26);
    steppedHill(ctx, x0, gy, w, u * 2, th.hillNear, 337, h * 0.16);

    if (ts >= 24) {
      // faint code lines & editor grid on the dark sky
      ctx.fillStyle = 'rgba(143, 163, 200, 0.14)';
      ctx.font = Math.round(ts * 0.3) + 'px ' + CODE_FONT;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      CODE.forEach((l, i) => ctx.fillText((i + 1) + '  ' + l, x0 + ts * 0.3, y0 + ts * (0.6 + i * 0.62)));
      ctx.strokeStyle = 'rgba(61, 76, 110, 0.35)'; ctx.lineWidth = 1; ctx.beginPath();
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
    const L = all(level), fy = y0 + 7 * ts, lw = COLS * ts, du = Math.max(2, Math.round(ts / 12));
    // dithered dark soil floor
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, fy, lw, ts); ctx.clip();
    ctx.fillStyle = PAL.soil; ctx.fillRect(x0, fy, lw, ts);
    if (ts >= 16) {
      ctx.fillStyle = PAL.soilDot;
      for (let c = 0; c < COLS; c++) {
        ctx.fillRect(x0 + (c + 0.3) * ts, fy + ts * 0.55, 2 * du, 2 * du);
        ctx.fillRect(x0 + (c + 0.7) * ts, fy + ts * 0.3, du, du);
      }
      fillGrain(ctx, x0, fy, lw, ts, 0.8);
    }
    // pixel grass strip with hard shadow
    const gh = Math.max(4, ts * 0.26);
    tornStrip(ctx, x0, fy, lw, gh, {
      fill: PAL.grass, bottom: true, step: Math.max(6, ts * 0.28), seed: 17,
      shadow: Math.max(2, ts * 0.06), shadowColor: PAL.shadowDeep, grain: ts >= 20,
    });
    ctx.fillStyle = PAL.grassHi; ctx.fillRect(x0, fy, lw, du);
    ctx.restore();

    for (let c = 0; c < COLS;) { // raised blocks, one slab per run of equal height
      const hh = STAGE.h[c]; if (!hh) { c++; continue; }
      let e = c; while (e + 1 < COLS && STAGE.h[e + 1] === hh) e++;
      const bx = x0 + c * ts, bw = (e - c + 1) * ts, by = fy - hh * ts;
      ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, hh * ts); ctx.clip();
      ctx.fillStyle = PAL.soil; ctx.fillRect(bx, by, bw, hh * ts);
      if (ts >= 16) {
        fillGrain(ctx, bx, by, bw, hh * ts, 0.8); ctx.fillStyle = PAL.soilDot;
        for (let i = c; i <= e; i++) for (let j = 0; j < hh; j++) ctx.fillRect(x0 + (i + 0.3) * ts, by + (j + 0.5) * ts, 2 * du, 2 * du);
      }
      tornStrip(ctx, bx, by, bw, Math.max(4, ts * 0.26), { fill: PAL.grass, bottom: true, step: Math.max(6, ts * 0.28), seed: 17 + c, shadow: Math.max(2, ts * 0.06), shadowColor: PAL.shadowDeep, grain: ts >= 20 });
      ctx.fillStyle = PAL.grassHi; ctx.fillRect(bx, by, bw, du);
      ctx.restore();
      c = e + 1;
    }
    for (const it of L) if (it.k === 'pit') pit(ctx, x0 + (it.c + 0.5) * ts, fy, ts);
    goal(ctx, x0 + 11.5 * ts, fy, ts, t, o.mini);
    // pixel start mat at col 0
    ctx.save();
    ctx.fillStyle = '#10141f';
    ctx.fillRect(x0 + 0.08 * ts, fy - 0.32 * ts, 0.84 * ts, 0.3 * ts);
    ctx.fillStyle = PAL.ivory;
    ctx.fillRect(x0 + 0.12 * ts, fy - 0.3 * ts, 0.76 * ts, 0.26 * ts);
    ctx.fillStyle = '#46c46e';
    ctx.fillRect(x0 + 0.18 * ts, fy - 0.25 * ts, 0.64 * ts, 0.16 * ts);
    ctx.fillStyle = '#10141f'; // arrow pixels
    ctx.fillRect(x0 + 0.3 * ts, fy - 0.19 * ts, 0.08 * ts, 0.08 * ts);
    ctx.fillRect(x0 + 0.44 * ts, fy - 0.19 * ts, 0.08 * ts, 0.08 * ts);
    ctx.fillRect(x0 + 0.58 * ts, fy - 0.19 * ts, 0.08 * ts, 0.08 * ts);
    ctx.restore();

    for (const it of L) {
      const cx = x0 + (it.c + 0.5) * ts, gy = fy - T(it.c) * ts; // gy: top of the block this trap stands on
      if (it.k === 'turret') { turret(ctx, cx, y0 + (it.r + 0.5) * ts, ts); for (const u of bullets(it, t)) bullet(ctx, x0 + u.x * ts, fy - (GROUND + 1 - it.r - 0.5) * ts, ts); }
      else if (it.k === 'firewall') firewall(ctx, cx, gy, ts, fireOn(t, it), t);
      else if (it.k === 'breakpoint') breakpoint(ctx, cx, gy, ts, t);
      else if (it.k === 'spike') spike(ctx, cx, gy, ts);
      else if (it.k === 'gc') gc(ctx, x0 + gcX(t, it) * ts, fy - T(gcX(t, it)) * ts, ts, t);
    }
    if (ts >= 14) for (const it of STAGE.fixed) { // a red pixel pin marks what is pre-installed
      const qx = pq(x0 + (it.c + 0.84) * ts, du), qy = pq((it.k === 'turret' ? y0 + it.r * ts : fy - (T(it.c) + 1) * ts) + 0.16 * ts, du);
      ctx.fillStyle = PAL.shadow; ctx.fillRect(qx + du, qy + du, 2 * du, 2 * du);
      ctx.fillStyle = '#ff5d7a'; ctx.fillRect(qx, qy, 2 * du, 2 * du);
      ctx.fillStyle = '#ffe9a3'; ctx.fillRect(qx, qy, du, du);
    }
    if (b) {
      const blink = b.inv > 0 && Math.floor(t * 12) % 2 === 0;
      beetle(ctx, x0 + b.x * ts, fy - b.h * ts, ts, b.dir, b.leg, { frozen: b.freeze > 0, alpha: blink ? 0.45 : 1 });
      if (b.freeze > 0) {
        const px = x0 + b.x * ts, py = fy - b.h * ts - 0.92 * ts;
        pill(ctx, px - 0.2 * ts, py - 0.18 * ts, 0.4 * ts, 0.36 * ts, '#a8e6ff', PAL.ivory, 2);
        ctx.fillStyle = '#1d5e8f';
        ctx.fillRect(px - 0.1 * ts, py - 0.08 * ts, 0.06 * ts, 0.2 * ts);
        ctx.fillRect(px + 0.04 * ts, py - 0.08 * ts, 0.06 * ts, 0.2 * ts);
      }
    }
  }

  // One figure on its own (the figures scene and the phone's trap buttons): cx center, base the feet.
  function figure(ctx, kind, cx, base, s, t) {
    if (kind === 'bug') beetle(ctx, cx, base, s, 1, t, {});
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
