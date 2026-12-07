// Soccer Strike — shared constants: pitch geometry, teams, match timing.
// All sizes are in the game's logical canvas pixels (1280 x 720).

export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands; the scoreboard bar lives above it.
export const PITCH = { x: 96, y: 116, width: 1088, height: 488 };
export const PITCH_CENTER = {
  x: PITCH.x + PITCH.width / 2,
  y: PITCH.y + PITCH.height / 2,
};

// Goal mouths: centred on each end line. Goals open outward from the pitch.
export const GOAL = { mouth: 150, depth: 26, post: 5 };

// Stands ring the pitch on all four sides.
export const STANDS = { top: 64, bottom: 612, left: 8, right: 1192 };

export const BALL_RADIUS = 7;
export const PLAYER_RADIUS = 13;

// Match length in real seconds: two halves of 75 s. One real second is
// 0.6 match minutes, so the clock runs 00:00 -> 45:00 -> 90:00.
export const HALF_SECONDS = 75;
export const MATCH_MINUTES_PER_SECOND = 0.6;
export const HALFTIME_SECONDS = 6;
export const CELEBRATION_SECONDS = 3;

export const TEAMS = {
  red: {
    key: 'red',
    name: 'Ember Reds',
    short: 'EMB',
    kit: '#e23b2e',
    kitDark: '#8f1d14',
    trim: '#ffd23f',
    attacksRight: true,
  },
  blue: {
    key: 'blue',
    name: 'Tide Blues',
    short: 'TDE',
    kit: '#2e6fe2',
    kitDark: '#163a7d',
    trim: '#7fe3ff',
    attacksRight: false,
  },
};

// Formation anchors as fractions of the pitch, for a team attacking right.
// Blue mirrors them. Roles: 0 goalkeeper, 1-2 defenders, 3 midfield, 4 forward.
export const FORMATION = [
  { role: 'GK', x: 0.05, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.22 },
  { role: 'DF', x: 0.24, y: 0.78 },
  { role: 'MF', x: 0.46, y: 0.5 },
  { role: 'FW', x: 0.64, y: 0.5 },
];

export const PHYSICS = {
  playerAccel: 1500,
  playerMaxSpeed: 215,
  sprintMultiplier: 1.5,
  carrierMaxSpeed: 185,
  ballFriction: 0.55, // per-second velocity damping factor
  ballBounce: 0.55,
  ballGravity: 950, // vertical (height) acceleration, px/s^2
  passSpeed: 560,
  shotMinSpeed: 720,
  shotMaxSpeed: 980,
  dribbleGap: 18,
  stealRadius: 20,
  stealCooldown: 0.9,
};

// Deterministic pseudo-random generator so crowd and confetti look the same
// on every load (screenshots stay stable).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function formatClock(matchMinutes) {
  const total = Math.round(matchMinutes * 60); // round: 57 * 0.6 must read 34:12, not 34:11
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
