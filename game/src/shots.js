// Screenshot staging behind ?shot=start|play|goal|end. Each scene plays the
// real rules forward from a fresh seeded world, steered by a simple
// autopilot that chases the ball, passes when crowded and shoots in range,
// so every frame is what a short real match looks like — and the same seed
// always stages the same frame.
import { STEP } from './config.js';
import { EVENT_GOAL } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const SAMPLE = 1 / 30;

/** The autopilot's move for the Fox nearest the ball, as a world input. */
function autopilotInput(world) {
  const input = { moveX: 0, moveY: 0, sprint: false, shoot: false, pass: false, shootX: null, shootY: null };
  const controlled = world.controlledIndex();
  if (controlled < 0) return input;
  const player = world.players[controlled];
  const ball = world.ball;
  const goal = world.goalCenter('foxes');
  const goalDistance = Math.hypot(goal.x - player.x, goal.y - player.y);
  const hasBall = ball.owner === controlled;

  if (hasBall) {
    const nearestDefender = world.nearestOpponentDistance(player.x, player.y, 'foxes');
    if (goalDistance < 300 && player.shotCd <= 0) {
      input.shoot = true;
      return input;
    }
    if (nearestDefender < 30 && player.passCd <= 0) {
      input.pass = true;
      return input;
    }
    const dx = goal.x - player.x;
    const dy = (goal.y - player.y) * 0.4;
    const len = Math.hypot(dx, dy) || 1;
    input.moveX = dx / len;
    input.moveY = dy / len;
    input.sprint = goalDistance > 380;
    return input;
  }
  // Chase the ball, cutting in front of it.
  const dx = ball.x + ball.vx * 0.25 - player.x;
  const dy = ball.y + ball.vy * 0.25 - player.y;
  const len = Math.hypot(dx, dy) || 1;
  if (len > 12) {
    input.moveX = dx / len;
    input.moveY = dy / len;
    input.sprint = len > 160;
  }
  return input;
}

function stepMatch(world, seconds, stopOnGoal) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilotInput(world));
    if (stopOnGoal && events & EVENT_GOAL) return true;
    if (world.phase === 'over') return false;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over a demo match in motion. play: mid-match action.
 * goal: frozen mid-celebration just after a goal. end: the full-time screen.
 */
export function stageShot(name, world) {
  world.startMatch('pro');
  if (name === 'start') {
    // Title screen over a match already moving: let the demo run, then show
    // the title over the live world.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilotInput(world));
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    stepMatch(world, PLAY_SECONDS, false);
    // If the window landed on a kickoff pause or a goal celebration, play
    // on a little so the frame shows open play, not a standing formation.
    let extra = 0;
    while (world.phase !== 'play' && extra < 10) {
      stepMatch(world, 0.5, false);
      extra += 0.5;
      if (world.phase === 'over') break;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // The celebration should be the player's team: keep playing until the
    // Foxes score, then freeze mid-celebration with confetti in the air.
    let scored = false;
    for (let chunk = 0; chunk < 12 && !scored; chunk += 1) {
      stepMatch(world, 10, false);
      if (world.score.foxes > 0) scored = true;
    }
    if (!scored) {
      // The autopilot could not find the net in the search window: put the
      // ball over the line through the real goal path instead.
      world.ball.owner = -1;
      world.ball.x = 1140;
      world.ball.y = 360;
      world.ball.z = 0;
      world.ball.vx = 500;
      world.ball.vy = 0;
      world.scoreGoal('foxes');
    }
    // Freeze halfway through the celebration so confetti is in the air.
    world.phaseTimer = 1.3;
    return { screen: SCREEN_PLAY };
  }
  // end: play the whole match out, then show the result.
  stepMatch(world, 400, false);
  return { screen: world.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY };
}
