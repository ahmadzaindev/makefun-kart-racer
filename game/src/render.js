// Canvas painter: sunset sky, pseudo-3D road, big readable karts, items and HUD.
import { VIEW_W, VIEW_H, fmtTime } from './config.js';
import { clamp } from './random.js';

export function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}
export function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
}
export function bigText(ctx, text, x, y, size, color = '#fff', align = 'center', stroke = 'rgba(20,10,40,.85)') {
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 9); ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y); ctx.fillStyle = color; ctx.fillText(text, x, y);
}

export function drawSky(ctx, skyOffset, hillOffset, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.62);
  g.addColorStop(0, '#2b1055'); g.addColorStop(0.45, '#7597de');
  g.addColorStop(0.78, '#ff9a5a'); g.addColorStop(1, '#ffd194');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Low sun with copper glow, drifting clouds.
  const sunX = VIEW_W * 0.72 - (skyOffset % VIEW_W) * 0.2, sunY = 235;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  glow.addColorStop(0, 'rgba(255,214,120,.95)'); glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sunX, sunY, 62, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 310 + time * 6 - skyOffset * 0.5) % (VIEW_W + 320)) - 160;
    const cy = 55 + (i % 3) * 52;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 85, 20, 0, 0, 7); ctx.ellipse(cx + 55, cy + 8, 60, 16, 0, 0, 7);
    ctx.fill();
  }
  // Two parallax hill bands in deep teal / copper shadow.
  for (const [off, base, amp, color] of [[hillOffset * 0.4, 395, 70, '#3d5a80'], [hillOffset, 445, 55, '#1d3557']]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, VIEW_H);
    for (let x = 0; x <= VIEW_W; x += 32) {
      const y = base - Math.abs(Math.sin((x + off) * 0.004)) * amp - Math.sin((x + off) * 0.011) * 18;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W, VIEW_H); ctx.closePath(); ctx.fill();
  }
}

const PALETTES = {
  light: { road: '#4a4e69', grass: '#2a9d5c', rumble: '#f8f9fa', lane: '#ffe66d' },
  dark: { road: '#41455e', grass: '#238551', rumble: '#e63946', lane: '#41455e' },
};
export function drawSegment(ctx, x1, y1, w1, x2, y2, w2, color, shortcut) {
  const pal = PALETTES[color];
  ctx.fillStyle = shortcut ? '#c98a4b' : pal.grass;
  ctx.fillRect(0, y2, VIEW_W, y1 - y2);
  const r1 = w1 / 7, r2 = w2 / 7;
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, pal.rumble);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, pal.rumble);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, pal.road);
  if (shortcut) { // golden dirt cut on the inside (right) shoulder
    polygon(ctx, x1 + w1, y1, x1 + w1 * 2.15, y1, x2 + w2 * 2.15, y2, x2 + w2, y2, '#e0aa5e');
    polygon(ctx, x1 + w1 * 1.45, y1, x1 + w1 * 1.62, y1, x2 + w2 * 1.62, y2, x2 + w2 * 1.45, y2, '#fff3b0');
  }
  const laneW1 = w1 / 36, laneW2 = w2 / 36;
  for (const laneX of [-0.36, 0.36]) {
    polygon(ctx, x1 + w1 * laneX - laneW1, y1, x1 + w1 * laneX + laneW1, y1,
      x2 + w2 * laneX + laneW2, y2, x2 + w2 * laneX - laneW2, y2, pal.lane);
  }
}
export function drawFinishLine(ctx, x1, y1, w1, x2, y2, w2) {
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    const a = -1 + (2 * i) / cells, b = -1 + (2 * (i + 1)) / cells;
    polygon(ctx, x1 + w1 * a, y1, x1 + w1 * b, y1, x2 + w2 * b, y2, x2 + w2 * a, y2, i % 2 ? '#111' : '#fff');
  }
}

