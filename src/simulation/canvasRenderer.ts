import type { IntersectionState, LightColor } from '../types/v2i';
import {
  CANVAS_SIZE,
  CENTER,
  CROSSWALK_INNER,
  CROSSWALK_OUTER,
  HALF_ROAD,
  LANE_WIDTH,
  ROAD_MAX,
  ROAD_MIN,
  STOP_LINE_S,
} from './constants';
import type { TrafficEngine, Vehicle } from './trafficEngine';

const LIGHT_COLORS: Record<LightColor, { fill: string; glow: string }> = {
  R: { fill: '#ef4444', glow: 'rgba(239, 68, 68, 0.75)' },
  Y: { fill: '#f59e0b', glow: 'rgba(245, 158, 11, 0.75)' },
  G: { fill: '#22c55e', glow: 'rgba(34, 197, 94, 0.75)' },
};

export function renderIntersectionScene(
  ctx: CanvasRenderingContext2D,
  engine: TrafficEngine,
  state: IntersectionState,
  timeSec: number
): void {
  ctx.save();

  // 1. Base background (#0b0f17)
  ctx.fillStyle = '#0b0f17';
  ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

  // 2. Subtle GIS tactical coordinate grid & corner urban blocks
  drawCityBlocks(ctx, state, timeSec);

  // 3. Asphalt roads & corner curb radii
  drawRoads(ctx);

  // 4. Lane markings, crosswalks, stop lines & painted road labels
  drawMarkings(ctx);

  // 5. Emergency green corridor light wave & directional chevrons
  if (state.mode === 'EMERGENCY' && state.lane !== 'NONE') {
    drawEmergencyCorridorWave(ctx, state.lane, timeSec);
  }

  // 6. Clearing amber approach highlight
  if (state.mode === 'CLEARING') {
    drawClearingOverlay(ctx, state, timeSec);
  }

  // 7. Traffic light ground light cones
  drawLightGroundGlows(ctx, state);

  // 8. Vehicles & Ambulance (with strobe blooms and headlight beams)
  for (const v of engine.vehicles) {
    drawVehicle(ctx, engine, v, timeSec);
  }

  // 9. ALL_RED intersection center safety warning
  if (state.mode === 'ALL_RED') {
    drawAllRedWarning(ctx, timeSec);
  }

  // 10. Four corner traffic light housings synchronized with Arduino A & B
  drawCornerTrafficLights(ctx, state);

  // 11. Subtle approaching ambulance indicator during CLEARING / ALL_RED
  if ((state.mode === 'CLEARING' || state.mode === 'ALL_RED') && state.lane !== 'NONE') {
    drawApproachingBeacon(ctx, state.lane, timeSec);
  }

  ctx.restore();
}

