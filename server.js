// Relay Kampung Santai v2: hantar apa sahaja antara pemain dalam bilik yang sama (maks 5).
const http = require('http');
const { WebSocketServer } = require('ws');
const rooms = new Map();
const web = http.createServer((req, res) => res.end('Kampung relay OK v2'));
const wss = new WebSocketServer({ server: web, maxPayload: 4096 });
const BAD = /(babi|bodoh|sial|pukimak|lancau|fuck|shit)/gi;
const clean = (s, n) => String(s).replace(/[\x00-\x1f]/g, '').replace(BAD, '***').slice(0, n);
const send = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const newCode = () => { let c; do { c = String(Math.floor(100000 + Math.random() * 900000)); } while (rooms.has(c)); return c; };
wss.on('connection', ws => {
  let room = null, id = 0, n = 0, since = Date.now();
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', raw => {
    if (Date.now() - since > 1000) { since = Date.now(); n = 0; }
    if (++n > 60) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (!room) {
      if (m.t === 'host') { room = { code: newCode(), next: 2, p: new Map() }; rooms.set(room.code, room); id = 1; }
      else if (m.t === 'join') {
        const r = rooms.get(String(m.code));
        if (!r) return send(ws, { t: 'error', msg: 'Kod tidak dijumpai' });
        if (r.p.size >= 5) return send(ws, { t: 'error', msg: 'Dunia penuh (5 pemain)' });
        room = r; id = r.next++;
      } else return;
      room.p.set(id, ws);
      return send(ws, { t: 'ok', id, code: room.code });
    }
    if (['ok', 'error', 'left', 'host', 'join'].includes(m.t)) return;
    if (m.name !== undefined) m.name = clean(m.name, 12);
    if (m.text !== undefined) m.text = clean(m.text, 80);
    m.id = id;
    for (const [i, o] of room.p) if (i !== id) send(o, m);
  });
  ws.on('close', () => {
    if (!room) return;
    room.p.delete(id);
    if (id === 1) { for (const o of room.p.values()) { send(o, { t: 'error', msg: 'Host keluar, dunia tamat' }); o.close(); } rooms.delete(room.code); }
    else for (const o of room.p.values()) send(o, { t: 'left', id });
  });
});
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 20000);
web.listen(process.env.PORT || 8080, () => console.log('relay sedia'));
