// Turbo Tembaga GP — drift for boost, grab comeback items, cut the dirt shortcut, win 3 laps.
import {
  VIEW_W, VIEW_H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, PLAYER_Z, DRAW_SEGMENTS, TOTAL_LAPS,
  MAX_SPEED, BOOST_SPEED, ACCEL, BRAKE, DECEL, OFFROAD_LIMIT, CENTRIFUGAL, KART_HALF_W,
  RIVALS, PLAYER_STYLE, ITEMS, itemWeights, fmtTime,
} from './config.js';
import { buildTrack, findSegment } from './track.js';
import { makeRng, clamp, lerp, overlap, increase } from './random.js';
import {
  drawSky, drawSegment, drawFinishLine, drawKart, drawItemBox, drawBoostPad,
  drawPeel, drawRocket, drawScenery, drawHud, bigText, roundRect, polygon,
} from './render.js';
import { Input } from './input.js';
import { KartAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W; canvas.height = VIEW_H;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');
const audio = new KartAudio();
const track = buildTrack(seed);
const L = track.trackLength;

let rng, mode, raceTime, countdown, message, messageT, subMessage;
let player, rivals, rockets, particles, skyOffset, hillOffset, shake, finalPlace, shortcutLapShown;
let lapStart, bestLap, lastLapTime, finishedAt;

function resetRace() {
  rng = makeRng(seed * 104729 + 5);
  mode = 'title'; raceTime = 0; countdown = 3.6;
  message = ''; messageT = 0; subMessage = '';
  skyOffset = 0; hillOffset = 0; shake = 0; finalPlace = 0;
  rockets = []; particles = []; bestLap = 0; lastLapTime = 0; lapStart = 0; finishedAt = 0;
  shortcutLapShown = -1;
  for (const seg of track.segments) { seg.peels = []; for (const b of seg.boxes) b.taken = 0; }
  player = {
    isPlayer: true, style: PLAYER_STYLE, x: 0, total: 0, speed: 0, lap: 1,
    item: null, shield: 0, star: 0, spin: 0, boost: 0, driftCharge: 0, drifting: false,
    steerVis: 0, finished: false, place: 0, itemsUsed: 0, itemsGot: 0, drifts: 0, shortcutUses: 0,
  };
  rivals = RIVALS.map((r, i) => ({
    style: r, name: r.name, skill: r.skill,
    x: (i % 2 ? 0.45 : -0.45), total: 3400 + (RIVALS.length - 1 - i) * 1500,
    speed: 0, spin: 0, wobble: rng() * 6.28, itemTimer: 9 + rng() * 14,
    finished: false, place: 0, boost: 0,
  }));
}
resetRace();

const zOf = (k) => ((k.total % L) + L) % L;
const lapOf = (k) => Math.min(TOTAL_LAPS, Math.floor(Math.max(0, k.total) / L) + 1);
function rankOf(kart) {
  const all = [player, ...rivals];
  return 1 + all.filter((k) => k !== kart && k.total > kart.total).length;
}
function say(text, sub = '', secs = 2.2) { message = text; subMessage = sub; messageT = secs; }

function drawItem(position) {
  const weights = itemWeights(position);
  let roll = rng() * weights.reduce((a, [, w]) => a + w, 0);
  for (const [name, w] of weights) { roll -= w; if (roll <= 0) return name; }
  return 'chili';
}
function useItem() {
  if (mode !== 'race' || !player.item || player.spin > 0) return;
  const item = player.item; player.item = null; player.itemsUsed++;
  if (item === 'chili') { player.boost = Math.max(player.boost, 2.6); audio.boost(); say('🌶 CHILI BOOST!', '', 1.2); }
  if (item === 'shield') { player.shield = 9; say('🫧 BUBBLE SHIELD UP', 'blocks one hit', 1.4); }
  if (item === 'star') { player.star = 6; player.boost = Math.max(player.boost, 6); audio.boost(); say('⭐ COPPER STAR!', 'invincible — ram them!', 1.6); }
  if (item === 'peel') {
    const seg = findSegment(track, zOf(player));
    seg.peels.push({ x: player.x }); say('🍌 PEEL DROPPED', '', 1.1);
  }
  if (item === 'rocket') {
    rockets.push({ total: player.total + 900, x: player.x, life: 6 });
    audio.boost(); say('🚀 COPPER ROCKET AWAY!', '', 1.3);
  }
}
function hitKart(kart, cause) {
  if (kart.spin > 0 || (kart.grace || 0) > 0) return;
  kart.grace = 2.5;
  if (kart.isPlayer && player.star > 0) return;
  if (kart.isPlayer && player.shield > 0) {
    player.shield = 0; say('🫧 SHIELD BLOCKED IT!', cause, 1.6); audio.bump(); return;
  }
  kart.spin = kart.isPlayer ? 0.95 : 1.3; // a hit spins you exactly once, briefly
  if (kart.isPlayer) { shake = 14; audio.spin(); say('💫 SPUN OUT!', cause, 1.6); }
}

const input = new Input(canvas, {
  onKey(code) {
    audio.unlock();
    if (code === 'Space') { if (mode === 'title') startCountdown(); else useItem(); }
    if (code === 'Enter' && (mode === 'title' || mode === 'finish')) { resetRace(); startCountdown(); }
    if (code === 'KeyR') { resetRace(); startCountdown(); }
    if (code === 'KeyM') say(audio.toggleMute() ? '🔇 MUTED' : '🔊 SOUND ON', '', 1);
    if (code === 'KeyP' && (mode === 'race' || mode === 'paused')) mode = mode === 'race' ? 'paused' : 'race';
  },
  onPointer() {
    audio.unlock();
    if (mode === 'title' || mode === 'finish') { if (mode === 'finish') resetRace(); startCountdown(); }
    else useItem();
  },
});
function startCountdown() { mode = 'countdown'; countdown = 3.6; }

function updatePlayer(dt, auto) {
  const seg = findSegment(track, zOf(player));
  const speedPct = player.speed / MAX_SPEED;
  let steer = 0, throttle = false, braking = false, wantDrift = false;
  if (auto) {
    const ahead = track.segments[(seg.index + 14) % track.segments.length];
    let target = clamp(-ahead.curve * 0.10, -0.62, 0.62);
    const toShortcut = (track.shortcutStart - seg.index + track.segments.length) % track.segments.length;
    if (seg.shortcut || toShortcut < 26) target = 1.55;    // autopilot takes the dirt cut
    for (const r of rivals) {
      const dz = r.total - player.total;
      if (dz > 0 && dz < 2600 && Math.abs(r.x - player.x) < 0.55) target = r.x > 0 ? r.x - 0.85 : r.x + 0.85;
    }
    for (let n = 4; n < 22; n++) { // steer around banana peels lying ahead
      const s2 = track.segments[(seg.index + n) % track.segments.length];
      for (const peel of s2.peels) if (Math.abs(peel.x - player.x) < 0.5) target = peel.x > 0 ? peel.x - 0.9 : peel.x + 0.9;
    }
    steer = clamp((target - player.x) * 2.4, -1, 1);
    throttle = true;
    wantDrift = Math.abs(seg.curve) >= 4 && speedPct > 0.62;
    if (player.item === 'chili' || player.item === 'star' || player.item === 'shield') useItem();
    else if (player.item === 'rocket' && rivals.some((r) => r.total - player.total > 1500 && r.total - player.total < 20000)) useItem();
    else if (player.item === 'peel' && rivals.some((r) => player.total - r.total > 0 && player.total - r.total < 9000)) useItem();
  } else {
    steer = input.steerAxis();
    throttle = input.up || input.mouseActive;
    braking = input.down;
    wantDrift = input.drift;
  }
  player.steerVis = lerp(player.steerVis, steer, Math.min(1, dt * 10));

  const wasDrifting = player.drifting;
  player.drifting = wantDrift && steer !== 0 && speedPct > 0.5 && player.spin <= 0;
  if (player.drifting) {
    player.driftCharge = clamp(player.driftCharge + dt / 1.25, 0, 1);
    if (!wasDrifting) player.drifts++;
  } else if (wasDrifting) {
    if (player.driftCharge > 0.42) {
      player.boost = Math.max(player.boost, 0.7 + player.driftCharge * 1.5);
      audio.boost(); say('🔥 DRIFT BOOST!', '', 1.0);
    }
    player.driftCharge = 0;
  }

  const dx = dt * 2.15 * (0.35 + speedPct * 0.85) * (player.drifting ? 1.45 : 1);
  if (player.spin <= 0) player.x += steer * dx;
  player.x -= dx * speedPct * seg.curve * CENTRIFUGAL * (player.drifting ? 0.45 : 1);

  const onShortcut = seg.shortcut && player.x > 1.02 && player.x < 2.2;
  if (onShortcut && shortcutLapShown !== player.lap) {
    shortcutLapShown = player.lap; player.shortcutUses++;
    say('✂️ DIRT SHORTCUT!', 'golden cut — full speed off-road', 1.8);
  }
  const offroad = Math.abs(player.x) > 1 && !onShortcut;
  let top = player.boost > 0 ? BOOST_SPEED : MAX_SPEED * 1.065; // your kart is tuned a hair hotter
  if (offroad) top = Math.min(top, OFFROAD_LIMIT);
  if (player.spin > 0) { player.spin -= dt; player.speed = Math.max(0, player.speed - MAX_SPEED * dt * 1.5); }
  else if (throttle) player.speed += (player.boost > 0 ? ACCEL * 1.9 : ACCEL) * dt;
  else if (braking) player.speed += BRAKE * dt;
  else player.speed += DECEL * dt;
  if (offroad && player.speed > OFFROAD_LIMIT) player.speed = Math.max(OFFROAD_LIMIT, player.speed - MAX_SPEED * dt * 1.1);
  player.speed = clamp(player.speed, 0, top);
  player.x = clamp(player.x, -2.6, 2.6);
  if (player.boost > 0) player.boost -= dt;
  if (player.shield > 0) player.shield -= dt;
  if (player.star > 0) player.star -= dt;
  if (player.grace > 0) player.grace -= dt;

  const prevLap = player.lap;
  player.total += player.speed * dt;
  player.lap = lapOf(player);
  if (player.lap > prevLap && !player.finished) {
    lastLapTime = raceTime - lapStart; lapStart = raceTime;
    if (!bestLap || lastLapTime < bestLap) bestLap = lastLapTime;
    say(player.lap === TOTAL_LAPS ? '🔔 FINAL LAP!' : `LAP ${player.lap}/${TOTAL_LAPS}`,
      `last lap ${fmtTime(lastLapTime)}`, 2.4);
    audio.count(true);
  }
  // Item boxes, boost pads, peels on the segment just entered.
  const nowSeg = findSegment(track, zOf(player));
  for (const box of nowSeg.boxes) {
    if (box.taken <= 0 && !player.item && overlap(player.x, KART_HALF_W * 2, box.x, 0.42, 1.15)) {
      box.taken = 5; player.item = drawItem(rankOf(player)); player.itemsGot++;
      audio.pickup(); say(`${ITEMS[player.item].icon} ${ITEMS[player.item].label}`, ITEMS[player.item].blurb + ' — SPACE!', 1.7);
    }
  }
  for (const pad of nowSeg.pads) {
    if (overlap(player.x, KART_HALF_W * 2, pad.x, 0.62, 1) && player.speed > MAX_SPEED * 0.4) {
      if (player.boost < 0.9) { player.boost = 1.15; audio.boost(); say('⚡ BOOST PAD!', '', 0.9); }
    }
  }
  for (let i = nowSeg.peels.length - 1; i >= 0; i--) {
    if (overlap(player.x, KART_HALF_W * 2, nowSeg.peels[i].x, 0.4, 0.9)) {
      nowSeg.peels.splice(i, 1); hitKart(player, 'banana peel!');
    }
  }
  // Kart-to-kart contact: bump slows you; a star spins them instead.
  for (const r of rivals) {
    const dz = r.total - player.total;
    if (Math.abs(dz) < SEG_LEN * 1.15 && overlap(player.x, KART_HALF_W * 2, r.x, KART_HALF_W * 2, 0.8)) {
      if (player.star > 0) hitKart(r, 'star');
      else if (dz > 0 && player.speed > r.speed) {
        player.speed = Math.max(r.speed * 0.97, player.speed * 0.94);
        r.speed *= 1.01; // a nudge, not a wall: both karts keep rolling
        player.x += (player.x < r.x ? -1 : 1) * dt * 2.2; audio.bump(); shake = Math.max(shake, 4);
      }
    }
  }
  if (!player.finished && player.total >= TOTAL_LAPS * L) {
    player.finished = true; finishedAt = raceTime;
    finalPlace = 1 + rivals.filter((r) => r.total >= TOTAL_LAPS * L).length;
    player.place = finalPlace; mode = 'finish';
    audio.fanfare(); burstConfetti();
    say(finalPlace === 1 ? '🏆 YOU WIN THE COPPER CUP!' : `🏁 FINISHED ${finalPlace}${['st', 'nd', 'rd'][finalPlace - 1] || 'th'}!`,
      `${fmtTime(raceTime)} · best lap ${bestLap ? fmtTime(bestLap) : '—'} · ENTER to race again`, 99);
  }
}

function updateRival(r, dt) {
  const seg = findSegment(track, zOf(r));
  r.wobble += dt;
  if (r.grace > 0) r.grace -= dt;
  // Rubber-banding keeps the pack honest but beatable: leaders ease, trailers push.
  const gap = r.total - player.total;
  let target = MAX_SPEED * r.skill * clamp(1 - Math.abs(seg.curve) * 0.045, 0.72, 1);
  if (gap > 12000) target *= 0.94;
  if (gap < -16000) target *= 1.045;
  if (r.boost > 0) { target = BOOST_SPEED * 0.94; r.boost -= dt; }
  if (r.spin > 0) { r.spin -= dt; target = MAX_SPEED * 0.12; }
  r.speed += clamp(target - r.speed, -MAX_SPEED * dt * 1.4, ACCEL * 0.92 * dt);
  const racingLine = clamp(-seg.curve * 0.09, -0.6, 0.6) + Math.sin(r.wobble * 0.7) * 0.22;
  r.x += clamp(racingLine - r.x, -dt * 0.9, dt * 0.9);
  r.total += r.speed * dt;
  if (!r.finished && r.total >= TOTAL_LAPS * L) { r.finished = true; }
  // Rivals play items too: peels behind, rockets at whoever is just ahead of them.
  r.itemTimer -= dt;
  if (r.itemTimer <= 0 && mode === 'race') {
    r.itemTimer = 17 + rng() * 18;
    const roll = rng();
    if (roll < 0.3) findSegment(track, zOf(r)).peels.push({ x: r.x });
    else if (roll < 0.44 && gap < 0 && gap > -22000) rockets.push({ total: r.total + 900, x: r.x, life: 6, hostile: true });
    else r.boost = 1.6;
  }
  const segNow = findSegment(track, zOf(r));
  for (let i = segNow.peels.length - 1; i >= 0; i--) {
    if (overlap(r.x, KART_HALF_W * 2, segNow.peels[i].x, 0.4, 0.9)) { segNow.peels.splice(i, 1); hitKart(r, 'peel'); }
  }
}

function updateRockets(dt) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const rk = rockets[i];
    rk.total += BOOST_SPEED * 1.45 * dt; rk.life -= dt;
    const targets = rk.hostile ? [player] : rivals;
    let dead = rk.life <= 0;
    for (const t of targets) {
      const dz = t.total - rk.total;
      if (dz > -400 && dz < 2600) rk.x += clamp(t.x - rk.x, -dt * 2.6, dt * 2.6);
      if (Math.abs(dz) < SEG_LEN && overlap(rk.x, 0.4, t.x, KART_HALF_W * 2, 1)) {
        hitKart(t, 'copper rocket!'); dead = true;
        if (!rk.hostile) say(`🚀 HIT ${t.name}!`, 'they spin exactly once', 1.5);
      }
    }
    if (dead) rockets.splice(i, 1);
  }
}
function burstConfetti() {
  const cols = ['#ffd60a', '#ff5470', '#06d6a0', '#4cc9f0', '#ff8500'];
  for (let i = 0; i < 160; i++) particles.push({
    x: VIEW_W / 2 + (rng() - 0.5) * 700, y: -20 - rng() * 260,
    vx: (rng() - 0.5) * 130, vy: 130 + rng() * 190,
    w: 7 + rng() * 8, rot: rng() * 6.28, color: cols[i % cols.length],
  });
}
function update(dt, auto = false) {
  if (messageT > 0 && messageT < 90) { messageT -= dt; if (messageT <= 0) { message = ''; subMessage = ''; } }
  for (const seg of track.segments) for (const b of seg.boxes) if (b.taken > 0) b.taken -= dt;
  if (mode === 'countdown') {
    const before = Math.ceil(countdown);
    countdown -= dt;
    if (Math.ceil(countdown) !== before && countdown > 0) audio.count(false);
    if (countdown <= 0) { mode = 'race'; lapStart = 0; audio.count(true); say('🟢 GO!', 'drift corners · grab items · cut the shortcut', 1.6); }
    return;
  }
  if (mode !== 'race' && mode !== 'finish') return;
  if (mode === 'race') raceTime += dt;
  updatePlayer(dt, auto);
  for (const r of rivals) updateRival(r, dt);
  updateRockets(dt);
  const seg = findSegment(track, zOf(player));
  skyOffset += seg.curve * (player.speed / MAX_SPEED) * dt * 14;
  hillOffset += seg.curve * (player.speed / MAX_SPEED) * dt * 34;
  shake = Math.max(0, shake - dt * 42);
  for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.rot += dt * 5; }
  particles = particles.filter((p) => p.y < VIEW_H + 40);
  audio.engine(player.speed / BOOST_SPEED, player.drifting);
}

