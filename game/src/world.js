// Street Cup simulation: players, ball physics, team AI, goals and the clock.
// Pure game logic — no drawing and no sound here, so the screenshot staging
// can run whole matches headlessly through the same code the player plays.
import { BALL, DIFFICULTIES, GOAL_FREEZE_SECONDS, KICKOFF_PAUSE_SECONDS, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';
import { makeRng } from './random.js';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_PASS = 2;
export const EVENT_TACKLE = 4;
export const EVENT_SAVE = 8;
export const EVENT_GOAL = 16;
export const EVENT_WHISTLE = 32;
export const EVENT_KICKOFF = 64;

const GOAL_MOUTH_TOP = PITCH.centerY - PITCH.goalHalf;
const GOAL_MOUTH_BOTTOM = PITCH.centerY + PITCH.goalHalf;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Formation spots for a team, as fractions of the pitch, facing `attackX`. */
function formationSpots(attackRight) {
  const spots = [
    { fx: 0.04, fy: 0.5 }, // goalkeeper
    { fx: 0.24, fy: 0.24 }, // defender
    { fx: 0.38, fy: 0.52 }, // midfielder
    { fx: 0.5, fy: 0.76 }, // forward
  ];
  return spots.map((spot) => ({
    x: attackRight
      ? PITCH.left + spot.fx * PITCH.width
      : PITCH.right - spot.fx * PITCH.width,
    y: PITCH.top + spot.fy * PITCH.height,
  }));
}

function makePlayer(team, index, spot) {
  return {
    team,
    index,
    role: index === 0 ? 'gk' : 'out',
    homeX: spot.x,
    homeY: spot.y,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    faceX: team === 'foxes' ? 1 : -1,
    faceY: 0,
    stamina: PLAYER.staminaMax,
    tackleCd: 0,
    passCd: 0, // seconds after gaining the ball before this player may pass
    shotCd: 0, // seconds after shooting before this player may shoot again
    stumble: 0,
    aiTimer: 0,
    targetX: spot.x,
    targetY: spot.y,
    diveT: 0,
    diveX: 0,
    diveY: 0,
  };
}

export class World {
  constructor(seed = 7) {
    this.rng = makeRng(seed);
    this.seed = seed;
    this.difficulty = 'pro';
    this.reset();
  }

  get difficultyTuning() {
    return DIFFICULTIES[this.difficulty];
  }

  reset() {
    this.players = [];
    const foxSpots = formationSpots(true);
    const heronSpots = formationSpots(false);
    for (let i = 0; i < 4; i += 1) {
      this.players.push(makePlayer('foxes', i, foxSpots[i]));
      this.players.push(makePlayer('herons', i, heronSpots[i]));
    }
    this.ball = { x: PITCH.centerX, y: PITCH.centerY, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: 'foxes' };
    this.score = { foxes: 0, herons: 0 };
    this.clock = MATCH_SECONDS;
    this.phase = 'kickoff';
    this.phaseTimer = KICKOFF_PAUSE_SECONDS;
    this.goalTeam = null;
    this.stats = {
      shots: { foxes: 0, herons: 0 },
      passes: { foxes: 0, herons: 0 },
      tackles: { foxes: 0, herons: 0 },
      possession: { foxes: 0, herons: 0 },
    };
    this.crowdExcitement = 0.25;
    this.confetti = [];
    this.events = EVENT_NONE;
    this.kickoffTeam = 'foxes';
    // Shot diagnostics: how many shots reach each goalmouth, are saved,
    // hit the bar, or go in. Read by the test harness, not shown in-game.
    this.shotLog = {
      atLine: { foxes: 0, herons: 0 },
      saved: { foxes: 0, herons: 0 },
      barred: { foxes: 0, herons: 0 },
    };
    this.placeKickoff('foxes');
  }

  startMatch(difficulty) {
    this.difficulty = difficulty;
    this.reset();
    this.phase = 'kickoff';
    this.phaseTimer = KICKOFF_PAUSE_SECONDS;
  }

  placeKickoff(team) {
    const foxSpots = formationSpots(true);
    const heronSpots = formationSpots(false);
    for (const player of this.players) {
      const spot = player.team === 'foxes' ? foxSpots[player.index] : heronSpots[player.index];
      player.x = spot.x;
      player.y = spot.y;
      player.vx = 0;
      player.vy = 0;
      player.stumble = 0;
      player.diveT = 0;
      player.targetX = spot.x;
      player.targetY = spot.y;
    }
    const taker = this.players.find((p) => p.team === team && p.index === 3);
    taker.x = PITCH.centerX + (team === 'foxes' ? -26 : 26);
    taker.y = PITCH.centerY;
    this.ball.x = PITCH.centerX;
    this.ball.y = PITCH.centerY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.owner = this.players.indexOf(taker);
    this.ball.lastTouch = team;
    this.kickoffTeam = team;
  }

  playerAt(index) {
    return this.players[index];
  }

  /** The Fox the player drives: the outfielder nearest the ball (the owner when a Fox has it). */
  controlledIndex() {
    const owner = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    if (owner && owner.team === 'foxes' && owner.role === 'out') return this.ball.owner;
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i];
      if (player.team !== 'foxes' || player.role !== 'out') continue;
      const d = distance(player.x, player.y, this.ball.x, this.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best;
  }

  nearestToBall(team, role) {
    let best = -1;
    let bestDistance = Infinity;
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i];
      if (player.team !== team || (role && player.role !== role)) continue;
      const d = distance(player.x, player.y, this.ball.x, this.ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best;
  }

  goalCenter(team) {
    // The goal `team` attacks.
    const x = TEAMS[team].attackX;
    return { x, y: PITCH.centerY };
  }

  ownGoalCenter(team) {
    const x = team === 'foxes' ? PITCH.left : PITCH.right;
    return { x, y: PITCH.centerY };
  }

  shoot(player, targetX, targetY, power = 1) {
    const goal = this.goalCenter(player.team);
    const dx = targetX - this.ball.x;
    const dy = targetY - this.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = (640 + 260 * power) * (player.team === 'herons' ? 0.96 : 1);
    this.ball.vx = (dx / len) * speed;
    this.ball.vy = (dy / len) * speed;
    // A shot rises: the arc is what makes it read as a shot, not a slide.
    // Kept low enough that it is under the crossbar when it reaches the goal.
    this.ball.vz = 170 + 150 * power + this.rng.range(0, 40);
    this.ball.owner = -1;
    this.ball.lastTouch = player.team;
    // Roll once, now, whether this shot beats the defending keeper: a save
    // rolled every frame would stop nearly every shot, since the keeper
    // stands close to the ball for several frames as it arrives.
    const defending = player.team === 'foxes' ? 'herons' : 'foxes';
    const saveChance = defending === 'herons'
      ? { casual: 0.55, pro: 0.68, legend: 0.85 }[this.difficulty]
      : 0.65;
    this.ball.shotBeatsKeeper = this.rng.next() >= saveChance;
    player.shotCd = 2.5;
    this.stats.shots[player.team] += 1;
    this.events |= EVENT_KICK;
    void goal;
  }

  passBall(player) {
    const mates = this.players.filter((p) => p.team === player.team && p !== player && p.role === 'out');
    if (mates.length === 0) return false;
    const attackX = TEAMS[player.team].attackX;
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const forward = (mate.x - player.x) * (attackX > PITCH.centerX ? 1 : -1);
      const openness = this.nearestOpponentDistance(mate.x, mate.y, player.team);
      const score = forward * 0.9 + openness * 1.4 + this.rng.range(0, 40);
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return false;
    const leadX = best.x + best.vx * PLAYER.passLead;
    const leadY = best.y + best.vy * PLAYER.passLead;
    const dx = leadX - this.ball.x;
    const dy = leadY - this.ball.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = clamp(420 + len * 0.55, 430, 640);
    this.ball.vx = (dx / len) * speed;
    this.ball.vy = (dy / len) * speed;
    this.ball.vz = 90;
    this.ball.owner = -1;
    this.ball.lastTouch = player.team;
    this.ball.shotBeatsKeeper = null;
    this.stats.passes[player.team] += 1;
    this.events |= EVENT_PASS;
    return true;
  }

  nearestOpponentDistance(x, y, team) {
    let best = Infinity;
    for (const player of this.players) {
      if (player.team === team) continue;
      best = Math.min(best, distance(x, y, player.x, player.y));
    }
    return best;
  }

  tryTackle(defender) {
    const owner = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    if (!owner || owner.team === defender.team) return;
    if (defender.tackleCd > 0) return;
    if (distance(defender.x, defender.y, owner.x, owner.y) > PLAYER.tackleRange + 14) return;
    defender.tackleCd = PLAYER.tackleCooldown;
    const chance = defender.team === 'herons' ? this.difficultyTuning.tackle : 0.6;
    if (this.rng.next() < chance) {
      // The ball pops loose in a random direction; the carrier stumbles.
      const angle = this.rng.range(0, Math.PI * 2);
      this.ball.vx = Math.cos(angle) * 260;
      this.ball.vy = Math.sin(angle) * 260;
      this.ball.vz = 120;
      this.ball.owner = -1;
      owner.stumble = 0.45;
      this.stats.tackles[defender.team] += 1;
      this.events |= EVENT_TACKLE;
    }
  }

  keeperSave(keeper, goalX) {
    // A diving keeper smothers a shot that arrives close to them — but not
    // every time: a fast shot beats the keeper more often than not, or no
    // match would ever see a goal.
    const reach = 58 * this.difficultyTuning.keeperReach;
    if (distance(keeper.x, keeper.y, this.ball.x, this.ball.y) > reach) return false;
    if (this.ball.z > 46) return false;
    const speed = Math.hypot(this.ball.vx, this.ball.vy);
    if (speed > 400) {
      // One roll per shot, made when it was struck (see shoot): the keeper
      // either gets a hand to this one or watches it go past.
      if (this.ball.shotBeatsKeeper === null || this.ball.shotBeatsKeeper === undefined) {
        const chance = keeper.team === 'herons'
          ? { casual: 0.55, pro: 0.68, legend: 0.85 }[this.difficulty]
          : 0.65;
        this.ball.shotBeatsKeeper = this.rng.next() >= chance;
      }
      if (this.ball.shotBeatsKeeper) return false;
    }
    this.shotLog.saved[keeper.team === 'foxes' ? 'herons' : 'foxes'] += 1;
    keeper.diveT = 0.5;
    keeper.diveX = clamp(this.ball.x, PITCH.left, PITCH.right);
    keeper.diveY = clamp(this.ball.y, PITCH.top, PITCH.bottom);
    const away = keeper.team === 'foxes' ? 1 : -1;
    this.ball.vx = away * this.rng.range(280, 420);
    this.ball.vy = this.rng.range(-260, 260);
    this.ball.vz = 160;
    this.ball.owner = -1;
    this.events |= EVENT_SAVE;
    return true;
  }

  scoreGoal(team) {
    this.score[team] += 1;
    this.goalTeam = team;
    this.phase = 'goal';
    this.phaseTimer = GOAL_FREEZE_SECONDS;
    this.crowdExcitement = 1;
    this.spawnConfetti(team);
    this.events |= EVENT_GOAL;
  }

  spawnConfetti(team) {
    const colors = team === 'foxes' ? ['#ff5a1f', '#ffd166', '#ffffff'] : ['#2563eb', '#7dd3fc', '#ffffff'];
    const goalX = TEAMS[team].attackX;
    for (let i = 0; i < 90; i += 1) {
      this.confetti.push({
        x: goalX + this.rng.range(-40, 40),
        y: PITCH.centerY + this.rng.range(-90, 90),
        vx: this.rng.range(-90, 90) + (goalX > PITCH.centerX ? -60 : 60),
        vy: this.rng.range(-260, -60),
        color: colors[i % colors.length],
        size: this.rng.range(3, 7),
        spin: this.rng.range(-6, 6),
        angle: this.rng.range(0, Math.PI * 2),
        life: this.rng.range(1.2, 2.4),
      });
    }
  }

  step(dt, input) {
    this.events = EVENT_NONE;
    if (this.phase === 'over') {
      this.updateConfetti(dt);
      return this.events;
    }
    if (this.phase === 'goal') {
      this.phaseTimer -= dt;
      this.updateConfetti(dt);
      this.crowdExcitement = Math.max(0.3, this.crowdExcitement - dt * 0.25);
      if (this.phaseTimer <= 0) {
        this.placeKickoff(this.goalTeam === 'foxes' ? 'herons' : 'foxes');
        this.phase = 'kickoff';
        this.phaseTimer = KICKOFF_PAUSE_SECONDS;
        this.events |= EVENT_KICKOFF;
      }
      return this.events;
    }
    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = 'play';
        this.events |= EVENT_WHISTLE;
      }
      this.idlePlayers(dt);
      return this.events;
    }

    // --- play phase ---
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = 0;
      this.phase = 'over';
      this.crowdExcitement = 0.8;
      this.events |= EVENT_WHISTLE;
      return this.events;
    }
    const owner = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    if (owner) this.stats.possession[owner.team] += dt;
    this.crowdExcitement = Math.max(0.12, this.crowdExcitement - dt * 0.08);

    this.controlledPlayerStep(dt, input);
    this.aiStep(dt);
    this.movePlayers(dt);
    this.separatePlayers();
    this.updateBall(dt);
    this.updateConfetti(dt);
    return this.events;
  }

  idlePlayers(dt) {
    // During a kickoff pause everyone drifts back to their spot.
    for (const player of this.players) {
      player.x += (player.homeX - player.x) * dt * 2;
      player.y += (player.homeY - player.y) * dt * 2;
    }
  }

  controlledPlayerStep(dt, input) {
    const index = this.controlledIndex();
    if (index < 0) return;
    const player = this.players[index];
    if (player.stumble > 0) return;
    const mx = input.moveX || 0;
    const my = input.moveY || 0;
    const len = Math.hypot(mx, my);
    const wantSprint = input.sprint && player.stamina > 1 && len > 0;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (len > 0) {
      player.vx = (mx / len) * speed;
      player.vy = (my / len) * speed;
      player.faceX = mx / len;
      player.faceY = my / len;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);

    if (this.ball.owner === index) {
      if (input.shoot && player.shotCd <= 0) {
        const goal = this.goalCenter('foxes');
        const error = this.rng.range(-22, 22);
        this.shoot(player, goal.x, goal.y + error, 1);
      } else if (input.shootX !== null && input.shootX !== undefined && player.shotCd <= 0) {
        this.shoot(player, input.shootX, input.shootY, 0.85);
      } else if (input.pass && player.passCd <= 0) {
        // Same settle-down rule as the AI: no instant pass the moment a
        // player receives the ball, or passes ping-pong around the pitch.
        this.passBall(player);
      }
    }
  }

  aiStep(dt) {
    const tuning = this.difficultyTuning;
    const controlled = this.controlledIndex();
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i];
      player.aiTimer -= dt;
      player.tackleCd = Math.max(0, player.tackleCd - dt);
      player.passCd = Math.max(0, player.passCd - dt);
      player.shotCd = Math.max(0, player.shotCd - dt);
      player.stumble = Math.max(0, player.stumble - dt);
      if (player.diveT > 0) player.diveT -= dt;
      if (player.role === 'gk') {
        this.keeperThink(player, dt);
        continue;
      }
      if (i === controlled) continue; // driven by the player
      if (player.aiTimer > 0) continue;
      player.aiTimer = tuning.aiThink + this.rng.range(0, 0.06);
      this.outfieldThink(player);
    }
    // Tackles happen every frame, not only on think ticks.
    for (const player of this.players) {
      if (player.role === 'out') this.tryTackle(player);
    }
  }

  keeperThink(keeper, dt) {
    void dt;
    const own = this.ownGoalCenter(keeper.team);
    const ball = this.ball;
    const lineX = own.x + (keeper.team === 'foxes' ? 26 : -26);
    // Track the ball's height along the goal line, staying near the mouth.
    const targetY = clamp(ball.y, GOAL_MOUTH_TOP + 14, GOAL_MOUTH_BOTTOM - 14);
    const urgency = ball.lastTouch === keeper.team ? 0.4 : 1;
    const dx = lineX - keeper.x;
    const dy = targetY - keeper.y;
    const len = Math.hypot(dx, dy) || 1;
    const speed = PLAYER.keeperSpeed * urgency;
    if (len > 6) {
      keeper.vx = (dx / len) * speed;
      keeper.vy = (dy / len) * speed;
    } else {
      keeper.vx = 0;
      keeper.vy = 0;
    }
    keeper.faceX = keeper.team === 'foxes' ? 1 : -1;
    // Dive at a fast shot heading for this goal: lunge along the goal line
    // toward where the ball will cross it.
    const shotToward = keeper.team === 'foxes' ? ball.vx < -420 : ball.vx > 420;
    if (shotToward && ball.z < 50 && this.ball.owner === -1) {
      const crossingY = ball.y + (ball.vy / ball.vx) * (own.x - ball.x);
      if (Math.abs(crossingY - keeper.y) < 70 * this.difficultyTuning.keeperReach) {
        keeper.diveT = 0.45;
        keeper.diveX = lineX;
        keeper.diveY = clamp(crossingY, GOAL_MOUTH_TOP, GOAL_MOUTH_BOTTOM);
      }
    }
  }

  outfieldThink(player) {
    const tuning = this.difficultyTuning;
    const owner = this.ball.owner >= 0 ? this.players[this.ball.owner] : null;
    const myTeamHasBall = owner && owner.team === player.team;
    const ball = this.ball;
    const attackX = TEAMS[player.team].attackX;
    const dir = attackX > PITCH.centerX ? 1 : -1;

    if (owner === player) {
      // I have the ball: drive at goal, shoot in range, pass when crowded —
      // but not straight after receiving it, or the team pings it about.
      const goal = this.goalCenter(player.team);
      const goalDistance = distance(player.x, player.y, goal.x, goal.y);
      const nearestDefender = this.nearestOpponentDistance(player.x, player.y, player.team);
      if (goalDistance < 260 && Math.abs(player.y - PITCH.centerY) < 160 && player.shotCd <= 0) {
        const error = this.rng.range(-tuning.shotError, tuning.shotError);
        this.shoot(player, goal.x, goal.y + error, 0.95);
        player.targetX = player.x;
        player.targetY = player.y;
        return;
      }
      if (player.passCd <= 0 && nearestDefender < 42 && this.rng.next() < 0.4) {
        if (this.passBall(player)) return;
      }
      player.targetX = player.x + dir * 60;
      player.targetY = player.y + (goal.y - player.y) * 0.25;
      return;
    }

    if (myTeamHasBall) {
      // Support run: spread wide and push up, staying goal-side of the ball.
      const lane = (player.index - 1.5) * 130;
      player.targetX = clamp(ball.x + dir * 150, PITCH.left + 40, PITCH.right - 40);
      player.targetY = clamp(PITCH.centerY + lane, PITCH.top + 40, PITCH.bottom - 40);
      return;
    }

    if (this.ball.owner === -1) {
      // Loose ball: the nearest outfielder chases, the rest hold shape.
      const nearest = this.nearestToBall(player.team, 'out');
      if (this.players.indexOf(player) === nearest) {
        player.targetX = ball.x + ball.vx * 0.18;
        player.targetY = ball.y + ball.vy * 0.18;
      } else {
        const own = this.ownGoalCenter(player.team);
        player.targetX = (player.x + own.x) / 2 + dir * -40;
        player.targetY = clamp(ball.y * 0.5 + player.homeY * 0.5, PITCH.top + 40, PITCH.bottom - 40);
      }
      return;
    }

    // Opponent has the ball: press with the two nearest, cover with the rest.
    const pressers = [...this.players]
      .filter((p) => p.team === player.team && p.role === 'out')
      .sort((a, b) => distance(a.x, a.y, owner.x, owner.y) - distance(b.x, b.y, owner.x, owner.y))
      .slice(0, 2);
    const isPresser = pressers.includes(player);
    if (isPresser) {
      const pressSpeed = tuning.press;
      player.targetX = owner.x + owner.vx * 0.22 * pressSpeed;
      player.targetY = owner.y + owner.vy * 0.22 * pressSpeed;
    } else {
      const own = this.ownGoalCenter(player.team);
      player.targetX = clamp((owner.x + own.x) / 2, PITCH.left + 40, PITCH.right - 40);
      player.targetY = clamp(owner.y * 0.6 + player.homeY * 0.4, PITCH.top + 40, PITCH.bottom - 40);
    }
  }

  movePlayers(dt) {
    const tuning = this.difficultyTuning;
    const controlled = this.controlledIndex();
    for (let i = 0; i < this.players.length; i += 1) {
      const player = this.players[i];
      if (i === controlled) {
        // Velocity already set by the input step.
      } else if (player.role === 'gk') {
        // Velocity set by keeperThink.
      } else if (player.stumble > 0) {
        player.vx *= 0.9;
        player.vy *= 0.9;
      } else {
        const dx = player.targetX - player.x;
        const dy = player.targetY - player.y;
        const len = Math.hypot(dx, dy);
        const isHerons = player.team === 'herons';
        const speed = PLAYER.walkSpeed * (isHerons ? tuning.press : 0.92);
        if (len > 8) {
          player.vx = (dx / len) * speed;
          player.vy = (dy / len) * speed;
          player.faceX = dx / len;
          player.faceY = dy / len;
        } else {
          player.vx = 0;
          player.vy = 0;
        }
      }
      // A diving keeper lunges toward the shot.
      if (player.diveT > 0) {
        player.x += (player.diveX - player.x) * dt * 9;
        player.y += (player.diveY - player.y) * dt * 9;
      } else {
        player.x += player.vx * dt;
        player.y += player.vy * dt;
      }
      player.x = clamp(player.x, PITCH.left + 14, PITCH.right - 14);
      player.y = clamp(player.y, PITCH.top + 14, PITCH.bottom - 14);
    }
  }

  separatePlayers() {
    for (let i = 0; i < this.players.length; i += 1) {
      for (let j = i + 1; j < this.players.length; j += 1) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  updateBall(dt) {
    const ball = this.ball;
    if (ball.owner >= 0) {
      const owner = this.players[ball.owner];
      const fx = owner.faceX;
      const fy = owner.faceY;
      ball.x = owner.x + fx * BALL.dribbleGap;
      ball.y = owner.y + fy * BALL.dribbleGap;
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      return;
    }

    // Free ball: integrate, damp, arc through the air.
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
    const damp = Math.exp(-BALL.friction * dt);
    ball.vx *= damp;
    ball.vy *= damp;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.maxSpeed) {
      ball.vx = (ball.vx / speed) * BALL.maxSpeed;
      ball.vy = (ball.vy / speed) * BALL.maxSpeed;
    }

    // Keeper smother: a keeper close to a low ball claims it.
    for (const player of this.players) {
      if (player.role !== 'gk') continue;
      if (ball.z < 46 && distance(player.x, player.y, ball.x, ball.y) < 30) {
        if (this.keeperSave(player, 0)) return;
      }
    }

    // Goal or wall on the left / right.
    if (ball.x - BALL.radius <= PITCH.left || ball.x + BALL.radius >= PITCH.right) {
      const goingLeft = ball.x < PITCH.centerX;
      const inMouth = ball.y > GOAL_MOUTH_TOP && ball.y < GOAL_MOUTH_BOTTOM;
      const lineX = goingLeft ? PITCH.left : PITCH.right;
      const attacking = goingLeft ? 'herons' : 'foxes';
      if (inMouth && ball.z < BALL.crossbarHeight && speed > 60) {
        this.shotLog.atLine[attacking] += 1;
        // The keeper gets one last say before the net ripples.
        const defending = goingLeft ? 'foxes' : 'herons';
        const keeper = this.players.find((p) => p.team === defending && p.role === 'gk');
        if (keeper && this.keeperSave(keeper, lineX)) return;
        this.scoreGoal(goingLeft ? 'herons' : 'foxes');
        ball.x = clamp(ball.x, PITCH.left + 6, PITCH.right - 6);
        return;
      }
      if (inMouth && ball.z >= BALL.crossbarHeight && speed > 60) {
        this.shotLog.barred[attacking] += 1;
      }
      ball.x = goingLeft ? PITCH.left + BALL.radius : PITCH.right - BALL.radius;
      ball.vx = -ball.vx * 0.62;
      ball.vy *= 0.9;
    }
    // Walls top / bottom: the ball never leaves play.
    if (ball.y - BALL.radius <= PITCH.top) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.62;
    }
    if (ball.y + BALL.radius >= PITCH.bottom) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.62;
    }

    // A player runs onto a loose low ball and takes it — but a fast ball is
    // not caught this way: shots are the keeper's job (see keeperSave), or
    // they fly on toward the goal or the wall.
    if (ball.z < 20 && speed < 400) {
      let best = -1;
      let bestDistance = 26;
      for (let i = 0; i < this.players.length; i += 1) {
        const player = this.players[i];
        if (player.stumble > 0) continue;
        const d = distance(player.x, player.y, ball.x, ball.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      }
      if (best >= 0) {
        ball.owner = best;
        ball.lastTouch = this.players[best].team;
        this.players[best].passCd = 1.2;
      }
    }
  }

  updateConfetti(dt) {
    for (let i = this.confetti.length - 1; i >= 0; i -= 1) {
      const piece = this.confetti[i];
      piece.life -= dt;
      piece.vy += 320 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.angle += piece.spin * dt;
      if (piece.life <= 0 || piece.y > PITCH.bottom + 40) this.confetti.splice(i, 1);
    }
  }
}
