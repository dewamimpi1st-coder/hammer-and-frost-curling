// Rendering for Hammer & Frost. The sheet is drawn from directly above at
// true scale inside a camera window that follows the action, flanked by a
// score panel and a house camera. The brush leaves a thermal trail — a
// glowing amber wake that cools and fades — so sweeping is visible as the
// physical thing it is: warm ice that carries the stone.

import { SHEET, RINGS, distanceToButton } from "./physics.js";

export const VIEW = {
  width: 1280,
  height: 720,
  sheetLeft: 318,
  sheetRight: 962,
  scale: 86, // pixels per metre on the main sheet
};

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

export function drawBackdrop(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, "#071426");
  grad.addColorStop(0.55, "#0b2038");
  grad.addColorStop(1, "#06101f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Arena glow behind the sheet.
  const glow = ctx.createRadialGradient(640, 330, 60, 640, 330, 620);
  glow.addColorStop(0, "rgba(90, 160, 220, 0.20)");
  glow.addColorStop(1, "rgba(90, 160, 220, 0)");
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
  iceGrad.addColorStop(0, "#cfe6f4");
  iceGrad.addColorStop(0.5, "#eef7fc");
  iceGrad.addColorStop(1, "#c9e2f2");
  ctx.fillStyle = iceGrad;
  ctx.fillRect(x0, -20, x1 - x0, VIEW.height + 40);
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

  // Side boards.
  ctx.fillStyle = "#12324f";
  ctx.fillRect(x0 - 12, 0, 12, VIEW.height);
  ctx.fillRect(x1, 0, 12, VIEW.height);
  ctx.fillStyle = GOLD_LINE;
  ctx.fillRect(x0 - 12, 0, 2, VIEW.height);
  ctx.fillRect(x1 + 10, 0, 2, VIEW.height);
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
  const ringColours = ["#2e6da8", "#f4f9fc", "#c23b4e", "#f4f9fc"];
  for (let i = 0; i < RINGS.length; i++) {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(centre.sx, centre.sy, RINGS[i].radius * VIEW.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(30, 70, 110, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Button.
  ctx.fillStyle = "#c23b4e";
  ctx.beginPath();
  ctx.arc(centre.sx, centre.sy, 0.075 * VIEW.scale, 0, Math.PI * 2);
  ctx.fill();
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
  // Granite body.
  const body = ctx.createRadialGradient(
    sx - radiusPx * 0.35, sy - radiusPx * 0.4, radiusPx * 0.15,
    sx, sy, radiusPx,
  );
  body.addColorStop(0, "#9db3c2");
  body.addColorStop(0.55, "#5d7484");
  body.addColorStop(1, "#33454f");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(15, 30, 45, 0.6)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band highlight.
  ctx.strokeStyle = "rgba(230, 244, 252, 0.5)";
  ctx.lineWidth = radiusPx * 0.16;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx * 0.82, Math.PI * 0.9, Math.PI * 1.7);
  ctx.stroke();
  // Coloured top plate with the team's mark: diamond for garnet, ring for gold.
  ctx.fillStyle = colours.main;
  ctx.beginPath();
  ctx.arc(sx, sy, radiusPx * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = colours.dark;
  ctx.lineWidth = 2;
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
  // Handle bar across the plate, turning with the stone's rotation.
  ctx.fillStyle = colours.dark;
  const hw = radiusPx * 0.78;
  const hh = radiusPx * 0.2;
  ctx.beginPath();
  ctx.roundRect(-hw / 2, -hh / 2, hw, hh, hh / 2);
  ctx.fill();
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
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    const heat = Math.max(0, Math.min(1, b.heat));
    if (heat <= 0.02) continue;
    const pa = worldToScreen(cameraX, a.x, a.y);
    const pb = worldToScreen(cameraX, b.x, b.y);
    ctx.strokeStyle = `rgba(255, ${Math.round(120 + heat * 110)}, 40, ${0.10 + heat * 0.38})`;
    ctx.lineWidth = 6 + heat * 17;
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.stroke();
  }
  ctx.restore();
}

// Two sweepers working the brush in front of the moving stone: simple,
// readable figures — brush head, shaft, and arms — bobbing with effort.
export function drawSweepers(ctx, cameraX, stone, intensity, timeMs) {
  if (!stone || intensity <= 0.03) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 0.15) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const bob = Math.sin(timeMs / 55) * 0.09 * intensity;
  for (const side of [-1, 1]) {
    const brushX = stone.x + ux * 0.55 - uy * side * 0.34;
    const brushY = stone.y + uy * 0.55 + ux * side * 0.34 + bob * side;
    const p = worldToScreen(cameraX, brushX, brushY);
    const hand = worldToScreen(cameraX, brushX - ux * 0.85 - uy * side * 0.3,
      brushY - uy * 0.85 + ux * side * 0.3);
    ctx.strokeStyle = "#7a4a21";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(hand.sx, hand.sy);
    ctx.stroke();
    // Brush head.
    ctx.save();
    ctx.translate(p.sx, p.sy);
    ctx.rotate(Math.atan2(hand.sy - p.sy, hand.sx - p.sx) + Math.PI / 2);
    ctx.fillStyle = TEAM_COLOURS[stone.team].main;
    ctx.beginPath();
    ctx.roundRect(-26, -7, 52, 14, 6);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = -3; i <= 3; i++) ctx.fillRect(i * 7 - 1, 5, 2, 7);
    ctx.restore();
    // Sweeper shoulders.
    ctx.fillStyle = TEAM_COLOURS[stone.team].dark;
    ctx.beginPath();
    ctx.arc(hand.sx, hand.sy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0c8a0";
    ctx.beginPath();
    ctx.arc(hand.sx, hand.sy - 3, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Aim guide: dotted line from the hack toward the broom, bending the way
// the chosen turn will curl, plus the skip's broom at the target.
export function drawAimGuide(ctx, cameraX, aimY, spin, power01) {
  const start = worldToScreen(cameraX, SHEET.hackX, 0);
  const broom = worldToScreen(cameraX, SHEET.teeX, aimY);
  ctx.save();
  ctx.strokeStyle = "rgba(18, 50, 79, 0.55)";
  ctx.lineWidth = 3;
  ctx.setLineDash([3, 10]);
  ctx.beginPath();
  ctx.moveTo(start.sx, start.sy);
  const steps = 26;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = SHEET.hackX + (SHEET.teeX - SHEET.hackX) * t;
    // Curl bends the path late: quadratic in t, signed by spin.
    const y = aimY * t + spin * 0.85 * t * t * (0.4 + power01 * 0.6);
    const p = worldToScreen(cameraX, x, y);
    ctx.lineTo(p.sx, p.sy);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // The broom.
  ctx.strokeStyle = "#7a4a21";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(broom.sx, broom.sy);
  ctx.lineTo(broom.sx, broom.sy - 44);
  ctx.stroke();
  ctx.fillStyle = "#c23b4e";
  ctx.beginPath();
  ctx.roundRect(broom.sx - 24, broom.sy - 8, 48, 13, 6);
  ctx.fill();
  ctx.fillStyle = "rgba(18, 50, 79, 0.9)";
  ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("BROOM", broom.sx, broom.sy - 52);
  ctx.restore();
}

export function panel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = "rgba(201, 162, 77, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD_LINE;
    ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(title.toUpperCase(), x + 16, y + 24);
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
