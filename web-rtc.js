/* Phone-as-camera for the phone/tablet booth, without a laptop.
   The two devices find each other through the photo server (it only passes the short connection
   messages), then the video and the full-size photos go directly between them over the Wi-Fi. */
(function () {
  'use strict';
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }];
  const CHUNK = 15000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const sig = (o, body) => PBWeb.serverPost(o.url, Object.assign({ key: o.key, room: o.room }, body));
  function gathered(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((res) => {
      const t = setTimeout(res, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
    });
  }
  // Receive messages: JSON control messages, and photos sent as a header followed by binary chunks.
  function wireChannel(dc, onMsg, onStill) {
    let inc = null;
    dc.binaryType = 'arraybuffer';
    dc.onmessage = (e) => {
      if (typeof e.data !== 'string') {
        if (!inc) return;
        inc.parts.push(e.data); inc.got += e.data.byteLength;
        if (inc.got >= inc.size) { const blob = new Blob(inc.parts, { type: 'image/jpeg' }); const id = inc.id; inc = null; onStill(id, blob); }
        return;
      }
      let m; try { m = JSON.parse(e.data); } catch (_) { return; }
      if (m.type === 'still') { inc = { id: m.id, size: m.size, got: 0, parts: [] }; if (!m.size) { inc = null; onStill(m.id, null); } return; }
      onMsg(m);
    };
  }
  async function sendBlob(dc, id, blob) {
    if (!blob) { dc.send(JSON.stringify({ type: 'still', id, size: 0 })); return; }
    const buf = await blob.arrayBuffer();
    dc.send(JSON.stringify({ type: 'still', id, size: buf.byteLength }));
    for (let i = 0; i < buf.byteLength; i += CHUNK) {
      while (dc.bufferedAmount > 1e6) await sleep(20);
      dc.send(buf.slice(i, i + CHUNK));
    }
  }

  // Booth side: waits for a camera phone to call in, answers it, and keeps answering new calls.
  function host(o) {
    let pc = null, dc = null, stopped = false, lastOffer = '', pending = new Map();
    const state = (t) => o.onState && o.onState(t);
    async function accept(offer) {
      if (pc) pc.close();
      pc = new RTCPeerConnection({ iceServers: ICE });
      pc.ontrack = (e) => o.onStream && o.onStream(e.streams[0] || new MediaStream([e.track]));
      pc.ondatachannel = (e) => {
        dc = e.channel;
        wireChannel(dc, (m) => o.onMessage && o.onMessage(m), (id, blob) => { const p = pending.get(id); if (p) { pending.delete(id); p(blob); } });
        dc.onopen = () => state('connected');
        dc.onclose = () => state('lost');
      };
      pc.onconnectionstatechange = () => { if (pc && (pc.connectionState === 'failed' || pc.connectionState === 'disconnected')) state('lost'); };
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer());
      await gathered(pc);
      await sig(o, { sig: 'put', slot: 'answer', data: JSON.stringify({ v: offer.v, sdp: pc.localDescription }) });
      state('connecting');
    }
    (async () => {
      state('waiting');
      while (!stopped) {
        try {
          const r = await sig(o, { sig: 'get', slot: 'offer' });
          if (r.ok && r.data && r.data !== lastOffer) { lastOffer = r.data; const m = JSON.parse(r.data); await accept(Object.assign(m.sdp, { v: m.v })); }
          else if (r.ok === false && r.error) state('error:' + r.error);
        } catch (e) { state('error:' + (e.message || 'no connection to the photo server')); }
        await sleep(1500);
      }
    })();
    return {
      send: (m) => { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(m)); },
      ready: () => !!(dc && dc.readyState === 'open'),
      capture: (id) => new Promise((res) => {
        if (!dc || dc.readyState !== 'open') return res(null);
        pending.set(id, res); dc.send(JSON.stringify({ type: 'capture', id }));
        setTimeout(() => { if (pending.has(id)) { pending.delete(id); res(null); } }, 8000);
      }),
      stop: () => { stopped = true; if (pc) pc.close(); },
    };
  }

  // Camera phone side: calls the booth, sends its camera, answers "capture" with a full-size photo.
  function join(o) {
    let pc = null, dc = null, stopped = false;
    const state = (t) => o.onState && o.onState(t);
    async function call() {
      if (pc) pc.close();
      pc = new RTCPeerConnection({ iceServers: ICE });
      o.stream.getTracks().forEach((t) => pc.addTrack(t, o.stream));
      dc = pc.createDataChannel('booth');
      wireChannel(dc, async (m) => {
        if (m.type === 'capture') { const blob = await o.capture(); await sendBlob(dc, m.id, blob); }
        else if (o.onMessage) o.onMessage(m);
      }, () => {});
      dc.onopen = () => state('connected');
      dc.onclose = () => { state('lost'); if (!stopped) setTimeout(call, 2000); };
      await pc.setLocalDescription(await pc.createOffer());
      await gathered(pc);
      const v = Math.random().toString(36).slice(2);
      await sig(o, { sig: 'put', slot: 'answer', data: '' });
      await sig(o, { sig: 'put', slot: 'offer', data: JSON.stringify({ v, sdp: pc.localDescription }) });
      state('calling');
      for (let i = 0; i < 40 && !stopped; i++) {
        await sleep(1500);
        const r = await sig(o, { sig: 'get', slot: 'answer' }).catch(() => ({}));
        if (r.ok && r.data) { const m = JSON.parse(r.data); if (m.v === v) { await pc.setRemoteDescription(m.sdp); return; } }
      }
      if (!stopped) { state('no-booth'); setTimeout(call, 3000); }
    }
    call().catch((e) => state('error:' + (e.message || e)));
    return { stop: () => { stopped = true; if (pc) pc.close(); }, send: (m) => { if (dc && dc.readyState === 'open') dc.send(JSON.stringify(m)); } };
  }
  window.PBRtc = { host, join };
})();
