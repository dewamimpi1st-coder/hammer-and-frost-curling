// Shot Lab: six set-piece puzzles that teach the shots a skip actually
// calls. Each setup places stones, names the job, and grades the single
// delivered stone with up to three stars. The same physics and sweeping
// apply, so lab practice transfers straight into a match.

import { SHEET, makeStone, distanceToButton, inHouse } from "./physics.js";
import { countingStones } from "./match.js";

function placed(team, x, y) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  return stone;
}

export const LAB_CHALLENGES = [
  {
    name: "Button Draw",
    brief: "Empty house. Draw your stone onto the button and stop there.",
    setup: () => [],
    grade: (stones, thrown) => {
      if (!thrown || thrown.removed) return 0;
      const d = distanceToButton(thrown);
      if (d < 0.3) return 3;
      if (d < 0.7) return 2;
      if (inHouse(thrown)) return 1;
      return 0;
    },
  },
  {
    name: "Around the Guard",
    brief: "Gold sits shot behind a centre guard. Curl around it and out-count them.",
    setup: () => [
      placed(1, SHEET.teeX - 3.1, 0.05),       // the guard
      placed(1, SHEET.teeX + 0.35, -0.1),      // shot stone
    ],
    grade: (stones, thrown) => {
      const counting = countingStones(stones);
      if (counting.team === 0 && thrown && !thrown.removed) {
        return distanceToButton(thrown) < 0.8 ? 3 : 2;
      }
      return thrown && inHouse(thrown) ? 1 : 0;
    },
  },
  {
    name: "The Takeout",
    brief: "Gold counts two. Remove the shot stone with weight and stay in the rings.",
    setup: () => [
      placed(1, SHEET.teeX - 0.2, 0.15),
      placed(1, SHEET.teeX + 0.75, -0.45),
    ],
    grade: (stones, thrown) => {
      const counting = countingStones(stones);
      const goldLeft = stones.filter((s) => s.team === 1 && !s.removed && inHouse(s)).length;
      if (counting.team === 0 && goldLeft <= 1) return 3;
      if (goldLeft <= 1) return 2;
      if (goldLeft === 2 && thrown && inHouse(thrown)) return 1;
      return 0;
    },
  },
  {
    name: "Freeze Frame",
    brief: "Gold is shot and buried. Freeze tight against it so there is no hit left.",
    setup: () => [
      placed(1, SHEET.teeX - 2.9, -0.3),       // corner guard
      placed(1, SHEET.teeX + 0.1, 0.25),       // shot stone
    ],
    grade: (stones, thrown) => {
      if (!thrown || thrown.removed || !inHouse(thrown)) return 0;
      const shot = stones.find((s) => s.team === 1 && inHouse(s) && !s.removed);
      if (!shot) return 1;
      const gap = Math.hypot(thrown.x - shot.x, thrown.y - shot.y);
      if (gap < 0.42) return 3;
      if (gap < 0.7) return 2;
      return 1;
    },
  },
  {
    name: "Double Trouble",
    brief: "Two gold stones in the four-foot. One hit, both gone — the double takeout.",
    setup: () => [
      placed(1, SHEET.teeX - 0.45, 0.1),
      placed(1, SHEET.teeX + 0.55, -0.05),
    ],
    grade: (stones, thrown) => {
      const goldLeft = stones.filter((s) => s.team === 1 && !s.removed && inHouse(s)).length;
      if (goldLeft === 0 && thrown && inHouse(thrown)) return 3;
      if (goldLeft === 0) return 2;
      if (goldLeft === 1) return 1;
      return 0;
    },
  },
  {
    name: "Steal the End",
    brief: "Last stone, no hammer, gold counts one behind a guard. Steal the point.",
    setup: () => [
      placed(1, SHEET.teeX - 3.3, 0.2),
      placed(1, SHEET.teeX + 0.55, 0.3),
      placed(0, SHEET.teeX + 1.15, -0.7),
    ],
    grade: (stones, thrown) => {
      const counting = countingStones(stones);
      if (counting.team === 0 && counting.count >= 2) return 3;
      if (counting.team === 0) return 2;
      return thrown && inHouse(thrown) ? 1 : 0;
    },
  },
];

export function labStarsLabel(stars) {
  return "★".repeat(stars) + "☆".repeat(3 - stars);
}
