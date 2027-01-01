// Hammer & Frost — championship curling. A complete match against an AI
// skip who calls her shots, or a friend on the same keyboard, plus a Shot
// Lab of set-piece puzzles. You set the broom with the mouse, choose the
// turn and weight, deliver, then sweep: the brush warms the ice, the stone
// carries farther and holds its line, and the thermal trail shows it.

import {
  SHEET, makeStone, stepPhysics, anyMoving, settleStones, speedOf,
  distanceToButton, inHouse, isGuardPosition, iceForEnd, weightForDistance,
  drawWeight, guardWeight, takeoutWeight,
} from "./physics.js";
import {
  newMatch, nextThrower, stonesLeft, countingStones, shotStone, finishEnd,
  coachAdvice, endLabel, TEAM_NAMES,
} from "./match.js";
import { DIFFICULTIES, chooseShot, callAnnouncement } from "./ai-skip.js";
import { LAB_CHALLENGES, labStarsLabel } from "./shot-lab.js";
import {
  VIEW, TEAM_COLOURS, COLOURS, setZoom, drawBackdrop, drawSheet, drawStone,
  drawBrushTrail, drawSweepers, drawImpacts, drawStoneStreaks, drawAimGuide,
  panel, text, drawHouseCam, drawMinimap, drawWeightMeter, worldToScreen,
  screenToWorld, distanceLabel,
} from "./render.js";
import {
  initAudio, setMuted, isMuted, setRumble, setBrush, stoneClack,
  releaseWhoosh, crowdSwell, uiClick,
} from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const HUMAN = 0;
const AI_TEAM = 1;

const game = {
  screen: "menu",          // menu | match | lab | help
  phase: "aim",            // aim | slide | pause | endSummary | matchOver | labResult
  mode: "ai",              // ai | hotseat
  difficultyKey: "provincial",
  totalEnds: 8,
  match: null,
  stones: [],
  ice: iceForEnd(1, 5),
  cameraX: 34,
  cameraTarget: 34,
  zoom: 104,               // broadcast camera scale, eased toward zoomTarget
  zoomTarget: 104,
  impacts: [],             // granite-on-granite bursts {x, y, t0, force, seed}
  slowUntil: 0,            // brief slow-motion after a big takeout hit
  aimY: -0.55,
  spin: 1,
  weight01: 0.46,
  delivered: null,
  sweep: 0,
  sweepHeld: false,
  mouseWiggle: 0,
  trail: [],
  ghostPath: [],
  replayT: -1,
  banner: "",
  bannerUntil: 0,
  commentary: "Welcome to Hammer & Frost.",
  shotLog: [],
  pauseUntil: 0,
  aiPlan: null,
  labIndex: 0,
  labStars: [0, 0, 0, 0, 0, 0],
  labResult: null,
  lastEndResult: null,
  struckStone: false,
  fgzSnapshot: [],
  thrownBefore: 0,
  frozen: false,           // screenshot staging
  seed: 5,
  stats: { takeouts: 0, drawsInHouse: 0, shots: 0 },
};

const mouse = { x: 640, y: 300, down: false, lastX: 640, lastY: 300 };
const keys = new Set();
let buttons = [];

function now() { return performance.now(); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function setBanner(message, seconds = 3.2) {
  game.banner = message;
  game.bannerUntil = now() + seconds * 1000;
}

function logShot(entry) {
  game.shotLog.unshift(entry);
  game.shotLog = game.shotLog.slice(0, 7);
}

// Weight meter mapping: the marker speaks in stopping distance, so the
// guard / draw / takeout zones land where a skip expects them.
function speedForWeight01(w) {
  const distance = 17 + w * 46;
  return weightForDistance(distance, game.ice);
}
function weight01ForSpeed(speed) {
  const distance = (speed * speed) / (2 * 0.62 * game.ice.friction);
  return clamp((distance - 17) / 46, 0, 1);
}
function weightZones() {
  const g = weight01ForSpeed(guardWeight(game.ice));
  const d = weight01ForSpeed(drawWeight(game.ice));
  const t = weight01ForSpeed(takeoutWeight(game.ice));
  return [
    { from: Math.max(0, g - 0.045), to: g + 0.045, label: "GUARD", colour: "rgba(110,190,255,0.75)" },
    { from: d - 0.05, to: d + 0.05, label: "DRAW", colour: "rgba(120,230,160,0.8)" },
    { from: t - 0.06, to: Math.min(1, t + 0.06), label: "TAKEOUT", colour: "rgba(255,120,110,0.8)" },
  ];
}
function weightName(w) {
  const zones = weightZones();
  if (w < zones[0].from) return "short";
  if (w <= zones[0].to) return "guard weight";
  if (w < zones[1].from) return "front house";
  if (w <= zones[1].to) return "draw weight";
  if (w < zones[2].from) return "hack weight";
  if (w <= zones[2].to) return "takeout weight";
  return "peel weight";
}

// ---------------------------------------------------------------- match flow

function startMatch(mode) {
  game.mode = mode;
  game.screen = "match";
  game.match = newMatch(game.totalEnds, HUMAN);
  game.shotLog = [];
  game.stats = { takeouts: 0, drawsInHouse: 0, shots: 0 };
  beginEnd();
  setBanner(mode === "ai"
    ? `You (Garnet) vs Mara Voss (Gold) — ${DIFFICULTIES[game.difficultyKey].label}`
    : "Hotseat: Garnet vs Gold, same keyboard", 4);
}

function beginEnd() {
  game.stones = [];
  game.trail = [];
  game.ghostPath = [];
  game.delivered = null;
  game.ice = iceForEnd(game.match.end, game.seed);
  game.phase = "aim";
  game.cameraTarget = 32.6;
  game.commentary = `${endLabel(game.match)}. Ice is ${game.ice.name.toLowerCase()} — ${game.ice.note}. ` +
    (game.match.hammer === HUMAN ? "You hold the hammer." : "Gold holds the hammer.");
  prepareTurn();
}

function currentTeam() {
  if (game.screen === "lab") return HUMAN;
  return nextThrower(game.match);
}

function isHumanTurn() {
  if (game.screen === "lab") return true;
  if (game.mode === "hotseat") return true;
  return currentTeam() === HUMAN;
}

function prepareTurn() {
  game.phase = "aim";
  game.delivered = null;
  game.sweep = 0;
  game.replayT = -1;
  if (game.screen === "match" && !isHumanTurn()) {
    const difficulty = DIFFICULTIES[game.difficultyKey];
    game.aiPlan = chooseShot(game.stones, AI_TEAM, game.ice, game.match, difficulty, Math.random);
    game.aimY = game.aiPlan.aimY;
    game.spin = game.aiPlan.spin;
    game.weight01 = weight01ForSpeed(game.aiPlan.speed);
    game.commentary = callAnnouncement(game.aiPlan.call, "Mara Voss");
    game.pauseUntil = now() + 1500;
    game.phase = "aiAim";
  } else if (game.screen === "match") {
    const advice = coachAdvice(game.stones, currentTeam(), game.match);
    game.commentary = `Your stone. Coach suggests: ${advice.call.toLowerCase()}.`;
  }
}

function deliver(team, aimY, speed, spin, callName) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.delivered = true;
  const dx = SHEET.teeX - SHEET.hackX;
  const dy = aimY;
  const len = Math.hypot(dx, dy);
  stone.vx = (dx / len) * speed;
  stone.vy = (dy / len) * speed;
  stone.spin = spin;
  stone.moving = true;
  game.stones.push(stone);
  game.delivered = stone;
  game.trail = [];
  game.ghostPath = [{ x: stone.x, y: stone.y }];
  game.struckStone = false;
  game.thrownBefore = game.screen === "match"
    ? game.match.stonesThrown[0] + game.match.stonesThrown[1] : 99;
  // Free guard zone snapshot: opponent guards protected early in the end.
  game.fgzSnapshot = game.stones
    .filter((s) => s !== stone && s.team !== team && !s.removed && isGuardPosition(s))
    .map((s) => ({ id: s.id, x: s.x, y: s.y }));
  if (game.screen === "match") {
    game.match.stonesThrown[team]++;
    if (team === HUMAN) game.stats.shots++;
  }
  game.phase = "slide";
  game.cameraX = 12;
  game.cameraTarget = stone.x + 4;
  releaseWhoosh();
  if (callName) setBanner(callName, 2.4);
}

