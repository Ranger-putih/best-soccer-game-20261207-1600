// Every tuning number, team and colour in one place. The pitch is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. Night match under floodlights, kampung
// tarkam atmosphere: RT 03 (green, the underdog) hosts RT 01 (red, the
// reigning champions) on a village field ringed by spectators.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the stands. */
export const PITCH = { left: 76, right: 1204, top: 108, bottom: 612 };
/** Goal mouth height, centred on the pitch middle line. */
export const GOAL = { depth: 26, mouth: 150 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Real seconds of play in one match; the match clock maps them to 90:00. */
export const MATCH_SECONDS = 120;
/** Seconds the goal banner and crowd celebration last after a goal. */
export const GOAL_CELEBRATION = 3.0;
/** Seconds the players stand at kick-off before play resumes. */
export const KICKOFF_PAUSE = 1.2;

export const PLAYER = {
  radius: 13,
  walk: 175,
  sprint: 248,
  accel: 1400,
  friction: 0.86,
  /** Stamina 0..100: sprint drains, rest refills. */
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 13,
  /** Below this stamina a player cannot sprint. */
  sprintFloor: 12,
};

export const BALL = {
  radius: 9,
  friction: 0.985,
  /** Air friction is lower, so a lobbed ball keeps travelling. */
  airFriction: 0.995,
  gravity: 620,
  /** Height above which nobody can trap the ball. */
  catchHeight: 14,
  dribbleOffset: 20,
  passSpeed: 470,
  shootSpeed: 700,
  shootLift: 340,
};

export const TEAMS = [
  {
    id: 0,
    name: 'RT 03',
    short: 'RT03',
    kit: '#2fae4e',
    kitDark: '#1d7a34',
    shorts: '#f5f5f5',
    attacksRight: true,
    players: [
      { name: 'Budi', number: 1, role: 'keeper' },
      { name: 'Ujang', number: 4, role: 'defender' },
      { name: 'Slamet', number: 5, role: 'defender' },
      { name: 'Joko', number: 9, role: 'forward' },
      { name: 'Rudi', number: 10, role: 'forward' },
    ],
  },
  {
    id: 1,
    name: 'RT 01',
    short: 'RT01',
    kit: '#d93b3b',
    kitDark: '#962222',
    shorts: '#20242e',
    attacksRight: false,
    players: [
      { name: 'Jaka', number: 1, role: 'keeper' },
      { name: 'Agus', number: 2, role: 'defender' },
      { name: 'Dedi', number: 3, role: 'defender' },
      { name: 'Fajar', number: 7, role: 'forward' },
      { name: 'Bambang', number: 11, role: 'forward' },
    ],
  },
];

export const PALETTE = {
  backdrop: '#0b0e14',
  stand: '#151a26',
  standEdge: '#232a3d',
  grassA: '#2e7d32',
  grassB: '#2a7230',
  line: 'rgba(255,255,255,0.92)',
  goalFrame: '#f2f2f2',
  net: 'rgba(255,255,255,0.35)',
  ball: '#ffffff',
  ballShadow: 'rgba(0,0,0,0.35)',
  text: '#f4f6f8',
  muted: '#aab3c0',
  gold: '#f2c94c',
  panel: 'rgba(12,16,26,0.88)',
  panelEdge: '#3a4358',
  banner: '#f2c94c',
  home: '#2fae4e',
  away: '#d93b3b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'tarkam-rt03-vs-rt01.best';
