// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. The scene is a night match on a village
// pitch: floodlit grass with mowing stripes and white markings, two goals
// with nets, stands full of spectators on both long sides, and a scoreboard
// that always shows the teams, the score and the match clock.

import { BALL, FIELD, FONT, GOAL, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const STRIPES = 12;

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const bestLabel = cachedLabel('Kemenangan RT 03: ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawCrowd(state, time) {
    const jump = state.excitement;
    for (const fan of state.crowd) {
      const lift = jump > 0.05 ? Math.abs(Math.sin(time * 9 + fan.phase)) * 14 * jump : Math.sin(time * 1.4 + fan.phase) * 1.5;
      // The front row of each stand — the row nearest the pitch — is drawn
      // as little figures (head + shoulders); the rows behind stay dots, so
      // the stands keep their depth without turning into noise.
      const frontRow =
        (fan.y < PITCH.top && fan.y > PITCH.top - 50) || (fan.y > PITCH.bottom && fan.y < PITCH.bottom + 60);
      const fy = fan.y - lift;
      if (frontRow) {
        // Shoulders in the fan's shirt colour.
        context.fillStyle = fan.shirt;
        context.beginPath();
        context.ellipse(fan.x, fy + 4, 7.5, 5, 0, 0, Math.PI * 2);
        context.fill();
        // Head with a cap of hair.
        context.fillStyle = '#e8b98a';
        context.beginPath();
        context.arc(fan.x, fy - 4, 4.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#2b2118';
        context.beginPath();
        context.arc(fan.x, fy - 5, 4.5, Math.PI, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(0,0,0,0.25)';
        context.fillRect(fan.x - 6, fy + 8, 12, 3);
        continue;
      }
      context.fillStyle = fan.shirt;
      context.beginPath();
      context.arc(fan.x, fy, 7, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.fillRect(fan.x - 6, fy + 6, 12, 3);
    }
  }

  function drawPitch() {
    // Stands and floodlight glow.
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const glow = context.createRadialGradient(200, 40, 10, 200, 40, 320);
    glow.addColorStop(0, 'rgba(255,244,190,0.20)');
    glow.addColorStop(1, 'rgba(255,244,190,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, 560, 320);
    const glow2 = context.createRadialGradient(1080, 40, 10, 1080, 40, 320);
    glow2.addColorStop(0, 'rgba(255,244,190,0.20)');
    glow2.addColorStop(1, 'rgba(255,244,190,0)');
    context.fillStyle = glow2;
    context.fillRect(720, 0, 560, 320);
    context.fillStyle = PALETTE.standEdge;
    context.fillRect(0, PITCH.top - 8, FIELD.width, 8);
    context.fillRect(0, PITCH.bottom, FIELD.width, 8);

    // Mowing stripes.
    const stripeW = (PITCH.right - PITCH.left) / STRIPES;
    for (let i = 0; i < STRIPES; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
    }

    // White markings.
    const midX = (PITCH.left + PITCH.right) / 2;
    const midY = (PITCH.top + PITCH.bottom) / 2;
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo(midX, PITCH.top);
    context.lineTo(midX, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc(midX, midY, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(midX, midY, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), midY - 130, 150, 260);
      context.strokeRect(Math.min(x0, x0 + dir * 62), midY - 78, 62, 156);
      context.beginPath();
      context.arc(x0 + dir * 108, midY, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Corner arcs: only the quarter inside the pitch.
    const corners = [
      [PITCH.left, PITCH.top, 0, Math.PI / 2],
      [PITCH.right, PITCH.top, Math.PI / 2, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2, 0],
      [PITCH.right, PITCH.bottom, Math.PI, (Math.PI * 3) / 2],
    ];
    for (const [cx, cy, from, to] of corners) {
      context.beginPath();
      context.arc(cx, cy, 18, from, to);
      context.stroke();
    }
  }

  function drawGoal(side) {
    const midY = (PITCH.top + PITCH.bottom) / 2;
    const x = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? -1 : 1;
    // Net.
    context.fillStyle = 'rgba(255,255,255,0.08)';
    context.fillRect(Math.min(x, x + dir * GOAL.depth), midY - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
    context.strokeStyle = PALETTE.net;
    context.lineWidth = 1;
    for (let i = 0; i <= 6; i += 1) {
      const ny = midY - GOAL.mouth / 2 + (GOAL.mouth / 6) * i;
      context.beginPath();
      context.moveTo(x, ny);
      context.lineTo(x + dir * GOAL.depth, ny);
      context.stroke();
    }
    for (let i = 0; i <= 2; i += 1) {
      const nx = x + dir * (GOAL.depth / 2) * i;
      context.beginPath();
      context.moveTo(nx, midY - GOAL.mouth / 2);
      context.lineTo(nx, midY + GOAL.mouth / 2);
      context.stroke();
    }
    // Frame.
    context.strokeStyle = PALETTE.goalFrame;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(x, midY - GOAL.mouth / 2);
    context.lineTo(x + dir * GOAL.depth, midY - GOAL.mouth / 2);
    context.lineTo(x + dir * GOAL.depth, midY + GOAL.mouth / 2);
    context.lineTo(x, midY + GOAL.mouth / 2);
    context.stroke();
  }

  function drawPlayer(player, isControlled, time) {
    const team = TEAMS[player.team];
    const bob = Math.hypot(player.vx, player.vy) > 30 ? Math.sin(time * 14 + player.number * 2) * 1.5 : 0;
    const cx = player.x;
    const cy = player.y + bob;
    // Shadow on the grass, under the feet.
    context.fillStyle = 'rgba(0,0,0,0.30)';
    context.beginPath();
    context.ellipse(cx, player.y + PLAYER.radius - 2, PLAYER.radius * 0.9, 5, 0, 0, Math.PI * 2);
    context.fill();
    // Controlled-player ring.
    if (isControlled) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(cx, cy, PLAYER.radius + 6, 0, Math.PI * 2);
      context.stroke();
    }
    // Legs: two socks running down to the shoes.
    const legSpread = 4.5;
    context.fillStyle = team.kitDark;
    context.fillRect(cx - legSpread - 2, cy + 2, 4, 10);
    context.fillRect(cx + legSpread - 2, cy + 2, 4, 10);
    // Shoes: dark boots pointing where the player faces.
    const shoeDir = Math.cos(player.face) >= 0 ? 1 : -1;
    context.fillStyle = '#171a21';
    context.beginPath();
    context.ellipse(cx - legSpread + shoeDir * 2, cy + 12, 5, 3, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(cx + legSpread + shoeDir * 2, cy + 12, 5, 3, 0, 0, Math.PI * 2);
    context.fill();
    // Shorts.
    context.fillStyle = team.shorts;
    roundRect(cx - 9, cy - 1, 18, 8, 3);
    context.fill();
    // Arms: short sleeves at the torso sides.
    context.strokeStyle = team.kit;
    context.lineWidth = 3.5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(cx - 9, cy - 9);
    context.lineTo(cx - 13, cy + 1);
    context.moveTo(cx + 9, cy - 9);
    context.lineTo(cx + 13, cy + 1);
    context.stroke();
    // Torso: kit shirt with a darker edge so the kit reads at a glance.
    context.fillStyle = team.kit;
    roundRect(cx - 10, cy - 12, 20, 13, 5);
    context.fill();
    context.strokeStyle = team.kitDark;
    context.lineWidth = 1;
    roundRect(cx - 10, cy - 12, 20, 13, 5);
    context.stroke();
    // Number on the shirt.
    context.fillStyle = '#ffffff';
    context.font = `bold 12px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(player.number), cx, cy - 2);
    // Head above the shirt, turned slightly where the player faces, with hair.
    const headX = cx + Math.cos(player.face) * 2;
    const headY = cy - 17;
    context.fillStyle = '#e8b98a';
    context.beginPath();
    context.arc(headX, headY, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b2118';
    context.beginPath();
    context.arc(headX, headY - 1.5, 6, Math.PI, Math.PI * 2);
    context.fill();
    // Name tag for the controlled player.
    if (isControlled) {
      context.font = `bold 13px ${FONT}`;
      context.fillStyle = PALETTE.gold;
      context.fillText(player.name, cx, cy - PLAYER.radius - 14);
    }
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      const x = cx - w / 2;
      const y = player.y + PLAYER.radius + 8;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(x - 1, y - 1, w + 2, 7);
      context.fillStyle = player.stamina > 30 ? '#7ed957' : '#e5534b';
      context.fillRect(x, y, w * (player.stamina / 100), 5);
    }
  }

  function drawBall(ball) {
    const groundX = ball.x;
    const groundY = ball.y;
    const speed = Math.hypot(ball.vx, ball.vy);
    const airY = groundY - ball.z;
    // Motion trail: a short fading wake behind a fast ball, so it still
    // reads while it flies. The wake follows the ball's direction of travel.
    if (speed > 180) {
      const ux = ball.vx / speed;
      const uy = ball.vy / speed;
      const wake = [
        { d: 12, r: 8, a: 0.22 },
        { d: 22, r: 6, a: 0.14 },
        { d: 32, r: 4, a: 0.08 },
      ];
      for (const w of wake) {
        context.fillStyle = `rgba(255,255,255,${w.a})`;
        context.beginPath();
        context.arc(groundX - ux * w.d, airY - uy * w.d, w.r, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Shadow shrinks and fades as the ball climbs.
    const shrink = Math.max(0.35, 1 - ball.z / 220);
    context.fillStyle = PALETTE.ballShadow;
    context.beginPath();
    context.ellipse(groundX, groundY + 4, BALL.radius * shrink, 4 * shrink, 0, 0, Math.PI * 2);
    context.fill();
    // A touch bigger than the physics radius, so the ball reads at a glance.
    const drawRadius = BALL.radius + 2;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(groundX, airY, drawRadius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#20242e';
    context.beginPath();
    context.arc(groundX - 2, airY - 2, 3.2, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(groundX + 3.5, airY + 3, 2.2, 0, Math.PI * 2);
    context.fill();
    // Motion streak when the ball is flying fast.
    if (speed > 320) {
      context.strokeStyle = 'rgba(255,255,255,0.45)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(groundX - (ball.vx / speed) * 26, airY - (ball.vy / speed) * 26);
      context.lineTo(groundX - (ball.vx / speed) * 6, airY - (ball.vy / speed) * 6);
      context.stroke();
    }
  }

  function drawScoreboard(state) {
    const clock = state.clock;
    const boxW = 470;
    const boxH = 76;
    const x = (FIELD.width - boxW) / 2;
    const y = 12;
    // Solid dark band behind the board, wider than the panel and running to
    // the top edge: no spectator dot or figure ever touches the scoreboard.
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(x - 18, 0, boxW + 36, y + boxH + 12);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, boxW, boxH, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, boxW, boxH, 10);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text('RT 03', x + 22, y + 34, 24, PALETTE.home, 'left', 'bold');
    text(`${state.score[0]}  -  ${state.score[1]}`, FIELD.width / 2, y + 35, 28, PALETTE.text, 'center', 'bold');
    text('RT 01', x + boxW - 22, y + 34, 24, PALETTE.away, 'right', 'bold');
    const mm = String(clock.minutes).padStart(2, '0');
    const ss = String(clock.seconds).padStart(2, '0');
    text(`${mm}:${ss}`, FIELD.width / 2, y + 64, 17, PALETTE.muted, 'center');
    // Match label on the left, controls hint on the right, under the pitch
    // where the crowd does not reach — the top stand is full of spectators.
    text('TARKAM · LAPANGAN KAMPUNG', 24, PITCH.bottom + 34, 16, PALETTE.muted, 'left', 'bold');
    text('WASD gerak · Spasi umpan · X tembak · Shift sprint', FIELD.width - 24, PITCH.bottom + 34, 15, PALETTE.muted, 'right');
  }

  function drawGoalBanner(state) {
    const scale = 1 + Math.max(0, 0.35 - state.phaseTimer) * 0.4;
    context.save();
    context.translate(FIELD.width / 2, 300);
    context.scale(scale, scale);
    context.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(-260, -52, 520, 104, 16);
    context.fill();
    context.fillStyle = PALETTE.banner;
    context.font = `bold 64px ${FONT}`;
    context.textAlign = 'center';
    context.fillText('GOOOL!', 0, 20);
    context.fillStyle = PALETTE.text;
    context.font = `bold 22px ${FONT}`;
    context.fillText(`${state.goalScorer} mencetak gol!`, 0, 58);
    context.restore();
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL.width, height, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, PANEL.width, height, 14);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center', 'bold');
  }

  const TITLE_LINES = [
    'RT 03, tim underdog kampung, menantang juara bertahan RT 01.',
    'Kuasai pemain bergaris emas: umpan mengalir, tembak melambung,',
    'jaga stamina — rancang seranganmu, jangan cuma kejar bola.',
    'Pertandingan 2 menit. Menang, dan kampung bersorak.',
    '',
  ];
  const PAUSED_LINES = ['Pertandingan berhenti. Ambil napas dulu.'];

  /** Paint one frame: stands, pitch, players, ball, HUD or a panel. */
  function draw(state, screen, best, time) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawPitch();
    drawCrowd(state, time);
    drawGoal(0);
    drawGoal(1);
    // Players sorted so lower ones draw over higher ones.
    const order = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of order) {
      // No controlled-player ring during a goal celebration: nobody is
      // being steered while the crowd cheers.
      const isControlled = state.players.indexOf(player) === state.controlled && screen === SCREEN_PLAY && state.phase !== 'goal';
      drawPlayer(player, isControlled, time);
    }
    drawBall(state.ball);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(best);
      drawPanel('TARKAM: RT 03 vs RT 01', TITLE_LINES, 'Tekan Spasi atau klik untuk kick-off');
      return;
    }
    drawScoreboard(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) drawPanel('Jeda', PAUSED_LINES, 'Tekan P untuk lanjut');
    else if (screen === SCREEN_OVER) {
      const winner = state.score[0] > state.score[1] ? 'RT 03 MENANG!' : state.score[1] > state.score[0] ? 'RT 01 MENANG!' : 'IMBANG!';
      const lines = [
        winner,
        `Skor akhir  RT 03 ${state.score[0]} - ${state.score[1]} RT 01`,
        `Umpan ${state.passes}  ·  Tembakan ${state.shots}`,
        bestLabel(best),
      ];
      drawPanel('FULL-TIME', lines, 'Tekan Spasi atau klik untuk main lagi');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