function deliverHuman() {
  if (game.phase !== "aim" || !isHumanTurn()) return;
  const team = currentTeam();
  const call = `${TEAM_NAMES[team]} delivers — ${weightName(game.weight01)}, ` +
    (game.spin > 0 ? "in-turn" : "out-turn");
  deliver(team, game.aimY, speedForWeight01(game.weight01), game.spin, call);
}

function finishSlide() {
  const delivered = game.delivered;
  const notes = settleStones(game.stones, delivered ? delivered.id : -1, game.struckStone);
  // Free guard zone ruling: an early removal is restored, shooter comes off.
  if (game.thrownBefore < 5 && delivered) {
    for (const snap of game.fgzSnapshot) {
      const guard = game.stones.find((s) => s.id === snap.id);
      if (guard && (guard.removed || !isGuardPosition(guard))) {
        guard.removed = false;
        guard.x = snap.x; guard.y = snap.y;
        guard.vx = 0; guard.vy = 0; guard.moving = false;
        delivered.removed = true;
        game.commentary = "Free guard zone! The guard is restored and the shooter comes off.";
        setBanner("Free guard zone — guard restored", 3);
      }
    }
  }
  for (const note of notes) {
    if (note.reason === "hogged") {
      game.commentary = `${TEAM_NAMES[note.stone.team]} stone hogged — it never crossed the far hog line.`;
    } else if (note.reason === "through the house") {
      game.commentary = "Too much weight — straight through the house.";
    }
  }
  if (delivered && !delivered.removed && game.screen === "match") {
    const counting = countingStones(game.stones);
    if (delivered.team === HUMAN && inHouse(delivered)) game.stats.drawsInHouse++;
    if (counting.team === delivered.team && counting.countingIds.includes(delivered.id)) {
      game.commentary = `${TEAM_NAMES[delivered.team]} sits shot, ${distanceLabel(delivered)}. ` +
        `${TEAM_NAMES[counting.team]} counts ${counting.count}.`;
    } else if (isGuardPosition(delivered)) {
      game.commentary = `${TEAM_NAMES[delivered.team]} guard is up in front of the house.`;
    }
  }
  if (delivered) {
    logShot(`${TEAM_NAMES[delivered.team]}: ${delivered.removed ? "removed" :
      inHouse(delivered) ? distanceLabel(delivered) :
      isGuardPosition(delivered) ? "guard" : "in play"}`);
  }
  setRumble(0);
  setBrush(0);
  game.sweep = 0;

  if (game.screen === "lab") {
    const challenge = LAB_CHALLENGES[game.labIndex];
    const stars = challenge.grade(game.stones, delivered);
    game.labResult = stars;
    game.labStars[game.labIndex] = Math.max(game.labStars[game.labIndex], stars);
    saveLabStars();
    game.phase = "labResult";
    if (stars >= 2) crowdSwell(stars === 3);
    return;
  }

  const thrown = game.match.stonesThrown[0] + game.match.stonesThrown[1];
  if (thrown >= 16) {
    const result = finishEnd(game.match, game.stones);
    game.lastEndResult = result;
    game.phase = game.match.finished ? "matchOver" : "endSummary";
    game.cameraTarget = 34.2;
    if (result.points > 0) crowdSwell(result.points >= 3);
    if (game.match.finished) {
      setBanner(game.match.winner === HUMAN && game.mode === "ai"
        ? "You win the match!" : `${TEAM_NAMES[game.match.winner]} wins the match`, 6);
    } else {
      setBanner(result.blank ? "Blank end — hammer stays"
        : `${TEAM_NAMES[result.scoredTeam]} scores ${result.points}`, 4);
    }
    return;
  }
  game.phase = "pause";
  game.pauseUntil = now() + 900;
  game.cameraTarget = 32.8;
}

function saveLabStars() {
  try { localStorage.setItem("hammer-frost-lab", JSON.stringify(game.labStars)); } catch { /* offline file */ }
}
function loadLabStars() {
  try {
    const raw = localStorage.getItem("hammer-frost-lab");
    if (raw) game.labStars = JSON.parse(raw);
  } catch { /* first visit */ }
}

function startLab(index) {
  game.screen = "lab";
  game.labIndex = clamp(index, 0, LAB_CHALLENGES.length - 1);
  game.ice = iceForEnd(game.labIndex + 1, game.seed);
  game.stones = LAB_CHALLENGES[game.labIndex].setup();
  game.trail = [];
  game.ghostPath = [];
  game.delivered = null;
  game.labResult = null;
  game.phase = "aim";
  game.cameraTarget = 32.6;
  game.commentary = LAB_CHALLENGES[game.labIndex].brief;
  setBanner(`Shot Lab ${game.labIndex + 1}: ${LAB_CHALLENGES[game.labIndex].name}`, 3);
}

