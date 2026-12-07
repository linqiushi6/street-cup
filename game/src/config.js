// Street Cup tuning: pitch, ball, players, teams and difficulties.
// Every number the simulation and the renderer share lives here, so a
// balance change is one edit in one place.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch, in canvas pixels. Goals sit outside it, left and right.
export const PITCH = {
  left: 150,
  top: 104,
  right: 1130,
  bottom: 616,
  goalDepth: 30,
  goalHalf: 78,
};
PITCH.centerX = (PITCH.left + PITCH.right) / 2;
PITCH.centerY = (PITCH.top + PITCH.bottom) / 2;
PITCH.width = PITCH.right - PITCH.left;
PITCH.height = PITCH.bottom - PITCH.top;

export const MATCH_SECONDS = 120;
export const GOAL_FREEZE_SECONDS = 2.6;
export const KICKOFF_PAUSE_SECONDS = 1.2;

export const BALL = {
  radius: 9,
  friction: 0.62, // per-second exponential damping of horizontal speed
  maxSpeed: 980,
  dribbleGap: 20, // how far ahead of its carrier the ball sits
  crossbarHeight: 64, // a shot must stay under this to count as a goal
  gravity: 1500, // px/s^2 pulling the ball's height back down
};

export const PLAYER = {
  radius: 16,
  walkSpeed: 215,
  sprintSpeed: 305,
  keeperSpeed: 195,
  staminaMax: 100,
  sprintDrain: 34, // per second while sprinting
  staminaRegen: 22, // per second while not sprinting
  tackleRange: 26,
  tackleCooldown: 0.55,
  passLead: 0.55, // seconds of the receiver's motion a pass leads by
};

export const TEAMS = {
  foxes: {
    name: 'Ember Foxes',
    short: 'FOX',
    shirt: '#ff5a1f',
    trim: '#ffd166',
    shorts: '#7c2d12',
    sock: '#ff5a1f',
    skin: ['#f2c89b', '#e8b07d', '#c98d5f', '#8d5a3b'],
    attackX: PITCH.right, // the goal they shoot at
  },
  herons: {
    name: 'Azure Herons',
    short: 'HER',
    shirt: '#2563eb',
    trim: '#7dd3fc',
    shorts: '#1e3a8a',
    sock: '#2563eb',
    skin: ['#f2c89b', '#e8b07d', '#c98d5f', '#8d5a3b'],
    attackX: PITCH.left,
  },
};

// Difficulty scales the Herons: how fast they press, how often a tackle
// wins the ball, how accurate their shots are and how far their keeper dives.
export const DIFFICULTIES = {
  casual: { label: 'Casual', key: '1', press: 0.72, tackle: 0.45, shotError: 46, keeperReach: 0.8, aiThink: 0.22 },
  pro: { label: 'Pro', key: '2', press: 0.9, tackle: 0.65, shotError: 30, keeperReach: 1.0, aiThink: 0.15 },
  legend: { label: 'Legend', key: '3', press: 1.08, tackle: 0.85, shotError: 16, keeperReach: 1.18, aiThink: 0.1 },
};
export const DIFFICULTY_ORDER = ['casual', 'pro', 'legend'];

export const STEP = 1 / 60;
