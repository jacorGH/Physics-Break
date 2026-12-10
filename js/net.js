// P2P via PeerJS (loaded locally as window.Peer). Host is authoritative for game rules.
import { CODE_ALPHABET, PEER_PREFIX } from './data.js';

export function makeCode() {
  let s = '';
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  return s;
}
export function cleanCode(s) {
  return String(s || '').toUpperCase().split('').filter(c => CODE_ALPHABET.includes(c)).join('').slice(0, 4);
}

export class Net {
  constructor() {
    this.mode = 'solo';
    this.peer = null;
    this.conns = new Map(); // peerId -> conn (host)
    this.hostConn = null;   // (client)
    this.code = null;
    this.onMsg = () => {};
    this.onJoin = () => {};
    this.onLeave = () => {};
    this.onHostLost = () => {};
    this.stats = { up: 0, down: 0 };
  }
  get available() { return typeof window.Peer === 'function'; }

  host(tries = 0) {
    return new Promise((resolve, reject) => {
      if (!this.available) return reject(new Error('Multiplayer library failed to load.'));
      const code = makeCode();
      const peer = new window.Peer(PEER_PREFIX + code, peerOpts());
      let opened = false;
      const to = setTimeout(() => { if (!opened) { peer.destroy(); reject(new Error('Could not reach the matchmaking server. Check your connection.')); } }, 12000);
      peer.on('open', () => {
        opened = true; clearTimeout(to);
        this.peer = peer; this.mode = 'host'; this.code = code;
        peer.on('connection', conn => this._accept(conn));
        resolve(code);
      });
      peer.on('error', err => {
        if (!opened) {
          clearTimeout(to); peer.destroy();
          if (err.type === 'unavailable-id' && tries < 5) this.host(tries + 1).then(resolve, reject);
          else reject(new Error(friendly(err)));
        } else console.warn('peer error', err);
      });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* */ } });
    });
  }

  _accept(conn) {
    conn.on('open', () => {
      this.conns.set(conn.peer, conn);
      this.onJoin(conn.peer);
    });
    conn.on('data', d => { this.stats.down++; this.onMsg(conn.peer, d); });
    const gone = () => { if (this.conns.has(conn.peer)) { this.conns.delete(conn.peer); this.onLeave(conn.peer); } };
    conn.on('close', gone);
    conn.on('error', gone);
    if (conn.peerConnection) {
      conn.peerConnection.addEventListener('iceconnectionstatechange', () => {
        const s = conn.peerConnection.iceConnectionState;
        if (s === 'failed' || s === 'closed') gone();
      });
    }
  }

  join(code) {
    return new Promise((resolve, reject) => {
      if (!this.available) return reject(new Error('Multiplayer library failed to load.'));
      const peer = new window.Peer(peerOpts());
      let done = false;
      const fail = (m) => { if (done) return; done = true; clearTimeout(to); try { peer.destroy(); } catch (e) { /* */ } reject(new Error(m)); };
      const to = setTimeout(() => fail('Could not connect. Check the code and that the host is still in the lobby.'), 15000);
      peer.on('open', () => {
        const conn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => {
          if (done) return; done = true; clearTimeout(to);
          this.peer = peer; this.hostConn = conn; this.mode = 'client'; this.code = code;
          resolve();
        });
        conn.on('data', d => { this.stats.down++; this.onMsg('host', d); });
        conn.on('close', () => { if (done) this.onHostLost(); });
        conn.on('error', () => { if (done) this.onHostLost(); });
      });
      peer.on('error', err => {
        if (err.type === 'peer-unavailable') fail(`No match found with code ${code}.`);
        else if (!done) fail(friendly(err));
      });
    });
  }

  send(to, msg) {
    this.stats.up++;
    if (this.mode === 'client') { if (this.hostConn && this.hostConn.open) this.hostConn.send(msg); return; }
    const c = this.conns.get(to);
    if (c && c.open) c.send(msg);
  }
  broadcast(msg, except) {
    if (this.mode !== 'host') return;
    for (const [id, c] of this.conns) if (id !== except && c.open) { this.stats.up++; c.send(msg); }
  }
  close() {
    try { if (this.peer) this.peer.destroy(); } catch (e) { /* */ }
    this.peer = null; this.conns.clear(); this.hostConn = null; this.mode = 'solo'; this.code = null;
  }
}

// window.SW_PEER_OPTS lets a test page point at a local signaling server
function peerOpts() { return Object.assign({ debug: 1 }, window.SW_PEER_OPTS || {}); }

function friendly(err) {
  const t = err && err.type;
  if (t === 'network' || t === 'server-error' || t === 'socket-error') return 'Could not reach the matchmaking server. Check your connection.';
  if (t === 'browser-incompatible') return 'This browser does not support peer-to-peer play.';
  return (err && err.message) || 'Connection error.';
}