function drawCityBlocks(
  ctx: CanvasRenderingContext2D,
  state: IntersectionState,
  timeSec: number
): void {
  // Faint coordinate grid
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.04)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= CANVAS_SIZE; p += 45) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, CANVAS_SIZE);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(CANVAS_SIZE, p);
    ctx.stroke();
  }

  const blocks = [
    { x: 24, y: 24, w: ROAD_MIN - 48, h: ROAD_MIN - 48, label: 'SEKTÖR NW // RSU-01' },
    { x: ROAD_MAX + 24, y: 24, w: ROAD_MIN - 48, h: ROAD_MIN - 48, label: 'SEKTÖR NE // RSU-02' },
    { x: 24, y: ROAD_MAX + 24, w: ROAD_MIN - 48, h: ROAD_MIN - 48, label: 'SEKTÖR SW // RSU-03' },
    { x: ROAD_MAX + 24, y: ROAD_MAX + 24, w: ROAD_MIN - 48, h: ROAD_MIN - 48, label: 'SEKTÖR SE // RSU-04' },
  ];

  for (const b of blocks) {
    // Block base pad
    ctx.fillStyle = '#0e1420';
    roundRect(ctx, b.x, b.y, b.w, b.h, 18);
    ctx.fill();

    ctx.strokeStyle =
      state.mode === 'EMERGENCY'
        ? 'rgba(16, 185, 129, 0.16)'
        : state.mode === 'ALL_RED'
          ? 'rgba(239, 68, 68, 0.18)'
          : 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 18);
    ctx.stroke();

    // Abstract architectural building footprints inside each city block
    ctx.fillStyle = '#121a2a';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.07)';
    ctx.lineWidth = 1;
    roundRect(ctx, b.x + 26, b.y + 26, b.w * 0.48, b.h * 0.42, 8);
    ctx.fill();
    ctx.stroke();

    roundRect(ctx, b.x + b.w * 0.56, b.y + 34, b.w * 0.32, b.h * 0.56, 8);
    ctx.fill();
    ctx.stroke();

    roundRect(ctx, b.x + 26, b.y + b.h * 0.56, b.w * 0.4, b.h * 0.3, 8);
    ctx.fill();
    ctx.stroke();

    // Sector HUD label
    ctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(b.label, b.x + 16, b.y + b.h - 14);
  }

  // Subtle V2I telemetry radar wave pulsing from intersection center during active V2I events
  if (state.mode === 'EMERGENCY' || state.mode === 'CLEARING') {
    const pulse = (timeSec * 0.85) % 1;
    const radius = 70 + pulse * 260;
    const alpha = (1 - pulse) * 0.22;
    ctx.strokeStyle =
      state.mode === 'EMERGENCY'
        ? `rgba(16, 185, 129, ${alpha})`
        : `rgba(245, 158, 11, ${alpha})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(CENTER, CENTER, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRoads(ctx: CanvasRenderingContext2D): void {
  // Main asphalt cross
  ctx.fillStyle = '#141b29';
  ctx.fillRect(ROAD_MIN, 0, HALF_ROAD * 2, CANVAS_SIZE);
  ctx.fillRect(0, ROAD_MIN, CANVAS_SIZE, HALF_ROAD * 2);

  // Slightly darker intersection box surface
  ctx.fillStyle = '#161f2f';
  ctx.fillRect(ROAD_MIN, ROAD_MIN, HALF_ROAD * 2, HALF_ROAD * 2);

  // Subtle curb edges along the 4 road arms
  ctx.strokeStyle = '#253147';
  ctx.lineWidth = 2;

  // Vertical edges
  ctx.beginPath();
  ctx.moveTo(ROAD_MIN, 0);
  ctx.lineTo(ROAD_MIN, ROAD_MIN);
  ctx.moveTo(ROAD_MIN, ROAD_MAX);
  ctx.lineTo(ROAD_MIN, CANVAS_SIZE);
  ctx.moveTo(ROAD_MAX, 0);
  ctx.lineTo(ROAD_MAX, ROAD_MIN);
  ctx.moveTo(ROAD_MAX, ROAD_MAX);
  ctx.lineTo(ROAD_MAX, CANVAS_SIZE);
  // Horizontal edges
  ctx.moveTo(0, ROAD_MIN);
  ctx.lineTo(ROAD_MIN, ROAD_MIN);
  ctx.moveTo(ROAD_MAX, ROAD_MIN);
  ctx.lineTo(CANVAS_SIZE, ROAD_MIN);
  ctx.moveTo(0, ROAD_MAX);
  ctx.lineTo(ROAD_MIN, ROAD_MAX);
  ctx.moveTo(ROAD_MAX, ROAD_MAX);
  ctx.lineTo(CANVAS_SIZE, ROAD_MAX);
  ctx.stroke();
}

function drawMarkings(ctx: CanvasRenderingContext2D): void {
  // Double amber center median lines
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
  ctx.lineWidth = 2;
  const medianGap = 3;

  // Vertical median (North & South of box)
  for (const offset of [-medianGap, medianGap]) {
    ctx.beginPath();
    ctx.moveTo(CENTER + offset, 0);
    ctx.lineTo(CENTER + offset, CROSSWALK_OUTER - 12);
    ctx.moveTo(CENTER + offset, CANVAS_SIZE - CROSSWALK_OUTER + 12);
    ctx.lineTo(CENTER + offset, CANVAS_SIZE);
    ctx.stroke();
  }

  // Horizontal median (West & East of box)
  for (const offset of [-medianGap, medianGap]) {
    ctx.beginPath();
    ctx.moveTo(0, CENTER + offset);
    ctx.lineTo(CROSSWALK_OUTER - 12, CENTER + offset);
    ctx.moveTo(CANVAS_SIZE - CROSSWALK_OUTER + 12, CENTER + offset);
    ctx.lineTo(CANVAS_SIZE, CENTER + offset);
    ctx.stroke();
  }

  // Dashed white lane dividers (kesikli şerit çizgileri)
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.28)';
  ctx.lineWidth = 1.75;
  ctx.setLineDash([14, 14]);

  const laneDividers = [CENTER - LANE_WIDTH, CENTER + LANE_WIDTH];
  for (const pos of laneDividers) {
    // Vertical
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, CROSSWALK_OUTER - 16);
    ctx.moveTo(pos, CANVAS_SIZE - CROSSWALK_OUTER + 16);
    ctx.lineTo(pos, CANVAS_SIZE);
    ctx.stroke();

    // Horizontal
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(CROSSWALK_OUTER - 16, pos);
    ctx.moveTo(CANVAS_SIZE - CROSSWALK_OUTER + 16, pos);
    ctx.lineTo(CANVAS_SIZE, pos);
    ctx.stroke();
  }
  ctx.restore();

  // Crosswalks (yaya geçitleri) on all 4 approaches
  ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
  const stripeCount = 8;
  const stripeSpan = (HALF_ROAD * 2 - 20) / stripeCount;
  const stripeThickness = 11;
  const cwDepth = CROSSWALK_INNER - CROSSWALK_OUTER;

  for (let i = 0; i < stripeCount; i++) {
    const offset = ROAD_MIN + 10 + i * stripeSpan + (stripeSpan - stripeThickness) / 2;
    // Top crosswalk
    ctx.fillRect(offset, CROSSWALK_OUTER, stripeThickness, cwDepth);
    // Bottom crosswalk
    ctx.fillRect(offset, CANVAS_SIZE - CROSSWALK_INNER, stripeThickness, cwDepth);
    // Left crosswalk
    ctx.fillRect(CROSSWALK_OUTER, offset, cwDepth, stripeThickness);
    // Right crosswalk
    ctx.fillRect(CANVAS_SIZE - CROSSWALK_INNER, offset, cwDepth, stripeThickness);
  }

  // Stop lines (durma çizgileri) — right-hand side of each approach
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  const stopThick = 4;

  // Northbound (bottom right half)
  ctx.fillRect(CENTER + 4, 900 - STOP_LINE_S, HALF_ROAD - 8, stopThick);
  // Southbound (top left half)
  ctx.fillRect(ROAD_MIN + 4, STOP_LINE_S - stopThick, HALF_ROAD - 8, stopThick);
  // Eastbound (left bottom half)
  ctx.fillRect(STOP_LINE_S - stopThick, CENTER + 4, stopThick, HALF_ROAD - 8);
  // Westbound (right top half)
  ctx.fillRect(900 - STOP_LINE_S, ROAD_MIN + 4, stopThick, HALF_ROAD - 8);

  // Subtle painted asphalt direction arrows & lane identifiers
  ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Vertical labels (Şerit A)
  ctx.fillText('ŞERİT A', CENTER + 44, 835);
  ctx.fillText('▲', CENTER + 22, 650);
  ctx.fillText('▲', CENTER + 66, 650);
  ctx.fillText('▼', CENTER - 22, 250);
  ctx.fillText('▼', CENTER - 66, 250);
  ctx.fillText('ŞERİT A', CENTER - 44, 65);

  // Horizontal labels (Şerit B)
  ctx.fillText('ŞERİT B', 65, CENTER + 44);
  ctx.fillText('▶', 250, CENTER + 22);
  ctx.fillText('▶', 250, CENTER + 66);
  ctx.fillText('◀', 650, CENTER - 22);
  ctx.fillText('◀', 650, CENTER - 66);
  ctx.fillText('ŞERİT B', 835, CENTER - 44);
}

function drawEmergencyCorridorWave(
  ctx: CanvasRenderingContext2D,
  lane: 'A' | 'B',
  timeSec: number
): void {
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.2);

  if (lane === 'A') {
    // Full vertical green corridor wash + animated wave band moving bottom -> top
    ctx.fillStyle = `rgba(16, 185, 129, ${0.1 + pulse * 0.06})`;
    ctx.fillRect(CENTER + 2, 0, HALF_ROAD - 4, CANVAS_SIZE);

    // Animated light wave traveling North
    const waveY = CANVAS_SIZE - ((timeSec * 420) % (CANVAS_SIZE + 260)) + 130;
    const grad = ctx.createLinearGradient(0, waveY + 130, 0, waveY - 130);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    grad.addColorStop(0.5, 'rgba(52, 211, 153, 0.28)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(CENTER + 2, 0, HALF_ROAD - 4, CANVAS_SIZE);

    // Neon edge rails
    ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + pulse * 0.35})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(CENTER + 3, 0);
    ctx.lineTo(CENTER + 3, CANVAS_SIZE);
    ctx.moveTo(ROAD_MAX - 2, 0);
    ctx.lineTo(ROAD_MAX - 2, CANVAS_SIZE);
    ctx.stroke();

    // Animated directional chevrons moving upward
    const chevronSpacing = 90;
    const scrollOffset = (timeSec * 165) % chevronSpacing;
    for (let y = CANVAS_SIZE + chevronSpacing - scrollOffset; y > -40; y -= chevronSpacing) {
      drawChevron(ctx, CENTER + 22, y, -Math.PI / 2, 0.5 + pulse * 0.3);
    }
  } else {
    // Full horizontal green corridor wash + animated wave band moving left -> right
    ctx.fillStyle = `rgba(16, 185, 129, ${0.1 + pulse * 0.06})`;
    ctx.fillRect(0, CENTER + 2, CANVAS_SIZE, HALF_ROAD - 4);

    const waveX = ((timeSec * 420) % (CANVAS_SIZE + 260)) - 130;
    const grad = ctx.createLinearGradient(waveX - 130, 0, waveX + 130, 0);
    grad.addColorStop(0, 'rgba(16, 185, 129, 0)');
    grad.addColorStop(0.5, 'rgba(52, 211, 153, 0.28)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, CENTER + 2, CANVAS_SIZE, HALF_ROAD - 4);

    ctx.strokeStyle = `rgba(52, 211, 153, ${0.45 + pulse * 0.35})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, CENTER + 3);
    ctx.lineTo(CANVAS_SIZE, CENTER + 3);
    ctx.moveTo(0, ROAD_MAX - 2);
    ctx.lineTo(CANVAS_SIZE, ROAD_MAX - 2);
    ctx.stroke();

    const chevronSpacing = 90;
    const scrollOffset = (timeSec * 165) % chevronSpacing;
    for (let x = -chevronSpacing + scrollOffset; x < CANVAS_SIZE + 40; x += chevronSpacing) {
      drawChevron(ctx, x, CENTER + 22, 0, 0.5 + pulse * 0.3);
    }
  }

  ctx.restore();
}

