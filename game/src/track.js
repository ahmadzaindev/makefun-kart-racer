// Copper Coast circuit: hairpins, a hill climb, boost pads, item rows and one dirt shortcut.
import { SEG_LEN, RUMBLE } from './config.js';
import { easeIn, easeInOut, makeRng } from './random.js';

const LENGTH = { none: 0, short: 25, medium: 50, long: 80 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };

export function buildTrack(seed = 7) {
  const rng = makeRng(seed * 7919 + 13);
  const segments = [];
  let lastY = 0;
  const addSegment = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n, curve,
      p1: { world: { y: lastY, z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], karts: [], boxes: [], pads: [], peels: [],
      fog: 0, clip: 0, looped: false, shortcut: false,
      color: Math.floor(n / RUMBLE) % 2 ? 'dark' : 'light',
    });
    lastY = y;
  };
  const addRoad = (enter, hold, leave, curve, y = 0) => {
    const startY = lastY, endY = startY + y * SEG_LEN, total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  const straight = (n) => addRoad(n, n, n, 0, 0);

  // Start straight under the gantry, then the tour: S-bends, hairpin, hill, shortcut sweeper.
  straight(LENGTH.short);
  addRoad(30, 30, 30, CURVE.easy, 8);
  addRoad(30, 30, 30, -CURVE.medium, -4);
  addRoad(25, 35, 25, CURVE.hard, 0);          // lighthouse hairpin (drift here)
  straight(LENGTH.short);
  addRoad(40, 40, 40, -CURVE.easy, 26);        // copper hill climb
  addRoad(30, 25, 30, CURVE.medium, -18);      // downhill plunge
  addRoad(35, 45, 35, -CURVE.hard, 0);         // harbour sweeper — shortcut cuts its inside
  const shortcutStart = segments.length - 70;
  straight(LENGTH.medium);
  addRoad(25, 25, 25, CURVE.medium, 6);
  addRoad(25, 25, 25, -CURVE.medium, -6);
  straight(LENGTH.short);

  // Flatten the seam so the lap wraps smoothly back to the start line.
  const total = segments.length;
  for (let n = 0; n < 24; n++) {
    const seg = segments[total - 24 + n];
    seg.p2.world.y = seg.p1.world.y + (0 - seg.p1.world.y) * ((n + 1) / 24);
    if (n + 1 < 24) segments[total - 23 + n].p1.world.y = seg.p2.world.y;
  }
  segments[total - 1].p2.world.y = 0;

  for (let n = shortcutStart; n < shortcutStart + 55; n++) segments[n].shortcut = true;

  // Scenery: palms, pines, rocks, lamps, signs, grandstand near the start.
  const kinds = ['palm', 'pine', 'rock', 'lamp', 'palm', 'pine', 'rock'];
  for (let n = 8; n < total; n += 3) {
    if (rng() < 0.28) continue;
    const side = rng() < 0.5 ? -1 : 1;
    segments[n].sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: side * (1.7 + rng() * 2.6), scale: 0.8 + rng() * 0.7 });
    if (rng() < 0.4) segments[n].sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: -side * (2.0 + rng() * 2.2), scale: 0.8 + rng() * 0.6 });
  }
  for (let n = 10; n < 34; n += 5) segments[n].sprites.push({ kind: 'stand', offset: -4.8, scale: 1.25 });
  segments[27].sprites.push({ kind: 'gantry', offset: 0, scale: 1 });
  segments[30].sprites.push({ kind: 'sign', offset: 2.6, scale: 0.9 });
  segments[Math.floor(total * 0.42)].sprites.push({ kind: 'lighthouse', offset: 4.2, scale: 2.2 });
  segments[shortcutStart - 2].sprites.push({ kind: 'shortcutSign', offset: 1.55, scale: 1 });

  // Item rows: five floating boxes across the road, respawn after a few seconds.
  for (let n = 60; n < total - 20; n += 135) {
    for (const x of [-0.72, -0.36, 0, 0.36, 0.72]) segments[n].boxes.push({ x, taken: 0 });
  }
  // Boost pads on corner exits reward the racing line.
  for (const n of [150, 315, 470, shortcutStart + 58, total - 90]) {
    if (segments[n]) segments[n].pads.push({ x: n % 2 ? -0.45 : 0.45 });
  }
  return { segments, trackLength: total * SEG_LEN, shortcutStart };
}
export function findSegment(track, z) {
  return track.segments[Math.floor(z / SEG_LEN) % track.segments.length];
}