// ------------------------------------------------------------------- update

function update(dt) {
  if (game.frozen) return;
  // Camera glides toward its target; during a slide it rides with the stone
  // and zooms in as the house approaches, broadcast style. Aiming stays
  // wide enough to hold the whole house and the broom in one frame.
  if (game.phase === "slide" && game.delivered) {
    game.cameraTarget = clamp(game.delivered.x + 3.1, 9, 34.45);
    const approach = clamp((game.delivered.x - 18) / 15, 0, 1);
    game.zoomTarget = 98 + approach * 36;
  } else if (game.screen === "menu") {
    game.zoomTarget = 116;
  } else if (game.phase === "endSummary" || game.phase === "matchOver") {
    game.zoomTarget = 122;
  } else {
    game.zoomTarget = 104;
  }
  game.cameraX += (game.cameraTarget - game.cameraX) * Math.min(1, dt * 2.6);
  game.zoom += (game.zoomTarget - game.zoom) * Math.min(1, dt * 2.2);
  game.impacts = game.impacts.filter((hit) => now() - hit.t0 < 560);

  // Thermal trail cools.
  for (const point of game.trail) point.heat -= dt * 0.22;
  game.trail = game.trail.filter((p) => p.heat > 0.02);

  if (game.phase === "aiAim" && now() >= game.pauseUntil) {
    const plan = game.aiPlan;
    deliver(AI_TEAM, plan.aimY, plan.speed, plan.spin,
      `Mara Voss: ${plan.call}`);
  }
  if (game.phase === "pause" && now() >= game.pauseUntil) {
    prepareTurn();
  }
  if (game.replayT >= 0) {
    game.replayT += dt / 3.2;
    if (game.replayT > 1) game.replayT = -1;
  }

  if (game.phase !== "slide") return;
  const fast = keys.has("KeyF") ? 2.6 : 1;
  // Takeout theatre: a heavy hit drops into brief slow motion so the
  // contact, the burst and the loser's exit all land.
  const slow = now() < game.slowUntil ? 0.32 : 1;
  const simDt = dt * 1.45 * fast * slow;

  // Sweeping: hold Space / mouse, or scrub the mouse. The AI sweeps her
  // own stone with intent; in hotseat whoever holds the brush sweeps.
  let targetSweep = 0;
  if (game.screen === "match" && game.mode === "ai" && game.delivered &&
      game.delivered.team === AI_TEAM) {
    const difficulty = DIFFICULTIES[game.difficultyKey];
    targetSweep = speedOf(game.delivered) > 1.2 ? difficulty.sweep : difficulty.sweep * 0.5;
  } else if (game.sweepHeld || mouse.down || keys.has("Space")) {
    targetSweep = 1;
  }
  game.mouseWiggle = Math.max(0, game.mouseWiggle - dt * 2.2);
  targetSweep = Math.max(targetSweep, clamp(game.mouseWiggle, 0, 1));
  game.sweep += (targetSweep - game.sweep) * Math.min(1, dt * 9);

  const events = stepPhysics(game.stones, simDt, game.ice, game.sweep,
    game.delivered ? game.delivered.id : -1);
  for (const event of events) {
    stoneClack(event.impact);
    const stoneA = game.stones.find((s) => s.id === event.a);
    const stoneB = game.stones.find((s) => s.id === event.b);
    if (stoneA && stoneB && event.impact > 0.55) {
      game.impacts.push({
        x: (stoneA.x + stoneB.x) / 2,
        y: (stoneA.y + stoneB.y) / 2,
        t0: now(),
        force: event.impact,
        seed: (event.a * 7 + event.b * 13) % 6.28,
      });
    }
    if (game.delivered && (event.a === game.delivered.id || event.b === game.delivered.id)) {
      game.struckStone = true;
      if (game.delivered.team === HUMAN) game.stats.takeouts++;
      if (event.impact > 1.5) {
        game.slowUntil = now() + 480;
        setBanner("TAKEOUT! Granite on granite", 2.2);
        crowdSwell(true);
      }
    }
    if (event.impact > 1.4) game.commentary = "Big weight — granite on granite!";
  }
  if (game.delivered && game.delivered.moving) {
    game.ghostPath.push({ x: game.delivered.x, y: game.delivered.y });
    if (game.sweep > 0.22) {
      const d = game.delivered;
      const sp = speedOf(d) || 1;
      game.trail.push({
        x: d.x + (d.vx / sp) * 0.55,
        y: d.y + (d.vy / sp) * 0.55,
        heat: game.sweep,
      });
      if (game.trail.length > 260) game.trail.shift();
    }
  }
  const fastest = Math.max(0, ...game.stones.filter((s) => !s.removed).map(speedOf));
  setRumble(fastest);
  setBrush(game.sweep);
  if (!anyMoving(game.stones)) finishSlide();
}

// -------------------------------------------------------------------- input

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.width / rect.width),
    y: (event.clientY - rect.top) * (VIEW.height / rect.height),
  };
}

canvas.addEventListener("mousemove", (event) => {
  const p = canvasPoint(event);
  const moved = Math.hypot(p.x - mouse.lastX, p.y - mouse.lastY);
  if (game.phase === "slide") game.mouseWiggle = clamp(game.mouseWiggle + moved / 260, 0, 1);
  mouse.x = p.x; mouse.y = p.y;
  mouse.lastX = p.x; mouse.lastY = p.y;
  if (game.phase === "aim" && isHumanTurn() &&
      p.x > VIEW.sheetLeft && p.x < VIEW.sheetRight) {
    const world = screenToWorld(game.cameraX, p.x, p.y);
    game.aimY = clamp(world.y, -1.9, 1.9);
  }
});

canvas.addEventListener("mousedown", (event) => {
  initAudio();
  const p = canvasPoint(event);
  mouse.down = true;
  for (const button of buttons) {
    if (p.x >= button.x && p.x <= button.x + button.w &&
        p.y >= button.y && p.y <= button.y + button.h) {
      uiClick();
      button.action();
      return;
    }
  }
  if (game.phase === "slide") game.sweepHeld = true;
});

window.addEventListener("mouseup", () => {
  mouse.down = false;
  game.sweepHeld = false;
});

