// Soccer Strike — the match world: players, ball physics, goals, the clock.
// Owns every entity and every rule that moves them; rendering and AI read
// this state but never mutate it directly.

import {
  BALL_RADIUS,
  CELEBRATION_SECONDS,
  FORMATION,
  GOAL,
  HALF_SECONDS,
  HALFTIME_SECONDS,
  MATCH_MINUTES_PER_SECOND,
  PHYSICS,
  PITCH,
  PITCH_CENTER,
  PLAYER_RADIUS,
  TEAMS,
  clamp,
  distance,
  formatClock,
} from './config.js';

function makePlayer(team, index, anchor) {
  return {
    team,
    index,
    role: anchor.role,
    number: index + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team.attacksRight ? 1 : -1,
    faceY: 0,
    stamina: 100,
    homeX: 0,
    homeY: 0,
    aiTargetX: 0,
    aiTargetY: 0,
    aiThinkAt: Math.random() * 0.2,
    hasBall: false,
    stealAt: 0,
  };
}

export function createWorld() {
  const world = {
    players: [],
    ball: { x: PITCH_CENTER.x, y: PITCH_CENTER.y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, looseAt: 0 },
    score: { red: 0, blue: 0 },
    half: 1, // 1 or 2
    halfElapsed: 0, // real seconds inside the current half
    phase: 'title', // title | play | celebrate | halftime | fulltime
    phaseAt: 0,
    lastScorer: null,
    goalMessage: '',
    events: [], // one-frame notices for sound / crowd: {kind}
    crowdExcite: 0.25,
    confetti: [],
    time: 0,
  };

  for (const teamKey of ['red', 'blue']) {
    for (let i = 0; i < FORMATION.length; i++) {
      world.players.push(makePlayer(teamKey, i, FORMATION[i]));
    }
  }
  placeKickoff(world, 'red');
  // Aim everyone at where they stand until the AI thinks for the first time.
  for (const p of world.players) {
    p.aiTargetX = p.x;
    p.aiTargetY = p.y;
  }
  return world;
}

function anchorOf(player) {
  const a = FORMATION[player.index];
  const x = player.team === 'red' ? a.x : 1 - a.x;
  return { x: PITCH.x + x * PITCH.width, y: PITCH.y + a.y * PITCH.height };
}

// Line both teams up for a kickoff. `kickingOff` takes the ball at centre.
export function placeKickoff(world, kickingOff) {
  for (const p of world.players) {
    const a = anchorOf(p);
    p.homeX = a.x;
    p.homeY = a.y;
    // Forwards start a touch behind the ball on their own side.
    let x = a.x;
    let y = a.y;
    if (p.role === 'FW') {
      x = PITCH_CENTER.x + (p.team === 'red' ? -30 : 30);
      y = PITCH_CENTER.y + (p.team === 'red' ? -12 : 12);
    }
    if (p.role === 'MF' && p.team === kickingOff) {
      x = PITCH_CENTER.x + (p.team === 'red' ? -40 : 40);
    }
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.team === 'red' ? 1 : -1;
    p.faceY = 0;
    p.hasBall = false;
    p.stamina = 100;
  }
  const kicker = world.players.find((p) => p.team === kickingOff && p.role === 'FW');
  world.ball.x = PITCH_CENTER.x;
  world.ball.y = PITCH_CENTER.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
  world.ball.owner = kicker;
  world.ball.looseAt = 0;
  if (kicker) kicker.hasBall = true;
  world.confetti = [];
}

export function matchClock(world) {
  const minutes = world.half === 1
    ? world.halfElapsed * MATCH_MINUTES_PER_SECOND
    : 45 + world.halfElapsed * MATCH_MINUTES_PER_SECOND;
  return formatClock(Math.min(minutes, 90));
}

export function halfLabel(world) {
  if (world.phase === 'fulltime') return 'FULL TIME';
  return world.half === 1 ? '1ST HALF' : '2ND HALF';
}

function goalMouthTop() {
  return PITCH_CENTER.y - GOAL.mouth / 2;
}

function goalMouthBottom() {
  return PITCH_CENTER.y + GOAL.mouth / 2;
}

// --- ball actions ---------------------------------------------------------

