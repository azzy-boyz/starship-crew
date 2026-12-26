// A very small MQTT client: connect, listen to topics, send. It reconnects by itself.
const te = new TextEncoder(), td = new TextDecoder();
const str = (s) => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function pack(head, ...parts) {
  let n = parts.reduce((a, p) => a + p.length, 0); const o = [head], total = n;
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d); } while (n);
  const out = new Uint8Array(o.length + total); out.set(o); let i = o.length; for (const p of parts) { out.set(p, i); i += p.length; } return out;
}
export function link(url, got, changed) {
  let ws, buf, beat, last = 0, wait = 1200, dead = false; const topics = new Set();
  const live = () => L.up && ws.readyState === 1;
  const listen = (t) => ws.send(pack(0x82, [0, 1], str(t), [0]));
  const L = {
    up: false,
    sub(t) { if (!topics.has(t)) { topics.add(t); if (live()) listen(t); } },
    unsub(t) { if (topics.delete(t) && live()) ws.send(pack(0xa2, [0, 1], str(t))); },
    pub(t, bytes, keep) { if (live() && ws.bufferedAmount < 60000) ws.send(pack(keep ? 0x31 : 0x30, str(t), bytes)); },
  };
  const open = () => {
    if (dead) return; buf = new Uint8Array(0); let w; try { w = ws = new WebSocket(url, 'mqtt'); } catch { return; } w.binaryType = 'arraybuffer';
    const slow = setTimeout(() => { if (!L.up) w.close(); }, 9000);
    w.onopen = () => {
      last = performance.now(); w.send(pack(0x10, str('MQTT'), [4, 2, 0, 150], str('sc' + Math.random().toString(36).slice(2, 14))));
      clearInterval(beat); beat = setInterval(() => { if (performance.now() - last > 140000) w.close(); else if (w.readyState === 1) w.send(new Uint8Array([0xc0, 0])); }, 25000);
    };
    w.onmessage = (e) => {
      last = performance.now(); const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b; if (buf.length > 262144) return w.close();
      for (;;) {
        let n = 0, m = 1, i = 1, c; do { if (i >= buf.length) return; c = buf[i++]; n += (c & 127) * m; m *= 128; } while (c & 128 && i < 5);
        if (buf.length < i + n) return; const h = buf[0] >> 4, q = buf.slice(i, i + n), qos = (buf[0] >> 1) & 3; buf = buf.slice(i + n);
        if (h === 2) { if (q[1]) return w.close(); clearTimeout(slow); L.up = true; wait = 1200; topics.forEach(listen); changed(L); }
        else if (h === 3) { const tl = q[0] * 256 + q[1]; got(td.decode(q.subarray(2, 2 + tl)), q.slice(2 + tl + (qos ? 2 : 0))); }
      }
    };
    w.onclose = () => { clearTimeout(slow); clearInterval(beat); if (w !== ws) return; const was = L.up; L.up = false; if (was) changed(L); setTimeout(open, wait * (0.7 + Math.random() * 0.6)); wait = Math.min(30000, wait * 1.7); };
    w.onerror = () => {};
  };
  addEventListener('online', () => { wait = 1200; });
  open(); return L;
}
