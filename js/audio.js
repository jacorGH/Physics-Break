// Small WebAudio synth for all SFX — no audio files needed (works offline).
let ctx = null, master = null, noiseBuf = null;
let listener = { x: 0, y: 0, z: 0, yaw: 0 };
export const audioSettings = { volume: 0.8 };

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = audioSettings.volume;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp); comp.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setVolume(v) { audioSettings.volume = v; if (master) master.gain.value = v; }
export function setListener(x, y, z, yaw) { listener.x = x; listener.y = y; listener.z = z; listener.yaw = yaw; }

function out(pos, vol = 1) {
  const g = ctx.createGain();
  let gain = vol, pan = 0;
  if (pos) {
    const dx = pos.x - listener.x, dz = pos.z - listener.z, dy = (pos.y || 0) - listener.y;
    const d = Math.hypot(dx, dy, dz);
    gain *= 1 / (1 + d * 0.09);
    // right vector of listener = (cos yaw, 0, -sin yaw)
    const rx = Math.cos(listener.yaw), rz = -Math.sin(listener.yaw);
    pan = d > 0.5 ? Math.max(-0.85, Math.min(0.85, (dx * rx + dz * rz) / d)) : 0;
  }
  g.gain.value = gain;
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(master);
  } else g.connect(master);
  return g;
}

function noise(dest, t, dur, f0, f1, type = 'bandpass', q = 1, v0 = 1) {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(v0, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function tone(dest, t, dur, f0, f1, type = 'sine', v0 = 0.5, attack = 0.005) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v0, t + attack);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.02);
}

