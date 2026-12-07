// Street Cup boot and main loop: title, play, paused and full time.
// The loop runs the simulation on a fixed 1/60 step and draws every frame;
// ?shot=name&seed=N stages a screenshot scene instead of the title.
import { CANVAS_HEIGHT, CANVAS_WIDTH, DIFFICULTIES, DIFFICULTY_ORDER, STEP } from './config.js';
import { World, EVENT_GOAL, EVENT_KICK, EVENT_PASS, EVENT_SAVE, EVENT_TACKLE, EVENT_WHISTLE } from './world.js';
import { Renderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed')) || 7;

const world = new World(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sounds = new SoundBank();

let screen = SCREEN_TITLE;
let difficulty = 'pro';
let time = 0;
let lastTimestamp = 0;
let accumulator = 0;
let shotStaged = false;

// Test hook: automated playtests read the live world through this handle.
window.__streetCup = {
  world,
  get screen() {
    return screen;
  },
  get difficulty() {
    return difficulty;
  },
};

function announce(message) {
  statusLine.textContent = message;
}

function playEvents(events) {
  if (events & EVENT_KICK) sounds.kick();
  if (events & EVENT_PASS) sounds.pass();
  if (events & EVENT_TACKLE) sounds.tackle();
  if (events & EVENT_SAVE) sounds.save();
  if (events & EVENT_GOAL) sounds.goalCheer();
  if (events & EVENT_WHISTLE) sounds.whistle(world.phase === 'over' ? 3 : 1);
}

function startMatch(nextDifficulty) {
  difficulty = nextDifficulty;
  world.startMatch(difficulty);
  screen = SCREEN_PLAY;
  sounds.ensure();
  sounds.click();
  announce(`Kick off! Ember Foxes against Azure Herons, ${DIFFICULTIES[difficulty].label} difficulty.`);
}

function restart() {
  startMatch(difficulty);
}

function titleClick(click) {
  const buttons = renderer.titleButtons || [];
  for (const button of buttons) {
    if (click.x >= button.x && click.x <= button.x + button.width && click.y >= button.y && click.y <= button.y + button.height) {
      startMatch(button.key);
      return true;
    }
  }
  return false;
}

input.onKeyDown = (key) => {
  sounds.ensure();
  if (screen === SCREEN_TITLE) {
    if (key === '1' || key === '2' || key === '3') {
      startMatch(DIFFICULTY_ORDER[Number(key) - 1]);
    } else if (key === 'Enter') {
      startMatch(difficulty);
    }
    return;
  }
  if (key === 'm') {
    const muted = sounds.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
    return;
  }
  if (key === 'r') {
    restart();
    return;
  }
  if (key === 'p' || key === 'Escape') {
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Resumed.');
    }
  }
};

function frame(timestamp) {
  requestAnimationFrame(frame);
  const delta = Math.min(0.1, (timestamp - lastTimestamp) / 1000 || 0);
  lastTimestamp = timestamp;
  time += delta;

  if (shotName && !shotStaged) {
    const staged = stageShot(shotName, world);
    screen = staged.screen;
    shotStaged = true;
    announce(`Screenshot scene: ${shotName}.`);
  }

  // In screenshot mode the staged frame is the deliverable: freeze the
  // simulation so a celebration cannot run out before the capture lands.
  if (shotName && shotStaged) {
    renderer.draw({ world, screen, difficulty, time, muted: sounds.muted, titleButtons: renderer.titleButtons });
    return;
  }

  if (screen === SCREEN_TITLE) {
    // A demo match runs behind the title so the cover is alive.
    accumulator += delta;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const demoInput = { moveX: 0, moveY: 0, sprint: false, shoot: false, pass: false, shootX: null, shootY: null };
      // The demo steers the Foxes with the same autopilot the screenshots use.
      const controlled = world.controlledIndex();
      const player = world.players[controlled];
      const ball = world.ball;
      if (ball.owner === controlled) {
        const goal = world.goalCenter('foxes');
        if (Math.hypot(goal.x - player.x, goal.y - player.y) < 300) demoInput.shoot = true;
        else {
          const dx = goal.x - player.x;
          const dy = goal.y - player.y;
          const len = Math.hypot(dx, dy) || 1;
          demoInput.moveX = dx / len;
          demoInput.moveY = dy / len;
        }
      } else {
        const dx = ball.x - player.x;
        const dy = ball.y - player.y;
        const len = Math.hypot(dx, dy) || 1;
        if (len > 12) {
          demoInput.moveX = dx / len;
          demoInput.moveY = dy / len;
        }
      }
      const events = world.step(STEP, demoInput);
      playEvents(events);
      if (world.phase === 'over') world.startMatch(difficulty);
    }
    if (input.click) {
      if (!titleClick(input.click)) input.clearClick();
      else input.clearClick();
    } else {
      input.clearClick();
    }
  } else if (screen === SCREEN_PLAY) {
    const gameInput = input.frameInput();
    accumulator += delta;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      const events = world.step(STEP, gameInput);
      playEvents(events);
      // One frame's edges must not repeat across fixed steps.
      gameInput.shoot = false;
      gameInput.pass = false;
      gameInput.shootX = null;
      gameInput.shootY = null;
      if (world.phase === 'over') screen = SCREEN_OVER;
    }
  } else if (screen === SCREEN_PAUSED) {
    input.clearClick();
  } else if (screen === SCREEN_OVER) {
    input.clearClick();
    // The world keeps its confetti falling behind the result panel.
    world.updateConfetti(delta);
  }

  renderer.draw({ world, screen, difficulty, time, muted: sounds.muted, titleButtons: renderer.titleButtons });
}

announce('Street Cup. Pick a difficulty on the title screen to kick off.');
requestAnimationFrame(frame);
