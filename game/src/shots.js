// The screenshot scenes behind ?shot=kickoff|attack|goal|fulltime. Each one
// plays the real rules forward from a fresh world, steered by a simple
// autopilot (chase the ball, pass to the open man, shoot when close), so the
// frame is what a short game really looks like and the same seed always
// gives the same frame. The goal scene keeps playing until RT 03 really
// scores; the full-time scene plays a whole match.

import { GOAL, PITCH, STEP, TEAMS } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL_HOME } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

const KICKOFF_SECONDS = 2;
const ATTACK_LIMIT_SECONDS = 110;
const GOAL_LIMIT_SECONDS = 115;
const MATCH_LIMIT_STEPS = 40000;

/** The demo pilot: one control object per step, same shape as keyboard input. */
function autopilot(state) {
  const ball = state.ball;
  const controlled = state.players[state.controlled];
  const carrier = ball.owner === -1 ? null : state.players[ball.owner];
  const goalX = TEAMS[0].attacksRight ? PITCH.right : PITCH.left;
  const control = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null };

  if (!controlled) return control;
  const distGoal = Math.hypot(goalX - controlled.x, (PITCH.top + PITCH.bottom) / 2 - controlled.y);

  if (carrier === controlled) {
    // With the ball: shoot when close and in front of the goal, pass when a
    // man is open ahead or a defender is right on top of us, else dribble
    // at the goal and sprint while the legs are fresh. Close means close:
    // from 300 px the keeper reads the far corner and dives; from inside
    // 220 he cannot get there.
    if (distGoal < 220 && Math.abs(controlled.y - (PITCH.top + PITCH.bottom) / 2) < GOAL.mouth / 2 + 40) {
      control.shoot = true;
      return control;
    }
    const nearestFoe = Math.min(
      ...state.players.filter((p) => p.team !== 0).map((p) => Math.hypot(p.x - controlled.x, p.y - controlled.y)),
    );
    // Dribble first: pass only when a defender is right on top of us, so
    // the attack actually carries the ball forward instead of ping-ponging.
    // (The containing defender shadows at ~45 px: that is pressure to run
    // through, not a reason to give the ball away.)
    if (state.possessionTime > 0.5 && nearestFoe < 35) {
      control.pass = true;
      return control;
    }
    const dirX = goalX - controlled.x;
    const dirY = (PITCH.top + PITCH.bottom) / 2 - controlled.y + (controlled.y > (PITCH.top + PITCH.bottom) / 2 ? -70 : 70);
    const length = Math.hypot(dirX, dirY) || 1;
    control.mx = dirX / length;
    control.my = dirY / length;
    control.sprint = controlled.stamina > 25;
    return control;
  }

  // Without the ball: run at it.
  const dx = ball.x - controlled.x;
  const dy = ball.y - controlled.y;
  const length = Math.hypot(dx, dy) || 1;
  control.mx = dx / length;
  control.my = dy / length;
  control.sprint = length > 160 && controlled.stamina > 30;
  return control;
}

function stepWorld(world, seconds) {
  const steps = Math.round(seconds / STEP);
  let events = 0;
  for (let index = 0; index < steps; index += 1) {
    events = world.step(STEP, autopilot(world.state));
    if (events & EVENT_FULLTIME) break;
  }
  return events;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best result to show. Unknown names stage the kick-off.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'attack') {
    // Play until RT 03 carries the ball deep into the RT 01 half, at least
    // 20 seconds into the match, so the frame reads as a real attack and
    // not the opening kick-off.
    for (let t = 0; t < ATTACK_LIMIT_SECONDS; t += STEP) {
      world.step(STEP, autopilot(world.state));
      const ball = world.state.ball;
      if (world.state.elapsed > 20 && ball.owner !== -1 && world.state.players[ball.owner].team === 0 && ball.x > 980) break;
      if (world.state.phase === 'fulltime') break;
    }
    stepWorld(world, 0.4);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'goal') {
    // Play until RT 03 really scores; if the pilot cannot finish, put the
    // ball on a real run at the goal and let physics do the rest.
    let scored = false;
    for (let t = 0; t < GOAL_LIMIT_SECONDS; t += STEP) {
      const events = world.step(STEP, autopilot(world.state));
      if (events & EVENT_GOAL_HOME) {
        scored = true;
        break;
      }
      if (world.state.phase === 'fulltime') break;
    }
    if (!scored) {
      // Wait out any goal celebration or kick-off pause first: while the
      // phase is not 'play' the ball does not move, and a restart would
      // wipe the placed ball back to the centre spot.
      for (let t = 0; t < 6 && world.state.phase !== 'play'; t += STEP) {
        world.step(STEP, autopilot(world.state));
      }
      // Fallback: put the ball on a real run at the far corner, close
      // enough that the keeper cannot get across in time, and let physics
      // do the rest — the goal is still a real one, not a painted frame.
      // Take the corner away from where the keeper stands: he guards the
      // ball's old side, and a ball placed on top of him would be trapped
      // before it ever reaches the line.
      const ball = world.state.ball;
      const midY = (PITCH.top + PITCH.bottom) / 2;
      const keeper = world.state.players.find((p) => p.team === 1 && p.role === 'keeper');
      const farSide = keeper && keeper.y > midY ? -1 : 1;
      ball.owner = -1;
      ball.x = PITCH.right - 40;
      ball.y = midY + farSide * 55;
      ball.z = 0;
      ball.vx = 700;
      ball.vy = 0;
      ball.vz = 150;
      ball.passTarget = -1;
      ball.releaseTimer = 0;
      for (let t = 0; t < 3; t += STEP) {
        const events = world.step(STEP, autopilot(world.state));
        if (events & EVENT_GOAL_HOME) {
          scored = true;
          break;
        }
      }
    }
    // Freeze the frame while the crowd is still celebrating: step only a
    // little, so the banner stays up and the ball stays in the net.
    if (scored) stepWorld(world, 0.6);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'fulltime') {
    // Play until the whistle, however many celebrations and kick-offs the
    // match holds: the step cap is generous on purpose, because goal
    // celebrations and kick-off pauses do not advance the match clock.
    for (let index = 0; index < MATCH_LIMIT_STEPS; index += 1) {
      const events = world.step(STEP, autopilot(world.state));
      if (events & EVENT_FULLTIME) break;
    }
    return { screen: SCREEN_OVER, best: 0 };
  }
  stepWorld(world, KICKOFF_SECONDS);
  return { screen: SCREEN_PLAY, best: 0 };
}