const SFX = {
  smg(d, t) { noise(d, t, 0.09, 3000, 600, 'bandpass', 0.8, 0.9); tone(d, t, 0.06, 180, 60, 'square', 0.25); },
  rifle(d, t) { noise(d, t, 0.14, 2400, 300, 'bandpass', 0.7, 1); tone(d, t, 0.1, 140, 45, 'square', 0.35); },
  pistol(d, t) { noise(d, t, 0.12, 2800, 500, 'bandpass', 0.9, 0.9); tone(d, t, 0.08, 220, 70, 'triangle', 0.4); },
  shotgun(d, t) { noise(d, t, 0.32, 1600, 120, 'lowpass', 0.5, 1.2); tone(d, t, 0.2, 110, 35, 'square', 0.5); noise(d, t + 0.35, 0.06, 3000, 2000, 'highpass', 1, 0.25); },
  sniper(d, t) { noise(d, t, 0.45, 1800, 90, 'lowpass', 0.6, 1.3); tone(d, t, 0.3, 90, 30, 'sawtooth', 0.4); },
  blade(d, t) { noise(d, t, 0.18, 1200, 5000, 'bandpass', 3, 0.6); tone(d, t, 0.15, 1400, 2600, 'sine', 0.08); },
  zap(d, t) { tone(d, t, 0.12, 1800, 300, 'sawtooth', 0.18); noise(d, t, 0.08, 4000, 2000, 'bandpass', 3, 0.3); },
  hit(d, t) { tone(d, t, 0.05, 1800, 1500, 'square', 0.12); },
  hs(d, t) { tone(d, t, 0.12, 2400, 2400, 'sine', 0.25); tone(d, t, 0.12, 3600, 3600, 'sine', 0.12); },
  kill(d, t) { tone(d, t, 0.09, 880, 880, 'square', 0.15); tone(d, t + 0.08, 0.16, 1320, 1320, 'square', 0.15); },
  hurt(d, t) { tone(d, t, 0.18, 160, 70, 'sawtooth', 0.35); noise(d, t, 0.12, 900, 200, 'lowpass', 1, 0.5); },
  empty(d, t) { tone(d, t, 0.03, 900, 700, 'square', 0.1); },
  reload(d, t) { noise(d, t, 0.05, 2500, 1500, 'highpass', 1, 0.3); noise(d, t + 0.25, 0.06, 2000, 1000, 'highpass', 1, 0.4); },
  jump(d, t) { noise(d, t, 0.08, 500, 300, 'lowpass', 1, 0.25); },
  land(d, t) { noise(d, t, 0.1, 300, 80, 'lowpass', 1, 0.45); },
  step(d, t) { noise(d, t, 0.05, 700, 200, 'lowpass', 1, 0.12); },
  clip(d, t) { noise(d, t, 0.7, 300, 3000, 'bandpass', 2, 0.6); tone(d, t, 0.6, 220, 110, 'triangle', 0.2, 0.1); },
  unphase(d, t) { noise(d, t, 0.4, 2500, 300, 'bandpass', 2, 0.4); },
  lowgrav(d, t) { tone(d, t, 0.8, 330, 660, 'sine', 0.2, 0.15); tone(d, t, 0.8, 495, 990, 'sine', 0.1, 0.15); },
  warp(d, t) { tone(d, t, 0.25, 1800, 200, 'sawtooth', 0.2); noise(d, t, 0.2, 6000, 800, 'bandpass', 2, 0.4); },
  rollback(d, t) { [523, 659, 784, 1047].forEach((f, i) => tone(d, t + i * 0.09, 0.6, f, f, 'sine', 0.2, 0.02)); },
  ragdoll(d, t) { noise(d, t, 0.6, 400, 2000, 'bandpass', 0.7, 0.9); },
  checkpoint(d, t) { [392, 494, 587].forEach((f, i) => tone(d, t + i * 0.12, 0.8, f, f * 1.01, 'triangle', 0.15, 0.05)); },
  hotfix(d, t) { tone(d, t, 0.9, 60, 55, 'sawtooth', 0.3, 0.05); tone(d, t, 0.9, 120, 118, 'square', 0.1, 0.05); },
  overclock(d, t) { noise(d, t, 0.18, 1500, 6000, 'bandpass', 4, 0.5); tone(d, t, 0.12, 600, 1800, 'sine', 0.12); },
  denied(d, t) { tone(d, t, 0.12, 220, 200, 'square', 0.12); tone(d, t + 0.13, 0.12, 180, 170, 'square', 0.12); },
  pickup(d, t) { [440, 554, 659, 880].forEach((f, i) => tone(d, t + i * 0.06, 0.5, f, f, 'triangle', 0.22, 0.01)); },
  drop(d, t) { [659, 523, 392].forEach((f, i) => tone(d, t + i * 0.08, 0.4, f, f, 'triangle', 0.2)); },
  radio(d, t) { tone(d, t, 0.06, 1200, 1200, 'square', 0.08); tone(d, t + 0.08, 0.06, 1600, 1600, 'square', 0.08); noise(d, t, 0.15, 3000, 2500, 'bandpass', 4, 0.08); },
  horn(d, t) { tone(d, t, 1.2, 98, 98, 'sawtooth', 0.3, 0.1); tone(d, t, 1.2, 147, 147, 'sawtooth', 0.2, 0.1); },
  win(d, t) { [523, 659, 784, 1047].forEach((f, i) => tone(d, t + i * 0.12, 0.7, f, f, 'triangle', 0.25)); },
  lose(d, t) { [392, 349, 311, 262].forEach((f, i) => tone(d, t + i * 0.16, 0.8, f, f, 'triangle', 0.22)); },
  down(d, t) { tone(d, t, 0.7, 300, 80, 'sawtooth', 0.3); },
  click(d, t) { tone(d, t, 0.03, 1500, 1200, 'sine', 0.12); },
  ring(d, t) { tone(d, t, 0.08, 880, 1320, 'sine', 0.12); },
  tick(d, t) { tone(d, t, 0.04, 1000, 1000, 'square', 0.08); },
  boom(d, t) { noise(d, t, 1.1, 900, 40, 'lowpass', 0.7, 1.6); tone(d, t, 0.6, 70, 28, 'sine', 0.9, 0.004); noise(d, t, 0.25, 3000, 600, 'bandpass', 0.6, 0.6); noise(d, t + 0.08, 0.9, 400, 60, 'lowpass', 0.5, 0.5); },
  clang(d, t) { tone(d, t, 0.18, 1650, 1500, 'triangle', 0.14); tone(d, t, 0.12, 2900, 2600, 'sine', 0.06); },
};

export function sfx(name, pos = null, vol = 1) {
  if (!ctx || !SFX[name]) return;
  if (pos) {
    const d = Math.hypot(pos.x - listener.x, pos.z - listener.z);
    if (d > 70) return;
  }
  try { SFX[name](out(pos, vol), ctx.currentTime); } catch (e) { /* ignore */ }
}