// One chunky kart seen from behind-three-quarter: fat tyres, spoiler, helmet, exhaust flames.
export function drawKart(ctx, cx, cy, w, style, opts = {}) {
  const h = w * 0.72, lean = opts.lean || 0, spin = opts.spin || 0;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(lean * 0.10 + spin);
  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(0, h * 0.46, w * 0.56, h * 0.13, 0, 0, 7); ctx.fill();
  }
  if (opts.flame) {
    for (const fx of [-0.22, 0.22]) {
      const fl = w * (0.34 + 0.16 * Math.sin((opts.time || 0) * 40 + fx * 20));
      const grad = ctx.createLinearGradient(0, h * 0.34, 0, h * 0.34 + fl);
      grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ff8500'); grad.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = grad; ctx.beginPath();
      ctx.moveTo(w * fx - w * 0.07, h * 0.32); ctx.lineTo(w * fx + w * 0.07, h * 0.32);
      ctx.lineTo(w * fx, h * 0.32 + fl); ctx.closePath(); ctx.fill();
    }
  }
  // Rear tyres with hubcaps.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#15151c';
    roundRect(ctx, s * w * 0.40 - w * 0.13, h * 0.02, w * 0.26, h * 0.44, w * 0.07, '#15151c');
    ctx.fillStyle = '#e9ecef'; ctx.beginPath(); ctx.arc(s * w * 0.40, h * 0.24, w * 0.065, 0, 7); ctx.fill();
    ctx.fillStyle = style.color; ctx.beginPath(); ctx.arc(s * w * 0.40, h * 0.24, w * 0.032, 0, 7); ctx.fill();
    roundRect(ctx, s * w * 0.30 - w * 0.07, -h * 0.16, w * 0.14, h * 0.26, w * 0.05, '#1d1d27'); // front tyres
  }
  // Body shell + nose stripe.
  roundRect(ctx, -w * 0.40, -h * 0.10, w * 0.80, h * 0.44, w * 0.13, style.color, 'rgba(0,0,0,.35)');
  roundRect(ctx, -w * 0.13, -h * 0.10, w * 0.26, h * 0.44, w * 0.06, 'rgba(255,255,255,.9)');
  // Seat, driver suit, arms to the wheel, helmet with visor stripe.
  roundRect(ctx, -w * 0.24, -h * 0.34, w * 0.48, h * 0.34, w * 0.10, '#22223b');
  roundRect(ctx, -w * 0.19, -h * 0.30, w * 0.38, h * 0.30, w * 0.09, style.suit);
  ctx.strokeStyle = style.suit; ctx.lineWidth = w * 0.085; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.17, -h * 0.18); ctx.lineTo(-w * 0.27, h * 0.02); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.17, -h * 0.18); ctx.lineTo(w * 0.27, h * 0.02); ctx.stroke();
  ctx.fillStyle = style.color; ctx.beginPath(); ctx.arc(0, -h * 0.44, w * 0.185, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.50, w * 0.10, h * 0.10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#14213d';
  roundRect(ctx, -w * 0.16, -h * 0.46, w * 0.32, h * 0.09, w * 0.04, '#14213d');
  // Spoiler on struts + exhausts.
  ctx.fillStyle = '#22223b';
  ctx.fillRect(-w * 0.30, -h * 0.30, w * 0.06, h * 0.22);
  ctx.fillRect(w * 0.24, -h * 0.30, w * 0.06, h * 0.22);
  roundRect(ctx, -w * 0.40, -h * 0.40, w * 0.80, h * 0.11, w * 0.05, style.color, 'rgba(0,0,0,.4)');
  ctx.fillStyle = '#ced4da';
  for (const fx of [-0.22, 0.22]) { ctx.beginPath(); ctx.arc(w * fx, h * 0.34, w * 0.055, 0, 7); ctx.fill(); }
  if (opts.shield) {
    ctx.strokeStyle = 'rgba(120,220,255,.9)'; ctx.lineWidth = Math.max(2, w * 0.03);
    ctx.fillStyle = 'rgba(120,220,255,.16)';
    ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.62, h * 0.62, 0, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (opts.star) {
    ctx.strokeStyle = 'rgba(255,214,64,.95)'; ctx.lineWidth = Math.max(2, w * 0.035);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.05, w * 0.66, h * 0.66, 0, 0, 7); ctx.stroke();
  }
  ctx.restore();
  if (opts.label) bigText(ctx, opts.label, cx, cy - h * 0.78, clamp(w * 0.22, 13, 30), '#fff');
}