// ---- projection + scene render ----
function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_W * width) / 2);
}
function render(time) {
  drawSky(ctx, skyOffset, hillOffset, time);
  const position = zOf(player);
  const baseSeg = findSegment(track, position);
  const basePct = (position % SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(track, position + PLAYER_Z);
  const playerPct = ((position + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  let maxY = VIEW_H, x = 0, dx = -(baseSeg.curve * basePct);
  const shakeX = shake ? (Math.sin(time * 91) * shake) : 0;
  ctx.save(); ctx.translate(shakeX, 0);
  for (let n = 0; n < DRAW_SEGMENTS; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.segments.length];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_SEGMENTS, 2);
    seg.clip = maxY;
    const camZ = position - (seg.looped ? L : 0);
    project(seg.p1, player.x * ROAD_W - x, playerY + CAM_H, camZ, VIEW_W, VIEW_H);
    project(seg.p2, player.x * ROAD_W - x - dx, playerY + CAM_H, camZ, VIEW_W, VIEW_H);
    x += dx; dx += seg.curve;
    seg.karts = rivals.filter((r) => Math.floor(zOf(r) / SEG_LEN) % track.segments.length === seg.index)
      .map((r) => ({ r, pct: (zOf(r) % SEG_LEN) / SEG_LEN }));
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawSegment(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w, seg.color, seg.shortcut);
    if (seg.index === 3) drawFinishLine(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
      seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w);
    maxY = seg.p1.screen.y;
  }
  // Sprites/karts far-to-near so near karts overlap far ones correctly.
  for (let n = DRAW_SEGMENTS - 1; n >= 0; n--) {
    const seg = track.segments[(baseSeg.index + n) % track.segments.length];
    for (const spr of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + (scale * spr.offset * ROAD_W * VIEW_W) / 2;
      const destY = seg.p1.screen.y;
      let destW = (spr.kind === 'gantry' ? seg.p1.screen.w * 2.5 : scale * ROAD_W * 0.8 * spr.scale * VIEW_W / 2);
      destW = Math.min(destW, spr.kind === 'gantry' ? 2400 : 620);
      if (destY < seg.clip + 4 && spr.kind !== 'gantry') { /* still draw: clip is horizon guard */ }
      if (destW > 4) drawScenery(ctx, spr.kind, destX, destY, destW, time);
    }
    for (const pad of seg.pads) {
      const scale = seg.p1.screen.scale;
      drawBoostPad(ctx, seg.p1.screen.x + (scale * pad.x * ROAD_W * VIEW_W) / 2, seg.p1.screen.y,
        seg.p1.screen.w * 0.62, Math.max(3, (seg.p1.screen.y - seg.p2.screen.y) * 2.2));
    }
    for (const box of seg.boxes) {
      if (box.taken > 0) continue;
      const scale = seg.p1.screen.scale;
      const w = scale * ROAD_W * 0.34 * VIEW_W / 2;
      if (w > 5) drawItemBox(ctx, seg.p1.screen.x + (scale * box.x * ROAD_W * VIEW_W) / 2,
        seg.p1.screen.y - w * 0.95, w, time);
    }
    for (const peel of seg.peels) {
      const scale = seg.p1.screen.scale;
      const w = scale * ROAD_W * 0.5 * VIEW_W / 2;
      if (w > 6) drawPeel(ctx, seg.p1.screen.x + (scale * peel.x * ROAD_W * VIEW_W) / 2, seg.p1.screen.y - w * 0.3, w);
    }
    for (const { r, pct } of seg.karts) {
      const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
      const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + (scale * r.x * ROAD_W * VIEW_W) / 2;
      const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const w = scale * ROAD_W * 0.60 * VIEW_W / 2;
      if (w > 8) drawKart(ctx, destX, destY - w * 0.30, w, r.style, {
        lean: clamp(-seg.curve * 0.06, -0.5, 0.5), flame: r.boost > 0, time,
        spin: r.spin > 0 ? Math.sin((1.25 - r.spin) * 12) * 0.9 : 0,
        label: w > 95 ? r.name : null,
      });
    }
    for (const rk of rockets) {
      if (Math.floor(zOf(rk) / SEG_LEN) % track.segments.length !== seg.index) continue;
      const scale = seg.p1.screen.scale;
      const w = scale * ROAD_W * 0.55 * VIEW_W / 2;
      if (w > 8) drawRocket(ctx, seg.p1.screen.x + (scale * rk.x * ROAD_W * VIEW_W) / 2, seg.p1.screen.y - w * 0.8, w, time);
    }
  }
  // Player kart: big, low, leaning into the steer; drift smoke + boost flames.
  const speedPct = player.speed / MAX_SPEED;
  const bounce = Math.sin(time * 26) * 2.2 * speedPct;
  const kartW = 355;
  const kartX = VIEW_W / 2 + player.steerVis * 26;
  const kartY = VIEW_H - 118 + bounce;
  if (player.drifting && speedPct > 0.4) {
    ctx.fillStyle = 'rgba(240,240,245,.55)';
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(kartX + s * (130 + i * 26), kartY + 96 - i * 9, 30 + i * 13, 15 + i * 6, 0, 0, 7);
      ctx.fill();
    }
  }
  if (player.boost > 0) { // speed streaks sell the boost
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const sx = ((i * 173 + time * 2600) % VIEW_W), sy = 120 + (i * 61) % 480;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 90, sy); ctx.stroke();
    }
  }
  drawKart(ctx, kartX, kartY, kartW, PLAYER_STYLE, {
    lean: player.steerVis + (player.drifting ? player.steerVis * 0.7 : 0),
    flame: player.boost > 0, time, shield: player.shield > 0, star: player.star > 0,
    spin: player.spin > 0 ? Math.sin((1.25 - player.spin) * 12) * 0.9 : 0,
  });
  ctx.restore();
  for (const p of particles) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
    ctx.fillStyle = p.color; ctx.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); ctx.restore();
  }
  drawHud(ctx, {
    lap: player.lap, totalLaps: TOTAL_LAPS, position: mode === 'finish' ? finalPlace : rankOf(player),
    time: mode === 'finish' ? finishedAt : raceTime, bestLap,
    speedKmh: (player.speed / MAX_SPEED) * 168, boosting: player.boost > 0,
    item: player.item, itemIcon: player.item ? ITEMS[player.item].icon : '',
    itemLabel: player.item ? ITEMS[player.item].label : '',
    driftCharge: player.driftCharge, message, subMessage,
    progressDots: [
      ...rivals.map((r) => ({ t: r.total / (TOTAL_LAPS * L), color: r.style.color, you: false })),
      { t: player.total / (TOTAL_LAPS * L), color: PLAYER_STYLE.color, you: true },
    ],
  });
  if (mode === 'title') drawTitle();
  if (mode === 'countdown') {
    const n = Math.ceil(countdown - 0.6);
    bigText(ctx, countdown > 0.6 ? String(clamp(n, 1, 3)) : 'GO!', VIEW_W / 2, 300, 150, '#ffe66d');
    bigText(ctx, 'hold ↑ / W — or move the mouse to steer', VIEW_W / 2, 408, 30, '#fff');
  }
  if (mode === 'paused') {
    ctx.fillStyle = 'rgba(10,6,28,.55)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    bigText(ctx, '⏸ PAUSED', VIEW_W / 2, 320, 72, '#fff');
    bigText(ctx, 'P to resume · R to restart', VIEW_W / 2, 392, 30, '#ffe66d');
  }
  if (mode === 'finish') drawResults();
}
function drawTitle() {
  ctx.fillStyle = 'rgba(16,8,40,.42)'; ctx.fillRect(0, 0, VIEW_W, 300);
  bigText(ctx, '🏎 TURBO TEMBAGA GP', VIEW_W / 2, 74, 76, '#ffd60a');
  bigText(ctx, 'Drift for boost · comeback items · dirt shortcut — win 3 laps vs 7 rivals', VIEW_W / 2, 140, 31, '#fff');
  roundRect(ctx, VIEW_W / 2 - 430, 172, 860, 104, 18, 'rgba(16,12,38,.82)', 'rgba(255,255,255,.55)');
  bigText(ctx, '↑↓←→ / WASD drive · SHIFT drift · SPACE item', VIEW_W / 2, 202, 29, '#a8dadc');
  bigText(ctx, 'Mouse steers, click fires item · P pause · M mute · R restart', VIEW_W / 2, 240, 27, '#fff');
  bigText(ctx, '▶ CLICK or press ENTER to race', VIEW_W / 2, 648, 40, '#06d6a0');
}
function drawResults() {
  const order = [player, ...rivals].sort((a, b) => b.total - a.total);
  roundRect(ctx, VIEW_W / 2 - 330, 210, 660, 400, 22, 'rgba(16,12,38,.88)', '#ffd60a');
  bigText(ctx, finalPlace === 1 ? '🏆 COPPER CUP CHAMPION' : '🏁 RACE RESULTS', VIEW_W / 2, 252, 42, '#ffd60a');
  order.forEach((k, i) => {
    const name = k.isPlayer ? 'YOU' : k.name;
    const col = k.isPlayer ? '#ffd60a' : '#fff';
    bigText(ctx, `${i + 1}.`, VIEW_W / 2 - 250, 302 + i * 36, 28, col, 'left');
    ctx.fillStyle = k.style.color; ctx.beginPath(); ctx.arc(VIEW_W / 2 - 190, 302 + i * 36, 13, 0, 7); ctx.fill();
    bigText(ctx, name, VIEW_W / 2 - 160, 302 + i * 36, 28, col, 'left');
    bigText(ctx, k.isPlayer ? fmtTime(finishedAt) : (k.finished ? 'finished' : `+${Math.round((player.total - k.total) / SEG_LEN)} kart-lengths`),
      VIEW_W / 2 + 290, 302 + i * 36, 25, col, 'right');
  });
}

