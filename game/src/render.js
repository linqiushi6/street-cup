// Everything the player sees: the stands and crowd, the marked pitch, the
// goals, the players and the ball, the scoreboard and clock, and the title,
// pause, goal and full-time screens. All drawing is canvas 2D, no images.
import { BALL, CANVAS_HEIGHT, CANVAS_WIDTH, DIFFICULTIES, MATCH_SECONDS, PITCH, PLAYER, TEAMS } from './config.js';
import { makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const GOAL_MOUTH_TOP = PITCH.centerY - PITCH.goalHalf;
const GOAL_MOUTH_BOTTOM = PITCH.centerY + PITCH.goalHalf;
const CROWD_COLORS = ['#f5d0a9', '#e8b4b8', '#a9c6e8', '#f2e6c9', '#c9a9e8', '#b8e8c9', '#e8a9a9', '#d9d9d9'];

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.crowd = this.buildCrowd();
  }

  buildCrowd() {
    const rng = makeRng(20261208);
    const crowd = [];
    const put = (x, y) => crowd.push({ x, y, color: rng.pick(CROWD_COLORS), phase: rng.range(0, Math.PI * 2), size: rng.range(2.4, 4.2) });
    // Top and bottom stands.
    for (let x = 24; x < CANVAS_WIDTH - 20; x += 13) {
      for (let y = 16; y < PITCH.top - 14; y += 13) put(x + rng.range(-3, 3), y);
      for (let y = PITCH.bottom + 20; y < CANVAS_HEIGHT - 12; y += 13) put(x + rng.range(-3, 3), y);
    }
    // Side stands.
    for (let y = PITCH.top + 8; y < PITCH.bottom - 4; y += 13) {
      for (let x = 16; x < PITCH.left - 14; x += 13) put(x, y + rng.range(-3, 3));
      for (let x = PITCH.right + 20; x < CANVAS_WIDTH - 12; x += 13) put(x, y + rng.range(-3, 3));
    }
    return crowd;
  }

  draw(view) {
    const { world, screen, time } = view;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    this.drawStands(ctx, world, time);
    this.drawPitch(ctx);
    this.drawGoals(ctx);
    this.drawPlayers(ctx, world, view);
    this.drawBall(ctx, world);
    this.drawConfetti(ctx, world);
    if (screen === SCREEN_TITLE) this.drawTitle(ctx, view);
    else this.drawHud(ctx, world, view);
    if (world.phase === 'goal' && screen === SCREEN_PLAY) this.drawGoalBanner(ctx, world);
    if (screen === SCREEN_PAUSED) this.drawPause(ctx);
    if (screen === SCREEN_OVER) this.drawFullTime(ctx, world, view);
  }

  drawStands(ctx, world, time) {
    ctx.fillStyle = '#1b2a4a';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    // Stand tiers.
    ctx.fillStyle = '#22345c';
    ctx.fillRect(0, 0, CANVAS_WIDTH, PITCH.top - 8);
    ctx.fillRect(0, PITCH.bottom + 8, CANVAS_WIDTH, CANVAS_HEIGHT - PITCH.bottom - 8);
    ctx.fillRect(0, 0, PITCH.left - 8, CANVAS_HEIGHT);
    ctx.fillRect(PITCH.right + 8, 0, CANVAS_WIDTH - PITCH.right - 8, CANVAS_HEIGHT);
    const excitement = world.crowdExcitement;
    for (const person of this.crowd) {
      const bounce = excitement * Math.abs(Math.sin(time * 9 + person.phase)) * 7;
      ctx.fillStyle = person.color;
      ctx.beginPath();
      ctx.arc(person.x, person.y - bounce, person.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Advertising boards around the pitch.
    ctx.fillStyle = '#0f1c33';
    ctx.fillRect(PITCH.left - 6, PITCH.top - 8, PITCH.width + 12, 6);
    ctx.fillRect(PITCH.left - 6, PITCH.bottom + 2, PITCH.width + 12, 6);
  }

  drawPitch(ctx) {
    const stripeCount = 10;
    for (let i = 0; i < stripeCount; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
      const x = PITCH.left + (i * PITCH.width) / stripeCount;
      ctx.fillRect(x, PITCH.top, PITCH.width / stripeCount + 1, PITCH.height);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.centerX, PITCH.top);
    ctx.lineTo(PITCH.centerX, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const boxW = 128;
      const boxH = 300;
      const sixW = 56;
      const sixH = 170;
      const x0 = side === -1 ? PITCH.left : PITCH.right - boxW;
      ctx.strokeRect(x0, PITCH.centerY - boxH / 2, boxW, boxH);
      const sx0 = side === -1 ? PITCH.left : PITCH.right - sixW;
      ctx.strokeRect(sx0, PITCH.centerY - sixH / 2, sixW, sixH);
      // Penalty spot and arc.
      const spotX = side === -1 ? PITCH.left + 92 : PITCH.right - 92;
      ctx.beginPath();
      ctx.arc(spotX, PITCH.centerY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const arcX = side === -1 ? PITCH.left + 128 : PITCH.right - 128;
      ctx.arc(arcX, PITCH.centerY, 62, side === -1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === -1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
      ctx.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, start] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 16, start, start + Math.PI / 2);
      ctx.stroke();
    }
    this.drawCornerFlag(ctx, PITCH.left, PITCH.top);
    this.drawCornerFlag(ctx, PITCH.right, PITCH.top);
    this.drawCornerFlag(ctx, PITCH.right, PITCH.bottom);
    this.drawCornerFlag(ctx, PITCH.left, PITCH.bottom);
  }

  drawCornerFlag(ctx, x, y) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 18);
    ctx.stroke();
    ctx.fillStyle = '#ff5a1f';
    ctx.beginPath();
    ctx.moveTo(x, y - 18);
    ctx.lineTo(x + 12, y - 14);
    ctx.lineTo(x, y - 10);
    ctx.closePath();
    ctx.fill();
  }

  drawGoals(ctx) {
    for (const side of [-1, 1]) {
      const outerX = side === -1 ? PITCH.left - PITCH.goalDepth : PITCH.right;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(outerX, GOAL_MOUTH_TOP, PITCH.goalDepth, PITCH.goalHalf * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let gx = outerX; gx <= outerX + PITCH.goalDepth; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, GOAL_MOUTH_TOP);
        ctx.lineTo(gx, GOAL_MOUTH_BOTTOM);
        ctx.stroke();
      }
      for (let gy = GOAL_MOUTH_TOP; gy <= GOAL_MOUTH_BOTTOM; gy += 8) {
        ctx.beginPath();
        ctx.moveTo(outerX, gy);
        ctx.lineTo(outerX + PITCH.goalDepth, gy);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side === -1 ? PITCH.left : PITCH.right, GOAL_MOUTH_TOP);
      ctx.lineTo(side === -1 ? PITCH.left : PITCH.right, GOAL_MOUTH_BOTTOM);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(side === -1 ? PITCH.left : PITCH.right, GOAL_MOUTH_TOP, 5, 0, Math.PI * 2);
      ctx.arc(side === -1 ? PITCH.left : PITCH.right, GOAL_MOUTH_BOTTOM, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawPlayers(ctx, world, view) {
    const controlled = world.controlledIndex();
    const sorted = [...world.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) {
      const team = TEAMS[player.team];
      const isControlled = world.players.indexOf(player) === controlled && view.screen === SCREEN_PLAY;
      const x = player.x;
      const y = player.y;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y + PLAYER.radius - 2, 15, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Control ring and arrow.
      if (isControlled) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, PLAYER.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        const bob = Math.sin(view.time * 5) * 3;
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.moveTo(x, y - PLAYER.radius - 22 + bob);
        ctx.lineTo(x - 7, y - PLAYER.radius - 32 + bob);
        ctx.lineTo(x + 7, y - PLAYER.radius - 32 + bob);
        ctx.closePath();
        ctx.fill();
      }
      // Diving keeper stretches sideways.
      const stretch = player.diveT > 0 ? 1.35 : 1;
      // Legs (shorts) and shirt.
      ctx.fillStyle = team.shorts;
      ctx.beginPath();
      ctx.arc(x, y + 8, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = team.shirt;
      ctx.beginPath();
      ctx.ellipse(x, y, PLAYER.radius * stretch, PLAYER.radius, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, PLAYER.radius * stretch - 2, PLAYER.radius - 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Head.
      const skin = team.skin[player.index % team.skin.length];
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.arc(x + player.faceX * 3, y - 4 + player.faceY * 2, 7, 0, Math.PI * 2);
      ctx.fill();
      // Goalkeepers wear gloves: bright dots at the hands.
      if (player.role === 'gk') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x - 12, y + 2, 4, 0, Math.PI * 2);
        ctx.arc(x + 12, y + 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Shirt number.
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.index + 1), x, y + 3);
      // Stamina ring for the controlled player, low stamina only.
      if (isControlled && player.stamina < 45) {
        ctx.strokeStyle = player.stamina < 20 ? '#ff4444' : '#ffd166';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, PLAYER.radius + 11, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * player.stamina) / 100);
        ctx.stroke();
      }
    }
  }

  drawBall(ctx, world) {
    const ball = world.ball;
    const heightScale = 1 + ball.z / 120;
    // Motion streak: the ball still reads when it flies.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 320) {
      const steps = 3;
      for (let i = 1; i <= steps; i += 1) {
        const t = i / (steps + 1);
        ctx.fillStyle = `rgba(255,255,255,${0.22 * (1 - t)})`;
        ctx.beginPath();
        ctx.arc(ball.x - (ball.vx / speed) * 16 * i, ball.y - ball.z - (ball.vy / speed) * 16 * i, BALL.radius * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Shadow shrinks as the ball rises.
    const shadowScale = Math.max(0.35, 1 - ball.z / 160);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 4, BALL.radius * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const drawY = ball.y - ball.z;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, drawY, BALL.radius * heightScale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pentagon patches so the ball is a ball, not a dot.
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(ball.x, drawY, 3, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 2 + 0.6;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(angle) * 6.5, drawY + Math.sin(angle) * 6.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawConfetti(ctx, world) {
    for (const piece of world.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y - 20);
      ctx.rotate(piece.angle);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      ctx.restore();
    }
  }

  drawHud(ctx, world, view) {
    const difficulty = DIFFICULTIES[view.difficulty] || DIFFICULTIES.pro;
    // Scoreboard panel.
    const panelW = 520;
    const panelX = (CANVAS_WIDTH - panelW) / 2;
    ctx.fillStyle = 'rgba(10,16,32,0.88)';
    roundRect(ctx, panelX, 10, panelW, 52, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(ctx, panelX, 10, panelW, 52, 10);
    ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.foxes.shirt;
    ctx.fillText('EMBER FOXES', panelX + 92, 30);
    ctx.fillStyle = TEAMS.herons.shirt;
    ctx.fillText('AZURE HERONS', panelX + panelW - 92, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${world.score.foxes}  :  ${world.score.herons}`, CANVAS_WIDTH / 2, 31);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(formatClock(world.clock), CANVAS_WIDTH / 2, 52);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(difficulty.label, panelX + panelW - 34, 52);
    // Match minute, for flavour.
    const minute = Math.floor((MATCH_SECONDS - world.clock) / 60) + 1;
    ctx.fillText(`${minute}'`, panelX + 34, 52);

    // Stamina bar for the controlled player.
    const controlled = world.players[world.controlledIndex()];
    if (controlled && view.screen === SCREEN_PLAY) {
      const barW = 180;
      const barX = 18;
      const barY = CANVAS_HEIGHT - 44;
      ctx.fillStyle = 'rgba(10,16,32,0.8)';
      roundRect(ctx, barX - 8, barY - 8, barW + 16, 34, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      roundRect(ctx, barX, barY, barW, 10, 5);
      ctx.fill();
      ctx.fillStyle = controlled.stamina > 45 ? '#4ade80' : controlled.stamina > 20 ? '#ffd166' : '#ff4444';
      roundRect(ctx, barX, barY, (barW * controlled.stamina) / 100, 10, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SPRINT  (Shift)', barX, barY + 24);
    }
    // Controls hint, bottom right.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD move · Shift sprint · Space / click shoot · X pass · P pause · M mute · R restart', CANVAS_WIDTH - 16, CANVAS_HEIGHT - 14);
    if (view.muted) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('MUTED', 18, 30);
    }
  }

  drawTitle(ctx, view) {
    // Dim the demo match behind the title.
    ctx.fillStyle = 'rgba(8,12,28,0.62)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('STREET CUP', CANVAS_WIDTH / 2, 168);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Ember Foxes  vs  Azure Herons', CANVAS_WIDTH / 2, 232);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Four-a-side street soccer · 120 seconds · most goals wins the cup', CANVAS_WIDTH / 2, 268);
    // Difficulty buttons.
    const buttons = [];
    const buttonW = 190;
    const buttonH = 64;
    const gap = 26;
    const totalW = buttonW * 3 + gap * 2;
    let x = (CANVAS_WIDTH - totalW) / 2;
    const y = 330;
    const order = ['casual', 'pro', 'legend'];
    for (let i = 0; i < order.length; i += 1) {
      const key = order[i];
      const difficulty = DIFFICULTIES[key];
      const selected = view.difficulty === key;
      ctx.fillStyle = selected ? '#ff5a1f' : 'rgba(255,255,255,0.12)';
      roundRect(ctx, x, y, buttonW, buttonH, 12);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd166' : 'rgba(255,255,255,0.4)';
      ctx.lineWidth = selected ? 3 : 1.5;
      roundRect(ctx, x, y, buttonW, buttonH, 12);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(difficulty.label, x + buttonW / 2, y + 24);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText(`press ${difficulty.key}`, x + buttonW / 2, y + 48);
      buttons.push({ key, x, y, width: buttonW, height: buttonH });
      x += buttonW + gap;
    }
    view.titleButtons = buttons;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillText('WASD / arrows to move · Shift to sprint · Space or click to shoot · X to pass', CANVAS_WIDTH / 2, 448);
    ctx.fillText('You always drive the Fox nearest the ball — follow the gold ring.', CANVAS_WIDTH / 2, 478);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 20px system-ui, sans-serif';
    const pulse = 0.65 + 0.35 * Math.sin(view.time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('Pick a difficulty to kick off', CANVAS_WIDTH / 2, 540);
    ctx.globalAlpha = 1;
  }

  drawGoalBanner(ctx, world) {
    const team = TEAMS[world.goalTeam];
    const scale = 1 + 0.12 * Math.sin(world.phaseTimer * 9);
    ctx.save();
    ctx.translate(CANVAS_WIDTH / 2, 300);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = team.shirt;
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${team.name} score — ${world.score.foxes} : ${world.score.herons}`, CANVAS_WIDTH / 2, 372);
  }

  drawPause(ctx) {
    ctx.fillStyle = 'rgba(8,12,28,0.66)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', CANVAS_WIDTH / 2, 320);
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('P or Esc to resume · R to restart · M to mute', CANVAS_WIDTH / 2, 380);
  }

  drawFullTime(ctx, world, view) {
    ctx.fillStyle = 'rgba(8,12,28,0.72)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const panelW = 640;
    const panelH = 400;
    const panelX = (CANVAS_WIDTH - panelW) / 2;
    const panelY = 150;
    ctx.fillStyle = 'rgba(12,20,40,0.96)';
    roundRect(ctx, panelX, panelY, panelW, panelH, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    roundRect(ctx, panelX, panelY, panelW, panelH, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText('FULL TIME', CANVAS_WIDTH / 2, panelY + 52);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText(`${TEAMS.foxes.short}  ${world.score.foxes}  :  ${world.score.herons}  ${TEAMS.herons.short}`, CANVAS_WIDTH / 2, panelY + 118);
    const foxes = world.score.foxes;
    const herons = world.score.herons;
    const result = foxes > herons ? 'Ember Foxes win the cup!' : foxes < herons ? 'Azure Herons take it — run it back?' : 'A draw — honours even.';
    ctx.fillStyle = foxes >= herons ? '#4ade80' : '#7dd3fc';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(result, CANVAS_WIDTH / 2, panelY + 164);
    // Stats table.
    const stats = world.stats;
    const totalPossession = Math.max(1, stats.possession.foxes + stats.possession.herons);
    const foxPossession = Math.round((stats.possession.foxes / totalPossession) * 100);
    const rows = [
      ['Shots', stats.shots.foxes, stats.shots.herons],
      ['Passes', stats.passes.foxes, stats.passes.herons],
      ['Tackles', stats.tackles.foxes, stats.tackles.herons],
      ['Possession', `${foxPossession}%`, `${100 - foxPossession}%`],
    ];
    ctx.font = '18px system-ui, sans-serif';
    let rowY = panelY + 212;
    for (const [label, foxValue, heronValue] of rows) {
      ctx.fillStyle = TEAMS.foxes.shirt;
      ctx.textAlign = 'right';
      ctx.fillText(String(foxValue), CANVAS_WIDTH / 2 - 110, rowY);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.textAlign = 'center';
      ctx.fillText(label, CANVAS_WIDTH / 2, rowY);
      ctx.fillStyle = TEAMS.herons.shirt;
      ctx.textAlign = 'left';
      ctx.fillText(String(heronValue), CANVAS_WIDTH / 2 + 110, rowY);
      rowY += 32;
    }
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const pulse = 0.65 + 0.35 * Math.sin(view.time * 4);
    ctx.globalAlpha = pulse;
    ctx.fillText('Press R to play again', CANVAS_WIDTH / 2, panelY + panelH - 36);
    ctx.globalAlpha = 1;
  }
}
