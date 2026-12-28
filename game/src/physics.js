// Ice physics for Hammer & Frost: a stone is a heavy granite disc that
// travels down a long sheet, curls sideways because of its rotation, loses
// speed to pebble friction, and trades momentum with other stones. Sweeping
// warms the ice in front of the stone, which carries it farther and holds
// its line straighter. Everything here is pure and deterministic so the AI
// skip can simulate candidate shots with exactly the rules the player gets.

export const SHEET = {
  width: 4.75,          // metres across the sheet
  hackX: 3.2,           // delivery point
  nearHogX: 9.0,
  farHogX: 31.4,        // a delivered stone must cross this line
  teeX: 35.0,           // centre of the house
  backLineX: 36.83,
  houseRadius: 1.83,    // the 12-foot ring
  stoneRadius: 0.145,
  endX: 38.4,           // beyond this the stone is gone
};

export const RINGS = [
  { radius: 1.83, name: "12-foot" },
  { radius: 1.22, name: "8-foot" },
  { radius: 0.61, name: "4-foot" },
  { radius: 0.15, name: "button" },
];

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,               // 0 = garnet, 1 = gold
    x, y,
    vx: 0, vy: 0,
    spin: 0,            // +1 curls toward +y, -1 toward -y, 0 at rest in play
    angle: 0,           // handle rotation, purely visual
    moving: false,
    delivered: false,   // has this stone been thrown this end?
    removed: false,
    guard: false,       // resting between far hog and house, outside rings
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.teeX, stone.y);
}

export function inHouse(stone) {
  return distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function isGuardPosition(stone) {
  // Free guard zone: between the far hog line and the house, not touching it.
  return (
    stone.x > SHEET.farHogX &&
    stone.x < SHEET.teeX &&
    !inHouse(stone) &&
    Math.abs(stone.y) < SHEET.houseRadius
  );
}

// Ice condition for an end: "keen" ice is fast and curls late, "heavy" ice
// is slow and grabs early. friction scales deceleration, curl scales bend.
export function iceForEnd(endNumber, seed) {
  const table = [
    { name: "Keen", note: "fast ice, late curl", friction: 0.92, curl: 0.9 },
    { name: "Championship", note: "true ice, honest curl", friction: 1.0, curl: 1.0 },
    { name: "Heavy", note: "slow ice, early grab", friction: 1.1, curl: 1.18 },
    { name: "Frosty", note: "patchy frost, extra bend", friction: 1.05, curl: 1.3 },
  ];
  const pick = Math.abs(seed * 7 + endNumber * 3) % table.length;
  return table[pick];
}

const BASE_FRICTION = 0.62;   // m/s^2 of deceleration on championship ice
const CURL_STRENGTH = 0.052;  // lateral acceleration scale from rotation
const RESTITUTION = 0.94;     // granite on granite is lively
const STOP_SPEED = 0.035;

// Advance every moving stone by dt seconds. `sweep` is 0..1 brush intensity
// applied to the delivered stone only. Returns collision events for sound
// and commentary: { a, b, impact } with stone ids.
export function stepPhysics(stones, dt, ice, sweep, deliveredId) {
  const events = [];
  const subSteps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / subSteps;
  for (let step = 0; step < subSteps; step++) {
    for (const stone of stones) {
      if (!stone.moving || stone.removed) continue;
      const speed = speedOf(stone);
      if (speed <= STOP_SPEED) {
        stone.vx = 0; stone.vy = 0; stone.moving = false;
        continue;
      }
      const beingSwept = stone.id === deliveredId && sweep > 0;
      // Sweeping melts a film of water: less friction, less curl.
      const frictionScale = ice.friction * (beingSwept ? 1 - 0.34 * sweep : 1);
      const decel = BASE_FRICTION * frictionScale;
      const ux = stone.vx / speed;
      const uy = stone.vy / speed;
      // Curl grows as the stone slows: the famous late bend.
      const lateBend = 1.6 - Math.min(1.2, speed * 0.22);
      const curlAccel = stone.spin * CURL_STRENGTH * ice.curl * lateBend *
        (beingSwept ? 1 - 0.55 * sweep : 1);
      // Perpendicular to travel, signed by rotation direction.
      const px = -uy;
      const py = ux;
      stone.vx += (px * curlAccel - ux * decel) * h;
      stone.vy += (py * curlAccel - uy * decel) * h;
      stone.x += stone.vx * h;
      stone.y += stone.vy * h;
      stone.angle += stone.spin * h * (0.6 + speed * 0.25);
      if (speedOf(stone) <= STOP_SPEED) {
        stone.vx = 0; stone.vy = 0; stone.moving = false;
      }
      // A stone that has left the sheet is done travelling; settleStones
      // formally removes it once everything stops.
      if (stone.x > SHEET.endX + 1.2 || Math.abs(stone.y) > SHEET.width / 2 + 0.9) {
        stone.vx = 0; stone.vy = 0; stone.moving = false;
      }
    }
    resolveCollisions(stones, events);
  }
  return events;
}

function resolveCollisions(stones, events) {
  const diameter = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= diameter * diameter || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      // Separate the overlap so stones never interpenetrate visually.
      const push = (diameter - dist) / 2 + 0.0005;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      // Equal masses: exchange the normal component, damped by restitution.
      const impulse = closing * (1 + RESTITUTION) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // A glancing hit steals a little rotation; a head-on hit kills it.
      a.spin *= 0.55;
      if (Math.abs(b.spin) < 0.2) b.spin = a.spin * 0.4;
      a.moving = speedOf(a) > STOP_SPEED;
      b.moving = speedOf(b) > STOP_SPEED;
      if (closing > 0.12) events.push({ a: a.id, b: b.id, impact: closing });
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.removed);
}

// After everything stops: stones out of bounds leave play. Returns notes
// like { stone, reason } so the game can announce hog-line violations.
export function settleStones(stones, deliveredId, struckStone = false) {
  const notes = [];
  for (const stone of stones) {
    if (stone.removed) continue;
    const halfWidth = SHEET.width / 2;
    if (Math.abs(stone.y) > halfWidth - SHEET.stoneRadius * 0.4) {
      stone.removed = true;
      notes.push({ stone, reason: "out the side" });
    } else if (stone.x - SHEET.stoneRadius > SHEET.backLineX && stone.id === deliveredId) {
      stone.removed = true;
      notes.push({ stone, reason: "through the house" });
    } else if (stone.x > SHEET.endX) {
      stone.removed = true;
      notes.push({ stone, reason: "out the back" });
    } else if (stone.id === deliveredId && stone.x < SHEET.farHogX && !struckStone) {
      // The delivered stone never crossed the far hog line: it comes off,
      // unless it struck a stone in play on the way.
      stone.removed = true;
      notes.push({ stone, reason: "hogged" });
    }
    stone.guard = !stone.removed && isGuardPosition(stone);
  }
  return notes;
}

// Weight (release speed) needed for a stone to stop at a given x, ignoring
// curl: v = sqrt(2 * a * d). The aim UI speaks in these weights.
export function weightForDistance(distance, ice) {
  return Math.sqrt(2 * BASE_FRICTION * ice.friction * Math.max(0, distance));
}

export function drawWeight(ice) {
  return weightForDistance(SHEET.teeX - SHEET.hackX, ice);
}

export function guardWeight(ice) {
  return weightForDistance(SHEET.teeX - 3.4 - SHEET.hackX, ice);
}

export function takeoutWeight(ice) {
  return drawWeight(ice) * 1.34;
}
