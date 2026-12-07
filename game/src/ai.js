// Soccer Strike — team AI: pressing, marking, support runs and goalkeeping.
// Every non-controlled player gets a target point each think tick; world.js
// moves them toward it. Keepers are handled separately: they guard the line
// and rush the ball when a shot is coming in.

import { GOAL, PHYSICS, PITCH, PITCH_CENTER, clamp, distance } from './config.js';

function attackDir(team) {
  return team === 'red' ? 1 : -1;
}

function ownGoalX(team) {
  // The goal this team defends.
  return team === 'red' ? PITCH.x : PITCH.x + PITCH.width;
}

function homeOf(player) {
  return { x: player.homeX, y: player.homeY };
}

// Shift a formation anchor toward the ball: the team shape slides as a unit
// instead of everyone chasing, which keeps the game readable.
function shiftedHome(player, ball) {
  const home = homeOf(player);
  const dir = attackDir(player.team);
  const pull = 0.35;
  const bx = clamp(
    home.x + (ball.x - PITCH_CENTER.x) * pull * 0.55,
    PITCH.x + 30,
    PITCH.x + PITCH.width - 30,
  );
  const by = clamp(
    home.y + (ball.y - PITCH_CENTER.y) * pull * 0.6,
    PITCH.y + 30,
    PITCH.y + PITCH.height - 30,
  );
  // Forwards push up when their team has the ball.
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  const push = teamHasBall && player.role !== 'GK' ? 90 * dir : 0;
  return { x: clamp(bx + push, PITCH.x + 24, PITCH.x + PITCH.width - 24), y: by };
}

function thinkKeeper(world, keeper) {
  const ball = world.ball;
  const goalX = ownGoalX(keeper.team);
  const dir = keeper.team === 'red' ? 1 : -1; // stand just inside the line
  const lineX = goalX + dir * 22;
  const ballComing = ball.owner
    ? ball.owner.team !== keeper.team
    : (keeper.team === 'red' ? ball.vx < -260 : ball.vx > 260);
  const nearGoal = distance(ball.x, ball.y, goalX, PITCH_CENTER.y) < 300;
  if (ballComing && nearGoal && ball.z < 40) {
    // Rush the shot: meet the ball a step off the line.
    keeper.aiTargetX = clamp(ball.x + dir * 10, PITCH.x - 10, PITCH.x + PITCH.width + 10);
    keeper.aiTargetY = clamp(ball.y, PITCH_CENTER.y - GOAL.mouth / 2 - 10, PITCH_CENTER.y + GOAL.mouth / 2 + 10);
  } else {
    // Shuffle along the line, tracking the ball's angle.
    const t = clamp((ball.y - PITCH_CENTER.y) / (PITCH.height / 2), -1, 1);
    keeper.aiTargetX = lineX;
    keeper.aiTargetY = PITCH_CENTER.y + t * (GOAL.mouth / 2 - 6);
  }
}

function thinkOutfield(world, player) {
  const ball = world.ball;
  const mates = world.players.filter((p) => p.team === player.team && p !== player);
  const foes = world.players.filter((p) => p.team !== player.team);
  const ourBall = ball.owner && ball.owner.team === player.team;
  const theirBall = ball.owner && ball.owner.team !== player.team;

  if (player.role === 'GK') {
    thinkKeeper(world, player);
    return;
  }

  // Who on our team is closest to the ball? Only they press when we defend.
  let closestMate = player;
  let closestD = distance(player.x, player.y, ball.x, ball.y);
  for (const m of mates) {
    const d = distance(m.x, m.y, ball.x, ball.y);
    if (d < closestD) {
      closestD = d;
      closestMate = m;
    }
  }

  if (!ball.owner) {
    // Loose ball: the nearest player of each team chases, the rest hold shape.
    if (closestMate === player) {
      player.aiTargetX = ball.x;
      player.aiTargetY = ball.y;
    } else {
      const home = shiftedHome(player, ball);
      player.aiTargetX = home.x;
      player.aiTargetY = home.y;
    }
    return;
  }

  if (theirBall) {
    if (closestMate === player) {
      // Press the carrier, aiming a step ahead to cut the dribble off.
      const carrier = ball.owner;
      player.aiTargetX = carrier.x + carrier.vx * 0.12;
      player.aiTargetY = carrier.y + carrier.vy * 0.12;
    } else {
      // Second defender goalside: between the ball and our goal.
      const goalX = ownGoalX(player.team);
      const gx = goalX + attackDir(player.team) * 0;
      player.aiTargetX = clamp(ball.x + (gx - ball.x) * 0.25, PITCH.x + 20, PITCH.x + PITCH.width - 20);
      player.aiTargetY = clamp(ball.y + (PITCH_CENTER.y - ball.y) * 0.25, PITCH.y + 20, PITCH.y + PITCH.height - 20);
    }
    return;
  }

  if (ourBall) {
    if (ball.owner === player) {
      // With the ball (AI carrier): dribble upfield, veer away from the nearest foe.
      const foe = foes.reduce((a, b) =>
        distance(a.x, a.y, player.x, player.y) < distance(b.x, b.y, player.x, player.y) ? a : b,
      );
      const dir = attackDir(player.team);
      let tx = player.x + dir * 220;
      let ty = player.y;
      if (distance(foe.x, foe.y, player.x, player.y) < 90) {
        ty += player.y < foe.y ? -90 : 90;
      }
      player.aiTargetX = clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20);
      player.aiTargetY = clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20);
    } else {
      // Support: find space ahead of the ball, spread from teammates.
      const home = shiftedHome(player, ball);
      const dir = attackDir(player.team);
      player.aiTargetX = clamp(home.x + dir * 60, PITCH.x + 24, PITCH.x + PITCH.width - 24);
      player.aiTargetY = home.y;
    }
  }
}

// Decide whether an AI carrier should pass or shoot right now.
export function decideWithBall(world, player) {
  const ball = world.ball;
  if (ball.owner !== player) return null;
  const dir = attackDir(player.team);
  const goalX = player.team === 'red' ? PITCH.x + PITCH.width : PITCH.x;
  const goalDist = distance(player.x, player.y, goalX, PITCH_CENTER.y);
  const foes = world.players.filter((p) => p.team !== player.team);
  const nearestFoe = Math.min(...foes.map((p) => distance(p.x, p.y, player.x, player.y)));
  // Shoot when close to goal with a lane, or when a defender is on top of us.
  if (goalDist < 330 && nearestFoe < 70) return { action: 'shoot', x: goalX, y: PITCH_CENTER.y + (Math.random() - 0.5) * 90 };
  if (goalDist < 210 && Math.random() < 0.6) return { action: 'shoot', x: goalX, y: PITCH_CENTER.y + (Math.random() - 0.5) * 100 };
  // Pass when pressed, or sometimes to keep the move flowing.
  if (nearestFoe < 46) return { action: 'pass' };
  if (Math.random() < 0.012) return { action: 'pass' };
  return null;
}

export function updateAI(world, dt, controlled) {
  for (const player of world.players) {
    if (player === controlled) continue;
    player.aiThinkAt -= dt;
    if (player.aiThinkAt <= 0) {
      player.aiThinkAt = 0.12 + Math.random() * 0.08;
      thinkOutfield(world, player);
    }
  }
}
