// Run: node tests/unit/stages/stages.test.js   (no dependencies; exits 1 on failure)
// Checks the simulation rules in prototypes/king-of-bugs/bugs.js: retry restarts the traps, every stage can be
// beaten with an empty player level, and the editor rules (fixed cells, block interiors) hold.
const vm = require('vm'), fs = require('fs'), path = require('path'), assert = require('assert');
const dir = path.join(__dirname, '..', '..', '..', 'prototypes', 'king-of-bugs');
const sb = { window: {}, console, Math }; sb.self = sb.window; vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(dir, 'config.js'), 'utf8'), sb); sb.CONFIG = sb.window.CONFIG;
vm.runInContext('var tune=new Proxy({},{get:(_,k)=>CONFIG[k].value})', sb);
vm.runInContext(fs.readFileSync(path.join(dir, 'bugs.js'), 'utf8') + ';this.Bugs=Bugs', sb);
const B = sb.Bugs, cfg = k => sb.CONFIG[k].value;
let failed = 0;
const test = (name, fn) => { try { fn(); console.log('ok   ', name); } catch (e) { failed++; console.log('FAIL ', name, '-', e.message); } };

test('retry: every attempt replays the same hazards (bullets, fire, collector restart with the bug)', () => {
  B.setStage(0);
  const level = [{ k: 'firewall', c: 3, r: 6 }, { k: 'turret', c: 8, r: 5 }], b = B.newBug(), len = []; let t = 0, last = 0;
  while (t < 30 && len.length < 4) { t += 1 / 60; const ev = B.step(level, b, t, 1 / 60, false); if (ev && ev.some(e => e.t === 'die')) { len.push(t - last); last = t; } }
  assert.strictEqual(len.length, 4, 'expected 4 deaths, got ' + len.length);
  len.forEach(x => assert.ok(Math.abs(x - len[0]) < 0.05, 'attempt lengths differ: ' + len.map(v => v.toFixed(2))));
});

B.STAGES.forEach((st, i) => test(`stage ${i + 1} "${st.name}" is beatable by the bot with no player traps`, () => {
  B.setStage(i);
  const started = Date.now(), r = B.solve([], cfg('raid_time') * 0.9);
  assert.ok(r.ok, 'unsolvable');
  assert.ok(Date.now() - started < 3000, 'solver too slow: ' + (Date.now() - started) + ' ms');
}));

test('stage shape: spawn and goal columns are flat, heights are 0..2 and every fixed trap is a known kind, never a firewall', () => {
  B.STAGES.forEach(st => {
    assert.strictEqual(st.h.length, 12); assert.strictEqual(st.h[0], 0); assert.strictEqual(st.h[11], 0);
    st.h.forEach(h => assert.ok(h >= 0 && h <= 2));
    st.fixed.forEach(f => assert.ok(B.KINDS[f.k] && f.k !== 'firewall', 'fixed trap ' + f.k)); // no fixed firewall: see the note above STAGES in bugs.js
  });
});

test('clean(): fixed cells, pits on blocks and traps inside a block are refused; traps on top of a block are kept', () => {
  B.setStage(3); // Canyon: blocks at columns 3-4 and 7-8 (2 high), fixed spike at 4 and turret at column 11
  const kept = B.clean([
    { k: 'spike', c: 4, r: 6 },  // fixed cell
    { k: 'pit', c: 3, r: 6 },    // hole in a block
    { k: 'turret', c: 3, r: 6 }, // inside a block
    { k: 'turret', c: 3, r: 3 }, // above the block: ok
    { k: 'spike', c: 3, r: 6 },  // on top of the block: ok
    { k: 'spike', c: 10, r: 6 }, // open floor: ok
  ], 12).map(it => it.k + it.c);
  assert.deepStrictEqual([...kept].sort(), ['spike10', 'spike3', 'turret3']); // spread: the vm realm's arrays have another prototype
  assert.ok(B.isFixed(4, 6) && !B.isFixed(5, 6));
});

test('walls: a bug that never jumps turns back at a block instead of walking through it', () => {
  B.setStage(2); // Hilltop: first block at column 2
  const b = B.newBug(); let t = 0;
  for (; t < 5; t += 1 / 60) B.step([], b, t + 1 / 60, 1 / 60, false);
  assert.ok(b.turned > 0 && b.x < 2.1, `x=${b.x.toFixed(2)} turned=${b.turned}`);
});

B.setStage(0);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