canvas.addEventListener("wheel", (event) => {
  if (game.phase === "aim" && isHumanTurn()) {
    game.weight01 = clamp(game.weight01 - Math.sign(event.deltaY) * 0.012, 0, 1);
    event.preventDefault();
  }
}, { passive: false });

window.addEventListener("keydown", (event) => {
  initAudio();
  keys.add(event.code);
  if (["Space", "ArrowUp", "ArrowDown"].includes(event.code)) event.preventDefault();
  if (event.repeat) return;
  switch (event.code) {
    case "KeyA": case "ArrowLeft":
      if (game.phase === "aim") game.spin = 1;
      break;
    case "KeyD": case "ArrowRight":
      if (game.phase === "aim") game.spin = -1;
      break;
    case "KeyW": case "ArrowUp":
      if (game.phase === "aim") game.weight01 = clamp(game.weight01 + 0.015, 0, 1);
      break;
    case "KeyS": case "ArrowDown":
      if (game.phase === "aim") game.weight01 = clamp(game.weight01 - 0.015, 0, 1);
      break;
    case "Space": case "Enter":
      if (game.phase === "aim") deliverHuman();
      else if (game.phase === "endSummary") beginEnd();
      else if (game.phase === "labResult") startLab(game.labIndex + 1);
      break;
    case "KeyR":
      if (game.ghostPath.length > 4 && game.phase !== "slide") game.replayT = 0;
      break;
    case "KeyM":
      setMuted(!isMuted());
      setBanner(isMuted() ? "Sound off" : "Sound on", 1.4);
      break;
    case "KeyH":
      game.screen = game.screen === "help" ? "menu" : "help";
      break;
    case "Escape":
      game.screen = "menu";
      game.phase = "aim";
      break;
  }
});

window.addEventListener("keyup", (event) => keys.delete(event.code));

// ------------------------------------------------------------------- render

function drawButton(x, y, w, h, label, action, opts = {}) {
  buttons.push({ x, y, w, h, action });
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.save();
  ctx.fillStyle = opts.primary ? (hover ? "#e04a5e" : "#c23b4e")
    : hover ? "rgba(70, 120, 170, 0.55)" : "rgba(24, 52, 82, 0.9)";
  ctx.strokeStyle = opts.primary ? "#ffb3bc" : "rgba(201,162,77,0.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 11);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, opts.size || 17, "#ffffff", "center", 800);
  ctx.restore();
}

function wrapText(value, x, y, maxWidth, lineHeight, size, colour, weight = 600) {
  ctx.font = `${weight} ${size}px 'Segoe UI', system-ui, sans-serif`;
  const words = value.split(" ");
  let line = "";
  let cy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, cy, size, colour, "left", weight);
      line = word;
      cy += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) text(ctx, line, x, cy, size, colour, "left", weight);
  return cy + lineHeight;
}

function winProbability() {
  if (!game.match) return 0.5;
  const diff = game.match.scores[0] - game.match.scores[1];
  const endsLeft = Math.max(0, game.match.totalEnds - game.match.endScores.length);
  const counting = countingStones(game.stones);
  let edge = diff * 0.11 - endsLeft * 0.012 * Math.sign(diff || 1);
  if (counting.team === 0) edge += counting.count * 0.05;
  if (counting.team === 1) edge -= counting.count * 0.05;
  if (game.match.hammer === 0) edge += 0.04; else edge -= 0.04;
  return clamp(0.5 + edge, 0.05, 0.93);
}