function drawChevron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angleRad: number,
  alpha: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);
  ctx.strokeStyle = `rgba(110, 231, 183, ${alpha})`;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, -11);
  ctx.lineTo(5, 0);
  ctx.lineTo(-8, 11);
  ctx.stroke();
  ctx.restore();
}

function drawClearingOverlay(
  ctx: CanvasRenderingContext2D,
  state: IntersectionState,
  timeSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
  ctx.save();
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.35 + pulse * 0.35})`;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([10, 8]);
  ctx.strokeRect(ROAD_MIN + 2, ROAD_MIN + 2, HALF_ROAD * 2 - 4, HALF_ROAD * 2 - 4);
  ctx.setLineDash([]);

  // Center subtle clearing pill
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  roundRect(ctx, CENTER - 115, CENTER - 18, 230, 36, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, CENTER - 115, CENTER - 18, 230, 36, 9);
  ctx.stroke();

  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label =
    state.lane !== 'NONE'
      ? `KAVŞAK TAHLİYESİ → ŞERİT ${state.lane}`
      : 'KAVŞAK TAHLİYESİ';
  ctx.fillText(label, CENTER, CENTER);
  ctx.restore();
}

function drawAllRedWarning(ctx: CanvasRenderingContext2D, timeSec: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 9);
  ctx.save();

  // Pulsing red safety box perimeter
  ctx.fillStyle = `rgba(239, 68, 68, ${0.08 + pulse * 0.08})`;
  ctx.fillRect(ROAD_MIN, ROAD_MIN, HALF_ROAD * 2, HALF_ROAD * 2);

  ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse * 0.4})`;
  ctx.lineWidth = 3;
  ctx.strokeRect(ROAD_MIN + 2, ROAD_MIN + 2, HALF_ROAD * 2 - 4, HALF_ROAD * 2 - 4);

  // Center warning plate
  ctx.fillStyle = 'rgba(15, 10, 14, 0.9)';
  roundRect(ctx, CENTER - 118, CENTER - 26, 236, 52, 10);
  ctx.fill();

  ctx.strokeStyle = `rgba(239, 68, 68, ${0.7 + pulse * 0.3})`;
  ctx.lineWidth = 1.8;
  roundRect(ctx, CENTER - 118, CENTER - 26, 236, 52, 10);
  ctx.stroke();

  ctx.fillStyle = '#fca5a5';
  ctx.font = '800 13px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAHLİYE / GÜVENLİK', CENTER, CENTER - 7);

  ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('TÜM KAVŞAK KIRMIZI', CENTER, CENTER + 11);

  ctx.restore();
}