// ---- deterministic shot scenes + measured autotest ----
function setupShot(name) {
  resetRace();
  if (name === 'grid') {
    mode = 'race'; raceTime = 0;
    say('🏁 ON THE GRID — 8 KARTS, 3 LAPS', 'item boxes ahead · finish gantry above', 99);
  } else if (name === 'race') {
    mode = 'race'; raceTime = 47.32; lapStart = 26;
    player.total = L + 26000; player.lap = 2; player.speed = BOOST_SPEED * 0.94;
    player.x = -0.35; player.boost = 1.4; player.driftCharge = 0.88; player.drifting = true;
    player.steerVis = -0.8; player.item = 'rocket'; bestLap = 41.87;
    rivals.forEach((r, i) => { r.total = player.total + (i < 2 ? 5200 - i * 2600 : -(i - 1) * 4300); r.speed = MAX_SPEED * 0.9; r.x = [-0.5, 0.55, 0.3, -0.7, 0.1, 0.75, -0.2][i]; });
    const seg = findSegment(track, zOf(player) + SEG_LEN * 30);
    seg.boxes.push({ x: -0.55, taken: 0 }, { x: 0, taken: 0 }, { x: 0.55, taken: 0 });
    say('🔥 DRIFT BOOST!', 'POS 3 — rocket ready, shortcut ahead', 99);
  } else if (name === 'finish') {
    mode = 'race'; raceTime = 118.44; lapStart = 80; bestLap = 38.92;
    player.total = TOTAL_LAPS * L - 2600; player.lap = 3; player.speed = MAX_SPEED * 0.97;
    player.x = 0.1; player.item = 'shield';
    rivals.forEach((r, i) => { r.total = player.total - 5200 - i * 6100; r.speed = MAX_SPEED * 0.88; r.x = [-0.55, 0.6, -0.15, 0.4, -0.75, 0.2, 0.8][i]; });
    // Roll across the line for real so the results board is the game's own.
    for (let i = 0; i < 40 && mode === 'race'; i++) update(1 / 60, true);
    burstConfetti();
    for (const p of particles) p.y += 240;
  }
}
function runAutotest() {
  resetRace(); mode = 'race'; lapStart = 0;
  const dt = 1 / 60; let steps = 0;
  while (mode === 'race' && steps < 60 * 240) { update(dt, true); steps++; }
  const result = {
    finished: player.finished, place: finalPlace, time: Number(finishedAt.toFixed(2)),
    bestLap: Number(bestLap.toFixed(2)), itemsGot: player.itemsGot, itemsUsed: player.itemsUsed,
    drifts: player.drifts, shortcutUses: player.shortcutUses,
    rivalTotals: rivals.map((r) => Math.round(r.total / L * 100) / 100),
    trackSegments: track.segments.length, laps: TOTAL_LAPS,
  };
  window.__autotest = result;
  document.title = 'AUTOTEST ' + JSON.stringify(result);
  document.getElementById('status').textContent = document.title;
  return result;
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 20); last = now;
  if (!shot) update(dt, false);
  render(now / 1000);
  requestAnimationFrame(frame);
}
if (params.get('autotest') === '1') runAutotest();
else if (shot) setupShot(shot);
requestAnimationFrame(frame);