function drawLeftPanel() {
  panel(ctx, 14, 14, 288, 692, null);
  text(ctx, "⚒ HAMMER & FROST", 30, 50, 26, "#ffffff", "left", 900);
  text(ctx, "Sweep It Home — championship curling", 32, 73, 13.5, "#ffd97a", "left", 750);
  if (game.screen === "lab") {
    const challenge = LAB_CHALLENGES[game.labIndex];
    text(ctx, `SHOT LAB ${game.labIndex + 1} / ${LAB_CHALLENGES.length}`, 32, 112, 13, COLOURS.GOLD_LINE, "left", 800);
    text(ctx, challenge.name, 32, 140, 24, "#ffffff", "left", 900);
    wrapText(challenge.brief, 32, 168, 252, 21, 15, COLOURS.INK);
    text(ctx, "Your stars", 32, 250, 13, COLOURS.GOLD_LINE, "left", 800);
    LAB_CHALLENGES.forEach((c, i) => {
      text(ctx, `${i + 1}. ${c.name}`, 32, 278 + i * 26, 14,
        i === game.labIndex ? "#ffffff" : COLOURS.DIM, "left", i === game.labIndex ? 800 : 600);
      text(ctx, labStarsLabel(game.labStars[i]), 284, 278 + i * 26, 15, "#ffd97a", "right", 800);
    });
  } else if (game.match) {
    const m = game.match;
    // Scoreboard: big numbers, hammer marker, end-by-end strip.
    for (const team of [0, 1]) {
      const y = 104 + team * 58;
      ctx.fillStyle = TEAM_COLOURS[team].main;
      ctx.beginPath();
      ctx.arc(48, y - 8, 13, 0, Math.PI * 2);
      ctx.fill();
      const label = game.mode === "ai"
        ? (team === HUMAN ? "You · Garnet" : "Mara Voss · Gold")
        : TEAM_NAMES[team];
      text(ctx, label, 72, y, 18, "#ffffff", "left", 850);
      text(ctx, String(m.scores[team]), 284, y + 6, 42, "#ffffff", "right", 900);
      if (m.hammer === team) {
        text(ctx, "⚒ HAMMER", 72, y + 24, 12, "#ffd97a", "left", 800);
      }
      // Stones remaining as pips.
      const left = stonesLeft(m, team);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i < left ? TEAM_COLOURS[team].main : "rgba(255,255,255,0.16)";
        ctx.beginPath();
        ctx.arc(196 + i * 11, y + 18, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    text(ctx, `${endLabel(m)}  ·  Ice: ${game.ice.name}`, 32, 252, 15, COLOURS.INK, "left", 700);
    text(ctx, game.ice.note, 32, 274, 13, COLOURS.DIM, "left", 600);
    // End-by-end table.
    let table = "Ends  ";
    m.endScores.forEach((line, i) => {
      table += `${i + 1}:${line.garnet}-${line.gold}  `;
    });
    if (m.endScores.length === 0) table += "— first end in play";
    wrapText(table, 32, 300, 252, 19, 13, COLOURS.DIM, 700);
    // Win probability bar.
    const prob = winProbability();
    text(ctx, `Win chance — Garnet ${Math.round(prob * 100)}%`, 32, 356, 13, COLOURS.GOLD_LINE, "left", 800);
    ctx.fillStyle = TEAM_COLOURS[1].main;
    ctx.beginPath();
    ctx.roundRect(32, 366, 252, 12, 6);
    ctx.fill();
    ctx.fillStyle = TEAM_COLOURS[0].main;
    ctx.beginPath();
    ctx.roundRect(32, 366, 252 * prob, 12, 6);
    ctx.fill();
  }
  drawMinimap(ctx, game.stones, game.cameraX, { x: 32, y: 398, w: 120, h: 292 });
  // Coach card beside the minimap. While a stone slides the coach stops
  // calling the next shot and shouts the sweep instead, like a real skip.
  panel(ctx, 164, 398, 138, 292, "Coach");
  if (game.screen === "match" && game.match && game.phase === "slide") {
    text(ctx, "💬", 178, 450, 17, "#ffd97a", "left", 900);
    const shout = game.sweep > 0.6 ? "SWEEP! SWEEP!"
      : game.sweep > 0.25 ? "Sweep — carry it!"
      : "Hold SPACE to sweep";
    wrapText(shout, 178, 478, 112, 22, 17.5, "#ffd97a", 900);
    wrapText("Warm ice carries the stone farther and holds it straighter. Watch the amber trail.",
      178, 548, 112, 18, 12.5, COLOURS.INK);
  } else if (game.screen === "match" && game.match) {
    const advice = coachAdvice(game.stones, HUMAN, game.match);
    text(ctx, "💬", 178, 450, 17, "#ffd97a", "left", 900);
    wrapText(advice.call, 178, 478, 112, 22, 17.5, "#ffd97a", 900);
    wrapText(advice.why, 178, 548, 112, 18, 12.5, COLOURS.INK);
  } else {
    wrapText("Sweeping carries the stone farther and holds it straighter. Watch the amber trail cool.", 178, 452, 112, 18, 12.5, COLOURS.INK);
  }
}

function drawRightPanel() {
  const counting = countingStones(game.stones);
  drawHouseCam(ctx, game.stones, counting.countingIds, { x: 978, y: 14, w: 288, h: 288 });
  // Shot call / commentary.
  panel(ctx, 978, 314, 288, 118, game.phase === "aiAim" ? "Mara Voss calls" : "On the sheet");
  wrapText(game.commentary, 996, 356, 252, 20, 15, COLOURS.INK, 650);
  if (counting.team !== null) {
    text(ctx, `${TEAM_NAMES[counting.team]} counts ${counting.count}`,
      996, 418, 15, TEAM_COLOURS[counting.team].light, "left", 900);
  }
  // Weight or sweep meter.
  if (game.phase === "slide") {
    panel(ctx, 978, 444, 288, 104, "Sweeping");
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.roundRect(994, 488, 256, 20, 9);
    ctx.fill();
    const grad = ctx.createLinearGradient(994, 0, 1250, 0);
    grad.addColorStop(0, "#ff8c3a");
    grad.addColorStop(1, "#ffe9a8");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(994, 488, 256 * clamp(game.sweep, 0, 1), 20, 9);
    ctx.fill();
    text(ctx, game.sweep > 0.6 ? "HARD! Carry it!" : game.sweep > 0.25 ? "Sweeping…" : "Hold SPACE / scrub mouse",
      996, 534, 14, COLOURS.INK, "left", 700);
  } else {
    drawWeightMeter(ctx, { x: 978, y: 444, w: 288, h: 104 },
      game.phase === "aim" || game.phase === "aiAim" ? game.weight01 : null,
      weightZones());
    if (game.phase === "aim" || game.phase === "aiAim") {
      text(ctx, `${weightName(game.weight01)} · ${game.spin > 0 ? "in-turn ↷" : "out-turn ↶"}`,
        1250, 470, 14, COLOURS.INK, "right", 700);
    }
  }
  // Shot log.
  panel(ctx, 978, 560, 288, 146, "Shot log");
  game.shotLog.slice(0, 5).forEach((entry, i) => {
    text(ctx, entry, 996, 600 + i * 21, 13.5, i === 0 ? "#ffffff" : COLOURS.DIM, "left", i === 0 ? 750 : 600);
  });
  if (game.shotLog.length === 0) {
    text(ctx, "No stones thrown yet.", 996, 600, 13.5, COLOURS.DIM, "left", 600);
  }
}

function drawStonesOnSheet() {
  const counting = countingStones(game.stones);
  const shot = shotStone(game.stones);
  for (const stone of game.stones) {
    if (stone.removed) continue;
    const p = worldToScreen(game.cameraX, stone.x, stone.y);
    if (p.sy < -50 || p.sy > VIEW.height + 50) continue;
    drawStone(ctx, p.sx, p.sy, SHEET.stoneRadius * VIEW.scale, stone.team, stone.angle, {
      counting: counting.countingIds.includes(stone.id),
      shot: shot && shot.id === stone.id && game.phase !== "slide",
    });
  }
  // Replay ghost along the recorded path.
  if (game.replayT >= 0 && game.ghostPath.length > 2) {
    const index = Math.floor(game.replayT * (game.ghostPath.length - 1));
    const point = game.ghostPath[index];
    const p = worldToScreen(game.cameraX, point.x, point.y);
    drawStone(ctx, p.sx, p.sy, SHEET.stoneRadius * VIEW.scale,
      game.delivered ? game.delivered.team : 0, index * 0.05, { ghost: true });
    text(ctx, "REPLAY", 640, 44, 15, "#ffd97a", "center", 900);
  }
}

function drawBanner() {
  if (!game.banner || now() > game.bannerUntil) return;
  ctx.save();
  ctx.font = "900 30px 'Segoe UI', system-ui, sans-serif";
  const w = ctx.measureText(game.banner).width + 64;
  const x = 640 - w / 2;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "rgba(142, 31, 48, 0.95)");
  grad.addColorStop(0.5, "rgba(8, 22, 38, 0.95)");
  grad.addColorStop(1, "rgba(168, 116, 26, 0.95)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLOURS.GOLD_LINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(x, 20, w, 56, 16);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  text(ctx, game.banner, 640, 58, 30, "#ffffff", "center", 900);
  ctx.restore();
}

function drawAimHud() {
  if (game.phase !== "aim" && game.phase !== "aiAim") return;
  drawAimGuide(ctx, game.cameraX, game.aimY, game.spin, game.weight01);
  if (game.phase === "aim" && isHumanTurn()) {
    const hint = game.screen === "lab"
      ? "Mouse: broom · A/D: turn · W/S or wheel: weight · SPACE: deliver"
      : "Mouse: broom · A/D: turn · W/S: weight · SPACE: deliver · sweep while it slides";
    ctx.save();
    ctx.fillStyle = "rgba(8,22,38,0.85)";
    ctx.beginPath();
    ctx.roundRect(348, 668, 584, 38, 11);
    ctx.fill();
    text(ctx, hint, 640, 692, 14.5, "#ffffff", "center", 700);
    ctx.restore();
    drawButton(776, 604, 172, 52, "Deliver stone", deliverHuman, { primary: true, size: 16 });
  }
}

function drawMenu() {
  // The sheet behind the menu is a live staged position, not a picture:
  // a garnet stone mid-sweep, brush trail glowing, house beyond.
  drawBackdrop(ctx);
  drawSheet(ctx, game.cameraX, game.ice);
  drawBrushTrail(ctx, game.cameraX, game.trail);
  drawStonesOnSheet();
  if (game.delivered) {
    drawSweepers(ctx, game.cameraX, game.delivered, 0.92, now());
  }
  ctx.fillStyle = "rgba(5, 14, 26, 0.34)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.save();
  ctx.globalAlpha = 0.93;
  panel(ctx, 296, 40, 688, 640, null);
  ctx.restore();
  // Title with a garnet-to-gold broadcast gradient.
  ctx.save();
  const titleGrad = ctx.createLinearGradient(360, 0, 920, 0);
  titleGrad.addColorStop(0, "#ff8b9b");
  titleGrad.addColorStop(0.5, "#ffffff");
  titleGrad.addColorStop(1, "#ffd97a");
  ctx.font = "900 62px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = titleGrad;
  ctx.fillText("HAMMER & FROST", 640, 118);
  ctx.restore();
  text(ctx, "SWEEP IT HOME", 640, 152, 24, "#ffd97a", "center", 900);
  text(ctx, "Championship curling vs Mara Voss, the AI skip who calls her shots",
    640, 180, 16, COLOURS.INK, "center", 650);

  // Five-second onboarding: three chips, the whole game in one glance.
  const steps = [
    ["1", "AIM", "mouse sets the broom"],
    ["2", "WEIGHT", "W/S · guard, draw, takeout"],
    ["3", "SWEEP!", "hold SPACE, carry it home"],
  ];
  steps.forEach(([num, head, sub], i) => {
    const x = 340 + i * 204;
    ctx.save();
    const chip = ctx.createLinearGradient(x, 204, x, 282);
    chip.addColorStop(0, "rgba(30, 66, 102, 0.95)");
    chip.addColorStop(1, "rgba(12, 32, 54, 0.95)");
    ctx.fillStyle = chip;
    ctx.strokeStyle = "rgba(201, 162, 77, 0.7)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, 204, 192, 78, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i === 2 ? "#d63a4e" : "#c9a24d";
    ctx.beginPath();
    ctx.arc(x + 30, 232, 17, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, num, x + 30, 239, 19, "#ffffff", "center", 900);
    text(ctx, head, x + 56, 240, 20, "#ffffff", "left", 900);
    text(ctx, sub, x + 16, 268, 12.5, COLOURS.DIM, "left", 650);
    ctx.restore();
  });

  const features = [
    "⚒  8 ends · hammer · blank ends · extra end · free guard zone",
    "◎  AI skip simulates guards, freezes, peels & takeouts — out loud",
    "★  Shot Lab puzzles · coach who reads the house · 2P hotseat",
  ];
  features.forEach((line, i) => text(ctx, line, 640, 318 + i * 27, 15.5, COLOURS.INK, "center", 650));

  drawButton(420, 408, 440, 62, `▶  Play match vs Mara Voss (${game.totalEnds} ends)`,
    () => startMatch("ai"), { primary: true, size: 19 });
  drawButton(420, 482, 212, 48, `Ends: ${game.totalEnds}`, () => {
    const options = [4, 6, 8, 10];
    game.totalEnds = options[(options.indexOf(game.totalEnds) + 1) % options.length];
  });
  drawButton(648, 482, 212, 48, DIFFICULTIES[game.difficultyKey].label, () => {
    const keysList = Object.keys(DIFFICULTIES);
    game.difficultyKey = keysList[(keysList.indexOf(game.difficultyKey) + 1) % keysList.length];
  });
  drawButton(420, 542, 212, 48, "2 players, 1 keyboard", () => startMatch("hotseat"), { size: 15 });
  drawButton(648, 542, 212, 48, "Shot Lab ★ puzzles", () => startLab(0), { size: 15 });
  drawButton(520, 602, 240, 42, "How to play", () => { game.screen = "help"; });
  text(ctx, "A/D turn · SPACE deliver & sweep · F fast · R replay · M sound · H help",
    640, 668, 13, COLOURS.DIM, "center", 600);
}

function drawHelp() {
  drawBackdrop(ctx);
  panel(ctx, 240, 48, 800, 624, null);
  text(ctx, "HOW TO PLAY", 640, 112, 38, "#ffffff", "center", 900);
  const lines = [
    ["The game", "Two teams slide 8 stones each per end toward the house. Only the team with the stone closest to the button scores — one point for each of its stones closer than the opponent's best."],
    ["The hammer", "The team that did not score throws last next end: the hammer. Blank an end (nobody scores) and the hammer stays. Tied after the last end? Extra end."],
    ["Delivering", "Move the mouse to place the skip's broom. A/D chooses in-turn or out-turn — rotation makes the stone curl late. W/S or the wheel sets weight: guard, draw or takeout. SPACE delivers."],
    ["Sweeping", "While your stone slides, hold SPACE, hold the mouse, or scrub the mouse to sweep. Warm ice means less friction and less curl: the stone carries farther and straighter. The amber trail is the heat you made."],
    ["Rules in play", "A stone that stops short of the far hog line comes off. Guards in the free guard zone cannot be removed until the sixth stone of the end. Stones out the side or back are gone."],
    ["The coach", "The coach card reads the house and suggests a call, the same reading Mara Voss uses. Ignore it whenever you see a better shot."],
  ];
  let y = 152;
  for (const [title, body] of lines) {
    text(ctx, title, 300, y, 17, "#ffd97a", "left", 850);
    y = wrapText(body, 300, y + 24, 680, 21, 15, COLOURS.INK) + 14;
  }
  drawButton(490, 596, 300, 50, "Back", () => { game.screen = "menu"; }, { primary: true });
}

function drawEndSummary() {
  const m = game.match;
  const result = game.lastEndResult;
  ctx.fillStyle = "rgba(5, 14, 26, 0.45)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 390, 150, 500, 420, null);
  const title = game.phase === "matchOver"
    ? (m.winner === HUMAN && game.mode === "ai" ? "🏆 You win!" : `🏆 ${TEAM_NAMES[m.winner]} wins`)
    : result && result.blank ? "Blank end"
    : `${TEAM_NAMES[result.scoredTeam]} scores ${result.points}`;
  text(ctx, title, 640, 226, 40, "#ffffff", "center", 900);
  text(ctx, `Garnet ${m.scores[0]} — ${m.scores[1]} Gold`, 640, 276, 30, "#ffd97a", "center", 900);
  let y = 322;
  m.endScores.forEach((line, i) => {
    text(ctx, `End ${i + 1}`, 500, y, 16, COLOURS.DIM, "left", 700);
    text(ctx, `${line.garnet} — ${line.gold}`, 780, y, 16, COLOURS.INK, "right", 800);
    y += 26;
  });
  if (game.phase === "matchOver") {
    text(ctx, `Your shots: ${game.stats.shots} · in the house: ${game.stats.drawsInHouse} · takeouts: ${game.stats.takeouts}`,
      640, y + 16, 15, COLOURS.DIM, "center", 650);
    drawButton(470, 478, 340, 54, "Back to menu", () => { game.screen = "menu"; }, { primary: true });
  } else {
    text(ctx, m.extraEnd ? "Tied — extra end decides it."
      : `Next: ${endLabel(m)} · hammer ${m.hammer === HUMAN ? "yours" : "Gold's"}`,
      640, y + 16, 16, COLOURS.INK, "center", 700);
    drawButton(470, 478, 340, 54, "Next end", () => beginEnd(), { primary: true });
  }
}

function drawLabResult() {
  const stars = game.labResult || 0;
  ctx.fillStyle = "rgba(5, 14, 26, 0.4)";
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 420, 190, 440, 340, null);
  text(ctx, LAB_CHALLENGES[game.labIndex].name, 640, 262, 32, "#ffffff", "center", 900);
  text(ctx, labStarsLabel(stars), 640, 330, 54, "#ffd97a", "center", 900);
  const verdict = ["No stars — the ice wins this one.", "On the board. Sweep it home next time.",
    "Fine shot, skip.", "Perfect. The crowd is on its feet."][stars];
  text(ctx, verdict, 640, 376, 17, COLOURS.INK, "center", 650);
  drawButton(470, 408, 160, 50, "Retry", () => startLab(game.labIndex));
  if (game.labIndex < LAB_CHALLENGES.length - 1) {
    drawButton(650, 408, 160, 50, "Next shot", () => startLab(game.labIndex + 1), { primary: true });
  } else {
    drawButton(650, 408, 160, 50, "Menu", () => { game.screen = "menu"; }, { primary: true });
  }
}

// Broadcast scorebug across the foot of the sheet: the event, the end,
// who holds the hammer and who is counting, readable in one glance —
// and in one screenshot.
function drawScorebug() {
  if (game.screen !== "match" || !game.match) return;
  if (game.phase === "aim" || game.phase === "aiAim") return;
  const m = game.match;
  const counting = countingStones(game.stones);
  const hammerWho = game.mode === "ai"
    ? (m.hammer === HUMAN ? "HAMMER: YOU" : "HAMMER: MARA VOSS")
    : `HAMMER: ${TEAM_NAMES[m.hammer].toUpperCase()}`;
  const countingText = counting.team !== null
    ? `  •  ${TEAM_NAMES[counting.team].toUpperCase()} COUNTS ${counting.count}`
    : "";
  const label = `⚒ HAMMER & FROST  •  ${endLabel(m).toUpperCase()}  •  ${hammerWho}${countingText}`;
  ctx.save();
  ctx.font = "900 16px 'Segoe UI', system-ui, sans-serif";
  const w = ctx.measureText(label).width + 52;
  const x = 640 - w / 2;
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "rgba(142, 31, 48, 0.94)");
  grad.addColorStop(0.5, "rgba(8, 22, 38, 0.94)");
  grad.addColorStop(1, "rgba(168, 116, 26, 0.94)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = COLOURS.GOLD_LINE;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(x, 676, w, 36, 18);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, 640, 700, 16, "#ffffff", "center", 900);
  ctx.restore();
}

function render() {
  buttons = [];
  setZoom(game.zoom);
  if (game.screen === "menu") { drawMenu(); drawBanner(); return; }
  if (game.screen === "help") { drawHelp(); return; }
  drawBackdrop(ctx);
  drawSheet(ctx, game.cameraX, game.ice);
  drawBrushTrail(ctx, game.cameraX, game.trail);
  drawAimHud();
  if (game.phase === "slide" && game.delivered) {
    drawStoneStreaks(ctx, game.cameraX, game.delivered);
  }
  drawStonesOnSheet();
  if (game.phase === "slide" && game.delivered) {
    drawSweepers(ctx, game.cameraX, game.delivered, game.sweep, now());
  }
  drawImpacts(ctx, game.cameraX, game.impacts, now());
  drawLeftPanel();
  drawRightPanel();
  drawScorebug();
  drawBanner();
  if (game.phase === "endSummary" || game.phase === "matchOver") drawEndSummary();
  if (game.phase === "labResult") drawLabResult();
}

// ------------------------------------------------- staged screenshot scenes
// Deterministic positions rendered by the real game code, used for the
// entry screenshots and handy for checking the HUD at a glance.

function stagedStone(team, x, y, angle = 0.6) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  return stone;
}

