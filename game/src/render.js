// Soccer Strike — all drawing: stands and crowd, pitch markings, goals,
// players, ball, scoreboard, clock and match overlays. Pure canvas 2D.

import {
  BALL_RADIUS,
  GOAL,
  PITCH,
  PITCH_CENTER,
  PLAYER_RADIUS,
  STANDS,
  TEAMS,
  VIEW,
  clamp,
  mulberry32,
} from './config.js';
import { halfLabel, matchClock } from './world.js';

const CROWD_COLORS = ['#ffd23f', '#ffffff', '#ff8a5c', '#7fe3ff', '#c9a0ff', '#9dff8a', '#ff6b81'];
const STRIPES = 12;

// Crowd dots are fixed at load so screenshots are stable.
function buildCrowd() {
  const rnd = mulberry32(20261207);
  const dots = [];
  const rows = (x0, y0, x1, y1, stepX, stepY) => {
    for (let y = y0; y <= y1; y += stepY) {
      for (let x = x0; x <= x1; x += stepX) {
        dots.push({
          x: x + (rnd() - 0.5) * 5,
          y: y + (rnd() - 0.5) * 4,
          color: CROWD_COLORS[Math.floor(rnd() * CROWD_COLORS.length)],
          phase: rnd() * Math.PI * 2,
          speed: 6 + rnd() * 5,
          size: 2.4 + rnd() * 1.8,
        });
      }
    }
  };
  rows(STANDS.left + 4, STANDS.top + 6, PITCH.x - 8, VIEW.height - 20, 13, 12);
  rows(PITCH.x + PITCH.width + 8, STANDS.top + 6, STANDS.right + 72, VIEW.height - 20, 13, 12);
  rows(PITCH.x - 10, STANDS.top + 4, PITCH.x + PITCH.width + 10, PITCH.y - 10, 13, 11);
  rows(PITCH.x - 10, PITCH.y + PITCH.height + 8, PITCH.x + PITCH.width + 10, STANDS.bottom + 82, 13, 11);
  return dots;
}

