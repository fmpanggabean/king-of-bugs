// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do 10 to 40 students stay hooked through build, raid and results in 20 minutes?
// Date: 2026-11-30
// A tiny QR encoder for the join link: byte mode, error correction L, versions 1 to 5 (up to
// 106 characters), mask 0. shortcut: no mask scoring and no longer links, upgrade if a link ever
// passes 106 characters. Written for this game, no library.
'use strict';
var QR = (function () {
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  const DATA_EC = [null, [19, 7], [34, 10], [55, 15], [80, 20], [108, 26]]; // version: [data codewords, ec codewords], one block each at level L

  function rs(data, n) { // Reed-Solomon remainder of data by the generator of degree n
    let g = [1];
    for (let i = 0; i < n; i++) { const next = new Array(g.length + 1).fill(0); g.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= mul(c, EXP[i]); }); g = next; }
    const rem = new Array(n).fill(0);
    for (const d of data) { const f = d ^ rem.shift(); rem.push(0); if (f) for (let i = 0; i < n; i++) rem[i] ^= mul(g[i + 1], f); }
    return rem;
  }

  // Returns a matrix of booleans (true = dark), or null when the text is too long.
  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(text));
    let v = 1; while (v <= 5 && bytes.length > DATA_EC[v][0] - 2) v++;
    if (v > 5) return null;
    const [dataCW, ecCW] = DATA_EC[v], size = 17 + 4 * v;
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8));
    for (let i = 0; i < 4 && bits.length < dataCW * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let p = 0xEC; data.length < dataCW; p ^= 0xEC ^ 0x11) data.push(p);
    const all = data.concat(rs(data, ecCW));

    const m = [...Array(size)].map(() => new Array(size).fill(false)), fn = [...Array(size)].map(() => new Array(size).fill(false));
    const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; }; // x is the column, y the row
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy; if (x >= 0 && x < size && y >= 0 && y < size) { const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4); } } };
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
    if (v >= 2) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    // format bits: level L (01), mask 0 (000), BCH(15,5), xor 0x5412
    const d5 = 0b01000; let r = d5; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const fmt = ((d5 << 10) | r) ^ 0x5412, bit = i => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
    // data, snaking up and down column pairs from the bottom right
    let k = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - vert : vert;
        if (!fn[y][x] && k < all.length * 8) { m[y][x] = ((all[k >> 3] >>> (7 - (k & 7))) & 1) === 1; k++; }
      }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && (x + y) % 2 === 0) m[y][x] = !m[y][x]; // mask 0
    return m;
  }
  // Draws the code on a white square (with its quiet zone) at x, y, side px.
  function draw(ctx, m, x, y, side) {
    const q = 4, n = m.length + 2 * q, s = side / n;
    ctx.fillStyle = '#fff'; ctx.fillRect(x, y, side, side); ctx.fillStyle = '#000';
    for (let r = 0; r < m.length; r++) for (let c = 0; c < m.length; c++) if (m[r][c]) ctx.fillRect(Math.round(x + (c + q) * s), Math.round(y + (r + q) * s), Math.ceil(s), Math.ceil(s));
  }
  return { encode, draw };
})();