function stageScene(name) {
  game.frozen = true;
  loadLabStars();
  if (name === "menu") {
    game.screen = "menu";
    game.ice = iceForEnd(3, game.seed);
    game.cameraX = 34.15;
    game.cameraTarget = 34.15;
    game.zoom = 116;
    game.zoomTarget = 116;
    const sweeping = stagedStone(0, SHEET.teeX - 2.55, -0.62, 1.9);
    sweeping.vx = 2.4; sweeping.vy = 0.3; sweeping.moving = true; sweeping.spin = 1;
    game.delivered = sweeping;
    game.stones = [
      stagedStone(1, SHEET.teeX - 2.9, 0.3), stagedStone(0, SHEET.teeX - 0.3, -0.35),
      stagedStone(1, SHEET.teeX + 0.55, 0.5), stagedStone(0, SHEET.teeX + 0.95, -0.95),
      stagedStone(1, SHEET.teeX - 1.15, 1.05), sweeping,
    ];
    game.trail = [];
    for (let i = 0; i < 40; i++) {
      const t = i / 39;
      game.trail.push({
        x: 26.2 + t * 6.1,
        y: -1.35 + t * 0.72 + Math.sin(t * 9) * 0.05,
        heat: 0.15 + t * 0.85,
      });
    }
    game.banner = "";
    return;
  }
  game.screen = "match";
  game.mode = "ai";
  game.match = newMatch(8, HUMAN);
  game.match.end = 6;
  game.match.scores = [4, 3];
  game.match.endScores = [
    { garnet: 2, gold: 0 }, { garnet: 0, gold: 1 }, { garnet: 1, gold: 0 },
    { garnet: 0, gold: 2 }, { garnet: 1, gold: 0 },
  ];
  game.match.hammer = HUMAN;
  game.match.stonesThrown = [5, 5];
  game.ice = iceForEnd(6, game.seed);
  game.shotLog = ["Gold: guard", "Garnet: 0.42 m from button", "Gold: 0.87 m from button",
    "Garnet: guard", "Gold: removed"];
  if (name === "aim") {
    game.phase = "aim";
    game.cameraX = 33.35;
    game.zoom = 104;
    game.zoomTarget = 104;
    game.aimY = -0.72;
    game.spin = 1;
    game.weight01 = weight01ForSpeed(drawWeight(game.ice));
    game.stones = [
      stagedStone(1, SHEET.teeX - 3.05, 0.12), stagedStone(1, SHEET.teeX + 0.3, 0.28),
      stagedStone(0, SHEET.teeX + 0.85, -0.6), stagedStone(0, SHEET.teeX - 2.35, -1.3),
      stagedStone(1, SHEET.teeX - 1.25, 1.2),
    ];
    game.match.stonesThrown = [5, 6]; // odd total: hammer (you) to throw
    game.commentary = "Your stone. Coach suggests: draw around the guard.";
    game.banner = "End 6 — you hold the hammer";
    game.bannerUntil = now() + 60000;
  } else if (name === "sweep") {
    // The cover: whole house up top, the draw curling in below it, two
    // sweepers full-size in the foreground and the thermal trail behind.
    game.phase = "slide";
    game.cameraX = 34.32;
    game.zoom = 130;
    game.zoomTarget = 130;
    const moving = stagedStone(0, SHEET.teeX - 2.02, -0.58, 1.9);
    moving.vx = 2.7; moving.vy = 0.34; moving.moving = true; moving.spin = 1;
    game.delivered = moving;
    game.sweep = 0.95;
    game.stones = [
      stagedStone(1, SHEET.teeX - 2.25, 0.85), stagedStone(1, SHEET.teeX + 0.32, 0.3),
      stagedStone(0, SHEET.teeX + 0.88, -0.62), stagedStone(1, SHEET.teeX - 1.05, 1.28),
      stagedStone(0, SHEET.teeX - 0.55, -1.05),
      moving,
    ];
    game.trail = [];
    for (let i = 0; i < 46; i++) {
      const t = i / 45;
      game.trail.push({
        x: 25.9 + t * 6.7,
        y: -1.42 + t * 0.86 + Math.sin(t * 9) * 0.05,
        heat: 0.12 + t * 0.88,
      });
    }
    game.commentary = "Sweeping hard — warm ice carries it around the guard!";
    game.banner = "SWEEP! Garnet draws around the guard";
    game.bannerUntil = now() + 60000;
  } else if (name === "takeout") {
    // Granite on granite at the button: the shooter has just arrived,
    // gold is leaving, the burst is still in the air.
    game.phase = "slide";
    game.cameraX = 34.42;
    game.zoom = 132;
    game.zoomTarget = 132;
    const shooter = stagedStone(0, SHEET.teeX - 1.02, -0.3, 2.6);
    shooter.vx = 1.6; shooter.vy = 0.24; shooter.moving = true; shooter.spin = 1;
    const victim = stagedStone(1, SHEET.teeX - 0.68, -0.08, 0.4);
    victim.vx = 3.1; victim.vy = 0.95; victim.moving = true;
    game.delivered = shooter;
    game.sweep = 0.55;
    game.stones = [
      stagedStone(1, SHEET.teeX - 2.7, 0.5), stagedStone(0, SHEET.teeX + 0.95, -0.75),
      stagedStone(1, SHEET.teeX + 1.25, 0.65), stagedStone(0, SHEET.teeX - 1.6, -1.35),
      victim, shooter,
    ];
    game.trail = [];
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      game.trail.push({
        x: 28.6 + t * 5.6,
        y: -0.85 + t * 0.62,
        heat: 0.1 + t * 0.55,
      });
    }
    game.impacts = [{
      x: SHEET.teeX - 0.85, y: -0.19, t0: now(), force: 2.8, seed: 1.7, staged: true,
    }];
    game.commentary = "Takeout weight — gold is gone, garnet sits shot!";
    game.banner = "TAKEOUT! Granite on granite";
    game.bannerUntil = now() + 60000;
  } else if (name === "score") {
    game.phase = "endSummary";
    game.cameraX = 34.1;
    game.match.scores = [6, 3];
    game.match.endScores.push({ garnet: 2, gold: 0 });
    game.match.end = 7;
    game.lastEndResult = { scoredTeam: 0, points: 2, blank: false };
    game.stones = [
      stagedStone(0, SHEET.teeX - 0.18, -0.22), stagedStone(0, SHEET.teeX + 0.52, 0.4),
      stagedStone(1, SHEET.teeX + 1.05, -0.75), stagedStone(1, SHEET.teeX - 3.1, 0.2),
      stagedStone(0, SHEET.teeX - 2.3, -1.3),
    ];
    game.commentary = "Garnet counts two and keeps the pressure on.";
    game.banner = "";
  }
}

loadLabStars();
const sceneParam = new URLSearchParams(location.search).get("scene") ||
  (location.hash.startsWith("#scene=") ? location.hash.slice(7) : null);
if (sceneParam) stageScene(sceneParam);
else {
  // A lively sheet behind the menu on first load.
  stageScene("menu");
  game.frozen = false;
}

let lastFrame = now();
function frame() {
  const t = now();
  const dt = Math.min(0.05, (t - lastFrame) / 1000);
  lastFrame = t;
  update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
