// Soccer Strike — game entry point: the loop, the match state machine, the
// human-controlled player (auto-switching to the Red nearest the ball) and
// the deterministic screenshot states behind ?shot=.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import {
  createWorld,
  drainEvents,
  passBall,
  placeKickoff,
  shootBall,
  startMatch,
  updateWorld,
} from './world.js';
import { decideWithBall, updateAI } from './ai.js';
import { render } from './render.js';
import {
  playBounce,
  playCheer,
  playGoalHorn,
  playKick,
  playTrap,
  playWhistle,
  setCrowdLevel,
  unlockAudio,
} from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const input = createInput(canvas);
const world = createWorld();
const params = new URLSearchParams(window.location.search);
const shotMode = params.get('shot') || null;

// The human plays the Ember Reds. Control follows the Red nearest the ball;
// switching happens on a pass, a steal, or when the ball goes loose.
let controlled = world.players.find((p) => p.team === 'red' && p.role === 'FW');

function nearestRedToBall() {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'red' || p.role === 'GK') continue;
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function maybeSwitchControl() {
  const ball = world.ball;
  if (ball.owner && ball.owner.team === 'red' && ball.owner !== controlled) {
    controlled = ball.owner;
  } else if (!ball.owner) {
    const near = nearestRedToBall();
    if (near && near !== controlled) controlled = near;
  }
}

function handleEvents() {
  for (const event of drainEvents(world)) {
    if (event.kind === 'kick') playKick(event.power ?? 0.6);
    else if (event.kind === 'bounce') playBounce();
    else if (event.kind === 'trap') playTrap();
    else if (event.kind === 'whistle') playWhistle(event.long);
    else if (event.kind === 'cheer') playCheer();
    else if (event.kind === 'goal') playGoalHorn();
  }
  setCrowdLevel(world.crowdExcite);
}

function humanTurn(dt) {
  if (world.phase !== 'play') return;
  const move = input.moveVector();
  controlled.moveX = move.x;
  controlled.moveY = move.y;
  controlled.sprint = input.sprinting() && controlled.stamina > 0;
  if (input.passPressed() && world.ball.owner === controlled) {
    if (passBall(world, controlled)) maybeSwitchControl();
  }
  if (input.mouse.clicked && world.ball.owner === controlled) {
    shootBall(world, controlled, input.mouse.x, input.mouse.y);
  }
}

// AI carriers decide to pass or shoot; everyone else gets a target point.
function aiTurn(dt) {
  updateAI(world, dt, controlled);
  for (const p of world.players) {
    if (p === controlled) continue;
    const decision = decideWithBall(world, p);
    if (!decision) continue;
    if (decision.action === 'pass') passBall(world, p);
    else shootBall(world, p, decision.x, decision.y);
  }
}

// --- deterministic screenshot states (?shot=kickoff|play|goal|end) ---------
function applyShotState(mode) {
  if (mode === 'kickoff') {
    placeKickoff(world, 'red');
    world.phase = 'title';
    world.score.red = 0;
    world.score.blue = 0;
    world.half = 1;
    world.halfElapsed = 0;
    return;
  }
  if (mode === 'play') {
    startMatch(world);
    world.score.red = 1;
    world.score.blue = 0;
    world.halfElapsed = 57; // clock reads 34:12
    // A live midfield duel: Red forward driving at goal, Blues pressing.
    const red = world.players.filter((p) => p.team === 'red');
    const blue = world.players.filter((p) => p.team === 'blue');
    const at = (p, x, y) => {
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
    };
    at(red[0], 170, 360);
    at(red[1], 430, 210);
    at(red[2], 420, 500);
    at(red[3], 640, 330);
    at(red[4], 820, 350);
    at(blue[0], 1110, 360);
    at(blue[1], 850, 210);
    at(blue[2], 860, 510);
    at(blue[3], 700, 470);
    at(blue[4], 950, 350);
    world.ball.owner = red[4];
    red[4].hasBall = true;
    world.ball.x = red[4].x + 18;
    world.ball.y = red[4].y;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.z = 0;
    controlled = red[4];
    world.crowdExcite = 0.55;
    return;
  }
  if (mode === 'goal') {
    startMatch(world);
    world.score.red = 2;
    world.score.blue = 1;
    world.half = 2;
    world.halfElapsed = 40; // clock reads 69:00
    world.lastScorer = 'red';
    world.goalMessage = 'GOAL! EMBER REDS SCORE';
    world.phase = 'celebrate';
    world.phaseAt = world.time;
    world.crowdExcite = 1;
    const red = world.players.filter((p) => p.team === 'red');
    const blue = world.players.filter((p) => p.team === 'blue');
    const at = (p, x, y) => {
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
    };
    at(red[4], 1080, 340);
    at(red[3], 1000, 300);
    at(red[1], 950, 430);
    at(red[2], 900, 250);
    at(red[0], 170, 360);
    at(blue[0], 1120, 380);
    at(blue[1], 980, 200);
    at(blue[2], 990, 520);
    at(blue[3], 880, 380);
    at(blue[4], 1020, 430);
    world.ball.x = 1184 + 18;
    world.ball.y = 355;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.ball.z = 0;
    world.ball.owner = null;
    for (let i = 0; i < 70; i++) {
      world.confetti.push({
        x: 900 + Math.random() * 300,
        y: 180 + Math.random() * 260,
        vx: (Math.random() - 0.5) * 120,
        vy: -40 - Math.random() * 120,
        color: ['#ffd23f', '#ffffff', '#e23b2e', '#7fe3ff'][i % 4],
        life: 2,
        size: 4 + Math.random() * 4,
      });
    }
    return;
  }
  if (mode === 'end') {
    startMatch(world);
    world.score.red = 3;
    world.score.blue = 2;
    world.half = 2;
    world.halfElapsed = 75;
    world.phase = 'fulltime';
    world.phaseAt = world.time;
    world.ball.owner = null;
    world.ball.x = 640;
    world.ball.y = 360;
    return;
  }
}

if (shotMode) applyShotState(shotMode);

// Debug handle for automated playtests (read-only state inspection).
window.__soccerStrike = {
  world,
  get controlled() {
    return controlled;
  },
};

// --- main loop -------------------------------------------------------------
let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;

  if (!shotMode) {
    if (world.phase === 'title' && input.anyKeyPressed()) {
      unlockAudio();
      startMatch(world);
    } else if (world.phase === 'fulltime' && input.restartPressed()) {
      unlockAudio();
      startMatch(world);
    } else if (input.anyKeyPressed() || input.mouse.clicked) {
      unlockAudio();
    }
    if (world.phase === 'play') {
      maybeSwitchControl();
      humanTurn(dt);
      aiTurn(dt);
    }
    updateWorld(world, dt, controlled);
    handleEvents();
  } else {
    // Frozen showcase state: crowd and confetti keep animating, the match does not.
    // Confetti stays alive here so the goal shot keeps its celebration.
    world.frozen = true;
    world.time += dt;
    world.crowdExcite = world.phase === 'celebrate' ? 1 : 0.55;
    for (const c of world.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.life = 2;
      // Keep the celebration in frame: recycle pieces that fall out.
      if (c.y > 620 || c.x < 700 || c.x > 1280) {
        c.x = 900 + Math.random() * 300;
        c.y = 150 + Math.random() * 120;
        c.vx = (Math.random() - 0.5) * 120;
        c.vy = -40 - Math.random() * 120;
      }
    }
  }

  render(ctx, world, input.mouse, controlled);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