function drawLightGroundGlows(ctx: CanvasRenderingContext2D, state: IntersectionState): void {
  const glowA = LIGHT_COLORS[state.lightA].glow;
  const glowB = LIGHT_COLORS[state.lightB].glow;

  // Subtle LED glow projected near each stop line
  drawStopGlow(ctx, CENTER + 44, 900 - STOP_LINE_S, glowA);
  drawStopGlow(ctx, CENTER - 44, STOP_LINE_S, glowA);
  drawStopGlow(ctx, STOP_LINE_S, CENTER + 44, glowB);
  drawStopGlow(ctx, 900 - STOP_LINE_S, CENTER - 44, glowB);
}

function drawStopGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string
): void {
  const g = ctx.createRadialGradient(x, y, 2, x, y, 54);
  g.addColorStop(0, color.replace('0.75', '0.24'));
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 54, 0, Math.PI * 2);
  ctx.fill();
}

function drawCornerTrafficLights(
  ctx: CanvasRenderingContext2D,
  state: IntersectionState
): void {
  // Anatomically accurate 4 corner signal posts facing each incoming approach:
  // SE corner -> Lane A (Northbound)
  // NW corner -> Lane A (Southbound)
  // SW corner -> Lane B (Eastbound)
  // NE corner -> Lane B (Westbound)
  const corners: Array<{
    x: number;
    y: number;
    orientation: 'horizontal' | 'vertical';
    active: LightColor;
    label: string;
  }> = [
    { x: ROAD_MAX + 22, y: ROAD_MAX + 24, orientation: 'horizontal', active: state.lightA, label: 'A' },
    { x: ROAD_MIN - 22, y: ROAD_MIN - 24, orientation: 'horizontal', active: state.lightA, label: 'A' },
    { x: ROAD_MIN - 24, y: ROAD_MAX + 22, orientation: 'vertical', active: state.lightB, label: 'B' },
    { x: ROAD_MAX + 24, y: ROAD_MIN - 22, orientation: 'vertical', active: state.lightB, label: 'B' },
  ];

  for (const c of corners) {
    drawSignalHousing(ctx, c.x, c.y, c.orientation, c.active, c.label);
  }
}

