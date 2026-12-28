// Match structure: ends, hammer, scoring, and the coach who reads the
// house and suggests a call. Curling scoring is unusual — only one team
// scores per end, counting its stones that sit closer to the button than
// the opponent's best stone.

import { distanceToButton, inHouse, isGuardPosition } from "./physics.js";

export const TEAM_NAMES = ["Garnet", "Gold"];
export const TEAM_SHORT = ["GAR", "GLD"];

export function newMatch(totalEnds, humanTeam) {
  return {
    totalEnds,
    end: 1,
    scores: [0, 0],
    endScores: [],        // [{ garnet, gold }] per finished end
    hammer: 1 - humanTeam, // visitor throws last first, as tradition demands
    stonesThrown: [0, 0],  // per team, this end
    extraEnd: false,
    finished: false,
    winner: null,
  };
}

// Who throws next: teams alternate, the hammer team throws the last stone.
// With 8 stones each, the non-hammer team leads every end.
export function nextThrower(match) {
  const thrown = match.stonesThrown[0] + match.stonesThrown[1];
  if (thrown >= 16) return null;
  const leader = 1 - match.hammer;
  return thrown % 2 === 0 ? leader : match.hammer;
}

export function stonesLeft(match, team) {
  return 8 - match.stonesThrown[team];
}

// Current counting stones: sorted by distance, the leading team's stones
// that beat the other team's best. Returns { team, count, countingIds }.
export function countingStones(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s));
  if (live.length === 0) return { team: null, count: 0, countingIds: [] };
  const sorted = [...live].sort((a, b) => distanceToButton(a) - distanceToButton(b));
  const leader = sorted[0].team;
  const counting = [];
  for (const stone of sorted) {
    if (stone.team !== leader) break;
    counting.push(stone.id);
  }
  return { team: leader, count: counting.length, countingIds: counting };
}

export function shotStone(stones) {
  const live = stones.filter((s) => !s.removed && inHouse(s));
  if (live.length === 0) return null;
  return live.reduce((best, s) => (distanceToButton(s) < distanceToButton(best) ? s : best));
}

// Close an end: award points, move the hammer, decide extra ends.
export function finishEnd(match, stones) {
  const result = countingStones(stones);
  const line = { garnet: 0, gold: 0 };
  if (result.team !== null && result.count > 0) {
    match.scores[result.team] += result.count;
    if (result.team === 0) line.garnet = result.count;
    else line.gold = result.count;
    // The team that did not score takes the hammer next end.
    match.hammer = 1 - result.team;
  }
  // A blank end (nobody scores) keeps the hammer where it is.
  match.endScores.push(line);
  const playedEnds = match.endScores.length;
  const tied = match.scores[0] === match.scores[1];
  if (playedEnds >= match.totalEnds && !tied) {
    match.finished = true;
    match.winner = match.scores[0] > match.scores[1] ? 0 : 1;
  } else if (playedEnds >= match.totalEnds && tied) {
    match.extraEnd = true;
    match.end = playedEnds + 1;
  } else {
    match.end = playedEnds + 1;
  }
  match.stonesThrown = [0, 0];
  return { scoredTeam: result.team, points: result.count, blank: result.count === 0 };
}

// The coach reads the position the way a skip does and names a call with a
// weight hint. This is the same reading the AI skip uses for its own shots,
// shown to the player as a recommendation card that can be ignored.
export function coachAdvice(stones, team, match) {
  const shot = shotStone(stones);
  const counting = countingStones(stones);
  const guards = stones.filter((s) => !s.removed && isGuardPosition(s));
  const myGuards = guards.filter((s) => s.team === team);
  const theirGuards = guards.filter((s) => s.team !== team);
  const thrown = match.stonesThrown[0] + match.stonesThrown[1];
  const lastStone = stonesLeft(match, team) === 1;
  const haveHammer = match.hammer === team;

  if (!shot) {
    if (haveHammer && thrown < 4) {
      return { call: "Centre guard", weight: "guard", why: "You hold hammer — hide a guard and build the end behind it." };
    }
    return { call: "Draw to the button", weight: "draw", why: "House is empty. First stone on the button sets the terms." };
  }
  if (shot.team === team) {
    if (counting.count >= 2 && lastStone) {
      return { call: "Guard the count", weight: "guard", why: `You count ${counting.count}. Cover the house and make them come to you.` };
    }
    if (myGuards.length === 0 && thrown < 10) {
      return { call: "Corner guard", weight: "guard", why: "You are shot. A guard in front makes the takeout hard to find." };
    }
    return { call: "Freeze on your shot", weight: "draw", why: "Sit tight against your counting stone; there is no clean hit." };
  }
  // Opponent holds shot stone.
  if (theirGuards.length > 0 && haveHammer && counting.count === 1) {
    return { call: "Draw around the guard", weight: "draw", why: "You hold hammer. Curl past their guard and sit shot; make them chase." };
  }
  if (theirGuards.length > 0 && thrown >= 5) {
    return { call: "Peel the guard", weight: "takeout", why: "Their guard protects shot stone. Strip it and open the house." };
  }
  if (counting.count >= 2) {
    return { call: "Takeout — clear the count", weight: "takeout", why: `They count ${counting.count}. Weight up and remove the shot stone.` };
  }
  if (lastStone && !haveHammer) {
    return { call: "Draw for one", weight: "draw", why: "Last stone without hammer: steal a point or force them to one." };
  }
  return { call: "Takeout the shot", weight: "takeout", why: "Remove their counter and roll yours into the rings." };
}

export function endLabel(match) {
  if (match.extraEnd) return "Extra end";
  return `End ${match.end} of ${match.totalEnds}`;
}

export function hammerLabel(match, humanTeam) {
  return match.hammer === humanTeam ? "Hammer: you" : "Hammer: Gold";
}
