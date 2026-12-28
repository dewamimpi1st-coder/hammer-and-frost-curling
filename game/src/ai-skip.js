// The AI skip, Mara Voss, does not throw at random targets. For every shot
// she builds a menu of candidate calls — draws, guards, takeouts, freezes,
// peels — simulates each one with the real physics on a cloned sheet, and
// scores the position that results. Difficulty is how much execution error
// she adds and how far down her ranked menu she is willing to reach.

import {
  SHEET, cloneStones, stepPhysics, anyMoving, settleStones,
  distanceToButton, inHouse, isGuardPosition, drawWeight, guardWeight,
  takeoutWeight,
} from "./physics.js";
import { countingStones, shotStone } from "./match.js";

export const DIFFICULTIES = {
  club: { label: "Club night", error: 0.055, reach: 6, sweep: 0.45 },
  provincial: { label: "Provincial", error: 0.03, reach: 3, sweep: 0.7 },
  world: { label: "World class", error: 0.014, reach: 1, sweep: 0.92 },
};

// A candidate is a release: aim angle offset from centre line, release
// speed, and rotation direction. The broom target the player sees is
// derived from the angle so the call reads like a real skip's broom.
function candidate(call, aimY, speed, spin) {
  return { call, aimY, speed, spin };
}

export function buildCandidateMenu(stones, team, ice, match) {
  const menu = [];
  const shot = shotStone(stones);
  const guards = stones.filter((s) => !s.removed && isGuardPosition(s));
  const theirGuards = guards.filter((s) => s.team !== team);
  const thrown = match.stonesThrown[0] + match.stonesThrown[1];
  const draw = drawWeight(ice);
  const guard = guardWeight(ice);
  const takeout = takeoutWeight(ice);

  // Draws to different depths of the house, both turns.
  for (const spin of [1, -1]) {
    menu.push(candidate("Draw", -spin * 0.95, draw * 0.995, spin));
    menu.push(candidate("Draw", -spin * 0.8, draw * 1.02, spin));
    menu.push(candidate("Draw", -spin * 1.1, draw * 0.97, spin));
  }
  // Guards: centre and corner, protecting whatever is behind them.
  for (const spin of [1, -1]) {
    menu.push(candidate("Centre guard", -spin * 0.75, guard, spin));
    menu.push(candidate("Corner guard", spin * 0.3, guard * 1.01, spin));
  }
  if (shot && shot.team !== team) {
    // Takeout lines at the shot stone: aim where it sits, both turns,
    // with enough weight to remove it and stay.
    for (const spin of [1, -1]) {
      const aim = shot.y - spin * 0.95;
      menu.push(candidate("Takeout", aim, takeout, spin));
      menu.push(candidate("Takeout", aim, takeout * 0.93, spin));
      menu.push(candidate("Hit and roll", aim + spin * 0.25, takeout * 0.9, spin));
    }
    // Freeze: draw weight, finishing tight against their shot stone.
    for (const spin of [1, -1]) {
      menu.push(candidate("Freeze", shot.y - spin * 0.95, draw * 0.99, spin));
    }
  }
  if (shot && shot.team === team && thrown < 12) {
    // Protect our count with another guard or add a second counter.
    menu.push(candidate("Guard the count", -0.75, guard * 1.02, 1));
    menu.push(candidate("Guard the count", 0.75, guard * 1.02, -1));
  }
  if (theirGuards.length > 0 && thrown >= 5) {
    for (const g of theirGuards.slice(0, 2)) {
      for (const spin of [1, -1]) {
        menu.push(candidate("Peel", g.y - spin * 0.8, takeout * 1.05, spin));
      }
    }
  }
  return menu;
}

// Simulate one candidate on a clone and grade the resulting position from
// the throwing team's point of view. Sweeping is assumed competent.
export function simulateCandidate(stones, team, cand, ice) {
  const sim = cloneStones(stones);
  const thrown = {
    id: 999001, team, x: SHEET.hackX, y: 0,
    vx: cand.speed, vy: 0, spin: cand.spin, angle: 0,
    moving: true, delivered: true, removed: false, guard: false,
  };
  // Aim: the broom sits at the far end; initial direction points at it.
  const aimX = SHEET.teeX;
  const dx = aimX - SHEET.hackX;
  const dy = cand.aimY - 0;
  const len = Math.hypot(dx, dy);
  thrown.vx = (dx / len) * cand.speed;
  thrown.vy = (dy / len) * cand.speed;
  sim.push(thrown);
  let guard = 0;
  while (anyMoving(sim) && guard < 900) {
    stepPhysics(sim, 0.05, ice, 0.18, thrown.id);
    guard++;
  }
  settleStones(sim, thrown.id);
  return { stones: sim, thrown: sim[sim.length - 1] };
}

export function gradePosition(stones, team, match) {
  const counting = countingStones(stones);
  let score = 0;
  if (counting.team === team) score += counting.count * 3.2;
  else if (counting.team !== null) score -= counting.count * 3.2;
  for (const stone of stones) {
    if (stone.removed) continue;
    const mine = stone.team === team;
    const sign = mine ? 1 : -1;
    if (inHouse(stone)) {
      // Closer is better, with a bonus for biting the button.
      score += sign * Math.max(0, 1.9 - distanceToButton(stone)) * 0.9;
    } else if (isGuardPosition(stone)) {
      // A guard is worth most when it covers a counting stone behind it.
      const covers = stones.some((s) => !s.removed && s.team === stone.team &&
        inHouse(s) && Math.abs(s.y - stone.y) < 0.55);
      score += sign * (covers ? 1.15 : 0.55);
    }
  }
  // Late in the end, raw count matters more than pretty guards.
  const thrown = match.stonesThrown[0] + match.stonesThrown[1];
  if (thrown >= 12 && counting.team === team) score += counting.count * 1.4;
  if (thrown >= 12 && counting.team !== null && counting.team !== team) {
    score -= counting.count * 1.4;
  }
  return score;
}

export function chooseShot(stones, team, ice, match, difficulty, random) {
  const menu = buildCandidateMenu(stones, team, ice, match);
  const graded = menu.map((cand) => {
    const result = simulateCandidate(stones, team, cand, ice);
    return { cand, score: gradePosition(result.stones, team, match) };
  });
  graded.sort((a, b) => b.score - a.score);
  const reach = Math.min(difficulty.reach, graded.length);
  const pickIndex = Math.floor(Math.pow(random(), 1.6) * reach);
  const chosen = graded[pickIndex].cand;
  // Execution error: line and weight wander by difficulty.
  const err = difficulty.error;
  const executed = {
    call: chosen.call,
    aimY: chosen.aimY + (random() * 2 - 1) * err * 9,
    speed: chosen.speed * (1 + (random() * 2 - 1) * err),
    spin: chosen.spin,
    expected: graded[pickIndex].score,
    menuSize: menu.length,
  };
  return executed;
}

export function callAnnouncement(call, teamName) {
  const lines = {
    "Draw": `${teamName} calls the draw — broom on the button.`,
    "Centre guard": `${teamName} puts up a centre guard.`,
    "Corner guard": `${teamName} slides a corner guard in front.`,
    "Takeout": `${teamName} calls weight — takeout on the shot stone!`,
    "Hit and roll": `${teamName} hits and rolls to the wing.`,
    "Freeze": `${teamName} freezes tight against the shot stone.`,
    "Peel": `${teamName} peels the guard clean away.`,
    "Guard the count": `${teamName} guards the count.`,
  };
  return lines[call] || `${teamName} calls ${call.toLowerCase()}.`;
}