export function passBall(world, passer) {
  const mates = world.players.filter(
    (p) => p.team === passer.team && p !== passer && p.role !== 'GK',
  );
  if (mates.length === 0) return false;
  const attackDir = TEAMS[passer.team].attacksRight ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy) || 1;
    const forward = (dx * attackDir) / dist;
    // Prefer forward, open, mid-range teammates; never pass backwards to the keeper line.
    const nearestFoe = Math.min(
      ...world.players.filter((p) => p.team !== passer.team).map((p) => distance(mate.x, mate.y, p.x, p.y)),
    );
    const score = forward * 60 + Math.min(nearestFoe, 120) * 0.5 - Math.abs(dist - 260) * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  releaseBall(world, passer);
  const leadX = best.x + best.vx * 0.35;
  const leadY = best.y + best.vy * 0.35;
  const dx = leadX - world.ball.x;
  const dy = leadY - world.ball.y;
  const len = Math.hypot(dx, dy) || 1;
  world.ball.vx = (dx / len) * PHYSICS.passSpeed;
  world.ball.vy = (dy / len) * PHYSICS.passSpeed;
  world.ball.vz = 90;
  world.ball.looseAt = world.time + 0.12;
  world.events.push({ kind: 'kick', power: 0.5 });
  return true;
}

export function shootBall(world, shooter, targetX, targetY) {
  releaseBall(world, shooter);
  const dx = targetX - world.ball.x;
  const dy = targetY - world.ball.y;
  const dist = Math.hypot(dx, dy) || 1;
  const power = clamp(0.55 + dist / 1400, 0.55, 1);
  const speed = PHYSICS.shotMinSpeed + (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed) * power;
  world.ball.vx = (dx / dist) * speed;
  world.ball.vy = (dy / dist) * speed;
  world.ball.vz = 260 + 320 * power; // a shot rises off the turf
  world.ball.looseAt = world.time + 0.25;
  world.events.push({ kind: 'kick', power });
}

function releaseBall(world, player) {
  player.hasBall = false;
  world.ball.owner = null;
}

function giveBall(world, player) {
  if (world.ball.owner) world.ball.owner.hasBall = false;
  world.ball.owner = player;
  player.hasBall = true;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
}

// --- per-frame update ------------------------------------------------------

export function updateWorld(world, dt, controlled) {
  world.time += dt;

  if (world.phase === 'celebrate') {
    updateBallFree(world, dt);
    updateConfetti(world, dt);
    world.crowdExcite = Math.max(world.crowdExcite - dt * 0.25, 0.4);
    if (world.time - world.phaseAt >= CELEBRATION_SECONDS) {
      const conceding = world.lastScorer === 'red' ? 'blue' : 'red';
      placeKickoff(world, conceding);
      world.phase = 'play';
      world.phaseAt = world.time;
    }
    return;
  }

  if (world.phase === 'halftime') {
    if (world.time - world.phaseAt >= HALFTIME_SECONDS) {
      world.half = 2;
      world.halfElapsed = 0;
      placeKickoff(world, 'blue');
      world.phase = 'play';
      world.phaseAt = world.time;
      world.events.push({ kind: 'whistle', long: false });
    }
    return;
  }

  if (world.phase !== 'play') return;

  world.halfElapsed += dt;
  world.crowdExcite = Math.max(0.2, world.crowdExcite - dt * 0.05);

  // Controlled (human) player movement.
  if (controlled) {
    movePlayer(world, controlled, controlled.moveX, controlled.moveY, controlled.sprint, dt);
  }
  // Everyone else is driven by AI targets stored on the player.
  for (const p of world.players) {
    if (p === controlled) continue;
    const dx = p.aiTargetX - p.x;
    const dy = p.aiTargetY - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const sprint = p.role !== 'GK' && dist > 140 && p.stamina > 25;
      movePlayer(world, p, dx / dist, dy / dist, sprint, dt);
    } else {
      movePlayer(world, p, 0, 0, false, dt);
    }
  }

  // Ball: glued to its owner, or free physics.
  const owner = world.ball.owner;
  if (owner) {
    const gx = owner.x + owner.faceX * PHYSICS.dribbleGap;
    const gy = owner.y + owner.faceY * PHYSICS.dribbleGap;
    world.ball.x = gx;
    world.ball.y = gy;
    world.ball.z = 0;
    trySteal(world, owner);
  } else {
    updateBallFree(world, dt);
    tryPickup(world);
  }

  // Half / full time.
  if (world.halfElapsed >= HALF_SECONDS) {
    if (world.half === 1) {
      world.phase = 'halftime';
      world.phaseAt = world.time;
      world.events.push({ kind: 'whistle', long: true });
      if (world.ball.owner) releaseBall(world, world.ball.owner);
    } else {
      world.phase = 'fulltime';
      world.phaseAt = world.time;
      world.events.push({ kind: 'whistle', long: true });
      world.events.push({ kind: 'cheer' });
      if (world.ball.owner) releaseBall(world, world.ball.owner);
    }
  }
}

