// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full-time.
//
// ?seed=N fixes the match. ?shot=kickoff|attack|goal|fulltime (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 plays a whole match with
// the demo pilot and writes the result into #testout, so a headless browser
// can prove the match can be played and can end.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL_AWAY, EVENT_GOAL_HOME } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best result lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.clock = world.clock();
  // Paint synchronously, twice, and flag readiness at once: a headless
  // screenshot must not depend on requestAnimationFrame timing.
  renderer.draw(world.state, scene.screen, scene.best, 1);
  renderer.draw(world.state, scene.screen, scene.best, 1);
  window.__shotReady = true;
}

/** Play a full match with the demo pilot and report it for headless checks. */
function runSelftest() {
  const out = document.getElementById('testout');
  const log = [];
  let goals = 0;
  let steps = 0;
  // Drive the same loop a human would: kick-off, then play until full time.
  // A full match is 120 s = 7200 steps, plus kick-off and goal pauses.
  while (steps < 20000 && world.state.phase !== 'fulltime') {
    // Steer the controlled player at the ball, pass when a man is ahead,
    // shoot when close — the same pilot the screenshot scenes use.
    const state = world.state;
    const ball = state.ball;
    const controlled = state.players[state.controlled];
    const control = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null };
    if (controlled) {
      const carrier = ball.owner === -1 ? null : state.players[ball.owner];
      if (carrier === controlled) {
        const goalX = 1204;
        const dist = Math.hypot(goalX - controlled.x, 360 - controlled.y);
        if (dist < 300 && Math.abs(controlled.y - 360) < 115) control.shoot = true;
        else {
          const dx = goalX - controlled.x;
          const dy = 360 - controlled.y;
          const len = Math.hypot(dx, dy) || 1;
          control.mx = dx / len;
          control.my = dy / len;
          control.sprint = controlled.stamina > 40;
          const nearestFoe = Math.min(...state.players.filter((q) => q.team !== 0).map((q) => Math.hypot(q.x - controlled.x, q.y - controlled.y)));
          if (state.possessionTime > 0.5 && nearestFoe < 35) control.pass = true;
        }
      } else {
        const dx = ball.x - controlled.x;
        const dy = ball.y - controlled.y;
        const len = Math.hypot(dx, dy) || 1;
        control.mx = dx / len;
        control.my = dy / len;
        control.sprint = len > 150;
      }
    }
    const events = world.step(STEP, control);
    if (events & EVENT_GOAL_HOME) {
      goals += 1;
      log.push(`goal home ${state.score[0]}-${state.score[1]} at ${state.elapsed.toFixed(1)}s`);
    }
    if (events & EVENT_GOAL_AWAY) {
      goals += 1;
      log.push(`goal away ${state.score[0]}-${state.score[1]} at ${state.elapsed.toFixed(1)}s`);
    }
    if (events & EVENT_FULLTIME) log.push('fulltime');
    steps += 1;
  }
  const state = world.state;
  world.state.clock = world.clock();
  renderer.draw(state, state.phase === 'fulltime' ? SCREEN_OVER : SCREEN_PLAY, 0, 1);
  const result = [
    `SELFTEST phase=${state.phase} score=${state.score[0]}-${state.score[1]}`,
    `elapsed=${state.elapsed.toFixed(1)} steps=${steps} goals=${goals} passes=${state.passes} shots=${state.shots}`,
    ...log,
  ].join('\n');
  out.textContent = result;
  document.title = result.split('\n')[0];
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick-off. RT 03 melawan RT 01.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = world.state.score[0] - world.state.score[1];
    if (result > 0) {
      best += 1;
      saveBest(best);
    }
    announce(`Full-time. RT 03 ${world.state.score[0]}, RT 01 ${world.state.score[1]}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Main lagi.');
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) return;
    const move = input.move();
    const control = {
      mx: move.x,
      my: move.y,
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: Boolean(actions & ACTION_SHOOT),
      passTarget: actions & ACTION_PASS ? input.pointerTarget() : null,
    };
    const events = world.step(STEP, control);
    if (events & EVENT_FULLTIME) endGame();
    else if (events & EVENT_GOAL_HOME) announce(`Gol! RT 03 ${world.state.score[0]} - ${world.state.score[1]} RT 01.`);
    else if (events & EVENT_GOAL_AWAY) announce(`Gol RT 01. RT 03 ${world.state.score[0]} - ${world.state.score[1]} RT 01.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Take the one-shot presses once per frame: handleActions and step share
    // them, so a pass or a shot is never eaten by the screen handler.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    world.state.clock = world.clock();
    renderer.draw(world.state, screen, best, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('Tarkam: RT 03 melawan RT 01. Tekan Spasi atau klik untuk kick-off.');
  requestAnimationFrame(frame);
}

if (selftest) runSelftest();
else if (shot) runShot(shot);
else runGame();
