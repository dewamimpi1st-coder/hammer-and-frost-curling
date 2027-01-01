// Rendering for Hammer & Frost. A broadcast camera rides with the stone:
// wide while you call the shot, then zooming in as the stone nears the
// house so the granite, the sweepers and the rings fill the frame the way
// a televised end does. The brush leaves a thermal trail — a glowing
// amber wake that cools and fades — so sweeping is visible as the
// physical thing it is: warm ice that carries the stone.

import { SHEET, RINGS, distanceToButton } from "./physics.js";

export const VIEW = {
  width: 1280,
  height: 720,
  sheetLeft: 318,
  sheetRight: 962,
  scale: 104, // pixels per metre on the main sheet; the camera zooms this
};

// The main loop eases VIEW.scale toward its target every frame: about
// 104 px/m while aiming (whole house in frame) up to about 134 px/m for
// the close-up finish, where a stone is a fist of granite, not a dot.
export function setZoom(scale) {
  VIEW.scale = Math.max(84, Math.min(140, scale));
}

export const TEAM_COLOURS = [
  { main: "#d63a4e", dark: "#8e1f30", light: "#ff7d8f", name: "Garnet" },
  { main: "#f2b134", dark: "#a8741a", light: "#ffd97a", name: "Gold" },
];

const INK = "#eef4fb";
const DIM = "#9fb4c8";
const PANEL = "rgba(10, 24, 40, 0.88)";
const GOLD_LINE = "#c9a24d";

// Deterministic speckle so the ice looks pebbled but never shimmers.
const speckles = [];
{
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 900; i++) {
    speckles.push({ x: rand() * 42, y: (rand() * 2 - 1) * 2.3, r: 0.6 + rand() * 1.4, a: 0.04 + rand() * 0.1 });
  }
}

export function worldToScreen(cameraX, x, y) {
  const centreX = (VIEW.sheetLeft + VIEW.sheetRight) / 2;
  return {
    sx: centreX + y * VIEW.scale,
    sy: VIEW.height / 2 - (x - cameraX) * VIEW.scale,
  };
}

export function screenToWorld(cameraX, sx, sy) {
  const centreX = (VIEW.sheetLeft + VIEW.sheetRight) / 2;
  return {
    x: cameraX + (VIEW.height / 2 - sy) / VIEW.scale,
    y: (sx - centreX) / VIEW.scale,
  };
}