function movePlayer(world, player, mx, my, sprint, dt) {
  const carrying = player.hasBall;
  let max = PHYSICS.playerMaxSpeed;
  if (sprint && player.stamina > 0) max *= PHYSICS.sprintMultiplier;
  if (carrying) max = Math.min(max, PHYSICS.carrierMaxSpeed);
  player.vx += mx * PHYSICS.playerAccel * dt;
  player.vy += my * PHYSICS.playerAccel * dt;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > max) {
    player.vx = (player.vx / speed) * max;
    player.vy = (player.vy / speed) * max;
  }
  // Friction when no input.
  if (mx === 0 && my === 0) {
    const damp = Math.max(0, 1 - 8 * dt);
    player.vx *= damp;
    player.vy *= damp;
  }
  // Players stay on the pitch (a small margin lets the keeper work the line).
  player.x = clamp(player.x + player.vx * dt, PITCH.x - 16, PITCH.x + PITCH.width + 16);
  player.y = clamp(player.y + player.vy * dt, PITCH.y - 16, PITCH.y + PITCH.height + 16);
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my) || 1;
    player.faceX = mx / len;
    player.faceY = my / len;
  }
  if (sprint && speed > 60) player.stamina = Math.max(0, player.stamina - 26 * dt);
  else player.stamina = Math.min(100, player.stamina + 14 * dt);
  // Soft separation so players never stack on one spot.
  for (const other of world.players) {
    if (other === player) continue;
    const dx = player.x - other.x;
    const dy = player.y - other.y;
    const d = Math.hypot(dx, dy);
    const min = PLAYER_RADIUS * 2 - 2;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      player.x += nx * push;
      player.y += ny * push;
    }
  }
}

function updateBallFree(world, dt) {
  const b = world.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.max(0, 1 - PHYSICS.ballFriction * dt);
  b.vx *= damp;
  b.vy *= damp;
  // Height: a shot or pass lifts the ball, gravity brings it back down.
  if (b.z > 0 || b.vz !== 0) {
    b.z += b.vz * dt;
    b.vz -= PHYSICS.ballGravity * dt;
    if (b.z <= 0) {
      b.z = 0;
      b.vz = Math.abs(b.vz) > 120 ? -b.vz * 0.3 : 0;
    }
  }
  // Goal detection first — only while the match is live. During the
  // celebration the ball rests in the net and must not score again.
  const inMouth = b.y > goalMouthTop() + 4 && b.y < goalMouthBottom() - 4;
  if (world.phase === 'play' && b.x - BALL_RADIUS <= PITCH.x && b.vx < 0 && inMouth && b.z < 26) {
    scoreGoal(world, 'blue'); // blue attacks the left goal
    return;
  }
  if (world.phase === 'play' && b.x + BALL_RADIUS >= PITCH.x + PITCH.width && b.vx > 0 && inMouth && b.z < 26) {
    scoreGoal(world, 'red'); // red attacks the right goal
    return;
  }
  // Walls: bounce everywhere except the open mouths (handled above).
  // Inside a mouth the net's back wall is the limit, so a scored ball rests
  // in the net during the celebration instead of bouncing back out.
  const rightLimit = inMouth ? PITCH.x + PITCH.width + GOAL.depth : PITCH.x + PITCH.width;
  const leftLimit = inMouth ? PITCH.x - GOAL.depth : PITCH.x;
  if (b.x - BALL_RADIUS < leftLimit) {
    b.x = leftLimit + BALL_RADIUS;
    b.vx = Math.abs(b.vx) * PHYSICS.ballBounce;
    if (Math.abs(b.vx) > 60) world.events.push({ kind: 'bounce' });
  }
  if (b.x + BALL_RADIUS > rightLimit) {
    b.x = rightLimit - BALL_RADIUS;
    b.vx = -Math.abs(b.vx) * PHYSICS.ballBounce;
    if (Math.abs(b.vx) > 60) world.events.push({ kind: 'bounce' });
  }
  if (b.y - BALL_RADIUS < PITCH.y) {
    b.y = PITCH.y + BALL_RADIUS;
    b.vy = Math.abs(b.vy) * PHYSICS.ballBounce;
  }
  if (b.y + BALL_RADIUS > PITCH.y + PITCH.height) {
    b.y = PITCH.y + PITCH.height - BALL_RADIUS;
    b.vy = -Math.abs(b.vy) * PHYSICS.ballBounce;
  }
  // Rolling to a stop inside a net after a goal is handled by scoreGoal.
}