const CROWD = buildCrowd();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world, time) {
  ctx.fillStyle = '#12351f';
  ctx.fillRect(0, 56, VIEW.width, VIEW.height - 56);
  // Stand slabs.
  ctx.fillStyle = '#1d4a2b';
  ctx.fillRect(0, STANDS.top, VIEW.width, PITCH.y - STANDS.top - 6);
  ctx.fillRect(0, PITCH.y + PITCH.height + 6, VIEW.width, VIEW.height - (PITCH.y + PITCH.height + 6));
  ctx.fillRect(0, STANDS.top, PITCH.x - 8, VIEW.height - STANDS.top);
  ctx.fillRect(PITCH.x + PITCH.width + 8, STANDS.top, VIEW.width - (PITCH.x + PITCH.width + 8), VIEW.height - STANDS.top);
  // Advertising boards around the pitch.
  ctx.fillStyle = '#0b2a16';
  ctx.fillRect(PITCH.x - 4, PITCH.y - 6, PITCH.width + 8, 4);
  ctx.fillRect(PITCH.x - 4, PITCH.y + PITCH.height + 2, PITCH.width + 8, 4);
  // The crowd: dots bounce higher the more excited they are.
  const excite = world.crowdExcite;
  for (const dot of CROWD) {
    const bounce = Math.max(0, Math.sin(time * dot.speed + dot.phase)) * excite * 5;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - bounce, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hoarding board with the game's own name, on a dark strip so it reads
  // over the crowd.
  ctx.fillStyle = '#0b2a16';
  ctx.fillRect(PITCH_CENTER.x - 150, PITCH.y + PITCH.height + 10, 300, 24);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ SOCCER STRIKE ★', PITCH_CENTER.x, PITCH.y + PITCH.height + 22);
}

function drawPitch(ctx) {
  // Mow stripes.
  const stripeW = PITCH.width / STRIPES;
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2fae4f' : '#2a9c46';
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH_CENTER.x, PITCH.y);
  ctx.lineTo(PITCH_CENTER.x, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH_CENTER.x, PITCH_CENTER.y, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, goal boxes and arcs on both ends.
  for (const side of [0, 1]) {
    const left = side === 0;
    const boxW = 150;
    const boxH = 300;
    const goalW = 62;
    const goalH = GOAL.mouth + 44;
    const bx = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
    const gx = left ? PITCH.x : PITCH.x + PITCH.width - goalW;
    ctx.strokeRect(bx, PITCH_CENTER.y - boxH / 2, boxW, boxH);
    ctx.strokeRect(gx, PITCH_CENTER.y - goalH / 2, goalW, goalH);
    // Penalty spot and arc.
    const spotX = left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108;
    ctx.beginPath();
    ctx.arc(spotX, PITCH_CENTER.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (left) ctx.arc(spotX, PITCH_CENTER.y, 68, -Math.PI / 3.2, Math.PI / 3.2);
    else ctx.arc(spotX, PITCH_CENTER.y, 68, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  ctx.lineWidth = 2;
  for (const [cx, cy, a0] of [
    [PITCH.x, PITCH.y, 0],
    [PITCH.x + PITCH.width, PITCH.y, Math.PI / 2],
    [PITCH.x + PITCH.width, PITCH.y + PITCH.height, Math.PI],
    [PITCH.x, PITCH.y + PITCH.height, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawGoal(ctx, side) {
  // side: 'left' (blue's goal) or 'right' (red's goal). Net sits outside the line.
  const left = side === 'left';
  const mouthTop = PITCH_CENTER.y - GOAL.mouth / 2;
  const netX = left ? PITCH.x - GOAL.depth : PITCH.x + PITCH.width;
  const netW = GOAL.depth;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(netX, mouthTop, netW, GOAL.mouth);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= netW; gx += 8) {
    ctx.beginPath();
    ctx.moveTo(netX + gx, mouthTop);
    ctx.lineTo(netX + gx, mouthTop + GOAL.mouth);
    ctx.stroke();
  }
  for (let gy = 0; gy <= GOAL.mouth; gy += 10) {
    ctx.beginPath();
    ctx.moveTo(netX, mouthTop + gy);
    ctx.lineTo(netX + netW, mouthTop + gy);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.fillStyle = '#ffffff';
  const postX = left ? PITCH.x - GOAL.post : PITCH.x + PITCH.width;
  ctx.fillRect(postX, mouthTop - 4, GOAL.post, 8);
  ctx.fillRect(postX, mouthTop + GOAL.mouth - 4, GOAL.post, 8);
}

function drawPlayer(ctx, player, world, time, isControlled) {
  const team = TEAMS[player.team];
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + PLAYER_RADIUS - 2, PLAYER_RADIUS, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Controlled-player ring and marker.
  if (isControlled && world.phase === 'play') {
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, (PLAYER_RADIUS + 6) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - PLAYER_RADIUS - 16);
    ctx.lineTo(player.x - 7, player.y - PLAYER_RADIUS - 26);
    ctx.lineTo(player.x + 7, player.y - PLAYER_RADIUS - 26);
    ctx.closePath();
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.kitDark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Kit trim arc on the facing side.
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(player.x, player.y, PLAYER_RADIUS - 4, Math.atan2(player.faceY, player.faceX) - 0.9, Math.atan2(player.faceY, player.faceX) + 0.9);
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), player.x, player.y + 0.5);
  // Goalkeeper gloves: white cuffs.
  if (player.role === 'GK') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(player.x - 8, player.y + 8, 3.5, 0, Math.PI * 2);
    ctx.arc(player.x + 8, player.y + 8, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stamina bar under the controlled player.
  if (isControlled && world.phase === 'play') {
    const w = 40;
    const x = player.x - w / 2;
    const y = player.y + PLAYER_RADIUS + 8;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, w + 2, 7);
    ctx.fillStyle = player.stamina > 30 ? '#7CFC00' : '#ff5c5c';
    ctx.fillRect(x, y, w * clamp(player.stamina / 100, 0, 1), 5);
  }
}

function drawBall(ctx, ball, time) {
  // Motion trail when the ball is flying.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow shrinks as the ball rises.
  const shrink = clamp(1 - ball.z / 260, 0.45, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 5, BALL_RADIUS * shrink + 2, 4 * shrink + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height.
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 3.6, by - 2.4, 1.4, 0, Math.PI * 2);
  ctx.arc(ball.x + 3.8, by + 2.2, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawScoreboard(ctx, world) {
  // Top bar.
  ctx.fillStyle = '#0d1b2e';
  ctx.fillRect(0, 0, VIEW.width, 56);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚽ SOCCER STRIKE', 16, 29);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9fb6d8';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Ember Reds vs Tide Blues', VIEW.width - 16, 29);

  // Centre scoreboard panel.
  const pw = 460;
  const px = (VIEW.width - pw) / 2;
  ctx.fillStyle = '#132a4a';
  roundRect(ctx, px, 6, pw, 44, 8);
  ctx.fill();
  ctx.strokeStyle = '#2c4d7d';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ff6b5e';
  ctx.fillText('EMBER REDS', px + 128, 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6ea8ff';
  ctx.fillText('TIDE BLUES', px + pw - 128, 22);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`${world.score.red}  –  ${world.score.blue}`, px + pw / 2, 22);
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23f';
  const clockText = world.phase === 'title' ? '00:00' : matchClock(world);
  ctx.fillText(`${clockText}   ·   ${halfLabel(world)}`, px + pw / 2, 41);
}

function drawAim(ctx, world, mouse) {
  const ball = world.ball;
  if (world.phase !== 'play' || !ball.owner || ball.owner.team !== 'red') return;
  if (mouse.x < PITCH.x || mouse.x > PITCH.x + PITCH.width) return;
  if (mouse.y < PITCH.y || mouse.y > PITCH.y + PITCH.height) return;
  // Dotted aim line from the ball to the cursor, plus a target reticle.
  ctx.strokeStyle = 'rgba(255,210,63,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y);
  ctx.lineTo(mouse.x, mouse.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(mouse.x, mouse.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mouse.x - 14, mouse.y);
  ctx.lineTo(mouse.x - 5, mouse.y);
  ctx.moveTo(mouse.x + 5, mouse.y);
  ctx.lineTo(mouse.x + 14, mouse.y);
  ctx.moveTo(mouse.x, mouse.y - 14);
  ctx.lineTo(mouse.x, mouse.y - 5);
  ctx.moveTo(mouse.x, mouse.y + 5);
  ctx.lineTo(mouse.x, mouse.y + 14);
  ctx.stroke();
}

function drawConfetti(ctx, world) {
  for (const c of world.confetti) {
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, c.size, c.size * 0.6);
  }
}

function drawHint(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, VIEW.height - 24, VIEW.width, 24);
  ctx.fillStyle = '#dfe9f5';
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD / Arrows — move     ·     SPACE — pass     ·     CLICK — shoot at cursor     ·     SHIFT — sprint     ·     M — mute', VIEW.width / 2, VIEW.height - 12);
}

function bigBanner(ctx, title, sub, color) {
  ctx.fillStyle = 'rgba(6,12,24,0.55)';
  ctx.fillRect(0, 250, VIEW.width, 150);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(title, VIEW.width / 2, 305);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(sub, VIEW.width / 2, 360);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,16,10,0.72)';
  ctx.fillRect(0, 56, VIEW.width, VIEW.height - 56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 72px system-ui, sans-serif';
  ctx.fillText('SOCCER STRIKE', VIEW.width / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('Ember Reds  vs  Tide Blues', VIEW.width / 2, 272);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0f2';
  ctx.fillText('A fast 5-a-side match: pass, sprint, shoot — first to the final whistle wins.', VIEW.width / 2, 312);
  ctx.fillText('Two 45-minute halves in about three minutes of play.', VIEW.width / 2, 340);
  const blink = world.frozen || Math.sin(world.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('CLICK OR PRESS ANY KEY TO KICK OFF', VIEW.width / 2, 420);
  }
  ctx.fillStyle = '#9fb6d8';
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('WASD / Arrows move  ·  SPACE pass  ·  CLICK shoot at cursor  ·  SHIFT sprint', VIEW.width / 2, 480);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(6,12,24,0.78)';
  ctx.fillRect(0, 56, VIEW.width, VIEW.height - 56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW.width / 2, 220);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(`Ember Reds ${world.score.red}  –  ${world.score.blue} Tide Blues`, VIEW.width / 2, 300);
  let verdict;
  if (world.score.red > world.score.blue) verdict = 'Ember Reds take the match!';
  else if (world.score.blue > world.score.red) verdict = 'Tide Blues take the match!';
  else verdict = 'All square — honours shared.';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillStyle = '#cfe0f2';
  ctx.fillText(verdict, VIEW.width / 2, 350);
  const blink = world.frozen || Math.sin(world.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('PRESS R TO PLAY AGAIN', VIEW.width / 2, 420);
  }
}

export function render(ctx, world, mouse, controlled) {
  const time = world.time;
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#0d1b2e';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, world, time);
  drawPitch(ctx);
  drawGoal(ctx, 'left');
  drawGoal(ctx, 'right');
  // Players sorted so lower ones draw last (a touch of depth).
  const sorted = [...world.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, p, world, time, p === controlled);
  drawBall(ctx, world.ball, time);
  drawAim(ctx, world, mouse);
  drawConfetti(ctx, world);
  drawScoreboard(ctx, world);
  if (world.phase === 'play' || world.phase === 'celebrate') drawHint(ctx);
  if (world.phase === 'title') drawTitle(ctx, world);
  else if (world.phase === 'celebrate') bigBanner(ctx, 'GOAL!', world.goalMessage, '#ffd23f');
  else if (world.phase === 'halftime') {
    bigBanner(ctx, 'HALF TIME', `Ember Reds ${world.score.red} – ${world.score.blue} Tide Blues`, '#ffffff');
  } else if (world.phase === 'fulltime') drawFullTime(ctx, world);
}
