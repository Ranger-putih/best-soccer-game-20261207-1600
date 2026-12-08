// The game's rules and state, with no drawing and no browser in it: two teams
// of five on a village pitch, a ball with height (lobbed shots rise and fall),
// passing, shooting, sprint stamina, keeper and outfield AI, a match clock
// that runs to full time, and a crowd that erupts when the ball crosses the
// line. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens.

import { BALL, GOAL, GOAL_CELEBRATION, KICKOFF_PAUSE, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';
import { pick, range } from './random.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_PASS = 8;
export const EVENT_SHOT = 16;
export const EVENT_KICKOFF = 32;

const CROSSBAR = 62;
const CROWD_ROWS = 3;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Formation spots, in "attacking right" coordinates; mirrored for the away team. The lane (top or bottom) comes from the shirt number, so the two defenders and the two forwards split across the pitch instead of bunching on one side. */
function formationSpot(team, role, number) {
  const midY = (PITCH.top + PITCH.bottom) / 2;
  const half = (PITCH.bottom - PITCH.top) / 2;
  const lane = number % 2 === 0 ? -1 : 1;
  if (role === 'keeper') return { x: PITCH.left + 34, y: midY };
  if (role === 'defender') return { x: PITCH.left + 190, y: midY + lane * half * 0.62 };
  return { x: PITCH.left + (PITCH.right - PITCH.left) * 0.58, y: midY + lane * half * 0.45 };
}

export function createWorld(random) {
  const players = [];
  for (const team of TEAMS) {
    team.players.forEach((info, index) => {
      const spot = formationSpot(team, info.role, info.number);
      const x = team.attacksRight ? spot.x : PITCH.right - (spot.x - PITCH.left);
      players.push({
        team: team.id,
        name: info.name,
        number: info.number,
        role: info.role,
        x,
        y: spot.y,
        homeX: x,
        homeY: spot.y,
        vx: 0,
        vy: 0,
        face: team.attacksRight ? 0 : Math.PI,
        stamina: PLAYER.staminaMax,
        controlled: false,
      });
    });
  }

  // The crowd ringing the pitch: fixed seats, random shirts, one jump phase each.
  const crowd = [];
  const shirts = ['#f2c94c', '#e8e8e8', '#7ec8f2', '#f28bb1', '#9be08a', '#e07840', '#c9a7f2'];
  for (let row = 0; row < CROWD_ROWS; row += 1) {
    for (let x = PITCH.left - 30; x <= PITCH.right + 30; x += 26) {
      crowd.push({ x, y: PITCH.top - 34 - row * 18, shirt: pick(random, shirts), phase: random() * Math.PI * 2 });
      crowd.push({ x, y: PITCH.bottom + 44 + row * 18, shirt: pick(random, shirts), phase: random() * Math.PI * 2 });
    }
  }

  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, passTarget: -1, releaseTimer: 0 };
  const state = {
    players,
    ball,
    crowd,
    score: [0, 0],
    elapsed: 0,
    phase: 'kickoff',
    phaseTimer: KICKOFF_PAUSE,
    excitement: 0,
    lastGoal: -1,
    goalScorer: '',
    controlled: 3,
    passes: 0,
    shots: 0,
    shotsOnTarget: 0,
    /** Seconds the current carrier has held the ball: a fresh trap cannot be tackled. */
    possessionTime: 0,
  };

  function midY() {
    return (PITCH.top + PITCH.bottom) / 2;
  }

  function goalCentreX(team) {
    return TEAMS[team].attacksRight ? PITCH.right : PITCH.left;
  }

  function resetPositions(kickoffTeam) {
    for (const player of players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.face = TEAMS[player.team].attacksRight ? 0 : Math.PI;
      player.stamina = PLAYER.staminaMax;
    }
    ball.x = (PITCH.left + PITCH.right) / 2;
    ball.y = midY();
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.passTarget = -1;
    ball.releaseTimer = 0;
    // The team that conceded kicks off: a forward takes the ball at the spot.
    const kicker = players.find((p) => p.team === kickoffTeam && p.role === 'forward');
    ball.owner = players.indexOf(kicker);
    state.possessionTime = 0;
    kicker.x = ball.x - (TEAMS[kickoffTeam].attacksRight ? 24 : -24);
    kicker.y = ball.y;
    state.phase = 'kickoff';
    state.phaseTimer = KICKOFF_PAUSE;
  }

  function reset() {
    state.score = [0, 0];
    state.elapsed = 0;
    state.excitement = 0;
    state.lastGoal = -1;
    state.goalScorer = '';
    state.passes = 0;
    state.shots = 0;
    state.shotsOnTarget = 0;
    resetPositions(0);
  }

  /** The match clock as minutes and seconds of a 90-minute game. */
  function clock() {
    const total = Math.min(90 * 60, Math.floor((state.elapsed / MATCH_SECONDS) * 90 * 60));
    return { minutes: Math.floor(total / 60), seconds: total % 60 };
  }

  function nearestOpponent(player, team) {
    let best = Infinity;
    for (const other of players) {
      if (other.team === team) continue;
      best = Math.min(best, distance(player.x, player.y, other.x, other.y));
    }
    return best;
  }

  /** Pick the best pass receiver: forward, in the wanted direction, with space. */
  function chooseReceiver(carrier, dirX, dirY) {
    let best = -1;
    let bestScore = -Infinity;
    players.forEach((mate, index) => {
      if (mate.team !== carrier.team || index === players.indexOf(carrier)) return;
      const dx = mate.x - carrier.x;
      const dy = mate.y - carrier.y;
      const dist = Math.hypot(dx, dy) || 1;
      const alignment = (dx * dirX + dy * dirY) / dist;
      const space = nearestOpponent(mate, mate.team);
      const forward = TEAMS[mate.team].attacksRight ? dx : -dx;
      const score = alignment * 2 + space / 120 + forward / 400 - dist / 900;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    });
    return best;
  }

  function passBall(carrier, targetPoint) {
    let receiver = -1;
    let tx;
    let ty;
    if (targetPoint) {
      tx = targetPoint.x;
      ty = targetPoint.y;
      // The teammate nearest the clicked spot receives it.
      let bestDist = Infinity;
      players.forEach((mate, index) => {
        if (mate.team !== carrier.team || index === players.indexOf(carrier)) return;
        const d = distance(tx, ty, mate.x, mate.y);
        if (d < bestDist) {
          bestDist = d;
          receiver = index;
        }
      });
    } else {
      const dirX = Math.cos(carrier.face);
      const dirY = Math.sin(carrier.face);
      receiver = chooseReceiver(carrier, dirX, dirY);
      if (receiver === -1) return 0;
      tx = players[receiver].x;
      ty = players[receiver].y;
    }
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / dist) * BALL.passSpeed;
    ball.vy = (dy / dist) * BALL.passSpeed;
    ball.vz = 26;
    ball.owner = -1;
    ball.passTarget = receiver;
    ball.releaseTimer = 0.18;
    state.passes += 1;
    return EVENT_PASS;
  }

  function shootBall(carrier) {
    const goalX = goalCentreX(carrier.team);
    // Aim at the far corner: the keeper guards the shooter's side of the
    // goal, so a shot across him to the opposite post beats the parry.
    const side = carrier.y >= midY() ? -1 : 1;
    const aimY = midY() + side * (GOAL.mouth / 2 - 14);
    // Aim from the carrier, not from the ball: the ball sits a step ahead of
    // his foot, and from point-blank range that offset would turn the shot
    // sideways instead of at the goal.
    const dx = goalX - carrier.x;
    const dy = aimY - carrier.y;
    const dist = Math.hypot(dx, dy) || 1;
    // A longer shot rises higher: the ball has to travel, so it climbs — and
    // it must still be in the air when it reaches the keeper, or the shot is
    // trapped before it ever reaches the line.
    const lift = BALL.shootLift * clamp(dist / 700, 0.6, 1);
    ball.vx = (dx / dist) * BALL.shootSpeed;
    ball.vy = (dy / dist) * BALL.shootSpeed;
    ball.vz = lift;
    ball.owner = -1;
    ball.passTarget = -1;
    ball.releaseTimer = 0.18;
    state.shots += 1;
    return EVENT_SHOT;
  }

  /** Where a player wants to be, given the ball and who owns it. */
  function desiredSpot(player) {
    const myGoalX = TEAMS[player.team].attacksRight ? PITCH.left : PITCH.right;
    const theirGoalX = goalCentreX(player.team);
    const hasBall = ball.owner !== -1 && players[ball.owner].team === player.team;
    const chasing = ball.owner === -1 || players[ball.owner].team !== player.team;

    // The AI carrier dribbles at the goal, picking a side, instead of
    // holding a support shape: that is how the away team attacks. (A keeper
    // never does this: he holds his ground and distributes.)
    if (ball.owner !== -1 && players[ball.owner] === player && player.role !== 'keeper') {
      return { x: theirGoalX, y: midY() + (player.number % 2 === 0 ? -50 : 50), sprint: false };
    }

    // A pass is coming to me: meet the ball, do not hold my shape.
    if (ball.passTarget !== -1 && players[ball.passTarget] === player) {
      return { x: ball.x, y: ball.y, sprint: true };
    }

    if (player.role === 'keeper') {
      // Stand on the line between the ball and the middle of my goal.
      const guardX = myGoalX + (TEAMS[player.team].attacksRight ? 26 : -26);
      const guardY = midY() + (ball.y - midY()) * 0.3;
      // A shot flying at my goal: dive for where it will cross the line —
      // at a run, not a sprint, because a keeper reacts a beat late and
      // cannot cover the whole mouth. The far corner stays open.
      if (ball.owner === -1 && Math.abs(ball.vx) > 300 && (myGoalX - ball.x) * ball.vx > 0) {
        const timeToLine = (myGoalX - ball.x) / ball.vx;
        const crossY = clamp(ball.y + ball.vy * timeToLine, midY() - GOAL.mouth / 2, midY() + GOAL.mouth / 2);
        return { x: guardX, y: crossY, sprint: false };
      }
      // Rush out when a loose ball rolls close to my box.
      if (ball.owner === -1 && Math.abs(ball.x - myGoalX) < 190 && Math.abs(ball.y - midY()) < 130) {
        return { x: ball.x, y: ball.y, sprint: true };
      }
      return { x: guardX, y: guardY, sprint: false };
    }

    if (hasBall) {
      // Support the carrier from real positions, not clustered on the ball:
      // defenders hold our own third in their lanes, forwards push up near
      // the opponent's box in theirs, so a pass goes somewhere with room.
      const attacksRight = TEAMS[player.team].attacksRight;
      if (player.role === 'defender') {
        return { x: attacksRight ? PITCH.left + 220 : PITCH.right - 220, y: player.homeY, sprint: false };
      }
      return {
        x: attacksRight ? PITCH.right - 280 : PITCH.left + 280,
        y: player.homeY,
        sprint: false,
      };
    }
    if (chasing) {
      // The closest outfielder contains the carrier: hold a goal-side spot
      // just off the ball, so the carrier can be tackled when he dribbles
      // into the defender, but is not swarmed the instant he touches it.
      let closest = null;
      let closestDist = Infinity;
      for (const mate of players) {
        if (mate.team !== player.team || mate.role === 'keeper') continue;
        const d = distance(mate.x, mate.y, ball.x, ball.y);
        if (d < closestDist) {
          closestDist = d;
          closest = mate;
        }
      }
      if (closest === player) {
        // A loose ball is chased and trapped; a carrier is contained from
        // the goal side instead of swarmed — close up in the final third,
        // where a duel is due, looser further out, where the carrier should
        // be allowed to carry the ball forward. Keep up when the carrier
        // sprints, or he runs straight past the press.
        if (ball.owner === -1) return { x: ball.x, y: ball.y, sprint: closestDist < 320 };
        const nearGoal = Math.abs(ball.x - myGoalX) < 350;
        const holdOff = nearGoal ? 26 : 40;
        const toGoal = Math.hypot(myGoalX - ball.x, midY() - ball.y) || 1;
        return {
          x: ball.x + ((myGoalX - ball.x) / toGoal) * holdOff,
          y: ball.y + ((midY() - ball.y) / toGoal) * holdOff,
          sprint: closestDist < 220,
        };
      }
      // The rest hold a goal-side shape in their own lanes, spread across
      // the pitch, so the carrier is pressed by one man, not swarmed by four.
      return {
        x: clamp(myGoalX + (ball.x - myGoalX) * 0.5, PITCH.left + 30, PITCH.right - 30),
        y: clamp(player.homeY, PITCH.top + 30, PITCH.bottom - 30),
        sprint: false,
      };
    }
    // My team has the ball but I am not the carrier: hold my attacking shape.
    return { x: player.homeX + (TEAMS[player.team].attacksRight ? 90 : -90), y: player.homeY, sprint: false };
  }

  function movePlayer(player, dt, wantX, wantY, sprinting) {
    const dx = wantX - player.x;
    const dy = wantY - player.y;
    const dist = Math.hypot(dx, dy);
    const canSprint = sprinting && player.stamina > PLAYER.sprintFloor;
    const speed = canSprint ? PLAYER.sprint : PLAYER.walk;
    if (canSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    if (dist > 6) {
      const vx = (dx / dist) * speed;
      const vy = (dy / dist) * speed;
      player.vx += (vx - player.vx) * Math.min(1, (PLAYER.accel / speed) * dt);
      player.vy += (vy - player.vy) * Math.min(1, (PLAYER.accel / speed) * dt);
      player.face = Math.atan2(vy, vx);
    } else {
      player.vx *= PLAYER.friction;
      player.vy *= PLAYER.friction;
    }
    player.x = clamp(player.x + player.vx * dt, PITCH.left + 8, PITCH.right - 8);
    player.y = clamp(player.y + player.vy * dt, PITCH.top + 8, PITCH.bottom - 8);
  }

  function tryTrap(playerIndex) {
    const player = players[playerIndex];
    // A just-released ball cannot be trapped yet: it has to leave the foot
    // first, or the shooter would catch his own shot.
    if (ball.releaseTimer > 0) return false;
    if (ball.z > BALL.catchHeight) return false;
    if (distance(player.x, player.y, ball.x, ball.y) > PLAYER.radius + BALL.radius + 6) return false;
    // A pass finds its receiver; a loose ball is won by whoever gets there.
    if (ball.passTarget !== -1 && ball.passTarget !== playerIndex) return false;
    ball.owner = playerIndex;
    ball.passTarget = -1;
    state.possessionTime = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return true;
  }

  /** A goal when the ball's leading edge crosses the goal line inside the
   * mouth and under the crossbar. The edge matters: the line is the goal,
   * and the ball must be allowed to cross it before any wall clamp. */
  function checkGoal() {
    const inMouth = Math.abs(ball.y - midY()) < GOAL.mouth / 2 && ball.z < CROSSBAR;
    if (ball.x - BALL.radius <= PITCH.left && inMouth) return 1; // into the left goal: away scores
    if (ball.x + BALL.radius >= PITCH.right && inMouth) return 0; // into the right goal: home scores
    return -1;
  }

  /** Record a goal: score, celebration, and the restart that follows it. */
  function registerGoal(team) {
    state.score[team] += 1;
    state.lastGoal = team;
    state.goalScorer = team === 0 ? 'RT 03' : 'RT 01';
    state.excitement = 1;
    state.phase = 'goal';
    state.phaseTimer = GOAL_CELEBRATION;
    return team === 0 ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }

  /**
   * One fixed step. `control` is the human input for this step:
   * { mx, my, sprint, pass, shoot, passTarget } — the demo autopilot builds the
   * same object. Returns event flags.
   */
  function step(dt, control) {
    let events = 0;
    state.excitement = Math.max(0, state.excitement - dt * 0.25);

    if (state.phase === 'fulltime') return events;

    if (state.phase === 'kickoff') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'play';
        events |= EVENT_KICKOFF;
      }
      return events;
    }

    if (state.phase === 'goal') {
      state.phaseTimer -= dt;
      // The ball stays in the net while the crowd celebrates.
      if (state.phaseTimer <= 0) {
        resetPositions(1 - state.lastGoal);
        state.lastGoal = -1;
      }
      return events;
    }

    // --- play ---
    state.elapsed += dt;
    if (state.elapsed >= MATCH_SECONDS) {
      state.elapsed = MATCH_SECONDS;
      state.phase = 'fulltime';
      return EVENT_FULLTIME;
    }

    const carrier = ball.owner === -1 ? null : players[ball.owner];

    // The human controls the carrier, or the home outfielder nearest the ball.
    let controlled = state.controlled;
    if (carrier && carrier.team === 0) controlled = ball.owner;
    else if (!carrier || carrier.team !== 0) {
      let best = -1;
      let bestDist = Infinity;
      players.forEach((player, index) => {
        if (player.team !== 0 || player.role === 'keeper') return;
        const d = distance(player.x, player.y, ball.x, ball.y);
        if (d < bestDist) {
          bestDist = d;
          best = index;
        }
      });
      controlled = best;
    }
    state.controlled = controlled;

    // Move every player: the human one from input, the rest from AI.
    players.forEach((player, index) => {
      if (index === controlled && state.phase === 'play') {
        const tx = player.x + control.mx * 60;
        const ty = player.y + control.my * 60;
        movePlayer(player, dt, tx, ty, control.sprint);
        if (control.mx !== 0 || control.my !== 0) player.face = Math.atan2(control.my, control.mx);
      } else {
        const spot = desiredSpot(player);
        movePlayer(player, dt, spot.x, spot.y, spot.sprint);
      }
    });

    // Human actions with the ball. A shot needs a settled touch first, so a
    // rebound cannot be volleyed back in the same instant it is trapped.
    if (carrier && players.indexOf(carrier) === controlled) {
      if (control.shoot && state.possessionTime > 0.4) events |= shootBall(carrier);
      else if (control.pass) events |= passBall(carrier, control.passTarget);
    }

    // The AI carrier decides for itself: a keeper who wins the ball
    // distributes it upfield, a forward close to goal shoots, and a pressed
    // carrier passes to the open man instead of dribbling into trouble.
    const aiCarrier = carrier && players.indexOf(carrier) !== controlled ? carrier : null;
    if (aiCarrier) {
      const goalX = goalCentreX(aiCarrier.team);
      const distGoal = Math.hypot(goalX - aiCarrier.x, midY() - aiCarrier.y);
      if (aiCarrier.role === 'keeper' && state.possessionTime > 0.7) events |= passBall(aiCarrier, null);
      // Shoot only from in front of the goal and close enough that the
      // keeper cannot read the far corner and dive across in time.
      else if (distGoal < 240 && state.possessionTime > 0.4 && Math.abs(aiCarrier.y - midY()) < GOAL.mouth / 2 + 40) events |= shootBall(aiCarrier);
      else if (state.possessionTime > 0.9 && nearestOpponent(aiCarrier, aiCarrier.team) < 55) events |= passBall(aiCarrier, null);
    }

    // The ball: dribble with its owner, or fly free.
    if (ball.owner !== -1) {
      const owner = players[ball.owner];
      ball.x = owner.x + Math.cos(owner.face) * BALL.dribbleOffset;
      ball.y = owner.y + Math.sin(owner.face) * BALL.dribbleOffset;
      ball.z = 0;
      // A carrier who walks the ball over the line scores, just like a shot.
      const walkedIn = checkGoal();
      if (walkedIn !== -1) return registerGoal(walkedIn);
    } else {
      if (ball.releaseTimer > 0) ball.releaseTimer -= dt;
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.z += ball.vz * dt;
      ball.vz -= BALL.gravity * dt;
      const friction = ball.z > 2 ? BALL.airFriction : BALL.friction;
      ball.vx *= friction;
      ball.vy *= friction;
      if (ball.z < 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.35 : 0;
      }
      // Off the side lines the ball stays in play (village rules); off the goal
      // line outside the mouth it bounces back off an invisible board.
      if (ball.y < PITCH.top + BALL.radius) {
        ball.y = PITCH.top + BALL.radius;
        ball.vy = Math.abs(ball.vy) * 0.6;
      }
      if (ball.y > PITCH.bottom - BALL.radius) {
        ball.y = PITCH.bottom - BALL.radius;
        ball.vy = -Math.abs(ball.vy) * 0.6;
      }
      const goal = checkGoal();
      if (goal !== -1) {
        if (goal === 0) state.shotsOnTarget += 1;
        return registerGoal(goal);
      }
      // A keeper beaten for position can still parry a low ball that comes
      // within reach: the save is a deflection, not a trap, so a well-placed
      // shot into the corner still scores. Only a ball still on the pitch
      // side of the keeper can be parried — one already past him is a goal.
      for (const keeper of players) {
        if (keeper.role !== 'keeper') continue;
        const pitchSide = TEAMS[keeper.team].attacksRight ? ball.x > keeper.x : ball.x < keeper.x;
        if (pitchSide && ball.z < 45 && distance(keeper.x, keeper.y, ball.x, ball.y) < 26) {
          // Parry it wide and back out of the box, not straight back to the
          // forwards waiting for the rebound.
          ball.vx = -ball.vx * 0.6;
          ball.vy = (ball.y < midY() ? -1 : 1) * 420;
          ball.vz = 130;
          ball.passTarget = -1;
          break;
        }
      }
      if (ball.x < PITCH.left + BALL.radius) {
        ball.x = PITCH.left + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.6;
      }
      if (ball.x > PITCH.right - BALL.radius) {
        ball.x = PITCH.right - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.6;
      }
      // Someone traps the loose ball.
      for (let index = 0; index < players.length; index += 1) {
        if (tryTrap(index)) break;
      }
    }

    // A tackle: an opponent shoulder-to-shoulder with the carrier wins it —
    // but not in the first half-second after a trap, and not every time at
    // once, so dribbling and shielding are real options.
    if (ball.owner !== -1) {
      state.possessionTime += dt;
      const owner = players[ball.owner];
      if (state.possessionTime > 0.6) {
        for (let index = 0; index < players.length; index += 1) {
          const other = players[index];
          if (other.team === owner.team || index === ball.owner) continue;
          if (distance(other.x, other.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 2 && random() < 1.5 * dt) {
            ball.owner = index;
            ball.passTarget = -1;
            state.possessionTime = 0;
            break;
          }
        }
      }
    }

    return events;
  }

  reset();
  return { state, reset, resetPositions, step, clock };
}