function drawSignalHousing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  orientation: 'horizontal' | 'vertical',
  active: LightColor,
  label: string
): void {
  ctx.save();
  const w = orientation === 'horizontal' ? 48 : 20;
  const h = orientation === 'horizontal' ? 20 : 48;

  // Housing drop shadow & body
  ctx.fillStyle = '#090d14';
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 7);
  ctx.fill();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cx - w / 2, cy - h / 2, w, h, 7);
  ctx.stroke();

  const bulbs: LightColor[] = ['R', 'Y', 'G'];
  for (let i = 0; i < 3; i++) {
    const colorKey = bulbs[i];
    const offset = (i - 1) * 14;
    const bx = orientation === 'horizontal' ? cx + offset : cx;
    const by = orientation === 'horizontal' ? cy : cy + offset;
    const isLit = active === colorKey;

    if (isLit) {
      const palette = LIGHT_COLORS[colorKey];
      const glow = ctx.createRadialGradient(bx, by, 1, bx, by, 18);
      glow.addColorStop(0, palette.glow);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.fill;
    } else {
      ctx.fillStyle = 'rgba(51, 65, 85, 0.55)';
    }

    ctx.beginPath();
    ctx.arc(bx, by, 4.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny corner lane tag ('A' or 'B')
  ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
  ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tagX = orientation === 'horizontal' ? cx : cx + (cx < CENTER ? -16 : 16);
  const tagY = orientation === 'horizontal' ? cy + (cy < CENTER ? -16 : 16) : cy;
  ctx.fillText(label, tagX, tagY);

  ctx.restore();
}

function drawApproachingBeacon(
  ctx: CanvasRenderingContext2D,
  lane: 'A' | 'B',
  timeSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 12);
  ctx.save();
  const x = lane === 'A' ? CENTER + 22 : 28;
  const y = lane === 'A' ? CANVAS_SIZE - 28 : CENTER + 22;

  ctx.fillStyle = `rgba(239, 68, 68, ${0.45 + pulse * 0.45})`;
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  const labelW = 148;
  const lx = lane === 'A' ? Math.min(x + 14, CANVAS_SIZE - labelW - 10) : x + 14;
  const ly = lane === 'A' ? y - 12 : y - 34;
  roundRect(ctx, lx, ly, labelW, 24, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.65)';
  ctx.lineWidth = 1;
  roundRect(ctx, lx, ly, labelW, 24, 6);
  ctx.stroke();

  ctx.fillStyle = '#fecaca';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AMBULANS HAZIRLANIYOR', lx + labelW / 2, ly + 12);
  ctx.restore();
}

