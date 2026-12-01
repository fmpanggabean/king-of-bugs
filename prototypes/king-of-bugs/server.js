// PROTOTYPE - NOT FOR PRODUCTION
// Question: Do 10 to 40 students stay hooked through build, raid and results in 20 minutes?
// Date: 2026-11-30
// A dumb relay, no dependencies: serves the pages, passes phone messages to the host page and
// the host's messages to the phones. All game state lives in the host page (the laptop).
// Run: node server.js   (PORT=3000 by default), then open http://localhost:3000/ on the laptop.
// Phones go up as POST /up and down as Server-Sent Events: fine on a LAN hotspot, no WebSocket lib.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const PORT = Number(process.env.PORT) || 3000;
const FILES = { '/': 'index.html', '/index.html': 'index.html', '/phone.html': 'phone.html', '/intro.html': 'intro.html', '/debrief.html': 'debrief.html', '/bugs.js': 'bugs.js', '/qr.js': 'qr.js', '/config.js': 'config.js' };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
let host = null; const phones = new Map();

const sse = res => { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(': ok\n\n'); };
const send = (res, m) => res.write('data: ' + JSON.stringify(m) + '\n\n');
const lan = () => Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
function body(req, cb) { let s = ''; req.on('data', d => { s += d; if (s.length > 1e6) req.destroy(); }); req.on('end', () => { try { cb(JSON.parse(s)); } catch { cb(null); } }); }

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && FILES[u.pathname]) {
    const f = FILES[u.pathname];
    return fs.readFile(path.join(__dirname, f), (e, d) => { res.writeHead(e ? 404 : 200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'no-store' }); res.end(d); });
  }
  if (u.pathname === '/info') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ips: lan(), port: PORT })); }
  if (u.pathname === '/host-events') { sse(res); host = res; phones.forEach(r => send(r, { type: 'rejoin' })); req.on('close', () => { if (host === res) host = null; }); return; } // phones that joined while no host page was listening re-send their join
  if (u.pathname === '/events') {
    const cid = u.searchParams.get('cid'); if (!cid) { res.writeHead(400); return res.end(); }
    sse(res); phones.set(cid, res);
    req.on('close', () => { if (phones.get(cid) === res) { phones.delete(cid); if (host) send(host, { cid, type: 'left' }); } });
    return;
  }
  if (req.method === 'POST' && u.pathname === '/up') return body(req, m => { if (m && host) send(host, m); res.writeHead(!m ? 400 : host ? 204 : 503); res.end(); });
  if (req.method === 'POST' && u.pathname === '/down') return body(req, list => {
    for (const { to, msg } of Array.isArray(list) ? list : []) {
      if (to === 'all') phones.forEach(r => send(r, msg)); else if (phones.has(to)) send(phones.get(to), msg);
    }
    res.writeHead(204); res.end();
  });
  res.writeHead(404); res.end();
}).listen(PORT, '0.0.0.0', () => {
  console.log('King of Bugs host: http://localhost:' + PORT + '/');
  lan().forEach(ip => console.log('Phones open:     http://' + ip + ':' + PORT + '/phone.html'));
});
setInterval(() => { phones.forEach(r => r.write(': ping\n\n')); if (host) host.write(': ping\n\n'); }, 15000);
