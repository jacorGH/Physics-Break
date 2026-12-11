// Three.js scene: arena, characters, first-person weapon, effects.
import * as THREE from '../vendor/three.module.min.js';
import { BOXES, PADS, LANTERNS, BOUNDS, MAP } from './map.js';
import { TEAMS, RACES } from './data.js';
import { groundAt, overlapsAny } from './physics.js';

export let renderer, scene, camera, vmScene, vmCamera;
const clock = { t: 0 };
let W = 1, H = 1, quality = 1;

// ---------- canvas textures ----------
function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}
function rnd(a, b) { return a + Math.random() * (b - a); }
function speckle(g, s, n, a) { for (let i = 0; i < n; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgba(${v},${v},${v},${a})`; g.fillRect(Math.random() * s, Math.random() * s, 2, 2); } }

const TEX = {};
function makeTextures() {
  TEX.stone = canvasTex(128, (g, s) => {
    g.fillStyle = '#d8d4dc'; g.fillRect(0, 0, s, s);
    speckle(g, s, 900, 0.12);
    g.strokeStyle = 'rgba(40,30,50,0.55)'; g.lineWidth = 2;
    for (let r = 0; r < 4; r++) {
      const y = r * 32; g.beginPath(); g.moveTo(0, y); g.lineTo(s, y); g.stroke();
      const off = r % 2 ? 32 : 0;
      for (let x = off; x < s + 64; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); }
    }
  });
  TEX.ground = canvasTex(256, (g, s) => {
    g.fillStyle = '#cfc8d2'; g.fillRect(0, 0, s, s);
    speckle(g, s, 3000, 0.1);
    g.strokeStyle = 'rgba(30,20,40,0.5)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, s); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(s, i * 64); g.stroke(); }
    for (let i = 0; i < 18; i++) { g.fillStyle = `rgba(60,110,70,${rnd(0.08, 0.2)})`; g.beginPath(); g.arc(rnd(0, s), rnd(0, s), rnd(4, 18), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(20,10,30,0.35)'; g.lineWidth = 1;
    for (let i = 0; i < 10; i++) { g.beginPath(); let x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-14, 14); y += rnd(-14, 14); g.lineTo(x, y); } g.stroke(); }
  });
  TEX.metal = canvasTex(128, (g, s) => {
    g.fillStyle = '#c8ccd4'; g.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 8) { g.fillStyle = x % 16 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)'; g.fillRect(x, 0, 4, s); }
    speckle(g, s, 500, 0.1);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 0, s, 3); g.fillRect(0, s - 3, s, 3);
  });
  TEX.wood = canvasTex(128, (g, s) => {
    g.fillStyle = '#d6b48a'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) { g.fillStyle = 'rgba(60,30,10,0.5)'; g.fillRect(0, y, s, 2); }
    for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(90,50,20,${rnd(0.1, 0.25)})`; g.beginPath(); const y = rnd(0, s); g.moveTo(0, y); g.bezierCurveTo(40, y + rnd(-4, 4), 80, y + rnd(-4, 4), s, y); g.stroke(); }
    g.strokeStyle = 'rgba(60,30,10,0.6)'; g.lineWidth = 4; g.strokeRect(2, 2, s - 4, s - 4);
    g.beginPath(); g.moveTo(4, 4); g.lineTo(s - 4, s - 4); g.stroke();
  });
  TEX.grate = canvasTex(64, (g, s) => {
    g.fillStyle = '#b8bcc4'; g.fillRect(0, 0, s, s);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    for (let x = 4; x < s; x += 8) for (let y = 4; y < s; y += 8) g.fillRect(x, y, 4, 4);
  });
  TEX.rock = canvasTex(128, (g, s) => {
    g.fillStyle = '#c8c0b8'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) { const v = 150 + Math.random() * 80 | 0; g.fillStyle = `rgba(${v},${v - 8},${v - 14},0.35)`; g.beginPath(); g.ellipse(rnd(0, s), rnd(0, s), rnd(6, 26), rnd(4, 14), rnd(0, 3), 0, 7); g.fill(); }
    speckle(g, s, 1400, 0.16);
    g.strokeStyle = 'rgba(30,20,20,0.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) { g.beginPath(); let x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += rnd(-16, 16); y += rnd(-10, 10); g.lineTo(x, y); } g.stroke(); }
  });
  TEX.water = canvasTex(128, (g, s) => {
    g.fillStyle = '#5a6a80'; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(220,250,255,0.55)'; g.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const x = rnd(0, s), y = rnd(0, s), w = rnd(10, 30); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); }
  });
  TEX.panel = canvasTex(128, (g, s) => {
    g.fillStyle = '#e4e8ee'; g.fillRect(0, 0, s, s);
    speckle(g, s, 300, 0.06);
    g.fillStyle = 'rgba(40,50,70,0.45)'; g.fillRect(0, 62, s, 4); g.fillRect(62, 0, 4, 62);
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(0, 66, s, 2);
    g.fillStyle = 'rgba(40,50,70,0.5)';
    for (const [x, y] of [[8, 8], [54, 8], [8, 54], [54, 54], [70, 74], [118, 74], [70, 118], [118, 118]]) g.fillRect(x, y, 3, 3);
    g.fillStyle = 'rgba(30,40,60,0.18)'; g.fillRect(80, 10, 34, 40);
  });
  TEX.labfloor = canvasTex(128, (g, s) => {
    g.fillStyle = '#c8ccd4'; g.fillRect(0, 0, s, s);
    speckle(g, s, 800, 0.08);
    g.strokeStyle = 'rgba(30,40,55,0.5)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
    g.strokeStyle = 'rgba(30,40,55,0.25)'; g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
  });
  TEX.scan = canvasTex(64, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) { g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`; g.fillRect(0, y, s, 2); }
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.fillRect(rnd(0, s), rnd(0, s), rnd(4, 24), 2); }
  });
  TEX.concrete = canvasTex(128, (g, s) => {
    g.fillStyle = '#d6d6d2'; g.fillRect(0, 0, s, s);
    speckle(g, s, 1600, 0.1);
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(70,64,58,${rnd(0.04, 0.12)})`; g.fillRect(rnd(0, s), rnd(0, s * 0.3), rnd(4, 10), rnd(20, 90)); }
    g.strokeStyle = 'rgba(40,40,40,0.4)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
    g.fillStyle = 'rgba(40,40,40,0.35)'; for (const [x, y] of [[10, 10], [s - 14, 10], [10, s - 14], [s - 14, s - 14]]) g.beginPath(), g.arc(x + 2, y + 2, 3, 0, 7), g.fill();
  });
  TEX.plaza = canvasTex(256, (g, s) => {
    g.fillStyle = '#b8bcc0'; g.fillRect(0, 0, s, s);
    speckle(g, s, 3000, 0.08);
    g.strokeStyle = 'rgba(40,44,50,0.45)'; g.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, s); g.stroke(); g.beginPath(); g.moveTo(0, i * 128); g.lineTo(s, i * 128); g.stroke(); }
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(60,90,130,${rnd(0.05, 0.12)})`; g.beginPath(); g.ellipse(rnd(0, s), rnd(0, s), rnd(10, 40), rnd(6, 20), rnd(0, 3), 0, 7); g.fill(); }
  });
  TEX.hazard = canvasTex(64, (g, s) => {
    g.fillStyle = '#ffc23a'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#1a1a1a';
    for (let x = -s; x < s * 2; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 16, 0); g.lineTo(x + 16 - s, s); g.lineTo(x - s, s); g.fill(); }
  });
  TEX.cloud = canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let i = 0; i < 9; i++) {
      const x = rnd(30, 98), y = rnd(52, 80), r = rnd(18, 34);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }, false);
  TEX.dayWindows = canvasTex(128, (g, s) => {
    g.fillStyle = '#c8ccd2'; g.fillRect(0, 0, s, s);
    for (let y = 4; y < s; y += 10) for (let x = 3; x < s; x += 9) { g.fillStyle = Math.random() < 0.15 ? '#8fb4d8' : '#4a6a8c'; g.fillRect(x, y, 6, 7); }
  });
  TEX.pixel = canvasTex(64, (g, s) => {
    g.clearRect(0, 0, s, s);
    for (let y = 0; y < s; y += 4) for (let x = 0; x < s; x += 4) if (Math.random() < 0.55) { const v = Math.random(); g.fillStyle = v < 0.08 ? 'rgba(255,61,154,0.9)' : `rgba(${120 + v * 135 | 0},${220 + v * 35 | 0},255,${0.3 + v * 0.7})`; g.fillRect(x, y, 4, 4); }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(0, rnd(0, s), s, 1); }
  });
  TEX.sysop = canvasTex(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.strokeStyle = '#f2f2f2'; g.lineWidth = 12; g.lineJoin = 'round';
    const cx = 128, cy = 86, r = 60;
    const P = (a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    g.beginPath(); for (let k = 0; k < 6; k++) { const [x, y] = P(Math.PI / 6 + k * Math.PI / 3); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(...P(Math.PI / 6)); g.moveTo(cx, cy); g.lineTo(...P(Math.PI * 5 / 6)); g.moveTo(cx, cy); g.lineTo(...P(-Math.PI / 2)); g.stroke();
    g.fillStyle = '#f2f2f2'; g.font = '900 54px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('SYSOP', cx, 222);
  }, false);
  TEX.banner = canvasTex(256, (g, s) => {
    g.fillStyle = '#141018'; g.fillRect(0, 0, s, s);
    speckle(g, s, 600, 0.08);
    g.fillStyle = '#ff3d9a'; g.strokeStyle = '#ff3d9a'; g.lineWidth = 9; g.lineCap = 'round';
    // broken-cube tag
    g.save(); g.translate(128, 86);
    g.beginPath(); g.moveTo(-46, -20); g.lineTo(0, -46); g.lineTo(46, -20); g.lineTo(46, 30); g.lineTo(0, 56); g.lineTo(-46, 30); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-46, -20); g.lineTo(0, 4); g.lineTo(46, -20); g.moveTo(0, 4); g.lineTo(0, 56); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(-60, 10); g.lineTo(-10, 0); g.lineTo(10, 16); g.lineTo(62, 4); g.stroke();
    g.restore();
    g.font = 'italic 900 58px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('GLITCH', 128, 206);
    for (let i = 0; i < 16; i++) { const x = rnd(40, 216), y = rnd(150, 215); g.fillRect(x, y, 3, rnd(10, 40)); }
  });
  TEX.glow = canvasTex(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, false);
  TEX.blob = canvasTex(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, false);
  TEX.runes = canvasTex(256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const cx = 16 + i * 32, cy = 128;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = rnd(0, 6.28), r = rnd(5, 12);
        if (k === 0) g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.8); else g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.8);
      }
      g.stroke();
    }
    g.lineWidth = 2; g.beginPath(); g.moveTo(0, 92); g.lineTo(s, 92); g.moveTo(0, 164); g.lineTo(s, 164); g.stroke();
  });
  TEX.windows = canvasTex(128, (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    for (let y = 4; y < s; y += 8) for (let x = 3; x < s; x += 7) {
      if (Math.random() < 0.35) { const c = Math.random() < 0.5 ? '255,200,120' : (Math.random() < 0.5 ? '120,220,255' : '255,110,200'); g.fillStyle = `rgba(${c},${rnd(0.3, 0.9)})`; g.fillRect(x, y, 4, 4); }
    }
  });
  TEX.ring = canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 8, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 20, 0, 7); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * (s / 2 - 20), s / 2 + Math.sin(a) * (s / 2 - 20)); g.lineTo(s / 2 + Math.cos(a) * (s / 2 - 8), s / 2 + Math.sin(a) * (s / 2 - 8)); g.stroke(); }
  }, false);
  TEX.hex = canvasTex(128, (g, s) => {
    g.clearRect(0, 0, s, s); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2;
    const r = 12;
    for (let y = 0; y < s + r; y += r * 1.5) for (let x = 0; x < s + r; x += r * 1.732) {
      const ox = (Math.round(y / (r * 1.5)) % 2) * r * 0.866;
      g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 6 * 6.283 + 0.52; g.lineTo(x + ox + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke();
    }
  });
  // ---- v0.7 polish: barrels, muzzle flash, holo sight, explosions ----
  TEX.barrel = canvasTex(256, (g, s) => {
    const grd = g.createLinearGradient(0, 0, s, 0);
    grd.addColorStop(0, '#9c2416'); grd.addColorStop(0.5, '#d23a22'); grd.addColorStop(1, '#9c2416');
    g.fillStyle = grd; g.fillRect(0, 0, s, s);
    speckle(g, s, 1400, 0.1);
    for (const y of [0.04, 0.3, 0.7, 0.96]) { // rolling ribs
      g.fillStyle = 'rgba(40,6,2,0.55)'; g.fillRect(0, y * s - 5, s, 6);
      g.fillStyle = 'rgba(255,190,160,0.35)'; g.fillRect(0, y * s + 1, s, 3);
    }
    // hazard label: yellow panel, black triangle, exclamation mark
    const lx = s * 0.36, ly = s * 0.38, lw = s * 0.28, lh = s * 0.26;
    g.fillStyle = '#ffc23a'; g.fillRect(lx, ly, lw, lh);
    g.strokeStyle = '#111'; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(lx + lw / 2, ly + 10); g.lineTo(lx + lw - 10, ly + lh - 10); g.lineTo(lx + 10, ly + lh - 10); g.closePath(); g.stroke();
    g.fillStyle = '#111'; g.fillRect(lx + lw / 2 - 3, ly + lh * 0.36, 6, lh * 0.3); g.fillRect(lx + lw / 2 - 3, ly + lh * 0.72, 6, 6);
    // drips and scuffs
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(30,10,5,${rnd(0.1, 0.35)})`; g.fillRect(rnd(0, s), rnd(0, s), rnd(2, 5), rnd(6, 30)); }
    for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(255,220,200,${rnd(0.08, 0.25)})`; g.lineWidth = 1; g.beginPath(); const x = rnd(0, s), y = rnd(0, s); g.moveTo(x, y); g.lineTo(x + rnd(-14, 14), y + rnd(-3, 3)); g.stroke(); }
  });
  TEX.barrelTop = canvasTex(64, (g, s) => {
    g.fillStyle = '#5a140c'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#9c2a18'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.44, 0, 7); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.arc(s / 2, s / 2, s * 0.36, 0, 7); g.stroke();
    g.fillStyle = '#2a2a2e'; g.beginPath(); g.arc(s * 0.68, s * 0.36, s * 0.08, 0, 7); g.fill();
    speckle(g, s, 200, 0.15);
  }, false);
  TEX.star = canvasTex(128, (g, s) => {
    g.translate(s / 2, s / 2); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2 + rnd(-0.15, 0.15), L = s * rnd(0.32, 0.5), w = s * rnd(0.05, 0.09);
      const grd = g.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L);
      grd.addColorStop(0, 'rgba(255,250,220,1)'); grd.addColorStop(0.35, 'rgba(255,190,90,0.9)'); grd.addColorStop(1, 'rgba(255,110,30,0)');
      g.fillStyle = grd; g.beginPath();
      g.moveTo(Math.cos(a + Math.PI / 2) * w, Math.sin(a + Math.PI / 2) * w); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a - Math.PI / 2) * w, Math.sin(a - Math.PI / 2) * w);
      g.closePath(); g.fill();
    }
    const c = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.24);
    c.addColorStop(0, 'rgba(255,255,240,1)'); c.addColorStop(1, 'rgba(255,170,60,0)');
    g.fillStyle = c; g.beginPath(); g.arc(0, 0, s * 0.24, 0, 7); g.fill();
  }, false);
  TEX.reticle = canvasTex(128, (g, s) => {
    g.translate(s / 2, s / 2);
    g.shadowColor = '#3ad8ff'; g.shadowBlur = 8; g.strokeStyle = '#9af0ff'; g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, s * 0.3, 0, 7); g.stroke();
    g.lineWidth = 3;
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.beginPath(); g.moveTo(x * s * 0.1, y * s * 0.1); g.lineTo(x * s * 0.42, y * s * 0.42); g.stroke(); }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 3.5, 0, 7); g.fill();
    g.globalAlpha = 0.5; g.lineWidth = 2;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.44, Math.sin(a) * s * 0.44); g.lineTo(Math.cos(a) * s * 0.48, Math.sin(a) * s * 0.48); g.stroke(); }
  }, false);
  TEX.square = canvasTex(16, (g, s) => { g.fillStyle = '#fff'; g.fillRect(1, 1, s - 2, s - 2); }, false);
  TEX.square.magFilter = THREE.NearestFilter;
  TEX.scorch = canvasTex(128, (g, s) => {
    const c = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    c.addColorStop(0, 'rgba(8,6,6,0.95)'); c.addColorStop(0.45, 'rgba(20,14,12,0.7)'); c.addColorStop(1, 'rgba(20,14,12,0)');
    g.fillStyle = c; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(10,8,8,0.6)'; g.lineWidth = 3;
    for (let i = 0; i < 14; i++) { const a = rnd(0, 6.28), r0 = s * 0.18, r1 = s * rnd(0.32, 0.48); g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * r0, s / 2 + Math.sin(a) * r0); g.lineTo(s / 2 + Math.cos(a) * r1, s / 2 + Math.sin(a) * r1); g.stroke(); }
  }, false);
  // glowing side slot for the gun (soft-edged bar)
  TEX.slot = canvasTex(128, (g, s) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
    const c = g.createLinearGradient(0, 0, 0, s); c.addColorStop(0, 'rgba(58,216,255,0)'); c.addColorStop(0.3, 'rgba(120,236,255,1)'); c.addColorStop(0.7, 'rgba(120,236,255,1)'); c.addColorStop(1, 'rgba(58,216,255,0)');
    g.fillStyle = c; g.fillRect(6, 0, s - 12, s);
    g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillRect(10, s * 0.45, s - 20, s * 0.1);
  }, false);
}

// ---------- map mesh ----------
const MATS = {
  wall: { c: 0x8e9298, t: 'concrete' }, stone: { c: 0xb2b0ac, t: 'concrete' }, pillar: { c: 0x747a84, t: 'metal' },
  roof: { c: 0x4c525a, t: 'metal' }, rune: { c: 0x9aa6b8, t: 'concrete' }, crate: { c: 0xd27a2c, t: 'wood' },
  container: { c: 0xd8a020, t: 'metal' }, walk: { c: 0x6a7078, t: 'grate' }, rail: { c: 0x8a929c, t: 'metal' },
  step: { c: 0xa4a29e, t: 'concrete' }, base: { c: 0x8e8a7e, t: 'concrete' },
  // caves
  rock: { c: 0x6a5e58, t: 'rock', rough: 'all' }, ceil: { c: 0x4a4048, t: 'rock', rough: 'all' },
  thinrock: { c: 0x7a6a70, t: 'rock', rough: 'all' }, boulder: { c: 0x857870, t: 'rock', rough: 'all' },
  crystalrock: { c: 0x5a5a78, t: 'rock', rough: 'all' },
  floor: { c: 0x6e645c, t: 'rock', rough: 'sides' }, ledge: { c: 0x7c7068, t: 'rock', rough: 'sides' },
  // lab missions
  labwall: { c: 0xa4b0c2, t: 'panel' }, labceil: { c: 0x505866, t: 'panel' }, console: { c: 0x3e4858, t: 'metal' },
};

// plaza surfaces from the street texture pack (art/city). s = metres per tile, fit = whole texture per face
const CITY_MATS = {
  wall: { c: 0xe4e6ee, t: 's_panel', s: 3 }, stone: { c: 0xf0f0f0, t: 's_tile', s: 2 }, step: { c: 0xe8e8ea, t: 's_tile', s: 1.6 },
  base: { c: 0xffffff, t: 's_panel', s: 3 }, pillar: { c: 0xd4d8e0, t: 's_plate', s: 1.2 }, roof: { c: 0xb0b8c4, t: 's_plate', s: 2 },
  container: { c: 0xffffff, t: 's_plate', s: 1.6 }, rail: { c: 0xc8ccd4, t: 's_plate', s: 1 }, walk: { c: 0xc4c8d0, t: 's_grille', s: 1.2 },
  crate: { c: 0xffffff, t: 'crate_or', fit: true },
  ledge: { c: 0xb8bfcc, t: 's_panel', s: 2 }, stall: { c: 0xffffff, t: 'crate_dk', fit: true },
};
// cheap 3D value noise for rocky surfaces
function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const fx = x - xi, fy = y - yi, fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), sx), L(c(0, 1, 0), c(1, 1, 0), sx), sy), L(L(c(0, 0, 1), c(1, 0, 1), sx), L(c(0, 1, 1), c(1, 1, 1), sx), sy), sz) * 2 - 1;
}
function rockNoise(x, y, z) { return vnoise(x * 0.7, y * 0.7, z * 0.7) * 0.7 + vnoise(x * 1.9, y * 1.9, z * 1.9) * 0.3; }

let WG = null; // everything that belongs to the current map
const anims = [];
let hemi, sun, rim;

function buildBoxes() {
  const cave = MAP.theme === 'cave', gridMap = !!MAP.grid;
  const groups = {};
  const solid = BOXES.filter(b => b[6] === 'rock' || b[6] === 'ceil' || b[6] === 'labwall' || b[6] === 'labceil' || b[6] === 'bldg');
  const hidden = (x, y, z) => {
    if (x < BOUNDS.x0 - 0.01 || x > BOUNDS.x1 + 0.01 || z < BOUNDS.z0 - 0.01 || z > BOUNDS.z1 + 0.01) return true;
    for (const b of solid) if (x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) return true;
    return false;
  };
  const AMP = 0.32;
  const city = MAP.theme === 'shrine' || MAP.theme === 'street';
  for (const b of BOXES) {
    if (b[6] === 'bldg') continue; // street building fronts are drawn in buildStreetDecor
    if (city && b[6] === 'rune') continue; // glitch-through walls, drawn in buildShrineDecor
    if (b[6].startsWith('door') || b[6] === 'glitchwall') continue; // drawn on their own (they animate)
    if (MAP.theme === 'lab' && ['labwall', 'labceil', 'console', 'crate', 'tube'].includes(b[6])) continue; // art tiles in buildLabDecor
    const def = (city && CITY_MATS[b[6]]) || MATS[b[6]] || MATS.stone;
    const key = def.t;
    (groups[key] ||= { pos: [], nor: [], uv: [], col: [] });
    const G = groups[key];
    const base = new THREE.Color(def.c);
    if (b[6] === 'base') base.set(city ? ((b[0] + b[3]) < 0 ? 0xfff0d4 : 0xead0f2) : (b[0] + b[3]) < 0 ? 0x9a9484 : 0x5e5866);
    if (b[6] === 'container') base.set(city ? ((b[0] + b[3]) < 0 ? 0xffc23a : 0xff5aa8) : (b[0] + b[3]) < 0 ? 0xd8a020 : 0x8a2a5a);
    const us = 1 / (def.s || 2);
    const tint = rnd(0.92, 1.08);
    const [x0, y0, z0, x1, y1, z1] = b;
    const faces = [
      [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
      [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    const push = (v, n) => {
      G.pos.push(v[0], v[1], v[2]); G.nor.push(n[0], n[1], n[2]);
      let u, w;
      if (Math.abs(n[0]) > 0.5) { u = v[2]; w = v[1]; } else if (Math.abs(n[1]) > 0.5) { u = v[0]; w = v[2]; } else { u = v[0]; w = v[1]; }
      if (def.fit) { // whole texture on each face (crates)
        const ext = Math.abs(n[0]) > 0.5 ? [z0, z1, y0, y1] : Math.abs(n[1]) > 0.5 ? [x0, x1, z0, z1] : [x0, x1, y0, y1];
        G.uv.push((u - ext[0]) / (ext[1] - ext[0]), (w - ext[2]) / (ext[3] - ext[2]));
      } else G.uv.push(u * us, w * us);
      let ao = 0.62 + 0.38 * Math.min(1, Math.max(0, v[1]) / 1.6);
      if (cave) ao *= 0.85 + rockNoise(v[0] * 2, v[1] * 2, v[2] * 2) * 0.25;
      const lift = MAP.theme === 'shrine' ? 1.45 : 1; // the street pack is painted for night; daylight needs it brighter
      G.col.push(base.r * tint * ao * lift, base.g * tint * ao * lift, base.b * tint * ao * lift);
    };
    for (const [n, q] of faces) {
      if (n[1] === -1 && y0 <= 0.01) continue; // never seen
      const rough = cave && def.rough && (def.rough === 'all' || n[1] === 0);
      if (gridMap && !rough) {
        // only drop a flat face when its middle and all four (inset) corners are buried
        const pts = [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.95, 0.95], [0.05, 0.95]];
        const lerpQ = (a, b2) => [0, 1, 2].map(k => q[0][k] + (q[1][k] - q[0][k]) * a + (q[3][k] - q[0][k]) * b2 + n[k] * 0.05);
        if (pts.every(([a, b2]) => hidden(...lerpQ(a, b2)))) continue;
      }
      if (!rough) { for (const i of [0, 1, 2, 0, 2, 3]) push(q[i], n); continue; }
      // subdivide and push vertices along the normal by noise -> faceted rock
      const ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], uz = q[1][2] - q[0][2];
      const vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1], vz = q[3][2] - q[0][2];
      const nu = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) / 1.1)), nv = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) / 1.1));
      const P = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        let x = q[0][0] + ux * i / nu + vx * j / nv, y = q[0][1] + uy * i / nu + vy * j / nv, z = q[0][2] + uz * i / nu + vz * j / nv;
        const edge = i === 0 || j === 0 || i === nu || j === nv;
        const d = edge ? 0 : rockNoise(x, y, z) * AMP;
        P.push([x + n[0] * d, y + n[1] * d, z + n[2] * d]);
      }
      const tri = (a, b2, c) => {
        const e1 = [b2[0] - a[0], b2[1] - a[1], b2[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0];
        const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
        if (nx * n[0] + ny * n[1] + nz * n[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const nn = [nx, ny, nz];
        push(a, nn); push(b2, nn); push(c, nn);
      };
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        // cull each patch on its own so a big face half-buried in rock keeps its visible half
        const mx = q[0][0] + ux * (i + 0.5) / nu + vx * (j + 0.5) / nv + n[0] * 0.05;
        const my = q[0][1] + uy * (i + 0.5) / nu + vy * (j + 0.5) / nv + n[1] * 0.05;
        const mz = q[0][2] + uz * (i + 0.5) / nu + vz * (j + 0.5) / nv + n[2] * 0.05;
        if (hidden(mx, my, mz)) continue;
        const A = P[j * (nu + 1) + i], Bq = P[j * (nu + 1) + i + 1], C = P[(j + 1) * (nu + 1) + i + 1], D = P[(j + 1) * (nu + 1) + i];
        tri(A, Bq, C); tri(A, C, D);
      }
    }
  }
  for (const k in groups) {
    const G = groups[k];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(G.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(G.col, 3));
    WG.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: TEX[k] || tileTex(k), vertexColors: true })));
  }
  // ground
  const gw = BOUNDS.x1 - BOUNDS.x0 + 2, gd = BOUNDS.z1 - BOUNDS.z0 + 2;
  const lab = MAP.theme === 'lab';
  let gt;
  if (city) gt = loadArt('s_tile', 'city'), gt.repeat.set(gw / 3, gd / 3);
  else { gt = (cave ? TEX.rock : lab ? TEX.labfloor : TEX.plaza).clone(); gt.needsUpdate = true; gt.repeat.set(gw / (lab ? 4 : 8), gd / (lab ? 4 : 8)); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(gw, gd), cave
    ? new THREE.MeshLambertMaterial({ map: gt, color: 0x3a3a40 })
    : city ? new THREE.MeshStandardMaterial({ map: gt, color: new THREE.Color(1.5, 1.52, 1.58), roughness: 0.3, metalness: 0.2, envMapIntensity: 1.1 }) // wet plaza: reflects the sky (env captured once)
    : new THREE.MeshPhongMaterial({ map: gt, color: lab ? 0x8a94a4 : 0xb4b8bc, specular: 0x5a6a80, shininess: 70 })); // wet-look floor
  ground.rotation.x = -Math.PI / 2; WG.add(ground);
  if (city) labFloorMat = [ground.material]; // reflective floors get the captured environment (captureEnv)
}

function buildPads() {
  pads = PADS.map((p, i) => {
    const grp = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(2.4, 40), new THREE.MeshBasicMaterial({ color: TEAMS[i].color, transparent: true, opacity: 0.18, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.02;
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.MeshBasicMaterial({ map: TEX.ring, color: TEAMS[i].color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04;
    const bh = Math.min(6, BOUNDS.ceil - (p.y || 0));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, bh, 32, 1, true), new THREE.MeshBasicMaterial({ color: TEAMS[i].color, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = bh / 2;
    grp.add(disc, ring, beam); grp.position.set(p.x, p.y || 0, p.z);
    WG.add(grp);
    return { grp, ring, beam };
  });
}

function buildLanterns() {
  const lanternMat = new THREE.MeshBasicMaterial({ color: 0xff7a3a });
  for (const [x, y, z] of LANTERNS) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.45, 0.3), lanternMat);
    l.position.set(x, y, z); WG.add(l);
    glowAt(x, y, z, 0xff8a4a, 2.4, 0.7);
  }
}
function glowAt(x, y, z, color, size, opacity = 0.7) {
  const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
  g.position.set(x, y, z); g.scale.set(size, size, 1); WG.add(g);
  return g;
}

// world-scale UVs on a box so pixel static stays small on big walls
function tiledBox(w, h, d, tile = 1.2) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, n = g.attributes.normal;
  for (let k = 0; k < uv.count; k++) {
    const nx = Math.abs(n.getX(k)), ny = Math.abs(n.getY(k));
    const [a, b2] = nx > 0.5 ? [d, h] : ny > 0.5 ? [w, d] : [w, h];
    uv.setXY(k, uv.getX(k) * a / tile, uv.getY(k) * b2 / tile);
  }
  return g;
}
function addGlitchOverlay(b) {
  // thin walls you can Clip through show cyan pixel static (same tell as in the campaign)
  const w = b[3] - b[0], h = Math.min(b[4], BOUNDS.ceil) - b[1], d = b[5] - b[2];
  const o = new THREE.Mesh(tiledBox(w + 0.04, h, d + 0.04), glitchOverlayMat());
  o.position.set((b[0] + b[3]) / 2, b[1] + h / 2, (b[2] + b[5]) / 2); WG.add(o);
  anims.push(() => { o.position.x = (b[0] + b[3]) / 2 + (Math.random() < 0.06 ? (Math.random() - 0.5) * 0.08 : 0); });
}

// Clip-able walls: the real wall texture, with blocks of glitch static breaking through.
const GLITCH_T = { value: 0 };
function glitchWallMat(base, tint = 0xffffff, g = ['g1', 'g4'], dir = 'tex') {
  const mat = new THREE.MeshLambertMaterial({ map: base, color: tint });
  const g1 = artTex(g[0], dir), g2 = artTex(g[1], dir);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uT = GLITCH_T; sh.uniforms.uG1 = { value: g1 }; sh.uniforms.uG2 = { value: g2 };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uT; uniform sampler2D uG1; uniform sampler2D uG2;
float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `
  vec3 gGlow = vec3(0.0);
  vec2 gq = vMapUv;
  float tk = floor(uT * 5.0);
  float row = floor(gq.y * 26.0);
  float tear = step(0.94, gHash(vec2(row, tk)));
  vec2 shifted = gq + vec2(tear * (gHash(vec2(row, tk + 7.0)) - 0.5) * 0.25, 0.0);
  #ifdef USE_MAP
    vec4 sampledDiffuseColor = texture2D(map, shifted);
    diffuseColor *= sampledDiffuseColor;
  #endif
  {
    vec2 cell = floor(gq * vec2(9.0, 11.0));
    float n = gHash(cell + vec2(tk * 0.71, tk * 1.33));
    float big = gHash(floor(gq * 3.0) + tk * 0.17);
    float m = step(0.91, n) * step(0.4, big) * 0.9;     // blocks that break through
    m = max(m, tear * 0.55);                             // sideways tears
    m = max(m, 0.05);                                    // faint everywhere: still readable as Clip-able
    vec2 tq = gq * 1.7 + vec2(tk * 0.37, 0.0);
    vec3 gc = mix(texture2D(uG1, tq).rgb, texture2D(uG2, tq + 0.31).rgb, step(0.5, gHash(cell + 3.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, gc, m);
    gGlow = gc * m * 0.85;
  }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += gGlow;`);
  };
  mat.customProgramCacheKey = () => 'glitchwall-v1';
  return mat;
}
function glitchBox(b, base, tile, tint, g, dir, extras) {
  const w = b[3] - b[0], h = Math.min(b[4], BOUNDS.ceil + 0.05) - b[1], d = b[5] - b[2];
  const grp = new THREE.Group();
  const m = new THREE.Mesh(tiledBox(w, h, d, tile), glitchWallMat(base, tint, g, dir));
  m.position.y = h / 2; grp.add(m);
  if (extras) extras(grp, w, h, d);
  grp.position.set((b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2); WG.add(grp);
  // tiny jitter now and then
  anims.push(() => { m.position.x = Math.random() < 0.04 ? (Math.random() - 0.5) * 0.05 : 0; });
  return grp;
}
let _gom = null;
function glitchOverlayMat() {
  if (!_gom || !WG.getObjectById(_gom.userData.owner)) {
    _gom = new THREE.MeshBasicMaterial({ map: TEX.pixel, color: 0xb4e6ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
    _gom.userData.owner = WG.id;
    const m = _gom; anims.push(() => { m.opacity = Math.random() < 0.05 ? 0.42 : 0.13 + Math.random() * 0.07; });
  }
  return _gom;
}
function decal(tex, w, h, x, y, z, ry, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...opts }));
  m.position.set(x, y, z); m.rotation.y = ry; WG.add(m); return m;
}
// floating debris: the "physics break" signature (instanced, so it's cheap)
function floatingDebris(list) {
  const kinds = {
    cube: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: TEX.concrete, color: 0xb4b2ae })],
    rock: [new THREE.IcosahedronGeometry(0.7, 0), new THREE.MeshLambertMaterial({ color: 0x6e6862, flatShading: true })],
    barrel: [new THREE.CylinderGeometry(0.42, 0.42, 1.15, 12), new THREE.MeshLambertMaterial({ color: 0xc8402a })],
    crate: [new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ map: TEX.wood, color: 0xd27a2c })],
  };
  const by = {};
  for (const it of list) (by[it.k] ||= []).push(it);
  const dummy = new THREE.Object3D();
  for (const k in by) {
    const [geo, mat] = kinds[k];
    const inst = new THREE.InstancedMesh(geo, mat, by[k].length);
    by[k].forEach(it => { it.ax = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(); it.ph = rnd(0, 6.28); it.sp = rnd(0.15, 0.5); });
    WG.add(inst);
    anims.push(() => {
      by[k].forEach((it, n) => {
        dummy.position.set(it.x, it.y + Math.sin(clock.t * 0.6 + it.ph) * 0.5, it.z);
        dummy.quaternion.setFromAxisAngle(it.ax, clock.t * it.sp + it.ph);
        dummy.scale.setScalar(it.s);
        dummy.updateMatrix(); inst.setMatrixAt(n, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  }
}

function buildShrineDecor() {
  // thin lane walls: concrete with glitch breaking through (Clip-able)
  for (const b of BOXES) if (b[6] === 'rune') glitchBox(b, tileTex('s_panel'), 3, new THREE.Color(1.35, 1.37, 1.42), ['g1', 'g3'], 'city');
  const panel = (name, w, h, x, y, z, ry, opts = {}) => decal(tileTex(name), w, h, x, y, z, ry, { transparent: false, depthWrite: true, ...opts });
  const aspect = { f_sysop: 242 / 273, f_door: 130 / 273, f_door2: 166 / 273, f_shutter: 140 / 273, f_neon: 208 / 273, f_alley: 175 / 273, f_banner: 110 / 273, f_windows: 100 / 273 };
  // street fronts along the north and south walls: shops under the walkway, windows above it
  const row = (list, z, ry, y0, h, x0, x1) => {
    let x = x0, i = 0;
    while (true) {
      const f = list[i++ % list.length], w = aspect[f] * h;
      if (x + w > x1) break;
      panel(f, w, h, x + w / 2, y0 + h / 2, z, ry);
      x += w + 0.35;
    }
  };
  for (const sz of [1, -1]) {
    const z = sz * 21.97, ry = sz > 0 ? Math.PI : 0;
    const sx = sz > 0 ? 1 : -1; // mirror the order so both sides differ
    const shops = sx > 0 ? ['f_door', 'f_shutter', 'f_neon', 'f_door2', 'f_alley', 'f_shutter', 'f_door'] : ['f_door2', 'f_neon', 'f_shutter', 'f_door', 'f_alley', 'f_door2', 'f_shutter'];
    if (sz > 0) row(shops, z, ry, 0, 3.05, -15.6, 15.6); else row(shops.slice().reverse(), z, ry, 0, 3.05, -15.6, 15.6);
    row(['f_windows', 'f_windows', 'f_banner', 'f_windows', 'f_windows', 'f_windows'], z, ry, 3.6, 4.6, -15.6, 15.6);
  }
  // team fronts: SYSOP (west) corporate wall, GLITCH (east) banners and a neon shop
  for (const zz of [-7.75, 7.75]) panel('f_sysop', 4.0 * aspect.f_sysop * 1.12, 4.0, -21.99, 2.0, zz, Math.PI / 2);
  for (const zz of [-5.2, 5.2]) panel('f_banner', 1.65, 4.1, 21.99, 2.05, zz, -Math.PI / 2);
  for (const zz of [-9.6, 9.6]) panel('f_neon', 3.1, 4.1, 21.99, 2.05, zz, -Math.PI / 2);
  // floor markings
  const floor = (name, w, d, x, z, ry = 0) => { const m = panel(name, w, d, x, 0.012, z, 0); m.rotation.set(-Math.PI / 2, 0, ry); return m; };
  for (const sx of [1, -1]) {
    for (const zz of [-2.5, 0, 2.5]) floor('s_cross', 2.5, 2.5, sx * 16.4, zz, Math.PI / 2);
    for (const zz of [-3, -1, 1, 3]) floor('s_hazroad', 1.0, 2.0, sx * 20.9, zz * 0.9);
    floor('s_chev', 1.6, 1.6, sx * 25.5, 0, sx > 0 ? Math.PI / 2 : -Math.PI / 2);
    floor('s_manhole', 1.8, 1.8, sx * 9.5, sx * -13.5);
    floor('s_wet', 3, 3, sx * 4.5, sx * 14, 0.4);
    floor('s_lanes', 2.2, 2.2, sx * 30.5, sx * 19);
    floor('s_tactile', 1.4, 1.4, sx * 2.6, sx * -5.2);
  }
  // neon signs (glow) on the base fronts and under the walkways
  const neon = (name, w, h, x, y, z, ry) => decal(cityProp(name), w, h, x, y, z, ry, { blending: THREE.AdditiveBlending, emissive: 0xffffff, emissiveMap: cityProp(name), color: 0x000000 });
  for (const zz of [-11, 11]) neon('n_cube', 1.0, 1.0, -21.97, 3.5, zz, Math.PI / 2);
  for (const zz of [-7, 7]) neon('n_tri', 1.0, 1.0, 21.97, 3.55, zz, -Math.PI / 2);
  for (const zz of [-3.9, 3.9]) { neon('n_cyan', 0.32, 1.25, -21.97, 2.0, zz, Math.PI / 2); neon('n_pink', 0.32, 1.25, 21.97, 2.0, zz, -Math.PI / 2); }
  for (const sz of [1, -1]) neon('n_arrow', 1.3, 1.3, sz * 9, 2.3, sz * 21.95, sz > 0 ? Math.PI : 0);
  // wall units above the shops
  for (const [x, z, ry] of [[-10.5, 21.95, Math.PI], [7, 21.95, Math.PI], [-3, -21.95, 0], [12.5, -21.95, 0]]) decal(cityProp('p_ac'), 1.3, 0.95, x, 8.4, z, ry);
  // street props: billboards that turn to face you (no collision, kept to the edges)
  const props = [];
  const prop = (name, h, x, z, glow) => {
    const tex = cityProp(name);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
    m.geometry.translate(0, 0.5, 0);
    const setSize = () => { const a = tex.image ? tex.image.width / tex.image.height : 1; m.scale.set(h * a, h, 1); };
    setSize();
    m.userData.setSize = setSize;
    m.position.set(x, 0, z); WG.add(m); props.push(m);
    if (glow) glowAt(x, h * 0.62, z, glow, 1.2, 0.55);
  };
  for (const sz of [1, -1]) {
    const z = sz * 21.2;
    prop('p_trash', 1.05, -13.8, z); prop('p_hydrant', 0.95, -8.2, z); prop('p_bench', 1.0, -0.2 + sz * 2.4, sz * 21.3);
    prop('p_bollard_b', 1.05, 5.6, sz * 21.4, 0x3ad8ff); prop('p_bollard_r', 1.05, 6.8, sz * 21.4, 0xff3a6a);
    prop('p_cone', 0.8, 13.6, sz * 20.9); prop('p_cone', 0.7, 14.4, sz * 21.3);
  }
  prop('p_dumpster', 1.45, 31.4, 20.6); prop('p_barrel_b', 1.0, 32.7, 18.6); prop('p_barrel_r', 1.0, 33.2, 17.6);
  prop('p_dumpster', 1.45, -31.4, -20.6); prop('p_barrel_r', 1.0, -32.7, -18.6); prop('p_barrel_b', 1.0, -33.2, -17.6);
  prop('p_crate', 1.2, 32.6, -20.7); prop('p_wetsign', 1.0, 30.6, -21.0); prop('p_barrier', 1.0, -31.6, 20.9); prop('p_cone', 0.8, -29.8, 21.2);
  for (const zz of [-13.2, 13.2]) { prop('p_bollard_b', 1.05, -24.0, zz, 0x3ad8ff); prop('p_bollard_r', 1.05, 24.0, zz, 0xff3a6a); }
  artManager.onLoad = () => { props.forEach(m => m.userData.setSize()); if (MAP.theme === 'lab') captureEnv(); };
  anims.push(() => { for (const m of props) m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); });
  // walkway edge lights
  for (const sz of [1, -1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(32, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: 0x3ad8ff }));
    strip.position.set(0, 3.12, sz * 16 + (sz > 0 ? -0.02 : 0.02)); WG.add(strip);
  }
  // daytime skyline: concrete towers with glass
  {
    const pos = [], uv = [], col = [];
    const v = new THREE.Vector3();
    for (let i = 0; i < 54; i++) {
      const a = i / 54 * Math.PI * 2 + rnd(-0.03, 0.03);
      const r = rnd(80, 140);
      const w = rnd(8, 18), h = rnd(18, 70), d = rnd(8, 18);
      const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
      const m = new THREE.Matrix4().makeRotationY(-a).setPosition(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
      const P = g.attributes.position, U = g.attributes.uv, N = g.attributes.normal;
      const tint = rnd(0.8, 1.05);
      for (let k = 0; k < P.count; k++) {
        v.fromBufferAttribute(P, k).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        const side = Math.abs(N.getY(k)) < 0.5;
        const faceW = Math.abs(N.getX(k)) > 0.5 ? d : w;
        uv.push(U.getX(k) * faceW / 14, U.getY(k) * h / 14);
        const c = (side ? 1 : 0.7) * tint; col.push(c, c, c * 1.03);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    WG.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: TEX.dayWindows, vertexColors: true })));
  }
  buildSpire(20, -175, false); // the SYSOP spire with its rotating rings (landmark from the key art)
  // big concrete slabs drifting in the sky, with hazard-yellow edges (key art)
  for (const [x, y, z, w, d, ry] of [[-52, 18, 32, 9, 6, 0.3], [58, 24, -36, 11, 7, -0.5], [42, 15, 48, 7, 5, 0.9], [-48, 27, -50, 12, 8, -0.2], [72, 19, 16, 8, 6, 0.6], [-74, 22, -8, 10, 6, 1.2]]) {
    const sg = new THREE.Group();
    const slabT = loadArt('s_panel', 'city'); slabT.repeat.set(w / 3, d / 3);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d), new THREE.MeshLambertMaterial({ map: slabT, color: 0xdfe2ea }));
    const under = new THREE.Mesh(new THREE.ConeGeometry(Math.min(w, d) * 0.6, 4, 7), new THREE.MeshLambertMaterial({ color: 0x8a8478, flatShading: true }));
    under.rotation.x = Math.PI; under.position.y = -2.6;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.12, d + 0.06), new THREE.MeshBasicMaterial({ color: 0xffc23a })); edge.position.y = 0.5;
    sg.add(top, under, edge); sg.position.set(x, y, z); sg.rotation.y = ry; WG.add(sg);
    const ph = Math.random() * 6;
    anims.push(() => { sg.position.y = y + Math.sin(clock.t * 0.4 + ph) * 0.9; sg.rotation.z = Math.sin(clock.t * 0.3 + ph) * 0.03; });
  }
  envAt = [0, 9]; setTimeout(captureEnv, 80); // sky reflections in the wet floor
  // sky: bright day
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {},
    vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vp; void main(){ float h = clamp(vp.y,0.0,1.0); vec3 top=vec3(0.16,0.42,0.86); vec3 mid=vec3(0.46,0.70,0.96); vec3 hor=vec3(0.86,0.93,1.0); vec3 c = mix(hor, mid, smoothstep(0.0,0.2,h)); c = mix(c, top, smoothstep(0.2,0.75,h)); gl_FragColor=vec4(pow(c, vec3(2.2)),1.0);\n#include <colorspace_fragment>\n}',
  }));
  WG.add(sky);
  const sunS = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xfff4d8, fog: false, depthWrite: false }));
  sunS.position.set(-160, 170, 150); sunS.scale.set(90, 90, 1); WG.add(sunS);
  for (let i = 0; i < 16; i++) {
    const a = rnd(0, Math.PI * 2), r = rnd(230, 320);
    const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.cloud, color: 0xffffff, fog: false, depthWrite: false, transparent: true, opacity: rnd(0.7, 0.95) }));
    const sc = rnd(90, 160); c.scale.set(sc, sc * 0.55, 1);
    c.position.set(Math.cos(a) * r, rnd(70, 150), Math.sin(a) * r); WG.add(c);
  }
  // floating debris all around and above the plaza
  const list = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd(0, Math.PI * 2), r = i < 14 ? rnd(4, 26) : rnd(40, 75);
    const k = ['cube', 'cube', 'rock', 'rock', 'crate', 'barrel'][i % 6];
    list.push({ k, x: Math.cos(a) * r * (i < 14 ? 1.2 : 1), y: i < 14 ? rnd(9, 15) : rnd(10, 45), z: Math.sin(a) * r * (i < 14 ? 0.7 : 1), s: k === 'barrel' ? 1 : rnd(0.6, i < 14 ? 1.4 : 3.2) });
  }
  floatingDebris(list);
}

function buildSpire(x, z, night) {
  const g = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: night ? 0x2c3650 : 0xc8dcf2, emissive: night ? 0x0a1428 : 0x000000 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5, 11, 150, 16), white); shaft.position.y = 75;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(5, 50, 16), white); tip.position.y = 175;
  g.add(shaft, tip);
  for (const [y, r, sp] of [[70, 26, 0.12], [105, 20, -0.18], [132, 15, 0.25]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 1.2, 8, 48), white);
    ring.position.y = y; ring.rotation.x = Math.PI / 2 + 0.12;
    const glowR = new THREE.Mesh(new THREE.TorusGeometry(r, 0.35, 6, 48), new THREE.MeshBasicMaterial({ color: 0x3ad8ff }));
    glowR.position.y = y - 0.8; glowR.rotation.x = Math.PI / 2 + 0.12;
    g.add(ring, glowR);
    anims.push(dt => { ring.rotation.z += dt * sp; glowR.rotation.z += dt * sp; });
  }
  // wide disc decks around the spire, rimmed with light
  for (const [y, r] of [[48, 30], [88, 22]]) {
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 2.2, 40), white); deck.position.y = y; g.add(deck);
    const rimG = new THREE.Mesh(new THREE.TorusGeometry(r, 0.45, 6, 64), new THREE.MeshBasicMaterial({ color: 0x8ae8ff })); rimG.rotation.x = Math.PI / 2; rimG.position.y = y + 1.1; g.add(rimG);
  }
  g.position.set(x, -1, z);
  WG.add(g);
}

// ---------------- caves ----------------
function mergeInto(list, geoFn) {
  // list of {m: Matrix4, ...}; returns one BufferGeometry
  const pos = [], nor = [];
  const v = new THREE.Vector3(), nv = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const it of list) {
    const g = geoFn(it).toNonIndexed();
    nm.getNormalMatrix(it.m);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(it.m); pos.push(v.x, v.y, v.z);
      nv.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); nor.push(nv.x, nv.y, nv.z);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}
function buildCaveDecor() {
  const grid = MAP.grid, C = MAP.cell, NZ = grid.length, NX = grid[0].length;
  const at = (i, j) => (j < 0 || i < 0 || j >= NZ || i >= NX) ? '#' : grid[j][i];
  const center = (i, j) => [MAP.x0 + (i + 0.5) * C, MAP.z0 + (j + 0.5) * C];
  const open = (ch) => ch !== '#';
  const floorY = (ch) => ch === '~' ? 0 : ch === '1' ? 1 : ch === '2' ? 1.5 : ch === 'L' ? 2 : MAP.floor;
  // seeded random so every player sees the same cave
  let seed = 1337; const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const M = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, sy, s));

  // water
  const water = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (at(i, j) === '~') { const [x, z] = center(i, j); water.push({ m: M(x, 0.32, z, -Math.PI / 2) }); }
  if (water.length) {
    const wt = TEX.water.clone(); wt.needsUpdate = true; wt.repeat.set(1, 1);
    const g = mergeInto(water, () => new THREE.PlaneGeometry(C, C));
    // world-space uvs so the ripple texture flows continuously
    const P = g.attributes.position, uv = [];
    for (let k = 0; k < P.count; k++) uv.push(P.getX(k) / 4, P.getZ(k) / 4);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const wm = new THREE.MeshBasicMaterial({ map: wt, color: 0x2aa8d0, transparent: true, opacity: 0.62, depthWrite: false });
    WG.add(new THREE.Mesh(g, wm));
    anims.push(dt => { wt.offset.y -= dt * 0.12; wt.offset.x = Math.sin(clock.t * 0.6) * 0.05; });
  }
  // stalactites (merged) and a few stalagmites against walls
  const stal = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j); if (!open(ch)) continue;
    const [x, z] = center(i, j);
    const top = ch === 'n' ? MAP.lowCeil : MAP.ceil;
    const n = ch === 'n' ? 1 : (R() < 0.6 ? 2 : 1);
    for (let k = 0; k < n; k++) {
      const len = ch === 'n' ? 0.3 + R() * 0.4 : 0.6 + R() * 1.6, r = 0.15 + R() * 0.3;
      stal.push({ m: M(x + (R() - 0.5) * 1.6, top - len / 2 + 0.05, z + (R() - 0.5) * 1.6, Math.PI, R() * 6, 0, 1, 1), len, r });
    }
    const wallN = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)].filter(c => c === '#').length;
    if (wallN && ch === '.' && R() < 0.35) {
      const len = 0.4 + R() * 0.7;
      stal.push({ m: M(x + (R() - 0.5) * 1.4, MAP.floor + len / 2, z + (R() - 0.5) * 1.4, 0, R() * 6, 0, 1, 1), len, r: 0.18 + R() * 0.2 });
    }
  }
  const sg = mergeInto(stal, it => new THREE.ConeGeometry(it.r, it.len, 6));
  WG.add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0x6a6068 })));

  // crystal clusters: on 'c' cells and along walls
  const cols = [0x5ff0ff, 0xd070ff, 0x6affc8];
  const crystals = [[], [], []];
  const addCluster = (x, y, z, size, ci) => {
    const n = 3 + Math.floor(R() * 3);
    for (let k = 0; k < n; k++) {
      const h = (0.4 + R() * 0.9) * size;
      crystals[ci].push({ m: M(x + (R() - 0.5) * 0.5 * size, y + h * 0.4, z + (R() - 0.5) * 0.5 * size, (R() - 0.5) * 0.9, R() * 6, (R() - 0.5) * 0.9), h, r: 0.08 + R() * 0.1 * size });
    }
    glowAt(x, y + 0.5 * size, z, cols[ci], 2.6 * size, 0.55);
  };
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j); if (!open(ch)) continue;
    const [x, z] = center(i, j);
    if (ch === 'c') addCluster(x, 1.7, z, 1.4, (i + j) % 3);
    const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dz]) => at(i + dx, j + dz) === '#');
    if (walls.length && R() < 0.22) {
      const [dx, dz] = walls[Math.floor(R() * walls.length)];
      const high = R() < 0.4;
      addCluster(x + dx * (C / 2 - 0.25), high ? 2.5 + R() * 2.5 : floorY(ch), z + dz * (C / 2 - 0.25), 0.8 + R() * 0.5, Math.floor(R() * 3));
    }
  }
  crystals.forEach((list, ci) => {
    if (!list.length) return;
    const g = mergeInto(list, it => new THREE.CylinderGeometry(it.r * 0.5, it.r, it.h, 6));
    WG.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: cols[ci] })));
  });

  // glowing mushrooms on the GLITCH side, mining lamps on the SYSOP side
  const stems = [], caps = [];
  const lamps = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j); if (ch !== '.' && ch !== 'n') continue;
    const [x, z] = center(i, j);
    const nearWall = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)].includes('#');
    if (!nearWall) continue;
    if (x > 6 && R() < 0.4) {
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const h = 0.3 + R() * 0.6, s = 0.25 + R() * 0.35, px = x + (R() - 0.5) * 1.4, pz = z + (R() - 0.5) * 1.4;
        stems.push({ m: M(px, MAP.floor + h / 2, pz), h });
        caps.push({ m: M(px, MAP.floor + h, pz, 0, 0, 0, s, s * 0.55) });
      }
      glowAt(x, MAP.floor + 0.6, z, 0xff7a4a, 2.4, 0.5);
    } else if (x < -6 && R() < 0.18) lamps.push([x, z]);
  }
  if (stems.length) {
    WG.add(new THREE.Mesh(mergeInto(stems, it => new THREE.CylinderGeometry(0.05, 0.08, it.h, 5)), new THREE.MeshLambertMaterial({ color: 0xd8c8b0 })));
    WG.add(new THREE.Mesh(mergeInto(caps, () => new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xff8a5a })));
  }
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x3a4048 }), lampMat = new THREE.MeshBasicMaterial({ color: 0xbfefff });
  for (const [x, z] of lamps) {
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), poleMat); pole.position.set(x, MAP.floor + 1.2, z);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.35), lampMat); lamp.position.set(x, MAP.floor + 2.45, z);
    WG.add(pole, lamp); glowAt(x, MAP.floor + 2.45, z, 0xbfefff, 2.2, 0.6);
  }
  // SYSOP outpost: metal deck around the uplink + floodlights; GLITCH grove: big mushrooms
  const deck = new THREE.Mesh(new THREE.BoxGeometry(9, 0.08, 12), new THREE.MeshLambertMaterial({ map: TEX.grate, color: 0x7a8a9a }));
  deck.position.set(-28.5, MAP.floor + 0.04, 0); WG.add(deck);
  for (const z of [-5.5, 5.5]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.5, 0.2), poleMat); t.position.set(-24.5, MAP.floor + 2.25, z);
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.3), lampMat); l.position.set(-24.5, MAP.floor + 4.5, z);
    WG.add(t, l); glowAt(-24.5, MAP.floor + 4.5, z, 0xd8f4ff, 3.5, 0.8);
  }
  for (const [x, z, s] of [[25, -6, 1.6], [25, 6, 1.4], [32, -7, 1.2], [32, 7, 1.5]]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * s, 0.22 * s, 2.4 * s, 6), new THREE.MeshLambertMaterial({ color: 0xe8d8c0 }));
    st.position.set(x, MAP.floor + 1.2 * s, z);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1.1 * s, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a5a }));
    cap.scale.y = 0.5; cap.position.set(x, MAP.floor + 2.4 * s, z);
    WG.add(st, cap); glowAt(x, MAP.floor + 2.2 * s, z, 0xff6a4a, 4 * s, 0.55);
  }
  // team signs
  for (const [i, sx] of [[0, -1], [1, 1]]) {
    const sign = makeTextSprite(TEAMS[i].name, TEAMS[i].css, 64, true);
    sign.position.set(sx * 29, 5.4, 0); sign.scale.set(5.5, 1.4, 1); WG.add(sign);
  }
  // the geode above the artifact island
  const geo = new THREE.Mesh(new THREE.OctahedronGeometry(0.9), new THREE.MeshBasicMaterial({ color: 0xc9a6ff, wireframe: true }));
  geo.position.set(0, MAP.ceil - 1.2, 0); WG.add(geo);
  anims.push(dt => { geo.rotation.y += dt * 0.4; });
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0xb98aff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  rune.rotation.x = -Math.PI / 2; rune.position.set(0, 1.03, 0); WG.add(rune);
  anims.push(dt => { rune.rotation.z += dt * 0.3; });
  // floating rocks in the big caverns
  const fl = [];
  for (let i = 0; i < 22; i++) fl.push({ k: i % 5 ? 'rock' : 'cube', x: rnd(-14, 14), y: rnd(3.2, MAP.ceil - 1.5), z: rnd(-12, 12) * (i % 2 ? 1 : 0.5), s: rnd(0.3, 0.9) });
  floatingDebris(fl.filter(f => Math.abs(f.x) > 2.5 || Math.abs(f.z) > 2.5));
  // pools of light
  for (const [x, y, z, c, I, d] of [[0, 4, 0, 0xb07cff, 60, 22], [-28, 4, 0, 0xcfefff, 50, 18], [28, 4, 0, 0xff8a5a, 50, 18], [-16, 4, -15, 0x5ff0ff, 35, 16], [16, 4, 15, 0x5ff0ff, 35, 16], [-16, 4, 15, 0xd070ff, 35, 16], [16, 4, -15, 0xd070ff, 35, 16]]) {
    const L = new THREE.PointLight(c, I, d, 2); L.position.set(x, y, z); WG.add(L);
  }
}

// ---------------- night street missions (Low Street) ----------------
const STREET_LOW = ['f_door', 'f_shutter', 'f_neon', 'f_door2', 'f_alley', 'f_shutter', 'f_door', 'f_sysop', 'f_neon', 'f_door2'];
let awningTex = null;
function makeAwningTex() {
  return canvasTex(64, (g, s) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4efe6' : '#e0308a'; g.fillRect(i * 8, 0, 8, s); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, s - 6, s, 6);
  });
}
function buildStreetDecor() {
  const grid = MAP.grid, C = MAP.cell, NZ = grid.length, NX = grid[0].length, WALLH = 12.2;
  const at = (i, j) => (j < 0 || i < 0 || j >= NZ || i >= NX) ? '#' : grid[j][i];
  const center = (i, j) => [MAP.x0 + (i + 0.5) * C, MAP.z0 + (j + 0.5) * C];
  const Q = {};
  const quad = (key, a, b, c, d, n) => {
    const G = (Q[key] ||= { pos: [], nor: [], uv: [] }), uv = [0, 0, 1, 0, 1, 1, 0, 1];
    for (const [p, k] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { G.pos.push(p[0], p[1], p[2]); G.nor.push(n[0], n[1], n[2]); G.uv.push(uv[k * 2], uv[k * 2 + 1]); }
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const faces = [];
  // building fronts: a shop front at street level, lit windows above (street pack)
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (at(i, j) === '#') continue;
    const [x, z] = center(i, j);
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = DIRS[k];
      if (at(i + dx, j + dz) !== '#') continue;
      const wx = x + dx * C / 2, wz = z + dz * C / 2, t = [-dz, dx];
      const L = [wx - t[0] * C / 2, wz - t[1] * C / 2], Rr = [wx + t[0] * C / 2, wz + t[1] * C / 2], n = [-dx, 0, -dz];
      const face = (key, y0, y1) => quad(key, [L[0], y0, L[1]], [Rr[0], y0, Rr[1]], [Rr[0], y1, Rr[1]], [L[0], y1, L[1]], n);
      const hh = hashCell(i, j, k);
      face('F:' + STREET_LOW[hh % STREET_LOW.length], 0, 4.4);
      face('W:f_windows', 4.4, 7.0); face('W:f_windows', 7.0, 9.6); face('W:f_windows', 9.6, WALLH);
      faces.push({ x: wx - dx * 0.03, z: wz - dz * 0.03, ry: Math.atan2(n[0], n[2]), hh });
    }
  }
  for (const key in Q) {
    const [kind, name] = key.split(':'), G = Q[key], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(G.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
    const tex = tileTex(name);
    WG.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, color: kind === 'W' ? 0x6a7088 : 0x9aa0b4, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: kind === 'W' ? 0.5 : 0.32 })));
  }
  // neon signs and wall units on some fronts
  const neon = (name, w, h, x, y, z, ry) => decal(cityProp(name), w, h, x, y, z, ry, { blending: THREE.AdditiveBlending, emissive: 0xffffff, emissiveMap: cityProp(name), color: 0x000000 });
  for (const f of faces) {
    if (f.hh % 7 === 0) neon(['n_cube', 'n_tri', 'n_arrow'][f.hh % 3], 1.3, 1.3, f.x, 5.4, f.z, f.ry);
    else if (f.hh % 11 === 3) neon(f.hh % 2 ? 'n_pink' : 'n_cyan', 0.34, 1.6, f.x, 5.2, f.z, f.ry);
    else if (f.hh % 13 === 5) decal(cityProp('p_ac'), 1.2, 0.9, f.x, 8.2, f.z, f.ry);
  }
  // market stalls: striped awnings on poles, a lamp under each
  if (!awningTex) awningTex = makeAwningTex();
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x3a3e48 });
  const awnMat = new THREE.MeshLambertMaterial({ map: awningTex, emissive: 0x401028, side: THREE.DoubleSide });
  const stalls = [];
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (at(i, j) !== 'm') continue;
    const [x, z] = center(i, j);
    stalls.push({ i, j, x, z });
    const g = new THREE.Group();
    const awn = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.05, 1.7), awnMat); awn.position.set(0, 2.35, 0); awn.rotation.x = 0.18; g.add(awn);
    for (const [px, pz] of [[-0.9, -0.75], [0.9, -0.75], [-0.9, 0.75], [0.9, 0.75]]) { const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.35, 0.06), poleMat); pole.position.set(px, 1.17, pz); g.add(pole); }
    g.position.set(x, 0, z); g.rotation.y = (hashCell(i, j) % 2) * Math.PI; WG.add(g);
    glowAt(x, 2.0, z, [0xffb060, 0xff3d9a, 0x3ad8ff][hashCell(i, j, 1) % 3], 2.2, 0.6);
  }
  // strings of party lights between neighbouring stalls (the market's signature)
  const bulbs = [0xffd27a, 0xff3d9a, 0x3ad8ff];
  let bn = 0;
  for (const a of stalls) {
    const b = stalls.filter(o => o.j === a.j && o.i > a.i).sort((p, q) => p.i - q.i)[0];
    if (!b || b.i - a.i > 7) continue;
    const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(4, Math.round(L / 0.7));
    for (let k = 0; k <= n; k++) {
      const u = k / n, sag = Math.sin(u * Math.PI) * 0.7;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: bulbs[bn++ % 3], blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      sp.position.set(a.x + (b.x - a.x) * u, 3.4 - sag, a.z + (b.z - a.z) * u); sp.scale.set(0.42, 0.42, 1); WG.add(sp);
    }
  }
  // the Sysop barricade: hazard stripes and red beacons on the street side
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (at(i, j) !== '3' || at(i, j + 1) !== '.') continue;
    const [x, z] = center(i, j);
    decal(TEX.hazard, 2, 0.6, x, 0.5, z + C / 2 + 0.02, 0, { transparent: false, depthWrite: true });
    decal(TEX.hazard, 2, 0.6, x, 3.2, z + C / 2 + 0.02, 0, { transparent: false, depthWrite: true });
    if (i % 2 === 0) decal(artTex('logo_sysop'), 1.6, 1.6, x + 1, 1.85, z + C / 2 + 0.03, 0, { transparent: false, depthWrite: true });
    const beacon = glowAt(x, 3.85, z + 0.6, 0xff2a3a, 1.6, 0.8);
    anims.push(() => { beacon.material.opacity = 0.35 + 0.45 * (Math.sin(clock.t * 5 + i) > 0 ? 1 : 0); });
  }
  // exit (the crew's roof door), checkpoints
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j), [x, z] = center(i, j);
    const gy = groundAt(x, z, 0.1, 8, 0) + 0.04;
    if (ch === 'E') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0xff3d9a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, gy, z); WG.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3d9a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(x, gy + 3, z); WG.add(beam);
      const sign = makeTextSprite('CREW', '#ff8ad0', 48, true); sign.position.set(x, gy + 3.2, z); sign.scale.set(1.6, 0.6, 1); WG.add(sign);
      anims.push(dt => { ring.rotation.z += dt * 0.8; });
    }
    if (ch === 'C') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0x35d6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, gy, z); WG.add(ring);
    }
  }
  // Clip walls: concrete with glitch breaking through
  for (const b of BOXES) if (b[6] === 'glitchwall') glitchBox(b, tileTex('s_panel'), 2.5, 0xb0b8cc, ['g1', 'g3'], 'city');
  // street props: cut-outs that turn to face you, along the walls
  const props = [];
  const PROPS = ['p_trash', 'p_cone', 'p_hydrant', 'p_bollard_b', 'p_wetsign', 'p_bollard_r', 'p_cone', 'p_dumpster'];
  const PH = { p_trash: 1.05, p_cone: 0.8, p_hydrant: 0.95, p_bollard_b: 1.05, p_bollard_r: 1.05, p_wetsign: 1.0, p_dumpster: 1.45 };
  for (const f of faces) {
    if (f.hh % 9 !== 2) continue;
    const name = PROPS[(f.hh >> 2) % PROPS.length], tex = cityProp(name), h = PH[name];
    const px = f.x + Math.sin(f.ry) * 0.6, pz = f.z + Math.cos(f.ry) * 0.6;
    if (groundAt(px, pz, 0.3, 2, 0) > 0.1) continue;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide }));
    m.geometry.translate(0, 0.5, 0);
    m.userData.setSize = () => { const a = tex.image ? tex.image.width / tex.image.height : 1; m.scale.set(h * a, h, 1); };
    m.userData.setSize(); m.position.set(px, 0, pz); WG.add(m); props.push(m);
  }
  anims.push(() => { for (const m of props) m.rotation.y = Math.atan2(camera.position.x - m.position.x, camera.position.z - m.position.z); });
  // puddles and markings on the wet street
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    if (at(i, j) !== '.') continue;
    const hh = hashCell(i, j, 7);
    if (hh % 17 !== 0) continue;
    const [x, z] = center(i, j);
    const m = decal(tileTex(hh % 2 ? 's_manhole' : 's_wet'), 1.8, 1.8, x, 0.012, z, 0, { transparent: false, depthWrite: true });
    m.rotation.set(-Math.PI / 2, 0, (hh % 4) * Math.PI / 2);
  }
  // lights: neon pools along the streets
  for (const [i, j, c] of MAP.lights || []) {
    const [x, z] = center(i, j);
    const L = new THREE.PointLight(c, 40, 20, 2); L.position.set(x, groundAt(x, z, 0.2, 8, 0) + 3.6, z); WG.add(L);
  }
  // night sky with stars, distant towers and the SYSOP spire
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: {},
    vertexShader: 'varying vec3 vp; void main(){ vp = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vp; float hs(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); } void main(){ vec3 d = normalize(vp); float y = clamp(d.y,0.0,1.0); vec3 c = mix(vec3(0.07,0.035,0.12), vec3(0.004,0.006,0.02), smoothstep(0.0,0.55,y)); float s = step(0.9972, hs(floor(d*260.0))) * smoothstep(0.08,0.35,y); c += vec3(0.9,0.92,1.0) * s; gl_FragColor = vec4(c,1.0);\n#include <colorspace_fragment>\n}',
  }));
  WG.add(sky);
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x141826, emissive: 0xffd8a0, emissiveMap: TEX.windows, emissiveIntensity: 0.55, map: TEX.windows });
  for (let k = 0; k < 26; k++) {
    const a = k / 26 * Math.PI * 2 + rnd(-0.05, 0.05), r = rnd(75, 130), w = rnd(10, 18), h = rnd(26, 70);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat); t.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r); t.rotation.y = -a; WG.add(t);
  }
  buildSpire(-10, -190, true);
  floatingDebris([[-14, 18, -8, 'crate'], [10, 22, 4, 'barrel'], [2, 26, -14, 'cube'], [20, 17, 12, 'rock'], [-24, 24, 10, 'cube'], [-6, 30, 14, 'barrel'], [26, 28, -16, 'crate']].map(([x, y, z, k]) => ({ k, x, y, z, s: k === 'barrel' ? 1 : rnd(1, 2.2) })));
  // wet street reflections
  const ea = MAP.envAt || [Math.floor(NX / 2), Math.floor(NZ / 2)];
  envAt = center(ea[0], ea[1]);
  artManager.onLoad = () => { props.forEach(m => m.userData.setSize()); captureEnv(); };
  setTimeout(captureEnv, 80);
}

// ---------------- lab missions (textures from the art sheets in art/tex) ----------------
const doorMeshes = new Map();
const ART = {};
const artManager = new THREE.LoadingManager();
function artTex(name, dir = 'tex', ext = 'jpg') {
  const key = dir + '/' + name;
  if (!ART[key]) ART[key] = loadArt(name, dir, ext);
  return ART[key];
}
function loadArt(name, dir = 'tex', ext = 'jpg') {
  const t = new THREE.TextureLoader(artManager).load(`art/${dir}/${name}.${ext}`);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (ext === 'jpg') t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// street pack (art/city) or lab sheet (art/tex)
function tileTex(name) { return name.startsWith('s_') || name.startsWith('f_') ? artTex(name, 'city') : artTex(name); }
const CITY_PROPS = ['p_cone', 'p_wetsign', 'p_trash', 'p_bollard_b', 'p_bollard_r', 'p_hydrant', 'p_barrel_b', 'p_barrel_r', 'p_dumpster', 'p_crate', 'p_barrier', 'p_bench', 'p_ac', 'n_arrow', 'n_cube', 'n_tri', 'n_pink', 'n_cyan'];
export const LAB_TILES = ['w_stripe', 'w_vent', 'w_slots', 'w_hatch', 'w_yellow', 'w_oct', 'w_plain', 'w_quad', 'w_x', 'w_cross', 'w_plain2', 'w_inset',
  'c_dark', 'light', 'light2', 'vent_strip', 'strip', 'strip_y', 'p_slot', 'p_cyan', 'p_oct', 'door_bars', 'door_red', 'screen',
  'hazard', 'crate_or', 'crate_dk', 'p_light', 'grate', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'logo_sysop', 'graffiti', 'window'];
function preloadArt() { for (const t of LAB_TILES) artTex(t); for (const i of ['health', 'ammo', 'bandwidth', 'key', 'shield']) artTex(i, 'icons', 'png'); }
function cityProp(name) { return artTex(name, 'city', 'png'); }

const RUN_LOW = ['w_quad', 'w_plain', 'w_stripe', 'w_plain2'];
const RUN_UP = ['w_plain', 'w_inset', 'w_plain2', 'w_quad'];
const ACCENT = ['w_vent', 'w_slots', 'w_hatch', 'p_slot', 'p_cyan'];
const GLOWING = new Set(['p_cyan', 'p_light', 'screen', 'door_bars']);
function hashCell(i, j, k = 0) { let h = Math.imul(i * 73856093 ^ j * 19349663 ^ k * 83492791, 2654435761); return (h >>> 0) % 1000; }

let labFloorMat = null, envRT = null, envAt = null;
function buildLabDecor() {
  const grid = MAP.grid, C = MAP.cell, NZ = grid.length, NX = grid[0].length, H = MAP.ceil;
  const at = (i, j) => (j < 0 || i < 0 || j >= NZ || i >= NX) ? '#' : grid[j][i];
  const center = (i, j) => [MAP.x0 + (i + 0.5) * C, MAP.z0 + (j + 0.5) * C];
  doorMeshes.clear();
  // quads grouped by texture -> one mesh per texture
  const Q = {};
  const quad = (key, a, b, c, d, n, uv = [0, 0, 1, 0, 1, 1, 0, 1]) => {
    const G = (Q[key] ||= { pos: [], nor: [], uv: [] });
    for (const [p, k] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) { G.pos.push(p[0], p[1], p[2]); G.nor.push(n[0], n[1], n[2]); G.uv.push(uv[k * 2], uv[k * 2 + 1]); }
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let special = 0;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j); if (ch === '#') continue;
    const [x, z] = center(i, j);
    // floor
    const nearDoor = DIRS.some(([dx, dz]) => at(i + dx, j + dz) === 'R');
    const h = hashCell(i, j);
    const fkey = nearDoor ? 'hazard' : h % 9 === 0 ? 'grate' : ((i + j) % 2 ? 'w_quad' : 'w_plain2');
    quad('F:' + fkey, [x - C / 2, 0.004, z + C / 2], [x + C / 2, 0.004, z + C / 2], [x + C / 2, 0.004, z - C / 2], [x - C / 2, 0.004, z - C / 2], [0, 1, 0]);
    // ceiling
    quad('C:c_dark', [x - C / 2, H - 0.003, z - C / 2], [x + C / 2, H - 0.003, z - C / 2], [x + C / 2, H - 0.003, z + C / 2], [x - C / 2, H - 0.003, z + C / 2], [0, -1, 0]);
    if ((i + j) % 2 === 0 && ch !== 'R') quad('L:light', [x - 0.7, H - 0.02, z - 0.35], [x + 0.7, H - 0.02, z - 0.35], [x + 0.7, H - 0.02, z + 0.35], [x - 0.7, H - 0.02, z + 0.35], [0, -1, 0]);
    // walls facing this cell: one calm look per straight run, accents spaced out (no patchwork)
    for (let k = 0; k < 4; k++) {
      const [dx, dz] = DIRS[k];
      if (at(i + dx, j + dz) !== '#') continue;
      const wx = x + dx * C / 2, wz = z + dz * C / 2;
      const t = [-dz, dx]; // tangent
      const L = [wx - t[0] * C / 2, wz - t[1] * C / 2], Rr = [wx + t[0] * C / 2, wz + t[1] * C / 2];
      const n = [-dx, 0, -dz];
      const face = (key, y0, y1, off = 0) => quad(key, [L[0] - dx * off, y0, L[1] - dz * off], [Rr[0] - dx * off, y0, Rr[1] - dz * off], [Rr[0] - dx * off, y1, Rr[1] - dz * off], [L[0] - dx * off, y1, L[1] - dz * off], n);
      // walk back along the wall to find where this run starts
      const ax = Math.abs(dz), az = Math.abs(dx);
      const hasFace = (ci, cj) => at(ci, cj) !== '#' && at(ci + dx, cj + dz) === '#';
      let pos = 0; while (hasFace(i - ax * (pos + 1), j - az * (pos + 1))) pos++;
      const runId = hashCell(i - ax * pos, j - az * pos, k);
      const hh = hashCell(i, j, k);
      let low = RUN_LOW[runId % RUN_LOW.length], up = RUN_UP[(runId >> 2) % RUN_UP.length];
      if (pos % 4 === 2) low = ACCENT[(hh >> 1) % ACCENT.length];
      if (pos % 6 === 3 && hh % 3 === 0) { up = hh % 2 ? 'logo_sysop' : (special < 3 ? (special++, 'graffiti') : 'logo_sysop'); }
      face('W:' + low, 0, H * 0.5);
      face('W:' + up, H * 0.5, H);
      face('W:strip_y', 1.15, 1.55, 0.012); // the yellow band that runs round every room
      face('B:cyan', H - 0.32, H - 0.26, 0.012);
      if (pos % 6 === 1 && hh % 4 === 1) { const m = 0.15; quad('W:window', [L[0] - dx * 0.02 + t[0] * m, 2.4, L[1] - dz * 0.02 + t[1] * m], [Rr[0] - dx * 0.02 - t[0] * m, 2.4, Rr[1] - dz * 0.02 - t[1] * m], [Rr[0] - dx * 0.02 - t[0] * m, 3.25, Rr[1] - dz * 0.02 - t[1] * m], [L[0] - dx * 0.02 + t[0] * m, 3.25, L[1] - dz * 0.02 + t[1] * m], n); }
    }
  }
  // build one mesh per texture
  const blue = 0xc4d0e8;
  for (const key in Q) {
    const [kind, name] = key.split(':');
    const G = Q[key];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(G.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
    let mat;
    if (kind === 'F') {
      mat = new THREE.MeshStandardMaterial({ map: artTex(name), color: 0xa8b6d4, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.1 });
      if (!labFloorMat) labFloorMat = []; labFloorMat.push(mat);
    } else if (kind === 'L') mat = new THREE.MeshBasicMaterial({ map: artTex(name) });
    else if (kind === 'B') mat = new THREE.MeshBasicMaterial({ color: 0x3ad8ff });
    else if (kind === 'C') mat = new THREE.MeshLambertMaterial({ map: artTex(name), color: 0x8a98b8 });
    else mat = new THREE.MeshLambertMaterial({ map: artTex(name), color: name === 'logo_sysop' || name === 'graffiti' || name === 'window' ? 0xffffff : blue, emissive: GLOWING.has(name) || name === 'window' ? 0xffffff : 0x000000, emissiveMap: GLOWING.has(name) || name === 'window' ? artTex(name) : null, emissiveIntensity: name === 'window' ? 0.6 : 0.35, polygonOffset: name === 'strip_y' || name === 'window', polygonOffsetFactor: -1 });
    WG.add(new THREE.Mesh(geo, mat));
  }
  // Clip walls: same wall panels as the room, with glitch static breaking through
  const bandMat = new THREE.MeshLambertMaterial({ map: artTex('strip_y') });
  const cyanMat = new THREE.MeshBasicMaterial({ color: 0x3ad8ff });
  for (const b of BOXES) {
    if (b[6] !== 'glitchwall') continue;
    glitchBox(b, artTex('w_quad'), H * 0.5, 0xc4d0e8, ['g1', 'g4'], 'tex', (grp, w, h, d) => {
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.4, d + 0.03), bandMat); band.position.y = 1.35; grp.add(band);
      const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, 0.06, d + 0.03), cyanMat); top.position.y = H - 0.29; grp.add(top);
    });
  }
  // security doors: red laser-bar panels
  for (const d of MAP.doors) {
    const b = d.box, h = Math.min(b[4], H) - b[1];
    const g = new THREE.Group();
    const face = new THREE.MeshLambertMaterial({ map: artTex('door_bars'), emissive: 0xffffff, emissiveMap: artTex('door_bars'), emissiveIntensity: 0.55 });
    const side = new THREE.MeshLambertMaterial({ map: artTex('door_red') });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(b[3] - b[0] - 0.05, h, b[5] - b[2] - 0.05), [side, side, side, side, face, face]));
    for (const y of [-1.1, 0, 1.1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(b[3] - b[0] + 0.04, 0.06, b[5] - b[2] + 0.04), new THREE.MeshBasicMaterial({ color: 0xff3a6a }));
      bar.position.y = y; g.add(bar);
    }
    g.position.set((b[0] + b[3]) / 2, b[1] + h / 2, (b[2] + b[5]) / 2);
    WG.add(g); doorMeshes.set(b, g);
    const lamp = glowAt(g.position.x, 2, g.position.z, 0xff2a5a, 4.5, 0.35);
    anims.push(() => { lamp.material.opacity = d.open ? 0 : 0.25 + 0.12 * Math.sin(clock.t * 6); });
  }
  // props
  const crateMat = new THREE.MeshLambertMaterial({ map: artTex('crate_or') });
  const darkMat = new THREE.MeshLambertMaterial({ map: artTex('crate_dk'), color: 0xc0c8d8 });
  const screenMat = new THREE.MeshBasicMaterial({ map: artTex('screen') });
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const ch = at(i, j), [x, z] = center(i, j);
    if (ch === 'r') { const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), crateMat); m.position.set(x, 0.7, z); m.rotation.y = (hashCell(i, j) % 4) * Math.PI / 2; WG.add(m); }
    if (ch === 'c') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, 0.9), darkMat); m.position.set(x, 0.55, z); WG.add(m);
      for (const s of [1, -1]) {
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.6), screenMat);
        scr.position.set(x, 1.38, z + s * 0.12); scr.rotation.set(-0.45 * s, s > 0 ? 0 : Math.PI, 0); WG.add(scr);
      }
      glowAt(x, 1.4, z, 0x3ad8ff, 2.2, 0.35);
    }
    if (ch === 'o') buildTube(x, z, H);
    if (ch === 'E') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0x5dff86, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.04, z); WG.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, H, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x5dff86, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(x, H / 2, z); WG.add(beam);
      const sign = makeTextSprite('FREIGHT LIFT', '#7dff9a', 48, true); sign.position.set(x, H - 0.8, z); sign.scale.set(2.6, 0.6, 1); WG.add(sign);
      anims.push(dt => { ring.rotation.z += dt * 0.8; });
    }
    if (ch === 'C') {
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0x35d6ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.03, z); WG.add(ring);
    }
  }
  // big faded SYSOP logos painted on the floor
  for (const [i, j] of MAP.floorLogos || []) {
    const [x, z] = center(i, j);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: TEX.sysop, transparent: true, opacity: 0.32, depthWrite: false, color: 0xdfe8ff }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); WG.add(m);
  }
  floatingDebris(BOXES.filter(b => b[6] === 'glitchwall').flatMap(b => [0, 1].map(() => ({ k: 'cube', x: (b[0] + b[3]) / 2 + rnd(-0.9, 0.9), y: rnd(2.2, H - 0.6), z: (b[2] + b[5]) / 2 + rnd(-0.9, 0.9), s: rnd(0.12, 0.25) }))));
  for (const [i, j, c] of MAP.lights || []) {
    const [x, z] = center(i, j);
    const L = new THREE.PointLight(c, 34, 18, 2); L.position.set(x, H - 0.6, z); WG.add(L);
  }
  // reflections: snapshot the room once for the glossy floor
  const ea = MAP.envAt || [Math.floor(NX / 2), Math.floor(NZ / 2)];
  envAt = center(ea[0], ea[1]);
  setTimeout(captureEnv, 60);
}
function buildTube(x, z, H) {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ map: artTex('crate_dk'), color: 0x9aa8c0 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.85, 0.35, 16), metal); base.position.y = 0.17;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.78, 0.35, 16), metal); top.position.y = H - 0.17;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, H - 0.7, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x3ab8ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  glass.position.y = H / 2;
  const tex = loadArt('g3'); tex.repeat.set(2, 3);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, H - 0.8, 16, 1, true), new THREE.MeshBasicMaterial({ map: tex, color: 0x6ad8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.position.y = H / 2;
  for (const y of [0.4, H - 0.4]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.04, 6, 24), new THREE.MeshBasicMaterial({ color: 0x5ae0ff })); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); }
  g.add(base, top, glass, core);
  g.position.set(x, 0, z); WG.add(g);
  const L = new THREE.PointLight(0x3ab8ff, 22, 9, 2); L.position.set(x, 1.8, z); WG.add(L);
  glowAt(x, 1.6, z, 0x3ab8ff, 4, 0.35);
  anims.push(dt => { tex.offset.y -= dt * 0.25; core.rotation.y += dt * 0.6; });
}
function captureEnv() {
  if (!labFloorMat || !envAt) return;
  const cubeRT = new THREE.WebGLCubeRenderTarget(128);
  const cam = new THREE.CubeCamera(0.1, 120, cubeRT);
  cam.position.set(envAt[0], 1.2, envAt[1]);
  const hidden = [];
  WG.traverse(o => { if (o.isMesh && labFloorMat.includes(o.material)) { o.visible = false; hidden.push(o); } });
  cam.update(renderer, scene);
  hidden.forEach(o => { o.visible = true; });
  const pm = new THREE.PMREMGenerator(renderer);
  if (envRT) envRT.dispose();
  envRT = pm.fromCubemap(cubeRT.texture);
  pm.dispose(); cubeRT.dispose();
  for (const m of labFloorMat) { m.envMap = envRT.texture; m.needsUpdate = true; }
}
artManager.onLoad = () => { if (MAP.theme === 'lab') captureEnv(); };

export function openDoor(box) {
  const g = doorMeshes.get(box); if (!g) return;
  const y0 = g.position.y; let t = 0;
  anims.push(function slide(dt) { if (t >= 1) return; t = Math.min(1, t + dt * 1.4); g.position.y = y0 + t * (MAP.ceil + 0.2); if (t >= 1) g.visible = false; });
}
export function removeObj(o) { if (o && o.parent) o.parent.remove(o); }

export function makeDrone() {
  // white sphere drone with a dark band and a single eye (key-art mockup)
  const root = new THREE.Group();
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshLambertMaterial({ color: 0xdfe4ec, flatShading: true }));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.31, 12, 6, 0, Math.PI * 2, 0, Math.PI / 3), new THREE.MeshLambertMaterial({ color: 0x2a3240 }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.035, 6, 20), new THREE.MeshLambertMaterial({ color: 0x2a3240 }));
  band.rotation.x = Math.PI / 2;
  const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 16), new THREE.MeshLambertMaterial({ color: 0x1a1f28 }));
  socket.rotation.x = Math.PI / 2; socket.position.set(0, 0.02, -0.28);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshBasicMaterial({ color: 0x3ad8ff }));
  eye.position.set(0, 0.02, -0.3);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x3ad8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  glow.scale.set(0.8, 0.8, 1); glow.position.copy(eye.position);
  const rotors = [];
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.06), new THREE.MeshLambertMaterial({ color: 0x2a2e36 }));
    arm.position.set(sx * 0.4, 0.1, 0);
    const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 12), new THREE.MeshBasicMaterial({ color: 0x9aa4b4, transparent: true, opacity: 0.45 }));
    rotor.position.set(sx * 0.56, 0.14, 0); rotors.push(rotor);
    root.add(arm, rotor);
  }
  root.add(body, cap, band, socket, eye, glow);
  // searchlight: a soft cone down and ahead of the drone (cyan while scanning, red once it has you)
  const coneGeo = new THREE.CylinderGeometry(0.08, 1.6, 4.6, 20, 1, true); coneGeo.translate(0, -2.3, 0);
  const beam = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: 0x3ad8ff, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.rotation.x = -0.45; beam.position.set(0, 0, -0.2); root.add(beam);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; scene.add(blob);
  scene.add(root);
  return { root, eye, glow, rotors, blob, body, beam };
}
export function updateDrone(d, e, dt) {
  d.root.position.set(e.pos.x, e.pos.y + 0.3, e.pos.z);
  d.root.rotation.y = e.yaw;
  const dead = e.st !== 0;
  d.root.rotation.z = dead ? 1.2 : Math.sin(clock.t * 2 + e.bob) * 0.08;
  for (const r of d.rotors) r.rotation.y += dt * (dead ? 2 : 40);
  const col = dead ? 0x111111 : e.state === 'alert' ? 0xff3048 : 0x3ad8ff; // cyan scanning, red when it has seen you
  d.eye.material.color.set(col);
  d.glow.visible = !dead; d.glow.material.color.set(col);
  d.beam.visible = !dead; d.beam.material.color.set(col); d.beam.material.opacity = e.state === 'alert' ? 0.16 : 0.1;
  d.blob.position.set(e.pos.x, 0.02, e.pos.z); d.blob.visible = !dead;
}

export function makePickup(type) {
  if (type === 'w') { // a weapon on a glowing stand
    const g = new THREE.Group(), metal = new THREE.MeshPhongMaterial({ color: 0x8a94a2, shininess: 70 }), dark = new THREE.MeshPhongMaterial({ color: 0x24282f });
    const part = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; g.add(o); };
    part(0.62, 0.14, 0.12, metal, 0, 0, 0); part(0.12, 0.26, 0.08, dark, 0.06, -0.17, 0, 0.1); part(0.09, 0.18, 0.08, dark, -0.12, -0.14, 0, -0.3);
    part(0.2, 0.06, 0.06, dark, 0.38, 0.01, 0); part(0.5, 0.02, 0.125, new THREE.MeshBasicMaterial({ color: 0x3ad8ff }), 0, 0.03, 0);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff3d9a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
    glow.scale.set(1.6, 1.6, 1); g.add(glow);
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0xff3d9a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -0.66; g.add(ring);
    WG.add(g); return g;
  }
  // icon sprites from the art sheet
  const icon = { h: 'health', a: 'ammo', b: 'bandwidth', k: 'key' }[type] || 'shield';
  const col = { h: 0x5dff86, a: 0xffb040, b: 0x3ad8ff, k: 0xffd75a }[type] || 0xffffff;
  const g = new THREE.Group();
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: artTex(icon, 'icons', 'png'), transparent: true, depthWrite: false }));
  const s = type === 'k' ? 0.9 : 0.62; sp.scale.set(s, s, 1);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 }));
  glow.scale.set(s * 2.2, s * 2.2, 1);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: TEX.ring, color: col, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = -0.66;
  g.add(glow, sp, ring);
  WG.add(g);
  return g;
}

const THEMES = {
  shrine: { fog: [0xc8def4, 60, 240], bg: 0x9cc8f0, hemi: [0xe4eeff, 0x8a7a66, 1.55], sun: [0xfff0d8, 2.7], rim: 0.45 },
  cave: { fog: [0x0c1418, 18, 62], bg: 0x060a0c, hemi: [0xa8c8e0, 0x5a4a5a, 1.85], sun: [0x9ab8ff, 0.5], rim: 0.25 },
  street: { fog: [0x0e0a20, 26, 90], bg: 0x05060f, hemi: [0x7080c0, 0x2a2034, 1.15], sun: [0x8a9cff, 0.45], rim: 0.35 },
  lab: { fog: [0x0c1428, 26, 80], bg: 0x040810, hemi: [0xb4ccff, 0x2c3654, 1.6], sun: [0xcfe0ff, 0.4], rim: 0.25 },
};
export function buildWorld() {
  if (WG) {
    scene.remove(WG);
    WG.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); });
  }
  WG = new THREE.Group(); scene.add(WG); anims.length = 0; labFloorMat = null; envAt = null;
  buildBoxes();
  if (MAP.theme === 'cave') buildCaveDecor(); else if (MAP.theme === 'lab') buildLabDecor(); else if (MAP.theme === 'street') buildStreetDecor(); else buildShrineDecor();
  buildPads(); buildLanterns();
  const th = THEMES[MAP.theme] || THEMES.shrine;
  scene.fog.color.set(th.fog[0]); scene.fog.near = th.fog[1]; scene.fog.far = th.fog[2];
  scene.background = new THREE.Color(th.bg);
  hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2];
  sun.color.set(th.sun[0]); sun.intensity = th.sun[1]; rim.intensity = th.rim;
}
let pads = [];

// ---------- text sprites ----------
export function makeTextSprite(text, color = '#fff', px = 40, glow = false) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = `700 ${px}px system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 24;
  c.width = w; c.height = px + 20;
  g.font = `700 ${px}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (glow) { g.shadowColor = color; g.shadowBlur = 16; }
  else { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, w, c.height); }
  g.fillStyle = color; g.fillText(text, w / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  s.userData.aspect = w / c.height;
  return s;
}

// ---------- characters ----------
const SKIN = { stock: 0xd9a27a, stretch: 0xe8c8b8, squash: 0xb88058, upscale: 0x9c8a80 };
const RACE_SHAPE = { stock: [1, 1], stretch: [0.82, 1], squash: [1.32, 1], upscale: [1.3, 1] };
let ghostMat = null, ghostMatX = null; // cyan pixel hologram for players mid-Clip; X = drawn through the wall they are inside
const xrayMat = new THREE.MeshBasicMaterial({ color: 0xff4422, transparent: true, opacity: 0.6, depthTest: false, depthWrite: false });

const pixelMats = {};
function pixelMat(a, b) {
  const k = a + '_' + b;
  if (!pixelMats[k]) {
    const c = document.createElement('canvas'); c.width = c.height = 4;
    const g = c.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = '#' + ((x + y) % 2 ? a : b).toString(16).padStart(6, '0'); g.fillRect(x, y, 1, 1); }
    const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    pixelMats[k] = new THREE.MeshLambertMaterial({ map: t });
  }
  return pixelMats[k];
}
function part(w, h, d, color, x, y, z, pivotTop = false, emissive = false) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (pivotTop) geo.translate(0, -h / 2, 0);
  const mat = emissive ? new THREE.MeshBasicMaterial({ color }) : new THREE.MeshLambertMaterial({ color });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

export function makeCharacter(p) {
  const race = p.lo.race, team = p.team;
  const T = TEAMS[team];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const skin = SKIN[race];
  const armor = T.color, dark = 0x2e333b; // gunmetal armor with team-color plates (key art)
  const [wx] = RACE_SHAPE[race];
  // legs
  const legL = part(0.2, 0.86, 0.22, 0x22262c, -0.13, 0.88, 0, true);
  const legR = part(0.2, 0.86, 0.22, 0x22262c, 0.13, 0.88, 0, true);
  for (const l of [legL, legR]) l.add(part(0.21, 0.08, 0.23, armor, 0, -0.42, 0)); // knee band
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x16161c });
  for (const l of [legL, legR]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.3), bootMat); b.position.set(0, -0.8, 0.04); l.add(b); }
  const hips = part(0.46, 0.18, 0.26, 0x2a2a35, 0, 0.92, 0);
  const torso = part(0.52, 0.6, 0.3, dark, 0, 1.25, 0);
  const plate = part(0.44, 0.34, 0.06, armor, 0, 1.32, -0.17);
  const stripe = part(0.46, 0.05, 0.02, armor, 0, 1.1, -0.165, false, true);
  const pad1 = part(0.2, 0.12, 0.3, armor, -0.33, 1.52, 0);
  const pad2 = part(0.2, 0.12, 0.3, armor, 0.33, 1.52, 0);
  const torsoGlow = [];
  const head = new THREE.Group(); head.position.set(0, 1.6, 0);
  head.add(part(0.28, 0.3, 0.28, skin, 0, 0.12, 0));
  head.add(part(0.3, 0.1, 0.3, 0x1c1820, 0, 0.29, 0.01)); // hair/cap
  head.add(part(0.32, 0.22, 0.32, 0x30353e, 0, 0.18, 0)); // helmet
  head.add(part(0.26, 0.07, 0.02, T.visor || T.color, 0, 0.14, -0.17, false, true)); // visor
  // Builds: bodies that "render wrong" after the Crash
  if (race === 'stretch') {
    // pulled thin: glowing stretch-mark lines down the body
    for (const sx of [-0.12, 0.12]) torsoGlow.push(part(0.025, 0.55, 0.02, T.color, sx, 1.25, -0.16, false, true));
    head.add(part(0.3, 0.06, 0.3, T.color, 0, 0.36, 0, false, true)); // halo line
  }
  if (race === 'upscale') {
    // blown-up sprite: stair-step "jaggies" on shoulders and head
    for (const s2 of [-1, 1]) {
      for (let k = 0; k < 3; k++) torsoGlow.push(part(0.1, 0.1, 0.28, k % 2 ? dark : armor, s2 * (0.28 + k * 0.08), 1.6 + k * 0.08 - (k > 1 ? 0.16 : 0), 0));
      head.add(part(0.08, 0.08, 0.08, dark, s2 * 0.16, 0.3, 0));
    }
  }
  if (race === 'squash') {
    // low-res: chunky pixel visor and checkered armor plate
    head.add(part(0.3, 0.1, 0.04, 0x111111, 0, 0.14, -0.15));
    for (let i = 0; i < 4; i++) head.add(part(0.06, 0.06, 0.02, i % 2 ? T.color : 0xffffff, -0.09 + i * 0.06, 0.14, -0.175, false, true));
    plate.material = pixelMat(armor, dark);
  }
  // arms (aim group pitches with view)
  const arms = new THREE.Group(); arms.position.set(0, 1.48, 0);
  const armL = part(0.13, 0.55, 0.13, dark, -0.3, 0, 0, true); armL.rotation.x = -1.25; armL.rotation.z = -0.35;
  const armR = part(0.13, 0.55, 0.13, dark, 0.3, 0, 0, true); armR.rotation.x = -1.35;
  const gun = new THREE.Group(); gun.position.set(0.12, -0.12, -0.45);
  gun.add(part(0.08, 0.12, 0.62, 0x222228, 0, 0, 0));
  gun.add(part(0.03, 0.03, 0.2, armor, 0, 0.07, -0.1, false, true));
  arms.add(armL, armR, gun);
  body.add(legL, legR, hips, torso, plate, stripe, pad1, pad2, head, arms, ...torsoGlow);
  // scale per race
  const sy = RACES[race].h / 1.8;
  body.scale.set(wx * sy, sy, wx * sy);
  if (race === 'upscale') body.scale.set(1.38, sy, 1.3);
  // blob shadow
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2), new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.03;
  root.add(blob);
  // levitate rings
  const lev = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0x6ad8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  lev.rotation.x = -Math.PI / 2; lev.visible = false; root.add(lev);
  // x-ray silhouette (Enhanced Vision)
  const xray = new THREE.Group();
  const xb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.4, 0.3), xrayMat); xb.position.y = 0.85;
  const xh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), xrayMat); xh.position.y = 1.7;
  xray.add(xb, xh); xray.scale.set(wx * sy, sy, wx * sy); xray.visible = false; xray.renderOrder = 10;
  xb.renderOrder = xh.renderOrder = 10;
  root.add(xray);
  // name tag
  const tag = makeTextSprite(p.name, T.css, 36);
  tag.scale.set(0.3 * tag.userData.aspect, 0.3, 1);
  tag.position.y = RACES[race].h + 0.45;
  root.add(tag);
  // downed marker
  const down = makeTextSprite('✚', '#ffd75a', 64, true);
  down.scale.set(0.9, 0.9, 1); down.position.y = 1.4; down.visible = false;
  down.material.depthTest = false; down.renderOrder = 11;
  root.add(down);

  // keep original materials for ghost swap
  const meshes = [];
  body.traverse(o => { if (o.isMesh) { o.userData.mat = o.material; meshes.push(o); } });
  scene.add(root);
  return { root, body, legL, legR, arms, head, lev, xray, tag, down, blob, meshes, ghost: false, walk: 0, race, team, name: p.name, tumble: 0, streaks: null, breachT: 0 };
}

const STREAK_COLS = [0x3ad8ff, 0xff3d9a, 0xffffff, 0x7af0ff, 0xffe060, 0x3ad8ff];
let streakGeo = null;
function makeStreaks(root) {
  if (!streakGeo) streakGeo = new THREE.PlaneGeometry(1, 0.05);
  const g = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(streakGeo, new THREE.MeshBasicMaterial({ color: STREAK_COLS[i % STREAK_COLS.length], transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.scale.y = i % 3 === 0 ? 2.2 : 1;
    g.add(m);
  }
  root.add(g);
  return g;
}
export function removeCharacter(c) { if (c) scene.remove(c.root); }

export function updateCharacter(c, p, dt, opts) {
  const { visible, enemy, showTag, xray } = opts;
  c.root.visible = visible;
  if (!visible) return;
  const pos = p.rpos;
  c.root.position.set(pos.x, pos.y, pos.z);
  c.body.rotation.y = p.ryaw;
  const st = p.st;
  const phased = (p.flags & 1) !== 0, lev = (p.flags & 2) !== 0;
  // inside a wall mid-Clip, the hologram shows through that wall (key art); otherwise walls hide it as usual
  const inside = phased && overlapsAny(pos.x, pos.y, pos.z, p.r * 0.9, p.h * 0.9);
  const look = phased ? (inside ? 2 : 1) : 0;
  if (look !== c.ghost) {
    c.ghost = look;
    for (const m of c.meshes) { m.material = look === 2 ? ghostMatX : look === 1 ? ghostMat : m.userData.mat; m.renderOrder = look === 2 ? 8 : 0; }
    if (c.streaks) for (const m of c.streaks.children) { m.material.depthTest = look !== 2; m.renderOrder = look === 2 ? 9 : 0; }
  }
  c.blob.visible = !phased && st === 0;
  // walking anim
  const sp = Math.hypot(p.rvel.x, p.rvel.z);
  if (st === 0) {
    c.walk += dt * sp * 1.6;
    const sw = Math.sin(c.walk) * Math.min(1, sp / 4) * 0.7;
    c.legL.rotation.x = sw; c.legR.rotation.x = -sw;
    c.arms.rotation.x = -p.rpitch * 0.9;
    c.body.rotation.x = 0; c.body.position.y = 0;
    c.root.rotation.z = 0;
    if (lev) { c.legL.rotation.x = 0.3; c.legR.rotation.x = 0.1; }
  } else {
    c.legL.rotation.x = c.legR.rotation.x = 0;
    c.body.rotation.x = -1.45; c.body.position.y = 0.25;
  }
  // launched by a barrel or Ragdoll: tumble head over heels around the body's middle (key art)
  const launched = st !== 3 && (p.flags & 128) !== 0; // (dead campaign enemies can still be flying)
  if (launched) {
    c.tumble += dt * 7;
    const th = c.tumble, hh = 0.9;
    c.body.rotation.x = th; c.body.rotation.z = Math.sin(th * 0.7) * 0.35;
    c.body.position.set(0, hh - hh * Math.cos(th) + 0.2, -hh * Math.sin(th));
    c.legL.rotation.x = 0.9; c.legR.rotation.x = -0.7;
    c.arms.rotation.x = -2.3 + Math.sin(th * 2.3) * 0.5;
  } else if (c.tumble) { c.tumble = 0; c.body.rotation.z = 0; c.body.position.set(0, c.body.position.y, 0); }
  c.lev.visible = lev;
  if (lev) { c.lev.rotation.z += dt * 3; c.lev.position.y = 0.05 + Math.sin(clock.t * 6) * 0.05; }
  // Clip: hologram streaks smear sideways off the body, and pixels spray where it passes through a wall
  if (phased) {
    if (!c.streaks) { c.streaks = makeStreaks(c.root); c.ghost = -1; }
    c.streaks.visible = true;
    c.streaks.rotation.set(0, camera.rotation.y, 0);
    for (const m of c.streaks.children) {
      if (Math.random() < 0.35) { m.position.set(rnd(-0.35, 0.75), rnd(0.12, 1.95), rnd(-0.05, 0.05)); m.scale.x = rnd(0.25, 1.7); m.visible = Math.random() < 0.8; }
    }
    c.breachT -= dt;
    if (c.breachT <= 0 && inside) {
      c.breachT = 0.035;
      const a = camera.rotation.y, rx = Math.cos(a), rz = -Math.sin(a), side = Math.random() < 0.5 ? -1 : 1, sp = rnd(0.8, 2.4);
      spawnParticle(pos.x + rx * side * 0.3, pos.y + rnd(0.1, 1.9), pos.z + rz * side * 0.3, { color: Math.random() < 0.6 ? 0x3ad8ff : 0xff3d9a, tex: 'square', vx: rx * side * sp, vy: rnd(-0.3, 0.6), vz: rz * side * sp, size: rnd(0.08, 0.2), life: rnd(0.3, 0.6), grow: 0 });
    }
  } else if (c.streaks) c.streaks.visible = false;
  c.tag.visible = showTag && st !== 2;
  c.tag.material.depthTest = enemy;
  c.down.visible = st === 1 && !enemy;
  if (c.down.visible) c.down.material.opacity = 0.6 + Math.sin(clock.t * 6) * 0.4;
  c.xray.visible = !!xray;
  c.root.traverse(o => { if (o.isMesh && o !== c.blob && st === 2) { /* dead: dim handled by visibility */ } });
}

// ---------- artifact ----------
let artifact;
function buildArtifact() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), new THREE.MeshBasicMaterial({ color: 0xbff4ff }));
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshBasicMaterial({ color: 0x3ad8ff, wireframe: true, transparent: true, opacity: 0.85 }));
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.03, 6, 32), new THREE.MeshBasicMaterial({ color: 0xffd75a }));
  const r2 = r1.clone(); r2.rotation.x = Math.PI / 2;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0x6ae0ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  glow.scale.set(3, 3, 1);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.35, 40, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x6ae0ff, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.position.y = 20;
  g.add(core, shell, r1, r2, glow, beam);
  scene.add(g);
  artifact = { g, core, shell, r1, r2, beam };
}
export function updateArtifact(pos, carried) {
  if (!artifact) return;
  artifact.g.position.set(pos.x, pos.y, pos.z);
  const s = carried ? 0.55 : 1;
  artifact.g.scale.set(s, s, s);
  artifact.core.rotation.y += 0.03; artifact.shell.rotation.y -= 0.02; artifact.shell.rotation.x += 0.01;
  artifact.r1.rotation.y += 0.04; artifact.r2.rotation.z += 0.05;
  artifact.beam.visible = true;
  artifact.beam.scale.set(1 / s, 1 / s, 1 / s);
}
export function updatePads(carrierTeam) {
  pads.forEach((p, i) => {
    p.ring.rotation.z += 0.01 * (i ? -1 : 1);
    const hot = carrierTeam === i;
    p.beam.material.opacity = hot ? 0.16 + Math.sin(clock.t * 8) * 0.08 : 0.07;
  });
}

// ---------- totems / fields ----------
const totemMeshes = new Map(), fieldMeshes = new Map();
export function syncTotems(list) {
  const seen = new Set();
  for (const t of list) {
    seen.add(t.id);
    let m = totemMeshes.get(t.id);
    if (!m) {
      m = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 1.6, 6), new THREE.MeshLambertMaterial({ color: 0x8a5a32 }));
      pole.position.y = 0.8;
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: 0x7dff9a }));
      top.position.y = 1.8;
      const ring = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: TEX.ring, color: 0x5dff86, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05;
      m.add(pole, top, ring); m.userData = { top, ring };
      scene.add(m); totemMeshes.set(t.id, m);
    }
    m.position.set(t.x, t.y, t.z);
    m.userData.top.rotation.y += 0.05; m.userData.ring.rotation.z += 0.01;
  }
  for (const [id, m] of totemMeshes) if (!seen.has(id)) { scene.remove(m); totemMeshes.delete(id); }
}
export function syncFields(list) {
  const seen = new Set();
  for (const f of list) {
    seen.add(f.id);
    let m = fieldMeshes.get(f.id);
    if (!m) {
      const t = TEX.hex.clone(); t.needsUpdate = true; t.repeat.set(4, 2);
      m = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color: TEAMS[f.team].color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      scene.add(m); fieldMeshes.set(f.id, m);
    }
    m.position.set(f.x, f.y, f.z);
    m.rotation.y += 0.004;
    m.material.opacity = 0.25 + Math.sin(clock.t * 5) * 0.06;
  }
  for (const [id, m] of fieldMeshes) if (!seen.has(id)) { scene.remove(m); fieldMeshes.delete(id); }
}

// ---------- particles / tracers ----------
const parts = [];
let partMats = {};
// o.blend: 'normal' for smoke and debris (default additive glow); o.tex: 'square' for pixel blocks
function getPartMat(color, blend, tex) {
  const k = color + '|' + (blend || 'a') + '|' + (tex || 'g');
  if (!partMats[k]) partMats[k] = new THREE.SpriteMaterial({ map: tex === 'square' ? TEX.square : TEX.glow, color, blending: blend === 'normal' ? THREE.NormalBlending : THREE.AdditiveBlending, transparent: true, depthWrite: false });
  return partMats[k];
}
export function spawnParticle(x, y, z, o = {}) {
  if (parts.length > 320) { const old = parts.shift(); scene.remove(old.s); old.s.material.dispose(); }
  const mat = getPartMat(o.color ?? 0xffffff, o.blend, o.tex).clone();
  if (o.spin) mat.rotation = Math.random() * 6.28;
  const s = new THREE.Sprite(mat);
  s.position.set(x, y, z);
  const size = o.size ?? 0.3;
  s.scale.set(size, size, 1);
  scene.add(s);
  parts.push({ s, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, life: o.life ?? 0.4, max: o.life ?? 0.4, grow: o.grow ?? 1, g: o.g ?? 0, size, op: o.opacity ?? 1, drag: o.drag || 0 });
}
export function burst(x, y, z, color, n = 10, speed = 3, size = 0.3, life = 0.5, g = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, b = Math.random() * 3.14 - 1.57;
    const sp = speed * (0.4 + Math.random() * 0.6);
    spawnParticle(x, y, z, { color, vx: Math.cos(a) * Math.cos(b) * sp, vy: Math.sin(b) * sp, vz: Math.sin(a) * Math.cos(b) * sp, size, life: life * (0.6 + Math.random() * 0.4), g });
  }
}
const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1);
export function tracer(ax, ay, az, bx, by, bz, color = 0xffe08a) {
  const len = Math.hypot(bx - ax, by - ay, bz - az);
  if (len < 0.3) return;
  const m = new THREE.Mesh(tracerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
  m.lookAt(bx, by, bz);
  m.scale.z = len;
  scene.add(m);
  tracers.push({ m, life: 0.08 });
  if (tracers.length > 60) { const t = tracers.shift(); scene.remove(t.m); t.m.material.dispose(); }
}
export function pillar(x, y, z, color, life = 1, r = 0.8, h = 8) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(x, y + h / 2, z);
  scene.add(m);
  tracers.push({ m, life, max: life, fadeOnly: true });
}
export function shockRing(x, y, z, color, size = 6, life = 0.5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.ring, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.1, z);
  scene.add(m);
  tracers.push({ m, life, max: life, grow: size });
}

// one shared point light for explosions and muzzle flashes (added once at start so shaders never recompile)
let fxLight = null, fxLightT = 0, fxLightMax = 1, fxLightPeak = 0;
function flashLight(x, y, z, color, peak, dur, force) {
  if (!fxLight || (!force && fxLightT > 0.08 && fxLightPeak > peak)) return;
  fxLight.position.set(x, y, z); fxLight.color.set(color);
  fxLightPeak = peak; fxLightT = fxLightMax = dur;
}
export function muzzleLight(x, y, z) { flashLight(x, y, z, 0xffb060, 26, 0.07, false); }

// barrel explosion: flash, fireball, smoke, sparks, debris, shock ring, scorch mark
export function explosion(x, y, z) {
  spawnParticle(x, y, z, { color: 0xfff2c8, size: 7, life: 0.16, grow: 0.4 });
  spawnParticle(x, y, z, { color: 0xffa040, size: 5, life: 0.34, grow: 1.2 });
  for (let i = 0; i < 14; i++) {
    const a = rnd(0, 6.28), sp = rnd(1, 3.2);
    spawnParticle(x + rnd(-0.5, 0.5), y + rnd(-0.3, 0.6), z + rnd(-0.5, 0.5), { color: [0xffb040, 0xff7a20, 0xffd060, 0xff5a18][i % 4], vx: Math.cos(a) * sp, vy: rnd(1, 3.5), vz: Math.sin(a) * sp, size: rnd(1.1, 2.1), life: rnd(0.4, 0.75), grow: 1.6, spin: true, drag: 2.5 });
  }
  for (let i = 0; i < 10; i++) {
    const a = rnd(0, 6.28), sp = rnd(0.5, 1.8);
    spawnParticle(x + rnd(-0.6, 0.6), y + rnd(0, 0.8), z + rnd(-0.6, 0.6), { color: [0x2e2c30, 0x45403e, 0x24222a][i % 3], blend: 'normal', opacity: 0.6, vx: Math.cos(a) * sp, vy: rnd(1.2, 2.6), vz: Math.sin(a) * sp, size: rnd(1.6, 2.6), life: rnd(1.4, 2.4), grow: 1.8, spin: true, drag: 0.8 });
  }
  burst(x, y, z, 0xffd080, 28, 12, 0.14, 0.8, 16);
  for (let i = 0; i < 12; i++) {
    const a = rnd(0, 6.28), sp = rnd(5, 10);
    spawnParticle(x, y, z, { color: [0x3a3634, 0x8a2216, 0x6a6460][i % 3], blend: 'normal', tex: 'square', vx: Math.cos(a) * sp, vy: rnd(4, 10), vz: Math.sin(a) * sp, size: rnd(0.12, 0.24), life: rnd(0.9, 1.4), grow: 0, g: 18 });
  }
  shockRing(x, Math.max(0, y - 0.45), z, 0xffa040, 11, 0.45);
  const gy = groundAt(x, z, 0.1, y, 0) + 0.025;
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  sc.rotation.set(-Math.PI / 2, 0, rnd(0, 6.28)); sc.position.set(x, gy, z); scene.add(sc);
  tracers.push({ m: sc, life: 14, max: 14, fadeOnly: true, scorch: true });
  flashLight(x, y + 0.6, z, 0xffa040, 140, 0.5, true);
}

// ---------- explosive barrels (simulated in js/props.js) ----------
const propMeshes = new Map();
let barrelGeo = null, barrelMats = null;
function makeBarrelMesh() {
  if (!barrelGeo) {
    barrelGeo = new THREE.CylinderGeometry(0.36, 0.36, 1.0, 18);
    barrelMats = [
      new THREE.MeshPhongMaterial({ map: TEX.barrel, shininess: 40, specular: 0x553322 }),
      new THREE.MeshPhongMaterial({ map: TEX.barrelTop, shininess: 30, specular: 0x332222 }),
      new THREE.MeshLambertMaterial({ color: 0x3a0e08 }),
    ];
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(barrelGeo, barrelMats.map(m => m.clone()));
  g.add(body);
  const fire = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff8a30, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  fire.position.y = 0.6; fire.visible = false; g.add(fire);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: TEX.blob, transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  scene.add(g); scene.add(blob);
  return { g, body, fire, blob, sparkT: 0 };
}
export function syncProps(list, dt) {
  const seen = new Set();
  for (const b of list) {
    let m = propMeshes.get(b);
    if (!m) { m = makeBarrelMesh(); propMeshes.set(b, m); }
    seen.add(b);
    const show = b.st !== 2;
    m.g.visible = show; m.blob.visible = show;
    if (!show) continue;
    const P = b.rpos, T = b.rtilt || b.tilt;
    m.g.position.set(P.x, P.y + b.h / 2, P.z);
    m.g.rotation.set(T.x, b.yaw || 0, T.z);
    const gy = groundAt(P.x, P.z, 0.2, P.y + 0.1, 0);
    m.blob.position.set(P.x, gy + 0.03, P.z);
    const air = Math.max(0, P.y - gy);
    m.blob.scale.setScalar(Math.max(0.3, 1.1 - air * 0.15));
    // lit fuse: flames, sparks and a hot red pulse
    const lit = b.st === 1;
    m.fire.visible = lit;
    const em = m.body.material[0].emissive;
    if (lit) {
      const f = 0.6 + Math.random() * 0.6;
      m.fire.scale.set(1.6 * f, 2 * f, 1);
      em.setRGB(0.5 + Math.random() * 0.3, 0.12, 0.02);
      m.sparkT -= dt;
      if (m.sparkT <= 0) { m.sparkT = 0.04; spawnParticle(P.x + rnd(-0.2, 0.2), P.y + b.h + 0.05, P.z + rnd(-0.2, 0.2), { color: Math.random() < 0.5 ? 0xffd060 : 0xff7a20, vx: rnd(-1.5, 1.5), vy: rnd(2, 4), vz: rnd(-1.5, 1.5), size: 0.22, life: 0.35, g: 6 }); }
    } else em.setRGB(0, 0, 0);
  }
  for (const [b, m] of propMeshes) {
    if (seen.has(b)) continue;
    scene.remove(m.g); scene.remove(m.blob);
    m.body.material.forEach(x => x.dispose()); m.fire.material.dispose(); m.blob.geometry.dispose(); m.blob.material.dispose();
    propMeshes.delete(b);
  }
}

function updateFX(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); parts.splice(i, 1); continue; }
    p.vy -= p.g * dt;
    if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
    p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
    if (p.g && p.s.position.y < 0.05 && p.vy < 0) { p.s.position.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
    const k = p.life / p.max;
    p.s.material.opacity = k * p.op;
    const sz = p.size * (1 + (1 - k) * p.grow);
    p.s.scale.set(sz, sz, 1);
  }
  if (fxLight && fxLightT > 0) { fxLightT -= dt; fxLight.intensity = fxLightT > 0 ? fxLightPeak * Math.pow(fxLightT / fxLightMax, 2) : 0; }
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i];
    t.life -= dt;
    if (t.life <= 0) { scene.remove(t.m); t.m.material.dispose(); if (t.scorch) t.m.geometry.dispose(); tracers.splice(i, 1); continue; }
    if (t.max) {
      const k = t.life / t.max;
      t.m.material.opacity = (t.fadeOnly ? 0.5 : 1) * k;
      if (t.grow) { const s = 1 + (1 - k) * t.grow; t.m.scale.set(s, s, 1); }
    } else t.m.material.opacity = t.life / 0.08;
  }
}

// ---------- first-person viewmodel ----------
// Chunky gunmetal guns with glowing cyan slots and a hexagonal holo sight (from the key art).
// Gun space: x right, y up, z forward is NEGATIVE (muzzle at -z). The camera sees the gun's left (-x) side.
let vm = null;
const vmModels = {};
// where the gun sits in front of the camera (tune here)
const VM_POS = { x: 0.22, y: -0.21, z: -0.44 }, VM_ROT = { x: 0.02, y: 0.07, z: -0.02 };
function buildViewmodels() {
  const P = (c, sh = 40, sp = 0x40505e) => new THREE.MeshPhongMaterial({ color: c, shininess: sh, specular: sp });
  const metal = P(0x8a94a2, 80, 0xa0b0c0), metalD = P(0x4c535d, 60, 0x6a7a8a), poly = P(0x1e2228, 16, 0x2a2e36), polyL = P(0x353b45, 26, 0x3a4048);
  const glove = P(0x1c1f25, 10, 0x202020), sleeve = P(0x2e333c, 12, 0x252a30), orange = P(0xff9a2a, 30, 0x664422);
  const glow = new THREE.MeshBasicMaterial({ color: 0x3ad8ff });
  const glowSoft = new THREE.MeshBasicMaterial({ map: TEX.slot, color: 0x8ae8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const glass = new THREE.MeshBasicMaterial({ color: 0x1a5a7a, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
  const ret = new THREE.MeshBasicMaterial({ map: TEX.reticle, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const B = (g, w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  const C = (g, r1, r2, len, m, x, y, z, seg = 14) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, len, seg), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); g.add(o); return o; };
  const slot = (g, w, h, x, y, z) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowSoft); o.position.set(x, y, z); o.rotation.y = -Math.PI / 2; g.add(o); return o; };
  const strip = (g, len, x, y, z) => B(g, 0.006, 0.012, len, glow, x, y, z);
  // hexagonal holo sight: frame, housing, tinted glass and a glowing reticle
  const sight = (g, x, y, z, r) => {
    B(g, r * 0.9, r * 0.7, r * 1.6, metalD, x, y - r * 1.05, z);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.2, 4, 6), metal); frame.rotation.z = Math.PI / 6; frame.position.set(x, y, z - r * 0.45); g.add(frame);
    const back = frame.clone(); back.position.z = z + r * 0.45; g.add(back);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, r * 0.9, 6, 1, true), poly.clone()); tube.material.side = THREE.DoubleSide; tube.rotation.set(Math.PI / 2, Math.PI / 6, 0); tube.position.set(x, y, z); g.add(tube);
    const gl = new THREE.Mesh(new THREE.CircleGeometry(r * 0.92, 6), glass); gl.rotation.z = Math.PI / 6; gl.position.set(x, y, z - r * 0.3); g.add(gl);
    const rt = new THREE.Mesh(new THREE.PlaneGeometry(r * 1.5, r * 1.5), ret); rt.position.set(x, y, z - r * 0.28); g.add(rt);
    strip(g, r * 1.4, x - r * 0.95, y - r * 0.55, z);
  };
  const hands = (g, gripZ, foreZ, foreY = -0.06) => {
    B(g, 0.075, 0.09, 0.11, glove, 0.005, -0.12, gripZ + 0.02, -0.25);            // right hand on the grip
    B(g, 0.11, 0.11, 0.42, sleeve, 0.06, -0.24, gripZ + 0.3, 0.55, -0.15);          // right forearm going back
    if (foreZ != null) {
      B(g, 0.09, 0.075, 0.12, glove, -0.035, foreY - 0.035, foreZ);                 // left hand under the handguard
      const arm = B(g, 0.1, 0.1, 0.5, sleeve, -0.16, foreY - 0.2, foreZ + 0.22, 0.75, 0.55); // left forearm toward the camera
      const cuff = B(g, 0.108, 0.108, 0.035, glow, 0, 0, -0.17); arm.remove(cuff); arm.add(cuff); cuff.position.set(0, 0, -0.17); cuff.rotation.set(0, 0, 0);
      const cuff2 = B(g, 0.104, 0.104, 0.02, orange, 0, 0, 0); arm.remove(cuff2); arm.add(cuff2); cuff2.position.set(0, 0, -0.12); cuff2.rotation.set(0, 0, 0);
    }
  };
  const make = (id) => {
    const g = new THREE.Group();
    let muzzle = -1;
    if (id === 'rifle') {
      B(g, 0.11, 0.13, 0.46, metal, 0, 0, -0.12);
      B(g, 0.1, 0.05, 0.34, poly, 0, -0.085, -0.08);
      B(g, 0.06, 0.022, 0.52, metalD, 0, 0.076, -0.18);
      for (let i = 0; i < 10; i++) B(g, 0.066, 0.01, 0.014, poly, 0, 0.09, -0.4 + i * 0.046);
      B(g, 0.125, 0.12, 0.36, metal, 0, -0.005, -0.52);
      for (let i = 0; i < 3; i++) B(g, 0.004, 0.022, 0.06, poly, -0.064, 0.025, -0.42 - i * 0.085);
      slot(g, 0.24, 0.045, -0.0565, 0.0, -0.17);
      strip(g, 0.3, -0.064, -0.04, -0.52);
      B(g, 0.03, 0.03, 0.05, orange, 0, -0.02, -0.3);
      C(g, 0.022, 0.022, 0.24, metalD, 0, 0, -0.8);
      B(g, 0.06, 0.06, 0.1, poly, 0, 0, -0.95);
      for (let i = 0; i < 3; i++) B(g, 0.064, 0.012, 0.016, metalD, 0, 0.012, -0.92 - i * 0.026);
      B(g, 0.05, 0.1, 0.06, poly, 0, -0.11, -0.56, 0.15);
      B(g, 0.07, 0.17, 0.1, polyL, 0, -0.16, -0.22, 0.2);
      B(g, 0.072, 0.012, 0.07, glow, 0, -0.205, -0.235, 0.2);
      B(g, 0.06, 0.14, 0.075, poly, 0, -0.13, 0.04, -0.3);
      B(g, 0.08, 0.11, 0.24, polyL, 0, -0.02, 0.24); B(g, 0.086, 0.13, 0.03, poly, 0, -0.025, 0.37);
      sight(g, 0, 0.15, -0.2, 0.052);
      hands(g, 0.04, -0.5); muzzle = -1.01;
    } else if (id === 'smg') {
      B(g, 0.1, 0.12, 0.36, metal, 0, 0, -0.1);
      B(g, 0.055, 0.02, 0.34, metalD, 0, 0.07, -0.1);
      B(g, 0.11, 0.1, 0.18, metalD, 0, -0.005, -0.36);
      slot(g, 0.18, 0.04, -0.0515, 0.005, -0.12);
      strip(g, 0.16, -0.057, -0.035, -0.36);
      C(g, 0.02, 0.02, 0.12, metalD, 0, 0.005, -0.5); B(g, 0.05, 0.05, 0.07, poly, 0, 0.005, -0.58);
      B(g, 0.05, 0.22, 0.07, polyL, 0, -0.17, -0.2, 0.05); B(g, 0.052, 0.012, 0.05, glow, 0, -0.27, -0.205, 0.05);
      B(g, 0.06, 0.13, 0.07, poly, 0, -0.12, 0.04, -0.3);
      B(g, 0.03, 0.03, 0.22, metalD, 0, 0.0, 0.18); B(g, 0.03, 0.1, 0.03, metalD, 0, -0.04, 0.29);
      sight(g, 0, 0.13, -0.1, 0.042);
      hands(g, 0.04, -0.36, -0.05); muzzle = -0.62;
    } else if (id === 'shotgun') {
      B(g, 0.13, 0.14, 0.4, metal, 0, 0, -0.08);
      B(g, 0.07, 0.022, 0.36, metalD, 0, 0.08, -0.1);
      slot(g, 0.2, 0.05, -0.0665, 0.0, -0.08);
      C(g, 0.032, 0.032, 0.5, metalD, 0, 0.025, -0.5); C(g, 0.026, 0.026, 0.42, poly, 0, -0.045, -0.46);
      const pump = B(g, 0.1, 0.085, 0.2, polyL, 0, -0.04, -0.52); g.userData.pump = pump;
      B(g, 0.102, 0.02, 0.05, orange, 0, -0.04, -0.47);
      strip(g, 0.18, -0.052, -0.04, -0.52);
      B(g, 0.065, 0.15, 0.08, poly, 0, -0.13, 0.08, -0.3);
      B(g, 0.09, 0.12, 0.26, polyL, 0, -0.03, 0.28);
      sight(g, 0, 0.14, -0.12, 0.04);
      hands(g, 0.08, -0.52, -0.08); muzzle = -0.76;
    } else if (id === 'sniper') {
      B(g, 0.1, 0.12, 0.5, metal, 0, 0, -0.1);
      B(g, 0.11, 0.1, 0.3, metalD, 0, -0.01, -0.48);
      slot(g, 0.26, 0.04, -0.0515, 0.0, -0.1);
      strip(g, 0.26, -0.057, -0.035, -0.48);
      C(g, 0.02, 0.024, 0.62, metalD, 0, 0.01, -0.94); B(g, 0.055, 0.05, 0.11, poly, 0, 0.01, -1.27);
      C(g, 0.045, 0.045, 0.38, metalD, 0, 0.14, -0.22); C(g, 0.055, 0.045, 0.06, poly, 0, 0.14, -0.43); C(g, 0.05, 0.05, 0.05, poly, 0, 0.14, -0.02);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), new THREE.MeshBasicMaterial({ color: 0x3ad8ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); lens.position.set(0, 0.14, 0.006); g.add(lens);
      B(g, 0.04, 0.06, 0.05, metalD, 0, 0.09, -0.12); B(g, 0.04, 0.06, 0.05, metalD, 0, 0.09, -0.3);
      B(g, 0.065, 0.15, 0.08, poly, 0, -0.13, 0.06, -0.3);
      B(g, 0.08, 0.13, 0.3, polyL, 0, -0.03, 0.3);
      hands(g, 0.06, -0.5); muzzle = -1.33;
    } else if (id === 'pistol') {
      B(g, 0.055, 0.06, 0.25, metal, 0, 0.02, -0.08);
      for (let i = 0; i < 4; i++) B(g, 0.057, 0.035, 0.008, metalD, 0, 0.025, 0.0 + i * 0.012);
      B(g, 0.05, 0.035, 0.2, poly, 0, -0.026, -0.07);
      slot(g, 0.14, 0.022, -0.0285, 0.022, -0.1);
      B(g, 0.05, 0.13, 0.07, poly, 0, -0.1, 0.05, -0.25);
      B(g, 0.052, 0.01, 0.05, glow, 0, -0.16, 0.065, -0.25);
      sight(g, 0, 0.085, -0.04, 0.03);
      hands(g, 0.05, null); muzzle = -0.22;
    } else if (id === 'blade') {
      C(g, 0.026, 0.026, 0.2, poly, 0, 0, 0.02);
      B(g, 0.12, 0.03, 0.05, metal, 0, 0, -0.1); B(g, 0.03, 0.02, 0.04, glow, 0, 0.02, -0.1);
      B(g, 0.014, 0.075, 0.85, new THREE.MeshPhongMaterial({ color: 0xdfe8f2, shininess: 90, specular: 0xffffff, emissive: 0x18303c }), 0, 0, -0.55);
      B(g, 0.006, 0.012, 0.86, glow, 0, 0.04, -0.55);
      B(g, 0.016, 0.04, 0.07, glow, 0, -0.02, -0.98, 0.6);
      B(g, 0.075, 0.09, 0.11, glove, 0, -0.01, 0.04);
      B(g, 0.11, 0.11, 0.42, sleeve, 0.04, -0.1, 0.3, 0.5, -0.1);
      muzzle = -1;
    }
    g.userData.muzzle = new THREE.Vector3(0, 0, muzzle);
    g.traverse(o => { if (o.isMesh) o.userData.mat = o.material; });
    return g;
  };
  for (const id of ['smg', 'rifle', 'shotgun', 'sniper', 'blade', 'pistol']) {
    const m = make(id); m.visible = false; m.scale.setScalar(1.0); vmScene.add(m); vmModels[id] = m;
  }
  const flashMat = (map, color) => new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false });
  const flash = new THREE.Sprite(flashMat(TEX.star, 0xffd090));
  const core = new THREE.Sprite(flashMat(TEX.glow, 0xfff4d0));
  flash.visible = core.visible = false; flash.renderOrder = core.renderOrder = 5; vmScene.add(flash, core);
  const light = new THREE.PointLight(0xffb060, 0, 2.2, 2); vmScene.add(light);
  vm = { cur: null, flash, core, light, flashT: 0, kick: 0, roll: 0, bob: 0, swayX: 0, swayY: 0, reload: 0, swing: 0, swap: 0, ghost: false };
  vmScene.add(new THREE.HemisphereLight(0xd8e4ff, 0x2a2430, 2.0));
  const dl = new THREE.DirectionalLight(0xfff0e0, 1.8); dl.position.set(1, 2, 1.5); vmScene.add(dl);
  const rimL = new THREE.DirectionalLight(0x6ad8ff, 1.4); rimL.position.set(-2, 0.6, -1); vmScene.add(rimL);
}
export function vmSetWeapon(id, teamColor) {
  if (!vm) return;
  for (const k in vmModels) vmModels[k].visible = false;
  vm.cur = vmModels[id];
  if (vm.cur) { vm.cur.visible = true; void teamColor; }
  vm.swap = 1;
}
export function vmFire(melee) {
  if (!vm) return;
  if (melee) { vm.swing = 1; return; }
  vm.kick = 1; vm.flashT = 0.06; vm.roll = (Math.random() - 0.5) * 0.08;
  vm.flash.material.rotation = Math.random() * 6.28;
  // light the world around the shooter for a frame or two
  const f = new THREE.Vector3(); camera.getWorldDirection(f);
  muzzleLight(camera.position.x + f.x * 1.2, camera.position.y + f.y * 1.2 - 0.15, camera.position.z + f.z * 1.2);
}
export function vmUpdate(dt, s) {
  // s: {speed, lookDX, lookDY, reloading (0..1), visible, ghost, scoped}
  if (!vm || !vm.cur) return;
  vm.cur.visible = s.visible && !s.scoped;
  if (s.ghost !== vm.ghost) {
    vm.ghost = s.ghost;
    vm.cur.traverse(o => { if (o.isMesh) o.material = s.ghost ? ghostMat : o.userData.mat; });
  }
  vm.bob += dt * s.speed * 1.7;
  vm.kick = Math.max(0, vm.kick - dt * 8);
  vm.swing = Math.max(0, vm.swing - dt * 3.2);
  vm.swap = Math.max(0, vm.swap - dt * 4);
  vm.swayX += (-s.lookDX * 0.0015 - vm.swayX) * Math.min(1, dt * 10);
  vm.swayY += (s.lookDY * 0.0015 - vm.swayY) * Math.min(1, dt * 10);
  const bobA = Math.min(1, s.speed / 6);
  const g = vm.cur;
  const k = vm.kick * vm.kick;
  g.position.set(VM_POS.x + Math.cos(vm.bob) * 0.012 * bobA + vm.swayX, VM_POS.y - Math.abs(Math.sin(vm.bob)) * 0.016 * bobA + vm.swayY - s.reloading * 0.25 - vm.swap * 0.3 - (s.ghost ? 0.12 : 0), VM_POS.z + k * 0.07);
  g.rotation.set(VM_ROT.x + k * 0.14 + s.reloading * 0.6, VM_ROT.y, VM_ROT.z + s.reloading * 0.4 + vm.roll * k);
  if (g.userData.pump) g.userData.pump.position.z = -0.52 + Math.max(0, Math.sin(Math.min(1, (1 - vm.kick) * 1.6) * Math.PI)) * 0.08 * (vm.kick > 0 ? 1 : 0);
  if (vm.swing > 0) {
    const sk = 1 - vm.swing;
    g.rotation.set(-0.3 + Math.sin(sk * Math.PI) * 0.4, 0.9 - sk * 1.8, -0.6 + sk * 1.2);
    g.position.x = VM_POS.x - Math.sin(sk * Math.PI) * 0.25;
  }
  vm.flashT -= dt;
  const on = vm.flashT > 0 && !s.ghost && s.visible && !s.scoped;
  vm.flash.visible = vm.core.visible = on;
  vm.light.intensity = on ? 5 : 0;
  if (on) {
    g.updateMatrixWorld(true);
    const mz = g.userData.muzzle.clone(); g.localToWorld(mz);
    vm.flash.position.copy(mz); vm.core.position.copy(mz); vm.light.position.copy(mz);
    const sc = 0.32 + Math.random() * 0.14; vm.flash.scale.set(sc, sc, 1);
    vm.core.scale.set(sc * 0.55, sc * 0.55, 1);
  }
}

// ---------- glow (bloom) ----------
// Renders the scene into an sRGB target, pulls out the brightest parts at quarter size, blurs them and adds
// them back on top. Off in Battery saver. Everything is plain WebGL2 + 8-bit targets (works on iPhone Safari).
let glowWanted = true, post = null;
const FSQ_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function makePost() {
  const rt = (srgb) => {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: srgb, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    t.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const sh = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: FSQ_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  const p = {
    scene: rt(true), a: rt(false), b: rt(false),
    quadScene: new THREE.Scene(), quadCam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    bright: sh(`uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTh; varying vec2 vUv;
      vec3 pick(vec2 o){ vec3 c = texture2D(tDiffuse, vUv + o).rgb; float m = max(c.r, max(c.g, c.b)); return c * smoothstep(uTh, uTh + 0.18, m); }
      void main(){ vec3 c = pick(-uTexel) + pick(uTexel) + pick(vec2(uTexel.x, -uTexel.y)) + pick(vec2(-uTexel.x, uTexel.y)); gl_FragColor = vec4(c * 0.25, 1.0); }`,
      { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uTh: { value: 0.82 } }),
    blur: sh(`uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb * 0.227;
        c += (texture2D(tDiffuse, vUv + uDir).rgb + texture2D(tDiffuse, vUv - uDir).rgb) * 0.1946;
        c += (texture2D(tDiffuse, vUv + uDir * 2.0).rgb + texture2D(tDiffuse, vUv - uDir * 2.0).rgb) * 0.1216;
        c += (texture2D(tDiffuse, vUv + uDir * 3.0).rgb + texture2D(tDiffuse, vUv - uDir * 3.0).rgb) * 0.0541;
        c += (texture2D(tDiffuse, vUv + uDir * 4.0).rgb + texture2D(tDiffuse, vUv - uDir * 4.0).rgb) * 0.0162;
        gl_FragColor = vec4(c, 1.0); }`, { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }),
    comp: sh(`uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uStrength; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uStrength; gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      }`, { tScene: { value: null }, tBloom: { value: null }, uStrength: { value: 0.9 } }),
    w: 4, h: 4,
  };
  p.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), p.bright); p.quad.frustumCulled = false; p.quadScene.add(p.quad);
  return p;
}
function sizePost() {
  if (!post) return;
  const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v);
  post.w = Math.max(1, v.x | 0); post.h = Math.max(1, v.y | 0);
  post.scene.setSize(post.w, post.h);
  const qw = Math.max(1, post.w >> 2), qh = Math.max(1, post.h >> 2);
  post.a.setSize(qw, qh); post.b.setSize(qw, qh); post.qw = qw; post.qh = qh;
}
function glowActive() { return glowWanted && quality > 0; }
export function setGlow(on) { glowWanted = !!on; if (glowActive() && !post) { post = makePost(); sizePost(); } }
function fsPass(mat, target) { post.quad.material = mat; renderer.setRenderTarget(target); renderer.render(post.quadScene, post.quadCam); }
function renderGlow(showVM) {
  renderer.setRenderTarget(post.scene); renderer.clear();
  renderer.render(scene, camera);
  if (showVM) { renderer.clearDepth(); renderer.render(vmScene, vmCamera); }
  const b = post.bright.uniforms; b.tDiffuse.value = post.scene.texture; b.uTexel.value.set(1.5 / post.w, 1.5 / post.h);
  fsPass(post.bright, post.a);
  const u = post.blur.uniforms;
  for (const r of [1, 2]) {
    u.tDiffuse.value = post.a.texture; u.uDir.value.set(r / post.qw, 0); fsPass(post.blur, post.b);
    u.tDiffuse.value = post.b.texture; u.uDir.value.set(0, r / post.qh); fsPass(post.blur, post.a);
  }
  const c = post.comp.uniforms; c.tScene.value = post.scene.texture; c.tBloom.value = post.a.texture;
  fsPass(post.comp, null);
}

// ---------- setup / frame ----------
export function initRender(canvas) {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x3a2342, 30, 140);
  camera = new THREE.PerspectiveCamera(60, 1, 0.05, 600);
  camera.rotation.order = 'YXZ';
  vmScene = new THREE.Scene();
  vmCamera = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
  hemi = new THREE.HemisphereLight(0xb8b0ff, 0x4a3050, 1.6); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffb27a, 1.5); sun.position.set(-40, 60, 25); scene.add(sun);
  rim = new THREE.DirectionalLight(0x6ad8ff, 0.5); rim.position.set(30, 20, -40); scene.add(rim);
  fxLight = new THREE.PointLight(0xffa040, 0, 24, 2); scene.add(fxLight);
  makeTextures();
  preloadArt();
  ghostMat = new THREE.MeshBasicMaterial({ map: TEX.pixel, color: 0x7ae8ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  ghostMatX = ghostMat.clone(); ghostMatX.depthTest = false; ghostMatX.opacity = 0.6;
  buildWorld();
  buildArtifact();
  buildViewmodels();
  resize();
}
export function setQuality(q) { quality = q; resize(); }
export let baseFov = 60;
export function resize() {
  W = window.innerWidth; H = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, [0.75, 1, 1.5, 2][quality] || 1);
  renderer.setPixelRatio(pr);
  renderer.setSize(W, H, false);
  const aspect = W / H;
  // aim for ~95° horizontal FOV
  const hf = 95 * Math.PI / 180;
  baseFov = Math.max(48, Math.min(75, 2 * Math.atan(Math.tan(hf / 2) / aspect) * 180 / Math.PI));
  camera.aspect = aspect; camera.fov = baseFov; camera.updateProjectionMatrix();
  vmCamera.aspect = aspect; vmCamera.fov = Math.max(50, baseFov); vmCamera.updateProjectionMatrix();
  if (glowActive() && !post) post = makePost();
  sizePost();
}
export function setFov(f) { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } }
export function frame(dt, showVM) {
  clock.t += dt;
  updateFX(dt);
  GLITCH_T.value = clock.t;
  for (const a of anims) a(dt);
  if (TEX.pixel) { TEX.pixel.offset.y = (TEX.pixel.offset.y - dt * 0.7) % 1; if (Math.random() < 0.2) TEX.pixel.offset.x = Math.random(); }
  if (glowActive() && post) { renderGlow(showVM); return; }
  renderer.setRenderTarget(null);
  renderer.clear();
  renderer.render(scene, camera);
  if (showVM) { renderer.clearDepth(); renderer.render(vmScene, vmCamera); }
}
export function projectToScreen(x, y, z) {
  const v = new THREE.Vector3(x, y, z).project(camera);
  const behind = v.z > 1;
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, behind };
}
export { THREE };