export function drawItemBox(ctx, cx, cy, w, time) {
  const bob = Math.sin(time * 3.2 + cx * 0.01) * w * 0.12;
  const s = w * (0.92 + 0.08 * Math.sin(time * 5));
  ctx.save(); ctx.translate(cx, cy + bob);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(0, w * 0.85, w * 0.5, w * 0.14, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  g.addColorStop(0, '#ffe66d'); g.addColorStop(0.55, '#ff9f1c'); g.addColorStop(1, '#ff5470');
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18, g, '#fff');
  ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.beginPath(); ctx.moveTo(-s / 2, 0); ctx.lineTo(s / 2, 0); ctx.moveTo(0, -s / 2); ctx.lineTo(0, s / 2); ctx.stroke();
  bigText(ctx, '?', 0, s * 0.03, s * 0.72, '#fff');
  ctx.restore();
}
export function drawBoostPad(ctx, cx, cy, w, h) {
  ctx.save(); ctx.translate(cx, cy);
  polygon(ctx, -w / 2, 0, w / 2, 0, w * 0.32, -h, -w * 0.32, -h, '#00c2a8');
  ctx.fillStyle = '#e0fff8';
  for (let i = 0; i < 2; i++) {
    const y = -h * (0.18 + i * 0.38), ww = w * (0.34 - i * 0.08);
    ctx.beginPath(); ctx.moveTo(-ww, y); ctx.lineTo(0, y - h * 0.24); ctx.lineTo(ww, y);
    ctx.lineTo(ww * 0.55, y); ctx.lineTo(0, y - h * 0.11); ctx.lineTo(-ww * 0.55, y); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
export function drawPeel(ctx, cx, cy, w) {
  ctx.save(); ctx.translate(cx, cy); ctx.font = `${w}px system-ui`; ctx.textAlign = 'center';
  ctx.fillText('🍌', 0, 0); ctx.restore();
}
export function drawRocket(ctx, cx, cy, w, time) {
  ctx.save(); ctx.translate(cx, cy + Math.sin(time * 18) * 3); ctx.rotate(0.5);
  ctx.font = `${w}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('🚀', 0, 0); ctx.restore();
}

export function drawScenery(ctx, kind, cx, cy, w, time) {
  const h = w;
  ctx.save(); ctx.translate(cx, cy);
  if (kind === 'palm') {
    ctx.strokeStyle = '#7f5539'; ctx.lineWidth = w * 0.07; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(w * 0.12, -h * 0.6, w * 0.24, -h); ctx.stroke();
    ctx.strokeStyle = '#1b8a4b'; ctx.lineWidth = w * 0.055;
    for (let i = 0; i < 6; i++) {
      const a = -0.3 - i * 0.5;
      ctx.beginPath(); ctx.moveTo(w * 0.24, -h);
      ctx.quadraticCurveTo(w * 0.24 + Math.cos(a) * w * 0.45, -h + Math.sin(a) * h * 0.4 - h * 0.12,
        w * 0.24 + Math.cos(a) * w * 0.72, -h + Math.sin(a) * h * 0.55 + h * 0.18);
      ctx.stroke();
    }
  } else if (kind === 'pine') {
    ctx.fillStyle = '#6f4518'; ctx.fillRect(-w * 0.05, -h * 0.22, w * 0.1, h * 0.22);
    for (let i = 0; i < 3; i++) {
      const ww = w * (0.62 - i * 0.15), yy = -h * (0.18 + i * 0.27);
      ctx.fillStyle = i % 2 ? '#14532d' : '#166534';
      ctx.beginPath(); ctx.moveTo(-ww / 2, yy); ctx.lineTo(ww / 2, yy); ctx.lineTo(0, yy - h * 0.42); ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'rock') {
    ctx.fillStyle = '#8d6e63'; ctx.beginPath();
    ctx.moveTo(-w * 0.4, 0); ctx.lineTo(-w * 0.22, -h * 0.42); ctx.lineTo(w * 0.12, -h * 0.55);
    ctx.lineTo(w * 0.42, -h * 0.18); ctx.lineTo(w * 0.36, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b08968'; ctx.beginPath();
    ctx.moveTo(-w * 0.22, -h * 0.42); ctx.lineTo(w * 0.12, -h * 0.55); ctx.lineTo(w * 0.1, 0); ctx.lineTo(-w * 0.2, 0); ctx.closePath(); ctx.fill();
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#343a40'; ctx.lineWidth = w * 0.05;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.95); ctx.lineTo(w * 0.3, -h * 0.95); ctx.stroke();
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(w * 0.34, -h * 0.93, w * 0.09, 0, 7); ctx.fill();
  } else if (kind === 'sign' || kind === 'shortcutSign') {
    ctx.fillStyle = '#5a4632'; ctx.fillRect(-w * 0.04, -h * 0.55, w * 0.08, h * 0.55);
    roundRect(ctx, -w * 0.52, -h * 0.98, w * 1.04, h * 0.46, w * 0.08,
      kind === 'shortcutSign' ? '#ffb703' : '#118ab2', '#fff');
    bigText(ctx, kind === 'shortcutSign' ? 'SHORTCUT →' : 'COPPER GP', 0, -h * 0.75, w * 0.21, '#fff');
  } else if (kind === 'stand') {
    roundRect(ctx, -w * 0.9, -h * 0.85, w * 1.8, h * 0.85, w * 0.06, '#264653', '#fff');
    const cols = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f8f9fa'];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) {
      ctx.fillStyle = cols[(r * 7 + c * 3) % cols.length];
      ctx.beginPath(); ctx.arc(-w * 0.78 + c * w * 0.12, -h * (0.68 - r * 0.16), w * 0.04, 0, 7); ctx.fill();
    }
    roundRect(ctx, -w * 0.95, -h * 1.02, w * 1.9, h * 0.18, w * 0.05, '#e63946', '#fff');
  } else if (kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#f8f9fa';
      const ww = w * (0.42 - i * 0.035);
      ctx.fillRect(-ww / 2, -h * (0.18 * (i + 1)), ww, h * 0.18);
    }
    ctx.fillStyle = '#14213d'; ctx.fillRect(-w * 0.16, -h * 1.05, w * 0.32, h * 0.16);
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(0, -h * 0.97, w * 0.09, 0, 7); ctx.fill();
  } else if (kind === 'gantry') {
    // Checkered start/finish gantry spanning the whole road (unit u = road half-width).
    const span = w, u = span / 2.5;
    ctx.fillStyle = '#22223b';
    ctx.fillRect(-span / 2, -u * 1.35, u * 0.09, u * 1.35);
    ctx.fillRect(span / 2 - u * 0.09, -u * 1.35, u * 0.09, u * 1.35);
    const cells = 16, bh = u * 0.26;
    for (let i = 0; i < cells; i++) for (let r = 0; r < 2; r++) {
      ctx.fillStyle = (i + r) % 2 ? '#111' : '#fff';
      ctx.fillRect(-span / 2 + (span * i) / cells, -u * 1.35 + (bh * r) / 2, span / cells, bh / 2);
    }
    roundRect(ctx, -span * 0.30, -u * 1.68, span * 0.60, u * 0.30, u * 0.06, '#ff7b00', '#fff');
    bigText(ctx, '🏁 TURBO TEMBAGA GP 🏁', 0, -u * 1.53, u * 0.19, '#fff');
  }
  ctx.restore();
}

export function drawHud(ctx, s) {
  // Top-left: lap + position, huge and glanceable.
  roundRect(ctx, 22, 18, 330, 104, 18, 'rgba(16,12,38,.78)', 'rgba(255,255,255,.5)');
  bigText(ctx, `LAP ${s.lap}/${s.totalLaps}`, 188, 52, 44, '#ffe66d');
  bigText(ctx, `POS ${s.position}/8`, 188, 96, 36, '#fff');
  // Top-right: race clock + best lap.
  roundRect(ctx, VIEW_W - 352, 18, 330, 104, 18, 'rgba(16,12,38,.78)', 'rgba(255,255,255,.5)');
  bigText(ctx, fmtTime(s.time), VIEW_W - 187, 52, 42, '#fff');
  bigText(ctx, s.bestLap ? `BEST LAP ${fmtTime(s.bestLap)}` : 'BEST LAP --:--', VIEW_W - 187, 96, 25, '#a8dadc');
  // Bottom-right speedometer.
  roundRect(ctx, VIEW_W - 300, VIEW_H - 128, 278, 106, 18, 'rgba(16,12,38,.78)', 'rgba(255,255,255,.5)');
  bigText(ctx, `${Math.round(s.speedKmh)}`, VIEW_W - 205, VIEW_H - 82, 62, s.boosting ? '#ffd60a' : '#fff', 'center');
  bigText(ctx, 'km/h', VIEW_W - 92, VIEW_H - 66, 26, '#a8dadc');
  if (s.boosting) bigText(ctx, 'BOOST!', VIEW_W - 161, VIEW_H - 140, 30, '#ffd60a');
  // Bottom-left item slot + drift meter.
  roundRect(ctx, 22, VIEW_H - 168, 150, 146, 18, 'rgba(16,12,38,.82)', s.item ? '#ffd60a' : 'rgba(255,255,255,.5)');
  if (s.item) {
    bigText(ctx, s.itemIcon, 97, VIEW_H - 118, 64, '#fff');
    bigText(ctx, s.itemLabel, 97, VIEW_H - 52, 19, '#ffe66d');
    bigText(ctx, 'SPACE!', 97, VIEW_H - 188, 24, '#ffd60a');
  } else {
    bigText(ctx, '?', 97, VIEW_H - 108, 62, 'rgba(255,255,255,.45)');
    bigText(ctx, 'NO ITEM', 97, VIEW_H - 52, 19, 'rgba(255,255,255,.6)');
  }
  roundRect(ctx, 190, VIEW_H - 78, 300, 30, 15, 'rgba(16,12,38,.8)', 'rgba(255,255,255,.5)');
  if (s.driftCharge > 0.01) {
    const col = s.driftCharge > 0.85 ? '#ffd60a' : s.driftCharge > 0.45 ? '#ff8500' : '#4cc9f0';
    roundRect(ctx, 195, VIEW_H - 73, 290 * clamp(s.driftCharge, 0, 1), 20, 10, col);
  }
  bigText(ctx, 'DRIFT BOOST', 340, VIEW_H - 100, 22, '#fff');
  // Progress rail: every kart as a coloured dot toward the finish.
  const rx = 430, rw = 420, ry = 44;
  roundRect(ctx, rx, ry - 14, rw, 28, 14, 'rgba(16,12,38,.72)', 'rgba(255,255,255,.45)');
  bigText(ctx, '🏁', rx + rw + 26, ry, 30, '#fff');
  for (const d of s.progressDots) {
    ctx.fillStyle = d.color; ctx.strokeStyle = d.you ? '#fff' : 'rgba(0,0,0,.5)';
    ctx.lineWidth = d.you ? 4 : 2;
    ctx.beginPath(); ctx.arc(rx + 14 + (rw - 28) * clamp(d.t, 0, 1), ry, d.you ? 11 : 8, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (s.message) bigText(ctx, s.message, VIEW_W / 2, 150, 52, '#ffe66d');
  if (s.subMessage) bigText(ctx, s.subMessage, VIEW_W / 2, 198, 28, '#fff');
}