function tryPickup(world) {
  const b = world.ball;
  if (world.time < b.looseAt) return;
  if (b.z > 14) return;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 420) return; // too hot to trap; let it run or bounce
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = distance(p.x, p.y, b.x, b.y);
    if (d < PLAYER_RADIUS + BALL_RADIUS + 4 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    giveBall(world, best);
    world.events.push({ kind: 'trap' });
  }
}

function trySteal(world, owner) {
  for (const foe of world.players) {
    if (foe.team === owner.team) continue;
    if (world.time < foe.stealAt) continue;
    const d = distance(foe.x, foe.y, world.ball.x, world.ball.y);
    if (d < PHYSICS.stealRadius) {
      foe.stealAt = world.time + PHYSICS.stealCooldown;
      releaseBall(world, owner);
      const away = Math.atan2(world.ball.y - foe.y, world.ball.x - foe.x);
      world.ball.vx = Math.cos(away) * 190;
      world.ball.vy = Math.sin(away) * 190;
      world.ball.looseAt = world.time + 0.18;
      world.events.push({ kind: 'kick', power: 0.3 });
      return;
    }
  }
}

function scoreGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.lastScorer = scoringTeam;
  world.goalMessage = `GOAL! ${TEAMS[scoringTeam].name.toUpperCase()} SCORE`;
  world.phase = 'celebrate';
  world.phaseAt = world.time;
  world.crowdExcite = 1;
  world.events.push({ kind: 'goal' });
  world.events.push({ kind: 'cheer' });
  // Confetti bursts from both ends of the pitch.
  for (let i = 0; i < 90; i++) {
    const side = i % 2 === 0 ? PITCH.x + 40 : PITCH.x + PITCH.width - 40;
    world.confetti.push({
      x: side + (Math.random() - 0.5) * 120,
      y: PITCH_CENTER.y + (Math.random() - 0.5) * 200,
      vx: (Math.random() - 0.5) * 260,
      vy: -80 - Math.random() * 220,
      color: ['#ffd23f', '#ffffff', TEAMS[scoringTeam].kit, '#7fe3ff'][i % 4],
      life: 1.6 + Math.random() * 0.8,
      size: 4 + Math.random() * 4,
    });
  }
  // The ball rests in the net.
  world.ball.vx *= 0.15;
  world.ball.vy *= 0.15;
  world.ball.x = scoringTeam === 'red'
    ? PITCH.x + PITCH.width + GOAL.depth - 8
    : PITCH.x - GOAL.depth + 8;
}

function updateConfetti(world, dt) {
  for (const c of world.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 320 * dt;
    c.life -= dt;
  }
  world.confetti = world.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.height + 90);
}

export function startMatch(world) {
  world.score.red = 0;
  world.score.blue = 0;
  world.half = 1;
  world.halfElapsed = 0;
  world.lastScorer = null;
  world.goalMessage = '';
  placeKickoff(world, 'red');
  world.phase = 'play';
  world.phaseAt = world.time;
  world.events.push({ kind: 'whistle', long: false });
}

export function drainEvents(world) {
  const out = world.events;
  world.events = [];
  return out;
}