function drawVehicle(
  ctx: CanvasRenderingContext2D,
  engine: TrafficEngine,
  v: Vehicle,
  timeSec: number
): void {
  const { x, y, angleRad } = engine.getWorldPosition(v);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angleRad);

  const halfL = v.length / 2;
  const halfW = v.width / 2;

  // Headlight beams (volumetric forward cone)
  if (v.type === 'ambulance') {
    const beamGrad = ctx.createLinearGradient(halfL, 0, halfL + 115, 0);
    beamGrad.addColorStop(0, 'rgba(224, 242, 254, 0.42)');
    beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(halfL - 2, -halfW + 3);
    ctx.lineTo(halfL + 115, -halfW - 26);
    ctx.lineTo(halfL + 115, halfW + 26);
    ctx.lineTo(halfL - 2, halfW - 3);
    ctx.closePath();
    ctx.fill();
  } else {
    const beamGrad = ctx.createLinearGradient(halfL, 0, halfL + 42, 0);
    beamGrad.addColorStop(0, 'rgba(248, 250, 252, 0.16)');
    beamGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(halfL, -halfW + 2);
    ctx.lineTo(halfL + 42, -halfW - 9);
    ctx.lineTo(halfL + 42, halfW + 9);
    ctx.lineTo(halfL, halfW - 2);
    ctx.closePath();
    ctx.fill();
  }

  // Vehicle soft drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, -halfL + 1, -halfW + 2, v.length, v.width, 5);
  ctx.fill();

  // Chassis body
  ctx.fillStyle = v.bodyColor;
  roundRect(ctx, -halfL, -halfW, v.length, v.width, 5);
  ctx.fill();

  if (v.type === 'ambulance') {
    // High-contrast ambulance roof & red side stripes
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-halfL + 3, -halfW, v.length - 12, 2.5);
    ctx.fillRect(-halfL + 3, halfW - 2.5, v.length - 12, 2.5);

    // Front windshield
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, halfL - 12, -halfW + 2.5, 7, v.width - 5, 2);
    ctx.fill();

    // Red medical cross on ambulance roof
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-7, -2, 10, 4);
    ctx.fillRect(-4, -5, 4, 10);

    // Alternating red-blue strobe lightbar + large radial blooms
    const strobePhase = Math.floor(timeSec * 11) % 4;
    const redHot = strobePhase === 0 || strobePhase === 1;
    const blueHot = strobePhase === 2 || strobePhase === 3;

    // Lightbar housing
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(halfL - 16, -halfW + 2, 4, v.width - 4);

    if (redHot) {
      const rg = ctx.createRadialGradient(halfL - 14, -halfW + 5, 1, halfL - 14, -halfW + 5, 44);
      rg.addColorStop(0, 'rgba(239, 68, 68, 0.92)');
      rg.addColorStop(0.35, 'rgba(239, 68, 68, 0.35)');
      rg.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(halfL - 14, -halfW + 5, 44, 0, Math.PI * 2);
      ctx.fill();
    }
    if (blueHot) {
      const bg = ctx.createRadialGradient(halfL - 14, halfW - 5, 1, halfL - 14, halfW - 5, 44);
      bg.addColorStop(0, 'rgba(56, 189, 248, 0.95)');
      bg.addColorStop(0.35, 'rgba(59, 130, 246, 0.35)');
      bg.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(halfL - 14, halfW - 5, 44, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = redHot ? '#ff4d4f' : '#7f1d1d';
    ctx.fillRect(halfL - 16, -halfW + 2.5, 4, (v.width - 5) / 2);

    ctx.fillStyle = blueHot ? '#38bdf8' : '#1e3a8a';
    ctx.fillRect(halfL - 16, 0, 4, (v.width - 5) / 2);
  } else if (v.type === 'bus') {
    // Bus roof & AC pods
    ctx.fillStyle = v.roofColor;
    roundRect(ctx, -halfL + 4, -halfW + 2.5, v.length - 12, v.width - 5, 3);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    roundRect(ctx, halfL - 9, -halfW + 2, 6, v.width - 4, 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    roundRect(ctx, -10, -5, 12, 10, 2);
    ctx.fill();
    roundRect(ctx, -24, -5, 10, 10, 2);
    ctx.fill();
  } else {
    // Sedan / SUV cabin & glass
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, -halfL + 6, -halfW + 2.5, v.length - 13, v.width - 5, 3);
    ctx.fill();

    ctx.fillStyle = v.roofColor;
    roundRect(
      ctx,
      -halfL + 10,
      -halfW + 3.2,
      v.type === 'suv' ? v.length - 22 : v.length - 23,
      v.width - 6.4,
      2.5
    );
    ctx.fill();
  }

  // Headlight diodes
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(halfL - 1.5, -halfW + 2.5, 2, 3.2);
  ctx.fillRect(halfL - 1.5, halfW - 5.7, 2, 3.2);

  // Tail/Brake lights
  ctx.fillStyle = v.braking ? '#ff2d38' : '#7f1d1d';
  ctx.fillRect(-halfL - 0.5, -halfW + 2.5, 2, 3.5);
  ctx.fillRect(-halfL - 0.5, halfW - 6, 2, 3.5);

  if (v.braking) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
    ctx.beginPath();
    ctx.arc(-halfL, -halfW + 4, 6, 0, Math.PI * 2);
    ctx.arc(-halfL, halfW - 4, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