// Crowd speckle, fixed seed: thousands of tiny heads in the dark stands
// either side of the sheet, never shimmering between frames.
const crowd = [];
{
  let seed = 987654;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const tones = ["#33506e", "#47688a", "#6b87a3", "#8aa3ba", "#54486e", "#6e4a52"];
  for (let i = 0; i < 1500; i++) {
    crowd.push({
      x: rand() * VIEW.width,
      y: rand() * VIEW.height,
      r: 1.1 + rand() * 1.9,
      c: tones[Math.floor(rand() * tones.length)],
      a: 0.16 + rand() * 0.4,
    });
  }
}

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#050f1e");
  grad.addColorStop(0.55, "#0a1f38");
  grad.addColorStop(1, "#040b16");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // The stands: a dim sea of faces behind the panels and the sheet.
  for (const fan of crowd) {
    ctx.globalAlpha = fan.a;
    ctx.fillStyle = fan.c;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y, fan.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight cones raking down onto the ice from both top corners.
  for (const cornerX of [70, VIEW.width - 70]) {
    const cone = ctx.createLinearGradient(cornerX, 0, 640, 560);
    cone.addColorStop(0, "rgba(190, 225, 255, 0.16)");
    cone.addColorStop(1, "rgba(190, 225, 255, 0)");
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(cornerX, -10);
    ctx.lineTo(430, 720);
    ctx.lineTo(850, 720);
    ctx.closePath();
    ctx.fill();
    const lamp = ctx.createRadialGradient(cornerX, 6, 2, cornerX, 6, 90);
    lamp.addColorStop(0, "rgba(235, 248, 255, 0.85)");
    lamp.addColorStop(1, "rgba(235, 248, 255, 0)");
    ctx.fillStyle = lamp;
    ctx.fillRect(cornerX - 90, 0, 180, 110);
  }
  // Arena glow behind the sheet.
  const glow = ctx.createRadialGradient(640, 330, 60, 640, 330, 620);
  glow.addColorStop(0, "rgba(90, 170, 235, 0.24)");
  glow.addColorStop(1, "rgba(90, 170, 235, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function drawSheet(ctx, cameraX, ice) {
  const half = SHEET.width / 2;
  const topLeft = worldToScreen(cameraX, cameraX + 5.2, -half);
  const bottomRight = worldToScreen(cameraX, cameraX - 5.2, half);
  const x0 = topLeft.sx;
  const x1 = bottomRight.sx;
  // Ice slab with a soft edge shadow.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  const iceGrad = ctx.createLinearGradient(x0, 0, x1, 0);
  iceGrad.addColorStop(0, "#b9d9ee");
  iceGrad.addColorStop(0.28, "#e6f3fb");
  iceGrad.addColorStop(0.5, "#f7fcff");
  iceGrad.addColorStop(0.72, "#e2f0fa");
  iceGrad.addColorStop(1, "#aecfe8");
  ctx.fillStyle = iceGrad;
  ctx.fillRect(x0, -20, x1 - x0, VIEW.height + 40);
  ctx.restore();
  // Floodlight sheen: long glossy streaks running the length of the ice,
  // the polished-venue look a flat pale rectangle never has.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, 0, x1 - x0, VIEW.height);
  ctx.clip();
  for (const [at, wide, alpha] of [[0.16, 54, 0.13], [0.42, 92, 0.17], [0.68, 60, 0.12], [0.88, 40, 0.1]]) {
    const sx = x0 + (x1 - x0) * at;
    const streak = ctx.createLinearGradient(sx - wide, 0, sx + wide, 0);
    streak.addColorStop(0, "rgba(255,255,255,0)");
    streak.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    streak.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(sx - wide, 0, wide * 2, VIEW.height);
  }
  // Skate-scratch arcs worn into the surface near the house.
  ctx.strokeStyle = "rgba(140, 180, 215, 0.20)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    const p = worldToScreen(cameraX, 30.5 + i * 0.85, (i % 3 - 1) * 1.15);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 34 + (i % 4) * 17, i * 0.7, i * 0.7 + 1.9);
    ctx.stroke();
  }
  ctx.restore();

  // Pebble speckle, clipped to the sheet.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x0, 0, x1 - x0, VIEW.height);
  ctx.clip();
  for (const dot of speckles) {
    const p = worldToScreen(cameraX, dot.x, dot.y);
    if (p.sy < -4 || p.sy > VIEW.height + 4) continue;
    ctx.fillStyle = `rgba(120, 165, 200, ${dot.a})`;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Frost patches on a frosty sheet.
  if (ice && ice.name === "Frosty") {
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 7; i++) {
      const p = worldToScreen(cameraX, 12 + i * 3.7, (i % 2 ? 1.1 : -1.2));
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, 46, 20, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawSheetLines(ctx, cameraX);
  drawHouse(ctx, cameraX);
  ctx.restore();

  // Arena boards down both sides, carrying the event name the way a
  // rink's dasher boards do — the title lives inside the picture.
  for (const side of [-1, 1]) {
    const bx = side < 0 ? x0 - 27 : x1;
    const boardGrad = ctx.createLinearGradient(bx, 0, bx + 27, 0);
    boardGrad.addColorStop(0, "#0d2a47");
    boardGrad.addColorStop(0.5, "#17456e");
    boardGrad.addColorStop(1, "#0d2a47");
    ctx.fillStyle = boardGrad;
    ctx.fillRect(bx, 0, 27, VIEW.height);
    ctx.fillStyle = GOLD_LINE;
    ctx.fillRect(side < 0 ? bx : bx + 25, 0, 2, VIEW.height);
    ctx.fillStyle = "#ffd97a";
    ctx.fillRect(side < 0 ? bx + 25 : bx, 0, 2, VIEW.height);
    ctx.save();
    ctx.translate(bx + 17, VIEW.height / 2);
    ctx.rotate(side < 0 ? -Math.PI / 2 : Math.PI / 2);
    ctx.font = "900 17px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(238, 246, 252, 0.92)";
    ctx.fillText("HAMMER & FROST  •  SWEEP IT HOME  •  HAMMER & FROST  •  SWEEP IT HOME", 0, 6);
    ctx.restore();
  }
}

function lineAt(ctx, cameraX, worldX, colour, widthPx, dash) {
  const a = worldToScreen(cameraX, worldX, -SHEET.width / 2);
  const b = worldToScreen(cameraX, worldX, SHEET.width / 2);
  if (a.sy < -30 || a.sy > VIEW.height + 30) return;
  ctx.strokeStyle = colour;
  ctx.lineWidth = widthPx;
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawSheetLines(ctx, cameraX) {
  // Centre line the length of the sheet.
  const a = worldToScreen(cameraX, 0, 0);
  const b = worldToScreen(cameraX, 42, 0);
  ctx.strokeStyle = "rgba(70, 120, 170, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.sx, a.sy);
  ctx.lineTo(b.sx, b.sy);
  ctx.stroke();
  lineAt(ctx, cameraX, SHEET.nearHogX, "#2e6da8", 5);
  lineAt(ctx, cameraX, SHEET.farHogX, "#2e6da8", 5);
  lineAt(ctx, cameraX, SHEET.backLineX, "#2e6da8", 3);
  lineAt(ctx, cameraX, SHEET.teeX, "rgba(46,109,168,0.5)", 2, [8, 8]);
  // Hack footholds at the delivery end.
  const hack = worldToScreen(cameraX, SHEET.hackX, 0);
  if (hack.sy > -40 && hack.sy < VIEW.height + 40) {
    ctx.fillStyle = "#274b6b";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(hack.sx + side * 16, hack.sy);
      ctx.rotate(side * 0.35);
      ctx.fillRect(-14, -4, 28, 8);
      ctx.restore();
    }
  }
  // Hog line labels.
  ctx.fillStyle = "rgba(38, 84, 130, 0.85)";
  ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "left";
  const hog = worldToScreen(cameraX, SHEET.farHogX, -SHEET.width / 2);
  if (hog.sy > 0 && hog.sy < VIEW.height) ctx.fillText("HOG LINE", hog.sx + 8, hog.sy - 8);
}

export function drawHouse(ctx, cameraX) {
  const centre = worldToScreen(cameraX, SHEET.teeX, 0);
  if (centre.sy < -260 || centre.sy > VIEW.height + 260) return;
  // A soft shadow pool under the house lifts it off the sheet.
  ctx.fillStyle = "rgba(30, 80, 130, 0.16)";
  ctx.beginPath();
  ctx.arc(centre.sx, centre.sy + 7, RINGS[0].radius * VIEW.scale + 5, 0, Math.PI * 2);
  ctx.fill();
  const ringColours = ["#1d5fae", "#f7fbfe", "#d62f45", "#f7fbfe"];
  for (let i = 0; i < RINGS.length; i++) {
    const r = RINGS[i].radius * VIEW.scale;
    const ringGrad = ctx.createRadialGradient(
      centre.sx - r * 0.3, centre.sy - r * 0.35, r * 0.1,
      centre.sx, centre.sy, r,
    );
    ringGrad.addColorStop(0, ringColours[i]);
    ringGrad.addColorStop(1, ringColours[i]);
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(centre.sx, centre.sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(18, 55, 95, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Gloss sweep across the painted ice of each ring.
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(2, r * 0.05);
    ctx.beginPath();
    ctx.arc(centre.sx, centre.sy, r * 0.9, Math.PI * 1.05, Math.PI * 1.55);
    ctx.stroke();
  }
  // Button, with a hammer mark at its heart.
  ctx.fillStyle = "#d62f45";
  ctx.beginPath();
  ctx.arc(centre.sx, centre.sy, 0.09 * VIEW.scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${Math.max(11, VIEW.scale * 0.13)}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("⚒", centre.sx, centre.sy + VIEW.scale * 0.045);
}

export function drawStone(ctx, sx, sy, radiusPx, team, angle, opts = {}) {
  const colours = TEAM_COLOURS[team];
  ctx.save();
  if (opts.ghost) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = "rgba(20, 45, 70, 0.35)";
  ctx.beginPath();
  ctx.ellipse(sx + radiusPx * 0.18, sy + radiusPx * 0.3, radiusPx * 0.95, radiusPx * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body: polished blue-grey stone, lit from the floodlights.
  const body = ctx.createRadialGradient(
    sx - radiusPx * 0.38, sy - radiusPx * 0.42, radiusPx * 0.12,
    sx, sy, radiusPx,
  );
  body.addColorStop(0, "#c3d5e0");
  body.addColorStop(0.45, "#7d97a8");
  body.addColorStop(0.8, "#48606f");
  body.addColorStop(1, "#2b3d49");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(12, 26, 40, 0.75)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Granite flecks in the polished surface.
  ctx.fillStyle = "rgba(235, 246, 252, 0.5)";
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + radiusPx;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(a) * radiusPx * 0.72, sy + Math.sin(a) * radiusPx * 0.72,
      Math.max(1, radiusPx * 0.045), 0, Math.PI * 2);
    ctx.fill();
  }
  // Running band highlight and a hard specular glint.
  ctx.strokeStyle = "rgba(240, 250, 255, 0.65)";
  ctx.lineWidth = radiusPx * 0.17;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx * 0.82, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.ellipse(sx - radiusPx * 0.42, sy - radiusPx * 0.48,
    radiusPx * 0.2, radiusPx * 0.11, -0.7, 0, Math.PI * 2);
  ctx.fill();
  // Coloured top plate with the team's mark: diamond for garnet, ring for gold.
  const plate = ctx.createRadialGradient(
    sx - radiusPx * 0.2, sy - radiusPx * 0.24, radiusPx * 0.08,
    sx, sy, radiusPx * 0.6,
  );
  plate.addColorStop(0, colours.light);
  plate.addColorStop(0.55, colours.main);
  plate.addColorStop(1, colours.dark);
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx * 0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colours.dark;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(angle || 0);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  if (team === 0) {
    ctx.beginPath();
    ctx.moveTo(0, -radiusPx * 0.34);
    ctx.lineTo(radiusPx * 0.24, 0);
    ctx.lineTo(0, radiusPx * 0.34);
    ctx.lineTo(-radiusPx * 0.24, 0);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, radiusPx * 0.3, 0, Math.PI * 2);
    ctx.lineWidth = radiusPx * 0.16;
    ctx.strokeStyle = "rgba(255,255,255,0.92)";
    ctx.stroke();
  }
  // Handle: two posts and a grip bar across the plate, turning with the
  // stone's rotation, with its own shadow so it stands proud of the top.
  const hw = radiusPx * 0.86;
  const hh = radiusPx * 0.24;
  ctx.fillStyle = "rgba(10, 22, 36, 0.35)";
  ctx.beginPath();
  ctx.roundRect(-hw / 2 + 2, -hh / 2 + 3, hw, hh, hh / 2);
  ctx.fill();
  ctx.fillStyle = colours.dark;
  for (const postX of [-hw * 0.32, hw * 0.32]) {
    ctx.beginPath();
    ctx.arc(postX, 0, hh * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  const grip = ctx.createLinearGradient(0, -hh / 2, 0, hh / 2);
  grip.addColorStop(0, colours.light);
  grip.addColorStop(0.5, colours.main);
  grip.addColorStop(1, colours.dark);
  ctx.fillStyle = grip;
  ctx.beginPath();
  ctx.roundRect(-hw / 2, -hh / 2, hw, hh, hh / 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(10, 22, 36, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  if (opts.counting) {
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(sx, sy, radiusPx + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.shot) {
    ctx.fillStyle = "#12324f";
    ctx.font = `800 ${Math.max(10, radiusPx * 0.62)}px 'Segoe UI', system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("SHOT", sx, sy - radiusPx - 12);
  }
  ctx.restore();
}

// The thermal brush trail: segments of warmed ice cooling from white-amber
// to transparent. Each point carries a heat value that decays over time.
export function drawBrushTrail(ctx, cameraX, trail) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Three passes: a wide warm halo, the amber body, a near-white core.
  // Saturated pigment, not additive light — on pale ice, added light
  // washes out to nothing, while hot amber paint reads from the stands.
  for (const [widthScale, alphaScale, lift] of [[2.3, 0.20, -35], [1.2, 0.55, 0], [0.48, 0.75, 95]]) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const b = trail[i];
      const heat = Math.max(0, Math.min(1, b.heat));
      if (heat <= 0.02) continue;
      const pa = worldToScreen(cameraX, a.x, a.y);
      const pb = worldToScreen(cameraX, b.x, b.y);
      ctx.strokeStyle = `rgba(255, ${Math.max(40, Math.round(88 + heat * 115 + lift))}, 22, ${heat * alphaScale})`;
      ctx.lineWidth = (8 + heat * 24) * widthScale * (VIEW.scale / 104);
      ctx.beginPath();
      ctx.moveTo(pa.sx, pa.sy);
      ctx.lineTo(pb.sx, pb.sy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// Two sweepers working the brush in front of the moving stone, drawn as
// full broadcast figures: team jacket, sliding legs, cap, both arms down
// the shaft, brush head scrubbing side to side and kicking up ice spray.
// They are the heroes of the cover frame, so they read at thumbnail size.
export function drawSweepers(ctx, cameraX, stone, intensity, timeMs) {
  if (!stone || intensity <= 0.03) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.15) return;
  const colours = TEAM_COLOURS[stone.team];
  const centre = worldToScreen(cameraX, stone.x, stone.y);
  // Screen-space heading: world +x is screen up, world +y is screen right.
  let fx = stone.vy / speed;
  let fy = -stone.vx / speed;
  const fl = Math.hypot(fx, fy) || 1;
  fx /= fl; fy /= fl;
  const px = -fy; // screen perpendicular
  const py = fx;
  const u = VIEW.scale / 104; // figure size follows the camera zoom
  const scrub = Math.sin(timeMs / 48) * 13 * u * intensity;

  for (const side of [-1, 1]) {
    // Brush head just ahead of the stone, offset to this sweeper's side,
    // scrubbing across the line of travel.
    const brush = {
      x: centre.sx + fx * 58 * u + px * (side * 40 * u + scrub * side),
      y: centre.sy + fy * 58 * u + py * (side * 40 * u + scrub * side),
    };
    const hands = {
      x: brush.x - fx * 52 * u + px * side * 16 * u,
      y: brush.y - fy * 52 * u + py * side * 16 * u,
    };
    const shoulder = {
      x: hands.x - fx * 26 * u + px * side * 10 * u,
      y: hands.y - fy * 26 * u + py * side * 10 * u,
    };
    const hip = {
      x: shoulder.x - fx * 36 * u,
      y: shoulder.y - fy * 36 * u,
    };
    const bob = Math.sin(timeMs / 48 + side) * 3 * u * intensity;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // Long shadow on the ice.
    ctx.strokeStyle = "rgba(25, 60, 95, 0.28)";
    ctx.lineWidth = 30 * u;
    ctx.beginPath();
    ctx.moveTo(hip.x + 10 * u, hip.y + 14 * u);
    ctx.lineTo(shoulder.x + 10 * u, shoulder.y + 14 * u);
    ctx.stroke();
    // Legs in the sliding stride: one driving back, one trailing bent.
    ctx.strokeStyle = "#16283c";
    ctx.lineWidth = 15 * u;
    for (const [spread, reach] of [[-17, 58], [15, 44]]) {
      const foot = {
        x: hip.x - fx * reach * u + px * spread * u,
        y: hip.y - fy * reach * u + py * spread * u,
      };
      const knee = {
        x: (hip.x + foot.x) / 2 + px * spread * 0.35 * u,
        y: (hip.y + foot.y) / 2 + py * spread * 0.35 * u,
      };
      ctx.beginPath();
      ctx.moveTo(hip.x, hip.y);
      ctx.lineTo(knee.x, knee.y);
      ctx.lineTo(foot.x, foot.y);
      ctx.stroke();
      // Shoe with a white sole flash.
      ctx.fillStyle = "#0c1826";
      ctx.beginPath();
      ctx.ellipse(foot.x, foot.y, 11 * u, 6.5 * u, Math.atan2(fy, fx), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath();
      ctx.ellipse(foot.x - fx * 6 * u, foot.y - fy * 6 * u, 5 * u, 3 * u,
        Math.atan2(fy, fx), 0, Math.PI * 2);
      ctx.fill();
    }
    // Torso: team jacket capsule with a white chest stripe and number.
    const jacket = ctx.createLinearGradient(
      shoulder.x - px * 20 * u, shoulder.y - py * 20 * u,
      shoulder.x + px * 20 * u, shoulder.y + py * 20 * u,
    );
    jacket.addColorStop(0, colours.light);
    jacket.addColorStop(0.45, colours.main);
    jacket.addColorStop(1, colours.dark);
    ctx.strokeStyle = jacket;
    ctx.lineWidth = 41 * u;
    ctx.beginPath();
    ctx.moveTo(hip.x, hip.y + bob * 0.4);
    ctx.lineTo(shoulder.x, shoulder.y + bob);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.88)";
    ctx.lineWidth = 7 * u;
    const stripeAt = {
      x: shoulder.x - fx * 15 * u,
      y: shoulder.y - fy * 15 * u + bob,
    };
    ctx.beginPath();
    ctx.moveTo(stripeAt.x - px * 16 * u, stripeAt.y - py * 16 * u);
    ctx.lineTo(stripeAt.x + px * 16 * u, stripeAt.y + py * 16 * u);
    ctx.stroke();
    // Arms reaching down the shaft to the brush.
    ctx.strokeStyle = colours.dark;
    ctx.lineWidth = 12.5 * u;
    for (const armSide of [-1, 1]) {
      const grip = {
        x: hands.x + fx * armSide * 13 * u,
        y: hands.y + fy * armSide * 13 * u,
      };
      ctx.beginPath();
      ctx.moveTo(shoulder.x + px * armSide * 13 * u, shoulder.y + py * armSide * 13 * u + bob);
      ctx.lineTo(grip.x, grip.y);
      ctx.stroke();
      ctx.fillStyle = "#f0c8a0";
      ctx.beginPath();
      ctx.arc(grip.x, grip.y, 6.5 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    // Head with team cap, looking down the sheet at the stone.
    const head = {
      x: shoulder.x + fx * 25 * u,
      y: shoulder.y + fy * 25 * u + bob,
    };
    ctx.fillStyle = "#f0c8a0";
    ctx.beginPath();
    ctx.arc(head.x, head.y, 15 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90, 55, 30, 0.45)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = colours.dark;
    ctx.beginPath();
    ctx.arc(head.x - fx * 3 * u, head.y - fy * 3 * u, 15 * u,
      Math.atan2(-fy, -fx) - 1.25, Math.atan2(-fy, -fx) + 1.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = colours.main;
    ctx.lineWidth = 5 * u;
    ctx.beginPath();
    ctx.moveTo(head.x + fx * 9 * u - px * 9 * u, head.y + fy * 9 * u - py * 9 * u);
    ctx.lineTo(head.x + fx * 17 * u, head.y + fy * 17 * u);
    ctx.lineTo(head.x + fx * 9 * u + px * 9 * u, head.y + fy * 9 * u + py * 9 * u);
    ctx.stroke();
    // Shaft and brush head.
    ctx.strokeStyle = "#8a5a28";
    ctx.lineWidth = 6.5 * u;
    ctx.beginPath();
    ctx.moveTo(hands.x - fx * 16 * u, hands.y - fy * 16 * u);
    ctx.lineTo(brush.x, brush.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(Math.atan2(py, px));
    const headGrad = ctx.createLinearGradient(0, -10 * u, 0, 10 * u);
    headGrad.addColorStop(0, colours.light);
    headGrad.addColorStop(1, colours.dark);
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.roundRect(-29 * u, -9 * u, 58 * u, 18 * u, 8 * u);
    ctx.fill();
    ctx.strokeStyle = "rgba(10,22,36,0.5)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 7.6 * u - 1.4 * u, 8 * u, 2.8 * u, 9 * u);
    ctx.restore();
    // Ice spray kicked off the brush, frozen mid-flight by the scrub phase.
    ctx.fillStyle = "rgba(240, 250, 255, 0.9)";
    for (let i = 0; i < 16; i++) {
      const t = ((i * 37 + Math.floor(timeMs / 48) * 11) % 23) / 23;
      const spread = ((i * 53) % 41) - 20;
      const sx = brush.x - fx * (10 + t * 46) * u + px * spread * u * (0.4 + t);
      const sy = brush.y - fy * (10 + t * 46) * u + py * spread * u * (0.4 + t);
      ctx.globalAlpha = (1 - t) * 0.85 * intensity;
      ctx.beginPath();
      ctx.arc(sx, sy, (1.4 + (i % 3)) * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

// Granite on granite: a shockwave ring, a starburst of ice shards and a
// white flash core at the contact point, fading over about half a second.
export function drawImpacts(ctx, cameraX, impacts, timeMs) {
  for (const hit of impacts) {
    // Staged screenshot hits hold a fixed age so the burst is in frame.
    const age = hit.staged ? 0.2 : (timeMs - hit.t0) / 520;
    if (age < 0 || age > 1) continue;
    const p = worldToScreen(cameraX, hit.x, hit.y);
    const power = Math.min(1, hit.force / 2.2);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const flash = ctx.createRadialGradient(p.sx, p.sy, 2, p.sx, p.sy, 46 + power * 40);
    flash.addColorStop(0, `rgba(255,255,255,${0.75 * (1 - age)})`);
    flash.addColorStop(0.4, `rgba(255, 214, 130, ${0.4 * (1 - age)})`);
    flash.addColorStop(1, "rgba(255,180,80,0)");
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 46 + power * 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 236, 190, ${0.85 * (1 - age)})`;
    ctx.lineWidth = 4.5 * (1 - age) + 1;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 14 + age * (66 + power * 52), 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(200, 232, 255, ${0.6 * (1 - age)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 8 + age * (44 + power * 36), 0, Math.PI * 2);
    ctx.stroke();
    // Shards flying off the contact.
    ctx.fillStyle = "rgba(245, 252, 255, 0.95)";
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + hit.seed;
      const dist = (16 + ((i * 29) % 47)) * (0.35 + age) * (0.7 + power * 0.6);
      const sx = p.sx + Math.cos(a) * dist;
      const sy = p.sy + Math.sin(a) * dist * 0.82;
      ctx.globalAlpha = (1 - age) * 0.95;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, 2.6);
      ctx.lineTo(-4, -2.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
}

// Speed streaks trailing a fast stone, so takeout weight looks fast.
export function drawStoneStreaks(ctx, cameraX, stone) {
  if (!stone || stone.removed) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 2.4) return;
  const p = worldToScreen(cameraX, stone.x, stone.y);
  const fx = stone.vy / speed;
  const fy = -stone.vx / speed;
  const px = -fy;
  const py = fx;
  const length = Math.min(150, speed * 26) * (VIEW.scale / 104);
  ctx.save();
  ctx.lineCap = "round";
  for (const [off, alpha, width] of [[-13, 0.32, 5], [0, 0.42, 7], [13, 0.32, 5], [-24, 0.18, 3.5], [24, 0.18, 3.5]]) {
    const grad = ctx.createLinearGradient(
      p.sx + px * off, p.sy + py * off,
      p.sx + px * off - fx * length, p.sy + py * off - fy * length,
    );
    grad.addColorStop(0, `rgba(230, 246, 255, ${alpha})`);
    grad.addColorStop(1, "rgba(230, 246, 255, 0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p.sx + px * off - fx * 14, p.sy + py * off - fy * 14);
    ctx.lineTo(p.sx + px * off - fx * length, p.sy + py * off - fy * length);
    ctx.stroke();
  }
  ctx.restore();
}

// Aim guide: dotted line from the hack toward the broom, bending the way
// the chosen turn will curl, plus the skip's broom at the target.
export function drawAimGuide(ctx, cameraX, aimY, spin, power01) {
  const start = worldToScreen(cameraX, SHEET.hackX, 0);
  const broom = worldToScreen(cameraX, SHEET.teeX, aimY);
  ctx.save();
  // The predicted line, bending the way the chosen turn will curl: a
  // white underlay with garnet dashes on top, unmissable on pale ice.
  const steps = 26;
  const pathPoint = (t) => {
    const x = SHEET.hackX + (SHEET.teeX - SHEET.hackX) * t;
    const y = aimY * t + spin * 0.85 * t * t * (0.4 + power01 * 0.6);
    return worldToScreen(cameraX, x, y);
  };
  for (const [colour, width, dash] of [
    ["rgba(255,255,255,0.85)", 8, []],
    ["rgba(214, 47, 69, 0.92)", 4.5, [12, 9]],
  ]) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(start.sx, start.sy);
    for (let i = 1; i <= steps; i++) {
      const p = pathPoint(i / steps);
      ctx.lineTo(p.sx, p.sy);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Arrowhead where the line meets the broom.
  const tip = pathPoint(1);
  const before = pathPoint(0.94);
  const ang = Math.atan2(tip.sy - before.sy, tip.sx - before.sx);
  ctx.fillStyle = "#d62f45";
  ctx.beginPath();
  ctx.moveTo(tip.sx + Math.cos(ang) * 16, tip.sy + Math.sin(ang) * 16);
  ctx.lineTo(tip.sx + Math.cos(ang + 2.5) * 15, tip.sy + Math.sin(ang + 2.5) * 15);
  ctx.lineTo(tip.sx + Math.cos(ang - 2.5) * 15, tip.sy + Math.sin(ang - 2.5) * 15);
  ctx.closePath();
  ctx.fill();
  // Target rings pulsing around the broom spot.
  for (const [r, alpha] of [[30, 0.5], [46, 0.28]]) {
    ctx.strokeStyle = `rgba(214, 47, 69, ${alpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(broom.sx, broom.sy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The skip's broom, planted big enough to aim at.
  ctx.strokeStyle = "#8a5a28";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(broom.sx, broom.sy);
  ctx.lineTo(broom.sx + 10, broom.sy - 66);
  ctx.stroke();
  const broomGrad = ctx.createLinearGradient(broom.sx - 34, 0, broom.sx + 34, 0);
  broomGrad.addColorStop(0, "#ff7d8f");
  broomGrad.addColorStop(0.5, "#d63a4e");
  broomGrad.addColorStop(1, "#8e1f30");
  ctx.fillStyle = broomGrad;
  ctx.beginPath();
  ctx.roundRect(broom.sx - 34, broom.sy - 11, 68, 19, 9);
  ctx.fill();
  ctx.strokeStyle = "rgba(10,22,36,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  for (let i = -4; i <= 4; i++) ctx.fillRect(broom.sx + i * 7.4 - 1.4, broom.sy + 8, 2.8, 10);
  // Label pill.
  ctx.fillStyle = "rgba(8, 22, 38, 0.92)";
  ctx.beginPath();
  ctx.roundRect(broom.sx - 118, broom.sy - 96, 84, 27, 13);
  ctx.fill();
  ctx.strokeStyle = GOLD_LINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#ffd97a";
  ctx.font = "900 14px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BROOM", broom.sx - 76, broom.sy - 78);
  ctx.restore();
}

export function panel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "rgba(16, 38, 62, 0.94)");
  grad.addColorStop(1, "rgba(7, 19, 34, 0.94)");
  ctx.fillStyle = grad;
  ctx.strokeStyle = "rgba(201, 162, 77, 0.65)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  // Gold accent tick beside the title, broadcast-package style.
  if (title) {
    ctx.fillStyle = GOLD_LINE;
    ctx.beginPath();
    ctx.roundRect(x + 14, y + 13, 4, 15, 2);
    ctx.fill();
    ctx.fillStyle = "#ffd97a";
    ctx.font = "900 12.5px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title.toUpperCase(), x + 26, y + 25);
  }
  ctx.restore();
}

export function text(ctx, value, x, y, size, colour, align = "left", weight = 600) {
  ctx.fillStyle = colour || INK;
  ctx.font = `${weight} ${size}px 'Segoe UI', system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(value, x, y);
}

export const COLOURS = { INK, DIM, GOLD_LINE };

// House camera: a fixed close view of the rings in the right panel, so the
// counting situation is always readable even while the main camera travels.
export function drawHouseCam(ctx, stones, countingIds, box) {
  panel(ctx, box.x, box.y, box.w, box.h, "House camera");
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2 + 14;
  const scale = (box.w / 2 - 16) / (SHEET.houseRadius + 0.35);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x + 6, box.y + 30, box.w - 12, box.h - 38, 10);
  ctx.clip();
  ctx.fillStyle = "#e8f3fa";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  const ringColours = ["#2e6da8", "#f4f9fc", "#c23b4e", "#f4f9fc"];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(cx, cy, RINGS[i].radius * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#c23b4e";
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // Guards above the house (toward the hog line) peek into the frame.
  for (const stone of stones) {
    if (stone.removed) continue;
    const sx = cx + stone.y * scale;
    const sy = cy - (stone.x - SHEET.teeX) * scale;
    if (sy < box.y + 24 || sy > box.y + box.h) continue;
    drawStone(ctx, sx, sy, SHEET.stoneRadius * scale, stone.team, stone.angle, {
      counting: countingIds.includes(stone.id),
    });
  }
  ctx.restore();
}

// Full-sheet minimap: every stone on the whole sheet at a glance.
export function drawMinimap(ctx, stones, cameraX, box) {
  panel(ctx, box.x, box.y, box.w, box.h, "Sheet");
  const innerX = box.x + 18;
  const innerY = box.y + 38;
  const innerW = box.w - 36;
  const innerH = box.h - 54;
  ctx.save();
  ctx.fillStyle = "#dceef8";
  ctx.beginPath();
  ctx.roundRect(innerX, innerY, innerW, innerH, 8);
  ctx.fill();
  const mapY = (worldX) => innerY + innerH - (worldX / 40) * innerH;
  const mapX = (worldY) => innerX + innerW / 2 + (worldY / SHEET.width) * innerW;
  // House rings on the minimap.
  const ringColours = ["#2e6da8", "#f4f9fc", "#c23b4e"];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.ellipse(mapX(0), mapY(SHEET.teeX), RINGS[i].radius / SHEET.width * innerW,
      RINGS[i].radius / 40 * innerH, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(46,109,168,0.7)";
  ctx.lineWidth = 2;
  for (const hx of [SHEET.nearHogX, SHEET.farHogX]) {
    ctx.beginPath();
    ctx.moveTo(innerX + 3, mapY(hx));
    ctx.lineTo(innerX + innerW - 3, mapY(hx));
    ctx.stroke();
  }
  // Camera window.
  ctx.strokeStyle = GOLD_LINE;
  ctx.lineWidth = 2;
  ctx.strokeRect(innerX + 2, mapY(cameraX + 4.2), innerW - 4, mapY(cameraX - 4.2) - mapY(cameraX + 4.2));
  for (const stone of stones) {
    if (stone.removed) continue;
    ctx.fillStyle = TEAM_COLOURS[stone.team].main;
    ctx.strokeStyle = TEAM_COLOURS[stone.team].dark;
    ctx.beginPath();
    ctx.arc(mapX(stone.y), mapY(stone.x), 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWeightMeter(ctx, box, power01, zones) {
  panel(ctx, box.x, box.y, box.w, box.h, "Weight");
  const barX = box.x + 16;
  const barY = box.y + 44;
  const barW = box.w - 32;
  const barH = 20;
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 9);
  ctx.fill();
  // Zones: guard / draw / takeout bands.
  zones.forEach((zone, i) => {
    ctx.fillStyle = zone.colour;
    const zx = barX + zone.from * barW;
    const zw = (zone.to - zone.from) * barW;
    ctx.fillRect(zx, barY + 3, zw, barH - 6);
    // Guard and draw zones sit close together; stagger their labels.
    const labelY = barY + barH + (i === 1 ? 31 : 16);
    text(ctx, zone.label, zx + zw / 2, labelY, 11, DIM, "center", 700);
  });
  if (power01 !== null && power01 !== undefined) {
    const px = barX + Math.max(0, Math.min(1, power01)) * barW;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(px - 3, barY - 5, 6, barH + 10, 3);
    ctx.fill();
    ctx.strokeStyle = GOLD_LINE;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

export function distanceLabel(stone) {
  const d = distanceToButton(stone);
  if (d < 0.16) return "on the button";
  return `${d.toFixed(2)} m from button`;
}
