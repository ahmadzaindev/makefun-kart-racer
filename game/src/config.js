// Turbo Tembaga tuning: one copper-coast circuit, 3 laps, 8 karts, items that flip races.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per red/white rumble stripe
export const ROAD_W = 2100;          // half-width of the asphalt
export const CAM_H = 1150;
export const CAM_DEPTH = 0.84;
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_SEGMENTS = 90;
export const TOTAL_LAPS = 3;
export const MAX_SPEED = SEG_LEN * 62;          // 12,400 u/s flat out
export const BOOST_SPEED = SEG_LEN * 82;
export const ACCEL = MAX_SPEED / 4.2;
export const BRAKE = -MAX_SPEED / 1.1;
export const DECEL = -MAX_SPEED / 6;
export const OFFROAD_LIMIT = MAX_SPEED / 3.4;
export const CENTRIFUGAL = 0.17;
export const KART_HALF_W = 0.34;     // lateral half-width in road units (1 = road edge)

export const RIVALS = [
  { name: 'Sinta',  color: '#ff5470', suit: '#ffd166', skill: 0.905 },
  { name: 'Bimo',   color: '#2ec4b6', suit: '#073b4c', skill: 0.888 },
  { name: 'Rara',   color: '#9b5de5', suit: '#f1fa8c', skill: 0.872 },
  { name: 'Dimas',  color: '#00bbf9', suit: '#ffffff', skill: 0.856 },
  { name: 'Lala',   color: '#f15bb5', suit: '#00f5d4', skill: 0.842 },
  { name: 'Eko',    color: '#fee440', suit: '#3a0ca3', skill: 0.828 },
  { name: 'Nina',   color: '#06d6a0', suit: '#ef476f', skill: 0.812 },
];
export const PLAYER_STYLE = { name: 'YOU', color: '#ff7b00', suit: '#14213d' };

// Item table: weight shifts by race position so last place draws comebacks.
export const ITEMS = {
  chili:  { label: 'CHILI BOOST', icon: '🌶', blurb: 'sustained top-speed surge' },
  shield: { label: 'BUBBLE SHIELD', icon: '🫧', blurb: 'blocks one hit' },
  peel:   { label: 'BANANA PEEL', icon: '🍌', blurb: 'dropped behind you' },
  rocket: { label: 'COPPER ROCKET', icon: '🚀', blurb: 'hunts the kart ahead' },
  star:   { label: 'COPPER STAR', icon: '⭐', blurb: 'invincible + fast' },
};
export function itemWeights(position) { // 1 = leading … 8 = last
  if (position <= 2) return [['peel', 5], ['shield', 4], ['chili', 1]];
  if (position <= 5) return [['chili', 4], ['shield', 3], ['peel', 2], ['rocket', 2]];
  return [['star', 3], ['rocket', 4], ['chili', 4], ['shield', 1]];
}
export const fmtTime = (t) => {
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + s.toFixed(2).padStart(5, '0');
};
