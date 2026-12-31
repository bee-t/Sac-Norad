// Apple-Inspired Infinite Freeform Whiteboard for Sac-Norad (#whiteboard)
// Inspired by Sohail Haider's Drawer (MIT) + draw.io essentials — pure zero-CDN Canvas2D + SVG + .drawio XML export,
// 8 architecture/UML/flowchart shapes, straight/elbow/curved connectors, hover connection ports,
// z-order & snap-to-grid, alignment guides, 8 templates, System Design prompts & live Traffic Simulation.

import { downloadBlob, showToast, trackEvent, uid } from '../utils.js';
import { openDeviceHandoff } from '../deviceHandoff.js';
import {
  ASK_GROUPS,
  BOARD_TEMPLATES,
  CLOUD_GROUPS,
  CONNECTABLE_TYPES,
  DRAWIO_SHAPES,
  PLAYBOOK_GROUPS,
  SIM_NODE_TYPES,
  STICKY_COLORS,
  WB_COLORS,
  exportBoardToDrawioXml,
  runTrafficSimulation,
} from './whiteboardData.js?v=162';

const STORAGE_KEY = 'sac-norad-whiteboard-v1';
const FONT_UI = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", sans-serif';
const GRID_SNAP = 20;

const SHAPE_BY_ID = new Map(DRAWIO_SHAPES.map((s) => [s.id, s]));
const ALL_SHAPE_TYPES = new Set(['rect', 'ellipse', 'diamond', ...DRAWIO_SHAPES.map((s) => s.id)]);

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function resolveColor(colorId, dark) {
  const c = WB_COLORS.find((x) => x.id === colorId) || WB_COLORS[1];
  return {
    stroke: dark ? c.dark : c.light,
    fill: dark ? c.tintDark : c.tintLight,
  };
}

function resolveSticky(stickyId) {
  return STICKY_COLORS.find((x) => x.id === stickyId) || STICKY_COLORS[0];
}

function getBounds(el) {
  if (el.type === 'pen') {
    if (!el.points?.length) return { x: 0, y: 0, w: 0, h: 0 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of el.points) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
    }
    return { x: minX, y: minY, w: Math.max(4, maxX - minX), h: Math.max(4, maxY - minY) };
  }
  if (el.type === 'arrow' || el.type === 'line') {
    const x = Math.min(el.x1, el.x2);
    const y = Math.min(el.y1, el.y2);
    return { x, y, w: Math.max(6, Math.abs(el.x2 - el.x1)), h: Math.max(6, Math.abs(el.y2 - el.y1)) };
  }
  return { x: el.x, y: el.y, w: el.w || 120, h: el.h || 60 };
}

function getShapePorts(el) {
  const b = getBounds(el);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return {
    n: { port: 'n', x: cx, y: b.y, dx: 0, dy: -1 },
    s: { port: 's', x: cx, y: b.y + b.h, dx: 0, dy: 1 },
    e: { port: 'e', x: b.x + b.w, y: cy, dx: 1, dy: 0 },
    w: { port: 'w', x: b.x, y: cy, dx: -1, dy: 0 },
  };
}

function nearestPortOnShape(el, wx, wy) {
  const ports = getShapePorts(el);
  let best = null;
  for (const key of ['n', 's', 'e', 'w']) {
    const p = ports[key];
    const dist = Math.hypot(wx - p.x, wy - p.y);
    if (!best || dist < best.dist) best = { ...p, dist };
  }
  return best;
}

function chooseAutoPort(shape, targetX, targetY) {
  const b = getBounds(shape);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  const ports = getShapePorts(shape);
  if (Math.abs(dx) * (b.h || 1) >= Math.abs(dy) * (b.w || 1)) {
    return dx >= 0 ? ports.e : ports.w;
  }
  return dy >= 0 ? ports.s : ports.n;
}

function anchorPointOnShape(shape, targetX, targetY) {
  const b = getBounds(shape);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return { x: cx, y: cy };

  if (shape.type === 'ellipse') {
    const rx = b.w / 2;
    const ry = b.h / 2;
    const ang = Math.atan2(dy, dx);
    return { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
  }
  if (shape.type === 'diamond') {
    const rx = b.w / 2;
    const ry = b.h / 2;
    const t = 1 / (Math.abs(dx) / Math.max(1, rx) + Math.abs(dy) / Math.max(1, ry));
    return { x: cx + dx * t, y: cy + dy * t };
  }
  const sx = Math.abs(dx) > 1e-6 ? (b.w / 2) / Math.abs(dx) : Infinity;
  const sy = Math.abs(dy) > 1e-6 ? (b.h / 2) / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: cx + dx * s, y: cy + dy * s };
}

function resolveConnectorEndpoints(el, elements) {
  let x1 = el.x1, y1 = el.y1, x2 = el.x2, y2 = el.y2;
  let fromDir = null;
  let toDir = null;
  const fromEl = el.fromId ? elements.find((e) => e.id === el.fromId) : null;
  const toEl = el.toId ? elements.find((e) => e.id === el.toId) : null;
  const routing = el.routing || 'straight';

  if (fromEl && toEl) {
    const fb = getBounds(fromEl);
    const tb = getBounds(toEl);
    const tcx = tb.x + tb.w / 2, tcy = tb.y + tb.h / 2;
    const fcx = fb.x + fb.w / 2, fcy = fb.y + fb.h / 2;
    if (el.fromPort) {
      const p = getShapePorts(fromEl)[el.fromPort];
      if (p) { x1 = p.x; y1 = p.y; fromDir = { dx: p.dx, dy: p.dy }; }
    } else if (routing !== 'straight') {
      const p = chooseAutoPort(fromEl, tcx, tcy);
      x1 = p.x; y1 = p.y; fromDir = { dx: p.dx, dy: p.dy };
    } else {
      const p = anchorPointOnShape(fromEl, tcx, tcy);
      x1 = p.x; y1 = p.y;
    }

    if (el.toPort) {
      const p = getShapePorts(toEl)[el.toPort];
      if (p) { x2 = p.x; y2 = p.y; toDir = { dx: p.dx, dy: p.dy }; }
    } else if (routing !== 'straight') {
      const p = chooseAutoPort(toEl, fcx, fcy);
      x2 = p.x; y2 = p.y; toDir = { dx: p.dx, dy: p.dy };
    } else {
      const p = anchorPointOnShape(toEl, fcx, fcy);
      x2 = p.x; y2 = p.y;
    }
    return { x1, y1, x2, y2, fromDir, toDir };
  }

  if (fromEl) {
    if (el.fromPort) {
      const p = getShapePorts(fromEl)[el.fromPort];
      if (p) { x1 = p.x; y1 = p.y; fromDir = { dx: p.dx, dy: p.dy }; }
    } else if (routing !== 'straight') {
      const p = chooseAutoPort(fromEl, x2, y2);
      x1 = p.x; y1 = p.y; fromDir = { dx: p.dx, dy: p.dy };
    } else {
      const p = anchorPointOnShape(fromEl, x2, y2);
      x1 = p.x; y1 = p.y;
    }
    return { x1, y1, x2, y2, fromDir, toDir };
  }

  if (toEl) {
    if (el.toPort) {
      const p = getShapePorts(toEl)[el.toPort];
      if (p) { x2 = p.x; y2 = p.y; toDir = { dx: p.dx, dy: p.dy }; }
    } else if (routing !== 'straight') {
      const p = chooseAutoPort(toEl, x1, y1);
      x2 = p.x; y2 = p.y; toDir = { dx: p.dx, dy: p.dy };
    } else {
      const p = anchorPointOnShape(toEl, x1, y1);
      x2 = p.x; y2 = p.y;
    }
    return { x1, y1, x2, y2, fromDir, toDir };
  }

  return { x1, y1, x2, y2, fromDir, toDir };
}

function computeConnectorPath(el, elements) {
  const { x1, y1, x2, y2, fromDir, toDir } = resolveConnectorEndpoints(el, elements);
  const routing = el.routing || 'straight';
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const bend = el.bend || null;

  if (routing === 'curve') {
    const fDir = fromDir || (Math.abs(dx) >= Math.abs(dy) ? { dx: dx >= 0 ? 1 : -1, dy: 0 } : { dx: 0, dy: dy >= 0 ? 1 : -1 });
    const tDir = toDir || (Math.abs(dx) >= Math.abs(dy) ? { dx: dx >= 0 ? -1 : 1, dy: 0 } : { dx: 0, dy: dy >= 0 ? -1 : 1 });
    const ctrl = Math.max(38, Math.min(180, dist * 0.44));
    const baseC1x = x1 + fDir.dx * ctrl;
    const baseC1y = y1 + fDir.dy * ctrl;
    const baseC2x = x2 + tDir.dx * ctrl;
    const baseC2y = y2 + tDir.dy * ctrl;
    const baseMid = {
      x: 0.125 * x1 + 0.375 * baseC1x + 0.375 * baseC2x + 0.125 * x2,
      y: 0.125 * y1 + 0.375 * baseC1y + 0.375 * baseC2y + 0.125 * y2,
    };
    const offX = (bend && Number.isFinite(bend.dx)) ? bend.dx / 0.75 : 0;
    const offY = (bend && Number.isFinite(bend.dy)) ? bend.dy / 0.75 : 0;
    const c1x = baseC1x + offX;
    const c1y = baseC1y + offY;
    const c2x = baseC2x + offX;
    const c2y = baseC2y + offY;
    const mid = {
      x: 0.125 * x1 + 0.375 * c1x + 0.375 * c2x + 0.125 * x2,
      y: 0.125 * y1 + 0.375 * c1y + 0.375 * c2y + 0.125 * y2,
    };
    const startAngle = Math.atan2(c1y - y1, c1x - x1);
    const endAngle = Math.atan2(y2 - c2y, x2 - c2x);
    const handles = [{ kind: 'bend', key: 'curve', axis: 'xy', x: mid.x, y: mid.y, baseMid }];
    return { routing, x1, y1, x2, y2, bezier: { c1x, c1y, c2x, c2y }, mid, startAngle, endAngle, handles };
  }

  if (routing === 'elbow') {
    const fDir = fromDir || (Math.abs(dx) >= Math.abs(dy) ? { dx: dx >= 0 ? 1 : -1, dy: 0 } : { dx: 0, dy: dy >= 0 ? 1 : -1 });
    const tDir = toDir || (Math.abs(dx) >= Math.abs(dy) ? { dx: dx >= 0 ? -1 : 1, dy: 0 } : { dx: 0, dy: dy >= 0 ? -1 : 1 });
    const stub = 28;
    const pts = [[x1, y1]];
    const handles = [];
    const horizStart = Math.abs(fDir.dx) > 0;
    const horizEnd = Math.abs(tDir.dx) > 0;
    const b = bend || {};

    if (horizStart && horizEnd) {
      const goingForward = (fDir.dx > 0 && x2 > x1 + stub) || (fDir.dx < 0 && x2 < x1 - stub);
      if (b.my != null || !goingForward) {
        const sx = b.sx ?? (x1 + fDir.dx * stub);
        const ex = b.ex ?? (x2 + tDir.dx * stub);
        const my = b.my ?? ((y1 + y2) / 2 + (Math.abs(dy) < 40 ? -64 : 0));
        pts.push([sx, y1], [sx, my], [ex, my], [ex, y2]);
        if (Math.abs(my - y1) > 16) handles.push({ kind: 'bend', key: 'sx', axis: 'x', x: sx, y: (y1 + my) / 2 });
        handles.push({ kind: 'bend', key: 'my', axis: 'y', x: (sx + ex) / 2, y: my });
        if (Math.abs(y2 - my) > 16) handles.push({ kind: 'bend', key: 'ex', axis: 'x', x: ex, y: (my + y2) / 2 });
      } else {
        const mx = b.mx ?? (x1 + x2) / 2;
        if (Math.abs(dy) <= 2 && b.mx == null) {
          // Flat horizontal line: center handle bends into U-detour; side ghost dots hint bendability
          handles.push({ kind: 'bend', key: 'my', axis: 'y', x: (x1 + x2) / 2, y: y1 });
          if (Math.abs(dx) > 90) {
            handles.push({ kind: 'bend', key: 'my', axis: 'y', x: x1 + dx * 0.25, y: y1, subtle: true });
            handles.push({ kind: 'bend', key: 'my', axis: 'y', x: x1 + dx * 0.75, y: y1, subtle: true });
          }
        } else {
          pts.push([mx, y1], [mx, y2]);
          if (Math.abs(mx - x1) > 36) handles.push({ kind: 'bend', key: 'my', axis: 'y', x: (x1 + mx) / 2, y: y1, subtle: true });
          handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: mx, y: (y1 + y2) / 2 });
          if (Math.abs(x2 - mx) > 36) handles.push({ kind: 'bend', key: 'my', axis: 'y', x: (mx + x2) / 2, y: y2, subtle: true });
        }
      }
    } else if (!horizStart && !horizEnd) {
      const goingForward = (fDir.dy > 0 && y2 > y1 + stub) || (fDir.dy < 0 && y2 < y1 - stub);
      if (b.mx != null || !goingForward) {
        const sy = b.sy ?? (y1 + fDir.dy * stub);
        const ey = b.ey ?? (y2 + tDir.dy * stub);
        const mx = b.mx ?? ((x1 + x2) / 2 + (Math.abs(dx) < 40 ? 64 : 0));
        pts.push([x1, sy], [mx, sy], [mx, ey], [x2, ey]);
        if (Math.abs(mx - x1) > 16) handles.push({ kind: 'bend', key: 'sy', axis: 'y', x: (x1 + mx) / 2, y: sy });
        handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: mx, y: (sy + ey) / 2 });
        if (Math.abs(x2 - mx) > 16) handles.push({ kind: 'bend', key: 'ey', axis: 'y', x: (mx + x2) / 2, y: ey });
      } else {
        const my = b.my ?? (y1 + y2) / 2;
        if (Math.abs(dx) <= 2 && b.my == null) {
          handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: x1, y: (y1 + y2) / 2 });
          if (Math.abs(dy) > 90) {
            handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: x1, y: y1 + dy * 0.25, subtle: true });
            handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: x1, y: y1 + dy * 0.75, subtle: true });
          }
        } else {
          pts.push([x1, my], [x2, my]);
          if (Math.abs(my - y1) > 36) handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: x1, y: (y1 + my) / 2, subtle: true });
          handles.push({ kind: 'bend', key: 'my', axis: 'y', x: (x1 + x2) / 2, y: my });
          if (Math.abs(y2 - my) > 36) handles.push({ kind: 'bend', key: 'mx', axis: 'x', x: x2, y: (my + y2) / 2, subtle: true });
        }
      }
    } else if (horizStart && !horizEnd) {
      const sxAuto = x1 + fDir.dx * stub;
      const forwardX = (fDir.dx > 0 && x2 >= sxAuto) || (fDir.dx < 0 && x2 <= sxAuto);
      const forwardY = (tDir.dy > 0 && y1 >= y2 + stub) || (tDir.dy < 0 && y1 <= y2 - stub);
      if (b.sx == null && b.ey == null && forwardX && forwardY) {
        pts.push([x2, y1]);
        handles.push({ kind: 'bend', key: 'ey', axis: 'y', x: (x1 + x2) / 2, y: y1 });
        handles.push({ kind: 'bend', key: 'sx', axis: 'x', x: x2, y: (y1 + y2) / 2 });
      } else {
        const sx = b.sx ?? sxAuto;
        const ey = b.ey ?? (y2 + tDir.dy * stub);
        pts.push([sx, y1], [sx, ey], [x2, ey]);
        if (Math.abs(ey - y1) > 12) handles.push({ kind: 'bend', key: 'sx', axis: 'x', x: sx, y: (y1 + ey) / 2 });
        handles.push({ kind: 'bend', key: 'ey', axis: 'y', x: (sx + x2) / 2, y: ey });
      }
    } else {
      // Vertical start -> Horizontal end (e.g. South port -> West port)
      const syAuto = y1 + fDir.dy * stub;
      const forwardY = (fDir.dy > 0 && y2 >= syAuto) || (fDir.dy < 0 && y2 <= syAuto);
      const forwardX = (tDir.dx > 0 && x1 >= x2 + stub) || (tDir.dx < 0 && x1 <= x2 - stub);
      if (b.sy == null && b.ex == null && forwardY && forwardX) {
        pts.push([x1, y2]);
        handles.push({ kind: 'bend', key: 'ex', axis: 'x', x: x1, y: (y1 + y2) / 2 });
        handles.push({ kind: 'bend', key: 'sy', axis: 'y', x: (x1 + x2) / 2, y: y2 });
      } else {
        const sy = b.sy ?? syAuto;
        const ex = b.ex ?? (x2 + tDir.dx * stub);
        pts.push([x1, sy], [ex, sy], [ex, y2]);
        if (Math.abs(sy - y1) > 14) handles.push({ kind: 'bend', key: 'sy', axis: 'y', x: x1, y: (y1 + sy) / 2, subtle: true });
        handles.push({ kind: 'bend', key: 'sy', axis: 'y', x: (x1 + ex) / 2, y: sy });
        if (Math.abs(y2 - sy) > 12) handles.push({ kind: 'bend', key: 'ex', axis: 'x', x: ex, y: (sy + y2) / 2 });
      }
    }
    pts.push([x2, y2]);

    // Clean duplicate consecutive points
    const clean = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const prev = clean[clean.length - 1];
      if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) > 0.5) clean.push(pts[i]);
    }
    if (clean.length < 2) clean.push([x2, y2]);

    const midPt = samplePolylinePoint(clean, 0.5);
    const startAngle = Math.atan2(clean[1][1] - clean[0][1], clean[1][0] - clean[0][0]);
    const n = clean.length;
    const endAngle = Math.atan2(clean[n - 1][1] - clean[n - 2][1], clean[n - 1][0] - clean[n - 2][0]);
    return { routing, x1, y1, x2, y2, points: clean, mid: midPt, startAngle, endAngle, handles };
  }

  // Straight (supports optional single bend waypoint so you can bend a straight arrow without detaching!)
  if (bend && Number.isFinite(bend.x) && Number.isFinite(bend.y)) {
    const pts = [[x1, y1], [bend.x, bend.y], [x2, y2]];
    const startAngle = Math.atan2(bend.y - y1, bend.x - x1);
    const endAngle = Math.atan2(y2 - bend.y, x2 - bend.x);
    return {
      routing: 'straight',
      x1,
      y1,
      x2,
      y2,
      points: pts,
      mid: { x: bend.x, y: bend.y },
      startAngle,
      endAngle,
      handles: [{ kind: 'bend', key: 'pt', axis: 'xy', x: bend.x, y: bend.y }],
    };
  }
  const ang = Math.atan2(dy, dx);
  const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  return {
    routing: 'straight',
    x1,
    y1,
    x2,
    y2,
    points: [[x1, y1], [x2, y2]],
    mid,
    startAngle: ang,
    endAngle: ang,
    handles: [{ kind: 'bend', key: 'pt', axis: 'xy', x: mid.x, y: mid.y }],
  };
}

function samplePolylinePoint(pts, t) {
  let total = 0;
  const lens = [];
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    lens.push(l);
    total += l;
  }
  if (total < 1e-4) return { x: pts[0][0], y: pts[0][1] };
  let target = total * Math.max(0, Math.min(1, t));
  for (let i = 0; i < lens.length; i++) {
    if (target <= lens[i] || i === lens.length - 1) {
      const frac = lens[i] > 1e-4 ? target / lens[i] : 0;
      return {
        x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * frac,
        y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * frac,
      };
    }
    target -= lens[i];
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1] };
}

function sampleConnectorPoint(path, t) {
  if (path.routing === 'curve' && path.bezier) {
    const u = 1 - t;
    const { c1x, c1y, c2x, c2y } = path.bezier;
    return {
      x: u * u * u * path.x1 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * path.x2,
      y: u * u * u * path.y1 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * path.y2,
    };
  }
  return samplePolylinePoint(path.points, t);
}

function traceRoundedPolylineCanvas(ctx, pts, radius = 10) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 1) {
      ctx.lineTo(p1[0], p1[1]);
    } else {
      ctx.arcTo(p1[0], p1[1], p2[0], p2[1], r);
    }
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

function roundedPolylineSvgPath(pts, radius = 10) {
  if (pts.length <= 2) {
    return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[pts.length - 1][0].toFixed(1)} ${pts[pts.length - 1][1].toFixed(1)}`;
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
    const d1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const d2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const r = Math.min(radius, d1 / 2, d2 / 2);
    if (r < 1) {
      d += ` L ${p1[0].toFixed(1)} ${p1[1].toFixed(1)}`;
    } else {
      const ax = p1[0] - ((p1[0] - p0[0]) / d1) * r;
      const ay = p1[1] - ((p1[1] - p0[1]) / d1) * r;
      const bx = p1[0] + ((p2[0] - p1[0]) / d2) * r;
      const by = p1[1] + ((p2[1] - p1[1]) / d2) * r;
      d += ` L ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
    }
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const l2 = vx * vx + vy * vy;
  if (l2 < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2));
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function hitTest(el, wx, wy, elements, tol = 10) {
  if (el.type === 'pen') {
    const pts = el.points || [];
    for (let i = 1; i < pts.length; i++) {
      if (distToSegment(wx, wy, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= tol + (el.strokeWidth || 2)) {
        return true;
      }
    }
    return false;
  }
  if (el.type === 'arrow' || el.type === 'line') {
    const path = computeConnectorPath(el, elements);
    if (path.routing === 'curve' && path.bezier) {
      let prev = { x: path.x1, y: path.y1 };
      for (let i = 1; i <= 14; i++) {
        const cur = sampleConnectorPoint(path, i / 14);
        if (distToSegment(wx, wy, prev.x, prev.y, cur.x, cur.y) <= tol) return true;
        prev = cur;
      }
      return false;
    }
    for (let i = 1; i < path.points.length; i++) {
      if (distToSegment(wx, wy, path.points[i - 1][0], path.points[i - 1][1], path.points[i][0], path.points[i][1]) <= tol) {
        return true;
      }
    }
    return false;
  }
  const b = getBounds(el);
  return wx >= b.x - 4 && wx <= b.x + b.w + 4 && wy >= b.y - 4 && wy <= b.y + b.h + 4;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function cloudSvgPath(x, y, w, h) {
  const px = (u) => (x + u * w).toFixed(1);
  const py = (v) => (y + v * h).toFixed(1);
  return (
    `M ${px(0.24)} ${py(0.84)} ` +
    `L ${px(0.76)} ${py(0.84)} ` +
    `C ${px(0.92)} ${py(0.84)} ${px(0.98)} ${py(0.68)} ${px(0.95)} ${py(0.54)} ` +
    `C ${px(0.93)} ${py(0.42)} ${px(0.84)} ${py(0.35)} ${px(0.75)} ${py(0.35)} ` +
    `C ${px(0.74)} ${py(0.16)} ${px(0.57)} ${py(0.06)} ${px(0.43)} ${py(0.14)} ` +
    `C ${px(0.36)} ${py(0.18)} ${px(0.32)} ${py(0.24)} ${px(0.30)} ${py(0.31)} ` +
    `C ${px(0.17)} ${py(0.28)} ${px(0.05)} ${py(0.39)} ${px(0.05)} ${py(0.56)} ` +
    `C ${px(0.05)} ${py(0.72)} ${px(0.13)} ${py(0.84)} ${px(0.24)} ${py(0.84)} Z`
  );
}

function traceCloudCanvas(ctx, x, y, w, h) {
  const px = (u) => x + u * w;
  const py = (v) => y + v * h;
  ctx.beginPath();
  ctx.moveTo(px(0.24), py(0.84));
  ctx.lineTo(px(0.76), py(0.84));
  ctx.bezierCurveTo(px(0.92), py(0.84), px(0.98), py(0.68), px(0.95), py(0.54));
  ctx.bezierCurveTo(px(0.93), py(0.42), px(0.84), py(0.35), px(0.75), py(0.35));
  ctx.bezierCurveTo(px(0.74), py(0.16), px(0.57), py(0.06), px(0.43), py(0.14));
  ctx.bezierCurveTo(px(0.36), py(0.18), px(0.32), py(0.24), px(0.30), py(0.31));
  ctx.bezierCurveTo(px(0.17), py(0.28), px(0.05), py(0.39), px(0.05), py(0.56));
  ctx.bezierCurveTo(px(0.05), py(0.72), px(0.13), py(0.84), px(0.24), py(0.84));
  ctx.closePath();
}

function documentSvgPath(x, y, w, h) {
  const wave = Math.min(14, h * 0.16);
  const by = y + h - wave;
  return (
    `M ${(x + 10).toFixed(1)} ${y.toFixed(1)} ` +
    `L ${(x + w - 10).toFixed(1)} ${y.toFixed(1)} ` +
    `Q ${(x + w).toFixed(1)} ${y.toFixed(1)} ${(x + w).toFixed(1)} ${(y + 10).toFixed(1)} ` +
    `L ${(x + w).toFixed(1)} ${by.toFixed(1)} ` +
    `C ${(x + w * 0.72).toFixed(1)} ${(by - wave * 1.1).toFixed(1)} ${(x + w * 0.35).toFixed(1)} ${(by + wave * 1.5).toFixed(1)} ${x.toFixed(1)} ${(by + wave * 0.35).toFixed(1)} ` +
    `L ${x.toFixed(1)} ${(y + 10).toFixed(1)} ` +
    `Q ${x.toFixed(1)} ${y.toFixed(1)} ${(x + 10).toFixed(1)} ${y.toFixed(1)} Z`
  );
}

function traceDocumentCanvas(ctx, x, y, w, h) {
  const wave = Math.min(14, h * 0.16);
  const by = y + h - wave;
  const r = Math.min(10, w / 4, h / 4);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, by);
  ctx.bezierCurveTo(x + w * 0.72, by - wave * 1.1, x + w * 0.35, by + wave * 1.5, x, by + wave * 0.35);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function svgArrowheadPolygon(x, y, ang, color) {
  const sz = 11;
  const ax1 = x - sz * Math.cos(ang - 0.42);
  const ay1 = y - sz * Math.sin(ang - 0.42);
  const ax2 = x - sz * Math.cos(ang + 0.42);
  const ay2 = y - sz * Math.sin(ang + 0.42);
  return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="${color}"/>`;
}

function renderShapeSvgParts(el, col, dark) {
  const geom = [];
  const out = [];
  const dash = el.dashed ? ' stroke-dasharray="7 5"' : '';
  const sw = el.strokeWidth || 2;
  const fill = el.filled === false ? 'none' : col.fill;
  const bgOp = el.opacity != null ? Math.max(0.15, Math.min(1, el.opacity)) : 1;

  if (el.type === 'rect') {
    geom.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="14" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
  } else if (el.type === 'ellipse') {
    geom.push(`<ellipse cx="${el.x + el.w / 2}" cy="${el.y + el.h / 2}" rx="${el.w / 2}" ry="${el.h / 2}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
  } else if (el.type === 'diamond') {
    const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
    geom.push(`<polygon points="${cx},${el.y} ${el.x + el.w},${cy} ${cx},${el.y + el.h} ${el.x},${cy}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
  } else if (el.type === 'cylinder') {
    const rx = el.w / 2;
    const ry = Math.min(14, el.h * 0.17);
    const cx = el.x + rx;
    const topY = el.y + ry;
    const botY = el.y + el.h - ry;
    geom.push(`<path d="M ${el.x} ${topY} L ${el.x} ${botY} A ${rx} ${ry} 0 0 0 ${el.x + el.w} ${botY} L ${el.x + el.w} ${topY} Z" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
    geom.push(`<ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
  } else if (el.type === 'cloud') {
    geom.push(`<path d="${cloudSvgPath(el.x, el.y, el.w, el.h)}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`);
  } else if (el.type === 'document') {
    geom.push(`<path d="${documentSvgPath(el.x, el.y, el.w, el.h)}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`);
  } else if (el.type === 'hexagon') {
    const ins = Math.min(24, el.w * 0.17);
    const cy = el.y + el.h / 2;
    const pts = `${el.x + ins},${el.y} ${el.x + el.w - ins},${el.y} ${el.x + el.w},${cy} ${el.x + el.w - ins},${el.y + el.h} ${el.x + ins},${el.y + el.h} ${el.x},${cy}`;
    geom.push(`<polygon points="${pts}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`);
  } else if (el.type === 'parallelogram') {
    const sk = Math.min(22, el.w * 0.15);
    const pts = `${el.x + sk},${el.y} ${el.x + el.w},${el.y} ${el.x + el.w - sk},${el.y + el.h} ${el.x},${el.y + el.h}`;
    geom.push(`<polygon points="${pts}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}" stroke-linejoin="round"${dash}/>`);
  } else if (el.type === 'actor') {
    const cx = el.x + el.w / 2;
    const headR = Math.min(15, el.w * 0.17, el.h * 0.15);
    const headY = el.y + headR + 6;
    const shY = headY + headR + 5;
    const shW = Math.min(28, el.w * 0.34);
    const shH = Math.min(22, el.h * 0.24);
    geom.push(`<circle cx="${cx}" cy="${headY}" r="${headR}" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"/>`);
    geom.push(`<path d="M ${cx - shW} ${shY + shH} C ${cx - shW} ${shY} ${cx + shW} ${shY} ${cx + shW} ${shY + shH} Z" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`);
  } else if (el.type === 'frame') {
    const hdrH = 32;
    geom.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="16" fill="${fill}" fill-opacity="0.45" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
    geom.push(`<path d="M ${el.x} ${el.y + hdrH} L ${el.x + el.w} ${el.y + hdrH}" stroke="${col.stroke}" stroke-opacity="0.35" stroke-width="1.2"/>`);
  } else if (el.type === 'card') {
    const hdrH = 32;
    geom.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="12" fill="${fill}" stroke="${col.stroke}" stroke-width="${sw}"${dash}/>`);
    geom.push(`<path d="M ${el.x} ${el.y + hdrH} L ${el.x + el.w} ${el.y + hdrH}" stroke="${col.stroke}" stroke-opacity="0.45" stroke-width="1.4"/>`);
  } else if (el.type === 'sticky') {
    const st = resolveSticky(el.stickyColor);
    geom.push(`<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="10" fill="${st.bg}" stroke="${st.border}" stroke-width="1.4"/>`);
  } else if (el.type === 'pen' && el.points?.length > 1) {
    const d = el.points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
    geom.push(`<path d="${d}" fill="none" stroke="${col.stroke}" stroke-width="${el.strokeWidth || 2.5}" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  // Apply background/shape opacity ONLY to shape geometry so text labels always remain 100% crisp
  if (geom.length) {
    if (bgOp < 1) out.push(`<g opacity="${bgOp.toFixed(2)}">${geom.join('')}</g>`);
    else out.push(...geom);
  }

  if (el.text && el.type !== 'pen') {
    const lines = String(el.text).split('\n');
    const tCol = el.type === 'sticky'
      ? (dark && bgOp < 0.55 ? '#f5f5f7' : resolveSticky(el.stickyColor).text)
      : dark ? '#f5f5f7' : '#1d1d1f';
    if (el.type === 'frame') {
      const fs = el.fontSize || 13;
      out.push(`<text x="${(el.x + 14).toFixed(1)}" y="${(el.y + 21).toFixed(1)}" text-anchor="start" font-family="Inter, sans-serif" font-size="${fs}" font-weight="600" fill="${col.stroke}">${escXml(lines[0])}</text>`);
    } else if (el.type === 'card') {
      const fs = el.fontSize || 13;
      const bodyFs = Math.max(10.5, Math.round(fs - 1));
      out.push(`<text x="${(el.x + el.w / 2).toFixed(1)}" y="${(el.y + 21).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fs}" font-weight="600" fill="${col.stroke}">${escXml(lines[0])}</text>`);
      lines.slice(1).forEach((ln, li) => {
        out.push(`<text x="${(el.x + 12).toFixed(1)}" y="${(el.y + 52 + li * Math.round(bodyFs * 1.5)).toFixed(1)}" text-anchor="start" font-family="ui-monospace, SFMono-Regular, monospace" font-size="${bodyFs}" fill="${tCol}">${escXml(ln)}</text>`);
      });
    } else if (el.type === 'actor') {
      const fs = el.fontSize || 13;
      const baseY = el.y + el.h * 0.74;
      lines.forEach((ln, li) => {
        out.push(`<text x="${(el.x + el.w / 2).toFixed(1)}" y="${(baseY + li * Math.round(fs * 1.3)).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fs}" font-weight="${li === 0 ? 600 : 400}" fill="${tCol}">${escXml(ln)}</text>`);
      });
    } else {
      const cx = el.type === 'sticky' ? el.x + 14 : el.x + (el.w || 120) / 2;
      const anchor = el.type === 'sticky' || el.type === 'text' ? 'start' : 'middle';
      const yOffset = el.type === 'cylinder' ? 8 : el.type === 'cloud' ? 6 : 0;
      const fs = el.fontSize || (el.type === 'sticky' ? 13 : el.type === 'text' ? 16 : 14);
      const lh = Math.round(fs * 1.38);
      const baseY = el.type === 'sticky' ? el.y + 14 + fs : el.type === 'text' ? el.y + 20 : el.y + (el.h || 60) / 2 + yOffset - ((lines.length - 1) * lh) / 2 + 5;
      lines.forEach((ln, li) => {
        out.push(`<text x="${(el.type === 'text' ? el.x : cx).toFixed(1)}" y="${(baseY + li * lh).toFixed(1)}" text-anchor="${anchor}" font-family="Inter, sans-serif" font-size="${fs}" font-weight="${li === 0 ? 600 : 400}" fill="${tCol}">${escXml(ln)}</text>`);
      });
    }
  }
  return out;
}

export function exportBoardToSvg(elements, dark = false) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of elements) {
    if (el.type === 'arrow' || el.type === 'line') {
      const p = computeConnectorPath(el, elements);
      minX = Math.min(minX, p.x1, p.x2);
      minY = Math.min(minY, p.y1, p.y2);
      maxX = Math.max(maxX, p.x1, p.x2);
      maxY = Math.max(maxY, p.y1, p.y2);
    } else {
      const b = getBounds(el);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0; minY = 0; maxX = 800; maxY = 500;
  }
  const pad = 48;
  const vx = Math.round(minX - pad);
  const vy = Math.round(minY - pad);
  const vw = Math.max(200, Math.round(maxX - minX + pad * 2));
  const vh = Math.max(150, Math.round(maxY - minY + pad * 2));

  const bg = dark ? '#0b0b0e' : '#ffffff';
  const parts = [`<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="${bg}"/>`];

  // 1. Frames / containers behind everything
  for (const el of elements) {
    if (el.type !== 'frame') continue;
    parts.push(...renderShapeSvgParts(el, resolveColor(el.color, dark), dark));
  }

  // 2. Connectors (straight, orthogonal elbow, smooth curve)
  for (const el of elements) {
    if (el.type !== 'arrow' && el.type !== 'line') continue;
    const path = computeConnectorPath(el, elements);
    const col = resolveColor(el.color, dark).stroke;
    const dash = el.dashed ? ' stroke-dasharray="7 5"' : '';
    const sw = el.strokeWidth || 2;
    const arrowHead = el.arrowHead || (el.type === 'line' ? 'none' : 'end');

    if (path.routing === 'curve' && path.bezier) {
      const { c1x, c1y, c2x, c2y } = path.bezier;
      parts.push(`<path d="M ${path.x1.toFixed(1)} ${path.y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${path.x2.toFixed(1)} ${path.y2.toFixed(1)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"${dash}/>`);
    } else if (path.routing === 'elbow' || path.points.length > 2) {
      parts.push(`<path d="${roundedPolylineSvgPath(path.points, 10)}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`);
    } else {
      parts.push(`<line x1="${path.x1.toFixed(1)}" y1="${path.y1.toFixed(1)}" x2="${path.x2.toFixed(1)}" y2="${path.y2.toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"${dash}/>`);
    }

    if (arrowHead === 'end' || arrowHead === 'both') {
      parts.push(svgArrowheadPolygon(path.x2, path.y2, path.endAngle, col));
    }
    if (arrowHead === 'both') {
      parts.push(svgArrowheadPolygon(path.x1, path.y1, path.startAngle + Math.PI, col));
    }
    if (el.text) {
      parts.push(`<text x="${path.mid.x.toFixed(1)}" y="${(path.mid.y - 8).toFixed(1)}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="${col}">${escXml(el.text)}</text>`);
    }
  }

  // 3. All other shapes, stickies, text, pen
  for (const el of elements) {
    if (el.type === 'arrow' || el.type === 'line' || el.type === 'frame') continue;
    parts.push(...renderShapeSvgParts(el, resolveColor(el.color, dark), dark));
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}" height="${vh}">${parts.join('')}</svg>`;
}

function buildWhiteboardHtml() {
  return `
<div id="wb-stage" class="wb-stage">
  <canvas id="wb-canvas" class="wb-canvas"></canvas>
  <textarea id="wb-inline-editor" class="wb-inline-editor hidden" spellcheck="false"></textarea>

  <!-- Floating Top-Left Apple Glass Pill -->
  <div class="wb-pill wb-top-left">
    <button type="button" id="wb-undo" class="wb-icon-btn" title="Undo (Ctrl+Z)" disabled>↶</button>
    <button type="button" id="wb-redo" class="wb-icon-btn" title="Redo (Ctrl+Shift+Z)" disabled>↷</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-tpl-btn" class="wb-label-btn" title="Architecture Templates &amp; System Design Prompts">◫ Templates</button>
    <button type="button" id="wb-shapes-btn" class="wb-label-btn" title="Draw.io Shapes: Database, Cloud, VPC Frame, UML Entity &amp; more">⊞ Shapes</button>
    <button type="button" id="wb-sim-btn" class="wb-label-btn wb-sim-toggle" title="Simulate live RPS traffic &amp; node failover">⚡ Simulate</button>
  </div>

  <!-- Floating Top-Right Apple Glass Pill -->
  <div class="wb-pill wb-top-right">
    <button type="button" id="wb-grid-btn" class="wb-icon-btn active" title="Toggle Dot Grid">⊞</button>
    <button type="button" id="wb-snap-btn" class="wb-icon-btn" title="Toggle Snap-to-Grid (20px)">⌗</button>
    <button type="button" id="wb-board-lock-btn" class="wb-icon-btn wb-lock-pill" title="Lock Entire Diagram (Read-Only / Present Mode)">🔓</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-copy-png" class="wb-label-btn wb-copy-btn" title="Copy 2× PNG to Clipboard (Paste straight into Teams, Slack, Docs · Ctrl+Shift+C)">📋 Copy</button>
    <button type="button" id="wb-export-btn" class="wb-label-btn wb-export-trigger" aria-haspopup="menu" aria-expanded="false" title="Export PNG, SVG, .drawio, MP4, LaTeX, or Board JSON">Export ▾</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-handoff-btn" class="wb-icon-btn" title="Continue on Phone (QR / Private Link)">📱</button>
    <button type="button" id="wb-zen-btn" class="wb-icon-btn" title="Focus / Zen Mode — Hide Toolbars (Alt+Z)">◐</button>
    <button type="button" id="wb-fs-btn" class="wb-icon-btn" title="Toggle Fullscreen">⛶</button>
    <button type="button" id="wb-clear-btn" class="wb-icon-btn wb-danger" title="Clear Board">✕</button>
    <input id="wb-open-input" type="file" accept="application/json,.json" class="hidden" />
  </div>

  <!-- Minimal floating exit pill visible only in Zen / Focus Mode -->
  <button type="button" id="wb-zen-exit" class="wb-pill wb-zen-exit hidden" title="Exit Focus Mode (Alt+Z or Esc)">◐ Exit Focus</button>

  <!-- Compact Apple-Glass Export Dropdown Menu -->
  <div id="wb-export-menu" class="wb-export-menu hidden" role="menu" aria-label="Export Whiteboard">
    <button type="button" id="wb-export-png" class="wb-export-item" role="menuitem"><span>🖼 Export PNG</span><span class="wb-export-hint">2× Retina</span></button>
    <button type="button" id="wb-export-svg" class="wb-export-item" role="menuitem"><span>✦ Export SVG</span><span class="wb-export-hint">Vector</span></button>
    <button type="button" id="wb-export-drawio" class="wb-export-item" role="menuitem"><span>◇ Export .drawio</span><span class="wb-export-hint">diagrams.net</span></button>
    <button type="button" id="wb-export-mp4" class="wb-export-item wb-mp4-btn" role="menuitem"><span>🎬 Record MP4</span><span class="wb-export-hint">60fps Sim</span></button>
    <div class="wb-ctx-sep"></div>
    <button type="button" id="wb-to-latex" class="wb-export-item" role="menuitem"><span>∑ Insert → LaTeX</span><span class="wb-export-hint">Figure</span></button>
    <div class="wb-ctx-sep"></div>
    <button type="button" id="wb-save-json" class="wb-export-item" role="menuitem"><span>↓ Save Board</span><span class="wb-export-hint">.json</span></button>
    <button type="button" id="wb-open-json" class="wb-export-item" role="menuitem"><span>↑ Open Board</span><span class="wb-export-hint">.json</span></button>
  </div>

  <!-- Visual Template Gallery Modal (System Design, LLD, Playbook, Ask Yourself, Cloud / AWS) -->
  <div id="wb-tpl-pop" class="wb-gallery-overlay hidden" role="dialog" aria-modal="true" aria-label="Whiteboard Template Gallery">
    <div class="wb-gallery-modal">
      <div class="wb-gallery-head">
        <div>
          <strong class="wb-gallery-title">Templates &amp; Playbook</strong>
          <div id="wb-gallery-blurb" class="wb-gallery-blurb">Drop a starting diagram onto the board, then edit every node &amp; arrow freely.</div>
        </div>
        <div class="wb-gallery-head-right">
          <div class="wb-gallery-mode" id="wb-gallery-mode" title="Choose whether full templates replace or insert into the current board">
            <button type="button" class="wb-gmode-btn active" data-wb-gmode="replace">Replace</button>
            <button type="button" class="wb-gmode-btn" data-wb-gmode="insert">Insert</button>
          </div>
          <button type="button" id="wb-tpl-close" class="wb-icon-btn" title="Close (Esc)">✕</button>
        </div>
      </div>
      <div class="wb-gallery-tabs" role="tablist">
        <button type="button" class="wb-gallery-tab active" data-wb-gtab="system">System Design</button>
        <button type="button" class="wb-gallery-tab" data-wb-gtab="lld">Low-Level Design</button>
        <button type="button" class="wb-gallery-tab" data-wb-gtab="playbook">Playbook</button>
        <button type="button" class="wb-gallery-tab" data-wb-gtab="ask">Ask Yourself</button>
        <button type="button" class="wb-gallery-tab" data-wb-gtab="aws">Cloud / AWS</button>
      </div>
      <div id="wb-gallery-body" class="wb-gallery-body"></div>
      <div class="wb-pop-foot">Live previews rendered by Sac-Norad engine · Inspired by <a href="https://github.com/sohailhaider/drawer" target="_blank" rel="noopener">Drawer (MIT)</a> + draw.io · 100% browser-local</div>
    </div>
  </div>

  <!-- Draw.io Essential Shapes Popover -->
  <div id="wb-shapes-pop" class="wb-popover wb-shapes-pop hidden">
    <div class="wb-shapes-hdr">
      <strong>Diagram Shapes</strong>
      <span>Click to draw · + to drop at center</span>
    </div>
    <div id="wb-shapes-grid" class="wb-shapes-grid"></div>
    <div class="wb-pop-foot">Tip: Hover any shape to drag arrows straight from its 4 blue ports</div>
  </div>

  <!-- Live Traffic Simulation Floating HUD -->
  <div id="wb-sim-hud" class="wb-sim-hud hidden">
    <div class="wb-sim-row">
      <strong>⚡ Traffic Simulator</strong>
      <div style="display:flex;gap:5px;align-items:center;">
        <button type="button" id="wb-sim-10x" class="wb-mini-pill">×10</button>
        <button type="button" id="wb-sim-div10" class="wb-mini-pill">÷10</button>
        <button type="button" id="wb-sim-heal" class="wb-mini-pill">Heal All</button>
      </div>
    </div>
    <label class="wb-sim-slider-lbl">
      <span>Incoming Load</span>
      <strong id="wb-sim-rps-val" class="tabular">1,200 RPS</strong>
    </label>
    <input id="wb-sim-rps" class="range" type="range" min="100" max="50000" step="100" value="1200" />
    <div id="wb-sim-stats" class="wb-sim-stats"></div>
    <div class="wb-sim-rec-row">
      <button type="button" id="wb-sim-rec" class="wb-sim-rec-btn" title="Record live simulation at 60fps (H.264 MP4)">⏺ Record MP4</button>
    </div>
    <div class="wb-sim-hint">Tip: Click any service box on the board to simulate an outage (kill / revive node).</div>
  </div>

  <!-- Contextual Floating Style Pill (Colors, Stroke, Routing, Arrowheads, Layers) -->
  <div id="wb-style-bar" class="wb-pill wb-style-bar">
    <div id="wb-swatches" class="wb-swatches"></div>
    <span class="wb-sep"></span>
    <button type="button" class="wb-mini-pill active" data-wb-sw="2" title="Medium stroke">2px</button>
    <button type="button" class="wb-mini-pill" data-wb-sw="3.5" title="Bold stroke">4px</button>
    <button type="button" id="wb-dash-btn" class="wb-mini-pill" title="Toggle Dashed Stroke">╌</button>
    <button type="button" id="wb-fill-btn" class="wb-mini-pill active" title="Toggle Soft Fill">◩</button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-mini-pill" data-wb-route="straight" title="Straight Connector">↗</button>
    <button type="button" class="wb-mini-pill active" data-wb-route="elbow" title="90° Orthogonal Elbow Connector">↳</button>
    <button type="button" class="wb-mini-pill" data-wb-route="curve" title="Smooth Curved Connector">↝</button>
    <button type="button" id="wb-arrowhead-btn" class="wb-mini-pill" title="Cycle Arrowhead: One-way (→) · Bidirectional (↔) · Plain (—)">→</button>
    <span class="wb-sep" id="wb-sel-sep" style="display:none;"></span>
    <span id="wb-sel-count" class="wb-sel-count" style="display:none;"></span>
    <span id="wb-align-group" class="wb-align-group" style="display:none;">
      <button type="button" class="wb-mini-pill" data-wb-align="left" title="Align Left">⫷</button>
      <button type="button" class="wb-mini-pill" data-wb-align="centerH" title="Align Horizontal Center">⫿</button>
      <button type="button" class="wb-mini-pill" data-wb-align="top" title="Align Top">⫯</button>
      <button type="button" class="wb-mini-pill" data-wb-align="centerV" title="Align Vertical Middle">⫰</button>
      <button type="button" class="wb-mini-pill" id="wb-dist-h" data-wb-align="distH" style="display:none;" title="Distribute Horizontally">⬌</button>
      <button type="button" class="wb-mini-pill" id="wb-dist-v" data-wb-align="distV" style="display:none;" title="Distribute Vertically">⬍</button>
    </span>
    <button type="button" id="wb-lock-btn" class="wb-mini-pill" style="display:none;" title="Lock / Unlock Selected (Ctrl+L)">🔒</button>
    <button type="button" id="wb-back-btn" class="wb-mini-pill" style="display:none;" title="Send to Back">⤓</button>
    <button type="button" id="wb-front-btn" class="wb-mini-pill" style="display:none;" title="Bring to Front">⤒</button>
    <button type="button" id="wb-dup-btn" class="wb-mini-pill" style="display:none;" title="Duplicate (Ctrl+D)">Dup</button>
    <button type="button" id="wb-del-btn" class="wb-mini-pill wb-danger" style="display:none;" title="Delete (Del)">Del</button>
  </div>

  <!-- Contextual Element & Sticky Note Inspector Card (Note Colour, Text Size, Background Opacity) -->
  <div id="wb-sticky-panel" class="wb-sticky-panel hidden">
    <div id="wb-sp-color-sec" class="wb-sp-section">
      <div class="wb-sp-label">Note colour</div>
      <div id="wb-sticky-swatches" class="wb-sticky-swatches"></div>
    </div>
    <div class="wb-sp-section">
      <div class="wb-sp-label">Text size</div>
      <div class="wb-sticky-sizes">
        <button type="button" class="wb-sticky-size-btn" data-wb-sfs="11.5" style="font-size:11px;" title="Small text">A</button>
        <button type="button" class="wb-sticky-size-btn active" data-wb-sfs="14" style="font-size:13.5px;" title="Medium text">A</button>
        <button type="button" class="wb-sticky-size-btn" data-wb-sfs="17" style="font-size:16.5px;" title="Large text">A</button>
        <button type="button" class="wb-sticky-size-btn" data-wb-sfs="22" style="font-size:19.5px;" title="Extra large text">A</button>
      </div>
    </div>
    <div id="wb-sp-op-sec" class="wb-sp-section">
      <div class="wb-sp-label"><span id="wb-sp-op-label">Shape opacity</span><strong id="wb-sticky-op-val" class="tabular">100%</strong></div>
      <input id="wb-sticky-opacity" class="range" type="range" min="15" max="100" step="5" value="100" />
    </div>
  </div>

  <!-- Floating Contextual Connector Quick-Bar (appears above selected arrow/line) -->
  <div id="wb-conn-bar" class="wb-pill wb-conn-bar hidden">
    <button type="button" id="wb-cb-dash" class="wb-icon-btn" title="Toggle Dashed Line">╌</button>
    <button type="button" id="wb-cb-head" class="wb-icon-btn" title="Cycle Arrowhead (→ / ↔ / —)">→</button>
    <button type="button" id="wb-cb-route" class="wb-icon-btn" title="Cycle Routing (Straight ↗ · Elbow ↳ · Curve ↝)">↳</button>
    <button type="button" id="wb-cb-label" class="wb-icon-btn" title="Add / Edit Connector Label">A</button>
    <button type="button" id="wb-cb-reset" class="wb-icon-btn" style="display:none;" title="Reset Custom Bends">↺</button>
  </div>

  <!-- Bottom-Left Floating Zoom Pill -->
  <div class="wb-pill wb-bottom-left">
    <button type="button" id="wb-zoom-out" class="wb-icon-btn" title="Zoom Out">−</button>
    <button type="button" id="wb-zoom-reset" class="wb-zoom-val tabular" title="Reset 100%">100%</button>
    <button type="button" id="wb-zoom-in" class="wb-icon-btn" title="Zoom In">+</button>
    <span class="wb-sep"></span>
    <button type="button" id="wb-zoom-fit" class="wb-icon-btn" title="Zoom to Fit">⤢</button>
    <button type="button" id="wb-minimap-btn" class="wb-icon-btn active" title="Toggle Minimap">◱</button>
  </div>

  <!-- Collapsible Frosted Minimap (Bottom-Right, Desktop) -->
  <div id="wb-minimap" class="wb-minimap">
    <canvas id="wb-minimap-canvas" width="168" height="104"></canvas>
    <button type="button" id="wb-minimap-hide" class="wb-minimap-close" title="Hide Minimap">×</button>
  </div>

  <!-- Frosted Apple-Glass Right-Click Context Menu -->
  <div id="wb-ctx-menu" class="wb-ctx-menu hidden" role="menu"></div>

  <!-- Bottom-Center Floating Apple Tool Dock -->
  <div class="wb-pill wb-tool-dock" id="wb-tool-dock" role="toolbar" aria-label="Whiteboard drawing tools">
    <button type="button" class="wb-tool-btn active" data-wb-tool="select" title="Select &amp; Move (V)">↖<span>Select</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="pan" title="Pan Canvas (H / Space)">✋<span>Pan</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="pen" title="Freehand Pen (P)">✎<span>Pen</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="eraser" title="Eraser (E)">⌫<span>Erase</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="rect" title="Rectangle (R)">▭<span>Box</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="ellipse" title="Ellipse (O)">◯<span>Oval</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="diamond" title="Diamond (D)">◇<span>Decision</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="line" title="Line (L)">╱<span>Line</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="arrow" title="Smart Bound Arrow (A)">↗<span>Arrow</span></button>
    <span class="wb-sep"></span>
    <button type="button" class="wb-tool-btn" data-wb-tool="text" title="Text Label (T)">T<span>Text</span></button>
    <button type="button" class="wb-tool-btn" data-wb-tool="sticky" title="Sticky Note (N)">🗒<span>Note</span></button>
  </div>
</div>`;
}

export function initWhiteboardStudio(onSendToLatex) {
  const host = document.getElementById('whiteboard-host') || document.getElementById('data-pane-board');
  if (!host) return null;
  host.innerHTML = buildWhiteboardHtml();

  const stage = document.getElementById('wb-stage');
  const canvas = document.getElementById('wb-canvas');
  // Opaque 2D context unlocks hardware subpixel ClearType text rendering on Windows/Chromium
  const ctx = canvas.getContext('2d', { alpha: false });
  const inlineEd = document.getElementById('wb-inline-editor');
  const tplPop = document.getElementById('wb-tpl-pop');
  const shapesPop = document.getElementById('wb-shapes-pop');
  const shapesBtn = document.getElementById('wb-shapes-btn');
  const simHud = document.getElementById('wb-sim-hud');
  const simRpsInput = document.getElementById('wb-sim-rps');
  const simRpsVal = document.getElementById('wb-sim-rps-val');
  const simStats = document.getElementById('wb-sim-stats');
  const zoomResetBtn = document.getElementById('wb-zoom-reset');
  const undoBtn = document.getElementById('wb-undo');
  const redoBtn = document.getElementById('wb-redo');
  const boardLockBtn = document.getElementById('wb-board-lock-btn');
  const lockBtn = document.getElementById('wb-lock-btn');
  const backBtn = document.getElementById('wb-back-btn');
  const frontBtn = document.getElementById('wb-front-btn');
  const dupBtn = document.getElementById('wb-dup-btn');
  const delBtn = document.getElementById('wb-del-btn');
  const selSep = document.getElementById('wb-sel-sep');
  const selCountEl = document.getElementById('wb-sel-count');
  const alignGroupEl = document.getElementById('wb-align-group');
  const distHBtn = document.getElementById('wb-dist-h');
  const distVBtn = document.getElementById('wb-dist-v');
  const ctxMenu = document.getElementById('wb-ctx-menu');
  const minimapWrap = document.getElementById('wb-minimap');
  const minimapCanvas = document.getElementById('wb-minimap-canvas');
  const minimapCtx = minimapCanvas.getContext('2d');
  const minimapToggleBtn = document.getElementById('wb-minimap-btn');
  const arrowHeadBtn = document.getElementById('wb-arrowhead-btn');
  const connBar = document.getElementById('wb-conn-bar');
  const cbDash = document.getElementById('wb-cb-dash');
  const cbHead = document.getElementById('wb-cb-head');
  const cbRoute = document.getElementById('wb-cb-route');
  const cbLabel = document.getElementById('wb-cb-label');
  const cbReset = document.getElementById('wb-cb-reset');
  const exportMp4Btn = document.getElementById('wb-export-mp4');
  const simRecBtn = document.getElementById('wb-sim-rec');
  const stickyPanel = document.getElementById('wb-sticky-panel');
  const spColorSec = document.getElementById('wb-sp-color-sec');
  const spOpSec = document.getElementById('wb-sp-op-sec');
  const spOpLabel = document.getElementById('wb-sp-op-label');
  const stickySwatchesHost = document.getElementById('wb-sticky-swatches');
  const stickyOpacityInput = document.getElementById('wb-sticky-opacity');
  const stickyOpacityVal = document.getElementById('wb-sticky-op-val');

  const state = {
    elements: [],
    selectedId: null,
    selectedIds: new Set(),
    tool: 'select',
    color: 'blue',
    stickyColor: 'yellow',
    stickyFontSize: 13,
    stickyOpacity: 1,
    strokeWidth: 2,
    dashed: false,
    filled: true,
    routing: 'elbow',
    arrowHead: 'end',
    showGrid: true,
    snapToGrid: false,
    boardLocked: false,
    camX: 0,
    camY: 0,
    zoom: 1,
    history: [],
    future: [],
    simActive: false,
    simRps: 1200,
    deadIds: new Set(),
    simResult: null,
    snapLines: [],
  };

  let drag = null;
  let spaceDown = false;
  let simRaf = null;
  let editingId = null;
  let lastStageW = 0;
  let lastStageH = 0;
  let isFitted = true;
  let hoverShapeId = null;
  let hoverPort = null;
  let hoverConnHandle = null;
  let recSession = null;
  let clipboard = [];
  let pasteSerial = 0;
  let showMinimap = true;
  let minimapTransform = null;

  function snapVal(v) {
    return state.snapToGrid ? Math.round(v / GRID_SNAP) * GRID_SNAP : v;
  }

  function arrowHeadGlyph(mode) {
    return mode === 'both' ? '↔' : mode === 'none' ? '—' : '→';
  }

  function routeGlyph(routing) {
    return routing === 'curve' ? '↝' : routing === 'elbow' ? '↳' : '↗';
  }

  function syncConnectorBar(selEl, path) {
    if (!selEl || (selEl.type !== 'arrow' && selEl.type !== 'line') || state.simActive || editingId) {
      connBar.classList.add('hidden');
      return;
    }
    const p = path || computeConnectorPath(selEl, state.elements);
    const ptScreen = worldToScreen(p.mid.x, p.mid.y);
    const sw = stage.clientWidth || 800;
    const sh = stage.clientHeight || 540;
    const barW = selEl.bend ? 196 : 160;
    const left = Math.max(14, Math.min(sw - barW - 14, ptScreen.x - barW / 2));
    const top = Math.max(108, Math.min(sh - 122, ptScreen.y - 54));
    connBar.style.left = `${Math.round(left)}px`;
    connBar.style.top = `${Math.round(top)}px`;
    cbDash.classList.toggle('active', Boolean(selEl.dashed));
    cbHead.textContent = arrowHeadGlyph(selEl.arrowHead || (selEl.type === 'line' ? 'none' : 'end'));
    cbRoute.textContent = routeGlyph(selEl.routing || 'straight');
    cbReset.style.display = selEl.bend ? '' : 'none';
    connBar.classList.remove('hidden');
  }

  // Load saved board or default Three-Tier Web App template
  function loadInitial() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved && Array.isArray(saved.elements) && saved.elements.length) {
        state.elements = saved.elements;
        return;
      }
    } catch {}
    state.elements = BOARD_TEMPLATES[0].build();
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, elements: state.elements }));
    } catch {}
  }

  function pushHistory() {
    state.history.push(JSON.stringify(state.elements));
    if (state.history.length > 50) state.history.shift();
    state.future = [];
    syncUndoUi();
    persist();
    if (state.simActive) recomputeSim();
  }

  function syncUndoUi() {
    undoBtn.disabled = state.history.length === 0;
    redoBtn.disabled = state.future.length === 0;
  }

  function setSelection(ids) {
    state.selectedIds = new Set(ids);
    state.selectedId = state.selectedIds.size === 1 ? [...state.selectedIds][0] : null;
  }

  function selectSingle(id) {
    setSelection(id ? [id] : []);
  }

  function clearSelection() {
    setSelection([]);
  }

  function getSelectedElements() {
    if (!state.selectedIds.size) return [];
    return state.elements.filter((e) => state.selectedIds.has(e.id));
  }

  function getElementBox(el) {
    if (el.type === 'arrow' || el.type === 'line') {
      const p = computeConnectorPath(el, state.elements);
      let minX = Math.min(p.x1, p.x2), minY = Math.min(p.y1, p.y2);
      let maxX = Math.max(p.x1, p.x2), maxY = Math.max(p.y1, p.y2);
      if (p.points) {
        for (const [px, py] of p.points) {
          if (px < minX) minX = px;
          if (py < minY) minY = py;
          if (px > maxX) maxX = px;
          if (py > maxY) maxY = py;
        }
      }
      if (p.bezier) {
        minX = Math.min(minX, p.mid.x); maxX = Math.max(maxX, p.mid.x);
        minY = Math.min(minY, p.mid.y); maxY = Math.max(maxY, p.mid.y);
      }
      return { x: minX, y: minY, w: Math.max(4, maxX - minX), h: Math.max(4, maxY - minY) };
    }
    return getBounds(el);
  }

  function getGroupBounds(els) {
    if (!els.length) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of els) {
      const b = getElementBox(el);
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    }
    return Number.isFinite(minX) ? { x: minX, y: minY, w: maxX - minX, h: maxY - minY } : null;
  }

  function isElLocked(el) {
    return Boolean(state.boardLocked || el?.locked);
  }

  function syncSelectionUi() {
    const selList = getSelectedElements();
    const hasSel = selList.length > 0;
    const single = selList.length === 1 ? selList[0] : null;
    state.selectedId = single ? single.id : null;
    const anyLocked = selList.some((e) => e.locked);

    lockBtn.style.display = hasSel ? '' : 'none';
    lockBtn.textContent = anyLocked ? '🔓' : '🔒';
    lockBtn.title = anyLocked ? 'Unlock Selected (Ctrl+L)' : 'Lock Selected (Ctrl+L)';
    lockBtn.classList.toggle('wb-locked-active', anyLocked);

    backBtn.style.display = hasSel ? '' : 'none';
    frontBtn.style.display = hasSel ? '' : 'none';
    dupBtn.style.display = hasSel ? '' : 'none';
    delBtn.style.display = hasSel ? '' : 'none';
    selSep.style.display = hasSel ? '' : 'none';
    if (selList.length > 1) {
      selCountEl.textContent = `${selList.length} selected`;
      selCountEl.style.display = '';
      const alignable = selList.filter((e) => e.type !== 'arrow' && e.type !== 'line' && e.type !== 'pen');
      alignGroupEl.style.display = alignable.length >= 2 ? 'inline-flex' : 'none';
      distHBtn.style.display = alignable.length >= 3 ? '' : 'none';
      distVBtn.style.display = alignable.length >= 3 ? '' : 'none';
    } else {
      selCountEl.style.display = 'none';
      alignGroupEl.style.display = 'none';
    }

    if (single && (single.type === 'arrow' || single.type === 'line')) {
      const r = single.routing || 'straight';
      const ah = single.arrowHead || (single.type === 'line' ? 'none' : 'end');
      document.querySelectorAll('#wb-style-bar [data-wb-route]').forEach((b) => b.classList.toggle('active', b.dataset.wbRoute === r));
      arrowHeadBtn.textContent = arrowHeadGlyph(ah);
    } else {
      document.querySelectorAll('#wb-style-bar [data-wb-route]').forEach((b) => b.classList.toggle('active', b.dataset.wbRoute === state.routing));
      arrowHeadBtn.textContent = arrowHeadGlyph(state.arrowHead);
    }

    syncStickyPanelUi();
  }

  function getInspectorTargets() {
    return getSelectedElements().filter((e) => e.type === 'sticky' || e.type === 'text' || ALL_SHAPE_TYPES.has(e.type));
  }

  function syncStickyPanelUi() {
    const targets = getInspectorTargets();
    const selStickies = targets.filter((e) => e.type === 'sticky');
    const selShapes = targets.filter((e) => e.type === 'sticky' || ALL_SHAPE_TYPES.has(e.type));
    const showPanel = !state.simActive && !state.boardLocked && (state.tool === 'sticky' || targets.length > 0);
    stickyPanel.classList.toggle('hidden', !showPanel);
    if (!showPanel) return;

    const showStickyColors = state.tool === 'sticky' || selStickies.length > 0;
    const showOpacity = state.tool === 'sticky' || selShapes.length > 0;
    spColorSec.style.display = showStickyColors ? '' : 'none';
    spOpSec.style.display = showOpacity ? '' : 'none';
    spOpLabel.textContent = showStickyColors && selShapes.every((e) => e.type === 'sticky') ? 'Note opacity' : 'Shape opacity';

    const ref = targets[0];
    const activeCol = selStickies[0] ? (selStickies[0].stickyColor || 'yellow') : state.stickyColor;
    const defaultFs = !ref ? state.stickyFontSize : ref.type === 'text' ? 16 : ref.type === 'sticky' ? 13 : 14;
    const activeFs = ref?.fontSize || defaultFs;
    const activeOp = selShapes[0] ? (selShapes[0].opacity ?? 1) : state.stickyOpacity;

    stickySwatchesHost.querySelectorAll('.wb-sticky-swatch').forEach((b) => {
      b.classList.toggle('active', b.dataset.wbStickyColor === activeCol);
    });
    stickyPanel.querySelectorAll('[data-wb-sfs]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.wbSfs) - activeFs) < 1.1);
    });
    const pct = Math.round(activeOp * 100);
    stickyOpacityInput.value = String(pct);
    stickyOpacityVal.textContent = `${pct}%`;
  }

  function worldToScreen(wx, wy) {
    return { x: (wx - state.camX) * state.zoom, y: (wy - state.camY) * state.zoom };
  }

  function screenToWorld(sx, sy) {
    return { x: sx / state.zoom + state.camX, y: sy / state.zoom + state.camY };
  }

  function resizeCanvas() {
    const rect = stage.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const cssW = Math.max(2, Math.round(rect.width));
    const cssH = Math.max(2, Math.round(rect.height));
    const prevW = lastStageW;
    const prevH = lastStageH;
    // Always supersample at >= 2x Retina backing store so canvas labels & borders stay razor-sharp even on 100%/125% displays
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
    // Keep even pixel dimensions for crisp H.264 MP4 MediaRecorder compatibility, with exact scaleX/scaleY mapping (zero bilinear stretch)
    canvas.width = Math.max(2, Math.round(cssW * dpr) & ~1);
    canvas.height = Math.max(2, Math.round(cssH * dpr) & ~1);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.__dpr = dpr;
    canvas.__cssW = cssW;
    canvas.__cssH = cssH;
    canvas.__scaleX = canvas.width / cssW;
    canvas.__scaleY = canvas.height / cssH;
    lastStageW = cssW;
    lastStageH = cssH;

    if (prevW > 10 && prevH > 10 && (Math.abs(cssW - prevW) > 1 || Math.abs(cssH - prevH) > 1)) {
      if (isFitted && state.elements.length) {
        zoomToFit();
        return;
      }
      // Preserve the exact world point at the center of the viewport when width/height changes
      const worldCx = state.camX + prevW / (2 * state.zoom);
      const worldCy = state.camY + prevH / (2 * state.zoom);
      state.camX = worldCx - cssW / (2 * state.zoom);
      state.camY = worldCy - cssH / (2 * state.zoom);
    }
    render();
  }

  function zoomAroundCenter(nextZoom) {
    const rect = stage.getBoundingClientRect();
    const cx = state.camX + rect.width / (2 * state.zoom);
    const cy = state.camY + rect.height / (2 * state.zoom);
    state.zoom = Math.max(0.2, Math.min(3.5, nextZoom));
    state.camX = cx - rect.width / (2 * state.zoom);
    state.camY = cy - rect.height / (2 * state.zoom);
    isFitted = false;
    zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    render();
  }

  function zoomToFit() {
    const rect = stage.getBoundingClientRect();
    if (!state.elements.length || rect.width < 40) {
      state.camX = 0;
      state.camY = 0;
      state.zoom = 1;
      isFitted = true;
      zoomResetBtn.textContent = '100%';
      render();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of state.elements) {
      const b = getBounds(el);
      if (el.type === 'arrow' || el.type === 'line') {
        const p = resolveConnectorEndpoints(el, state.elements);
        minX = Math.min(minX, p.x1, p.x2);
        minY = Math.min(minY, p.y1, p.y2);
        maxX = Math.max(maxX, p.x1, p.x2);
        maxY = Math.max(maxY, p.y1, p.y2);
      } else {
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w);
        maxY = Math.max(maxY, b.y + b.h);
      }
    }
    const bw = Math.max(120, maxX - minX);
    const bh = Math.max(120, maxY - minY);
    const padX = Math.min(110, Math.max(48, rect.width * 0.08));
    const padY = Math.min(120, Math.max(68, rect.height * 0.14));
    const rawZoom = Math.max(0.25, Math.min(1.4, Math.min((rect.width - padX * 2) / bw, (rect.height - padY * 2) / bh)));
    state.zoom = Math.max(0.25, Math.floor(rawZoom * 20) / 20);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.camX = cx - rect.width / (2 * state.zoom);
    state.camY = cy - rect.height / (2 * state.zoom);
    isFitted = true;
    zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
    render();
  }

  function recomputeSim() {
    state.simResult = runTrafficSimulation(state.elements, state.simRps, state.deadIds);
    const r = state.simResult;
    const lines = [];
    if (r.overloaded.length) {
      lines.push(`<span class="wb-sim-bad">⚠ Overloaded (${r.overloaded.length}): ${r.overloaded.map((n) => escXml((n.el.text || '').split('\n')[0])).join(', ')}</span>`);
    } else if (r.darkNodes.length) {
      lines.push(`<span class="wb-sim-warn">● Dark / unreachable (${r.darkNodes.length}): ${r.darkNodes.map((n) => escXml((n.el.text || '').split('\n')[0])).join(', ')}</span>`);
    } else {
      lines.push(`<span class="wb-sim-ok">✓ All active services healthy</span>`);
    }
    if (r.firstBreak) {
      const m = r.firstBreak.mult;
      lines.push(`First bottleneck: <strong>${escXml(r.firstBreak.name)}</strong> (${m >= 1 ? `breaks at ${m.toFixed(1)}× load` : 'overloaded now'})`);
    }
    if (r.spofs.length) {
      lines.push(`SPOF (${r.spofs.length}): ${r.spofs.slice(0, 3).map((n) => escXml((n.el.text || '').split('\n')[0])).join(', ')}`);
    }
    simStats.innerHTML = lines.join('<br/>');
  }

  function drawWrappedText(c, text, x, y, w, h, align, color, fontSize = 14, boldFirst = true, subColor = null) {
    const rawLines = String(text || '').split('\n');
    const lines = [];
    for (const rl of rawLines) {
      c.font = `${boldFirst ? 600 : 400} ${fontSize}px ${FONT_UI}`;
      const words = rl.split(' ');
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (w > 40 && c.measureText(test).width > w - 20 && cur) {
          lines.push(cur);
          cur = word;
        } else cur = test;
      }
      lines.push(cur);
    }
    const lh = Math.round(fontSize * 1.38);
    c.textAlign = align;
    c.textBaseline = 'middle';
    const startY = align === 'left' ? y + 20 : y + h / 2 - ((lines.length - 1) * lh) / 2;
    const drawX = Math.round(align === 'left' ? x + 14 : x + w / 2);
    lines.forEach((ln, i) => {
      const isTitle = boldFirst && i === 0;
      const lineFs = isTitle || !boldFirst ? fontSize : Math.max(11, Math.round(fontSize - 1.5));
      c.font = `${isTitle ? 600 : 400} ${lineFs}px ${FONT_UI}`;
      c.fillStyle = !isTitle && boldFirst && subColor ? subColor : color;
      c.fillText(ln, drawX, Math.round(startY + i * lh));
    });
  }

  function render(nowTs = performance.now()) {
    const W = canvas.__cssW || (canvas.width / (canvas.__dpr || 1));
    const H = canvas.__cssH || (canvas.height / (canvas.__dpr || 1));
    const scaleX = canvas.__scaleX || (canvas.width / Math.max(1, W));
    const scaleY = canvas.__scaleY || (canvas.height / Math.max(1, H));
    if (W < 4 || H < 4) return;
    const dark = isDarkTheme();

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';

    // Background
    ctx.fillStyle = dark ? '#0b0b0e' : '#f5f5f7';
    ctx.fillRect(0, 0, W, H);

    // Infinite dot grid (aligned to 20px Snap-to-Grid with subtle 100px major dots)
    if (state.showGrid) {
      const step = state.zoom < 0.45 ? GRID_SNAP * 2 : GRID_SNAP;
      const majorStep = step * 5;
      const sx0 = Math.floor(state.camX / step) * step;
      const sy0 = Math.floor(state.camY / step) * step;
      const endX = state.camX + W / state.zoom;
      const endY = state.camY + H / state.zoom;
      const minorR = Math.max(1.15, Math.min(1.85, 1.35 * Math.sqrt(state.zoom)));
      const majorR = Math.max(1.65, Math.min(2.6, 2.0 * Math.sqrt(state.zoom)));

      // Minor dots
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.22)';
      ctx.beginPath();
      for (let gx = sx0; gx <= endX; gx += step) {
        const px = (gx - state.camX) * state.zoom;
        const isMajorX = Math.round(gx) % majorStep === 0;
        for (let gy = sy0; gy <= endY; gy += step) {
          if (isMajorX && Math.round(gy) % majorStep === 0) continue;
          const py = (gy - state.camY) * state.zoom;
          ctx.moveTo(px + minorR, py);
          ctx.arc(px, py, minorR, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Major intersection dots (every 5 grid steps)
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.40)' : 'rgba(15,23,42,0.38)';
      ctx.beginPath();
      const msx0 = Math.floor(state.camX / majorStep) * majorStep;
      const msy0 = Math.floor(state.camY / majorStep) * majorStep;
      for (let gx = msx0; gx <= endX; gx += majorStep) {
        const px = (gx - state.camX) * state.zoom;
        for (let gy = msy0; gy <= endY; gy += majorStep) {
          const py = (gy - state.camY) * state.zoom;
          ctx.moveTo(px + majorR, py);
          ctx.arc(px, py, majorR, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }

    // World transform (snapped to physical device subpixels for crisp edges & text baselines)
    const tx = Math.round(-state.camX * state.zoom * scaleX) / scaleX;
    const ty = Math.round(-state.camY * state.zoom * scaleY) / scaleY;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(state.zoom, state.zoom);

    function drawCanvasArrowhead(x, y, ang, color) {
      const sz = 11;
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - sz * Math.cos(ang - 0.42), y - sz * Math.sin(ang - 0.42));
      ctx.lineTo(x - sz * Math.cos(ang + 0.42), y - sz * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fill();
    }

    function drawShapeElement(el) {
      const col = resolveColor(el.color, dark);
      const simNode = state.simActive ? state.simResult?.nodes.get(el.id) : null;

      ctx.save();
      if (ALL_SHAPE_TYPES.has(el.type)) {
        const simAlpha = simNode && simNode.status === 'dark' ? 0.45 : 1;
        const bgOp = el.opacity != null ? Math.max(0.15, Math.min(1, el.opacity)) : 1;
        let strokeCol = col.stroke;
        let fillCol = col.fill;
        if (simNode) {
          if (simNode.status === 'down') { strokeCol = '#ef4444'; fillCol = dark ? '#2a1215' : '#fee2e2'; }
          else if (simNode.status === 'overload') { strokeCol = '#ef4444'; }
          else if (simNode.status === 'warn') { strokeCol = '#f59e0b'; }
        }

        // Apply shape opacity ONLY to shape background & outline so label text stays 100% crisp
        ctx.save();
        ctx.globalAlpha = simAlpha * bgOp;
        if (el.filled && !el.dashed && el.type !== 'frame') {
          ctx.shadowColor = dark ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.08)';
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 5;
        }
        if (el.dashed) ctx.setLineDash([7, 5]);
        ctx.lineWidth = el.strokeWidth || 2;
        ctx.strokeStyle = strokeCol;
        ctx.fillStyle = fillCol;

        if (el.type === 'rect') {
          drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 14);
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse(el.x + el.w / 2, el.y + el.h / 2, Math.abs(el.w) / 2, Math.abs(el.h) / 2, 0, 0, Math.PI * 2);
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'diamond') {
          const cx = el.x + el.w / 2, cy = el.y + el.h / 2;
          ctx.beginPath();
          ctx.moveTo(cx, el.y);
          ctx.lineTo(el.x + el.w, cy);
          ctx.lineTo(cx, el.y + el.h);
          ctx.lineTo(el.x, cy);
          ctx.closePath();
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'cylinder') {
          const rx = Math.abs(el.w) / 2;
          const ry = Math.min(14, Math.abs(el.h) * 0.17);
          const cx = el.x + rx;
          const topY = el.y + ry;
          const botY = el.y + el.h - ry;
          ctx.beginPath();
          ctx.moveTo(el.x, topY);
          ctx.lineTo(el.x, botY);
          ctx.ellipse(cx, botY, rx, ry, 0, Math.PI, 0, true);
          ctx.lineTo(el.x + el.w, topY);
          ctx.ellipse(cx, topY, rx, ry, 0, 0, Math.PI, true);
          ctx.closePath();
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
          // Top cap ellipse
          ctx.beginPath();
          ctx.ellipse(cx, topY, rx, ry, 0, 0, Math.PI * 2);
          if (el.filled) {
            ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.035)';
            ctx.fill();
          }
          ctx.stroke();
        } else if (el.type === 'cloud') {
          traceCloudCanvas(ctx, el.x, el.y, el.w, el.h);
          ctx.lineJoin = 'round';
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'document') {
          traceDocumentCanvas(ctx, el.x, el.y, el.w, el.h);
          ctx.lineJoin = 'round';
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'hexagon') {
          const ins = Math.min(24, el.w * 0.17);
          const cy = el.y + el.h / 2;
          ctx.beginPath();
          ctx.moveTo(el.x + ins, el.y);
          ctx.lineTo(el.x + el.w - ins, el.y);
          ctx.lineTo(el.x + el.w, cy);
          ctx.lineTo(el.x + el.w - ins, el.y + el.h);
          ctx.lineTo(el.x + ins, el.y + el.h);
          ctx.lineTo(el.x, cy);
          ctx.closePath();
          ctx.lineJoin = 'round';
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'parallelogram') {
          const sk = Math.min(22, el.w * 0.15);
          ctx.beginPath();
          ctx.moveTo(el.x + sk, el.y);
          ctx.lineTo(el.x + el.w, el.y);
          ctx.lineTo(el.x + el.w - sk, el.y + el.h);
          ctx.lineTo(el.x, el.y + el.h);
          ctx.closePath();
          ctx.lineJoin = 'round';
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
        } else if (el.type === 'actor') {
          const cx = el.x + el.w / 2;
          const headR = Math.min(15, el.w * 0.17, el.h * 0.15);
          const headY = el.y + headR + 6;
          const shY = headY + headR + 5;
          const shW = Math.min(28, el.w * 0.34);
          const shH = Math.min(22, el.h * 0.24);
          ctx.beginPath();
          ctx.arc(cx, headY, headR, 0, Math.PI * 2);
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - shW, shY + shH);
          ctx.bezierCurveTo(cx - shW, shY, cx + shW, shY, cx + shW, shY + shH);
          ctx.closePath();
          if (el.filled) ctx.fill();
          ctx.stroke();
        } else if (el.type === 'frame') {
          const hdrH = 32;
          drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 16);
          if (el.filled !== false) {
            ctx.save();
            ctx.globalAlpha = dark ? 0.34 : 0.48;
            ctx.fill();
            ctx.restore();
          }
          ctx.shadowColor = 'transparent';
          ctx.stroke();
          ctx.save();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(el.x + 1, el.y + hdrH);
          ctx.lineTo(el.x + el.w - 1, el.y + hdrH);
          ctx.strokeStyle = strokeCol;
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        } else if (el.type === 'card') {
          const hdrH = 32;
          drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 12);
          if (el.filled) ctx.fill();
          ctx.shadowColor = 'transparent';
          ctx.stroke();
          // Header tint band
          ctx.save();
          ctx.beginPath();
          ctx.rect(el.x + 1, el.y + 1, el.w - 2, hdrH - 1);
          ctx.clip();
          drawRoundedRectPath(ctx, el.x + 1, el.y + 1, el.w - 2, el.h - 2, 11);
          ctx.fillStyle = strokeCol;
          ctx.globalAlpha = dark ? 0.22 : 0.12;
          ctx.fill();
          ctx.restore();
          ctx.save();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(el.x, el.y + hdrH);
          ctx.lineTo(el.x + el.w, el.y + hdrH);
          ctx.strokeStyle = strokeCol;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.3;
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore(); // restore full alpha before drawing crisp label text & sim badge

        ctx.globalAlpha = simAlpha;
        if (el.text && el.id !== editingId) {
          const txtCol = dark ? '#f5f5f7' : '#1d1d1f';
          const subCol = dark ? '#a1a1aa' : '#515154';
          if (el.type === 'frame') {
            ctx.font = `600 ${el.fontSize || 13}px ${FONT_UI}`;
            ctx.fillStyle = strokeCol;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(el.text).split('\n')[0], Math.round(el.x + 14), Math.round(el.y + 16));
          } else if (el.type === 'card') {
            const lines = String(el.text).split('\n');
            const hFs = el.fontSize || 13;
            const bFs = Math.max(10.5, Math.round(hFs - 1));
            ctx.font = `600 ${hFs}px ${FONT_UI}`;
            ctx.fillStyle = strokeCol;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(lines[0] || 'Entity', Math.round(el.x + el.w / 2), Math.round(el.y + 16));
            ctx.font = `500 ${bFs}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
            ctx.fillStyle = txtCol;
            ctx.textAlign = 'left';
            lines.slice(1).forEach((ln, li) => {
              const ly = Math.round(el.y + 48 + li * Math.round(bFs * 1.5));
              if (ly < el.y + el.h - 6) ctx.fillText(ln, Math.round(el.x + 12), ly);
            });
          } else if (el.type === 'actor') {
            drawWrappedText(ctx, el.text, el.x - 16, el.y + el.h * 0.64, el.w + 32, el.h * 0.36, 'center', txtCol, el.fontSize || 13, true, subCol);
          } else if (el.dashed && !el.filled) {
            drawWrappedText(ctx, el.text, el.x, el.y + 4, el.w, 28, 'center', col.stroke, el.fontSize || 13, true, subCol);
          } else {
            const yShift = el.type === 'cylinder' ? 10 : el.type === 'cloud' ? 8 : 0;
            drawWrappedText(ctx, el.text, el.x, el.y + yShift, el.w, el.h - yShift, 'center', txtCol, el.fontSize || 14, true, subCol);
          }
        }

        // Simulation status badge pill above node
        if (simNode) {
          let badgeTxt = '';
          let badgeBg = '#16a34a';
          if (simNode.status === 'down') { badgeTxt = '✕ DOWN'; badgeBg = '#dc2626'; }
          else if (simNode.status === 'dark') { badgeTxt = 'DARK'; badgeBg = '#64748b'; }
          else if (simNode.status === 'source') { badgeTxt = `${Math.round(simNode.rps).toLocaleString()} RPS`; badgeBg = '#0071e3'; }
          else {
            const pct = Math.round(simNode.util * 100);
            badgeTxt = `${Math.round(simNode.rps).toLocaleString()} RPS · ${pct}%`;
            badgeBg = simNode.status === 'overload' ? '#dc2626' : simNode.status === 'warn' ? '#d97706' : '#16a34a';
          }
          ctx.setLineDash([]);
          ctx.font = `600 11px ${FONT_UI}`;
          const bw = ctx.measureText(badgeTxt).width + 14;
          const bx = el.x + el.w / 2 - bw / 2;
          const by = el.y - 24;
          drawRoundedRectPath(ctx, bx, by, bw, 19, 9.5);
          ctx.fillStyle = badgeBg;
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(badgeTxt, Math.round(el.x + el.w / 2), Math.round(by + 10));
        }
      } else if (el.type === 'sticky') {
        const st = resolveSticky(el.stickyColor);
        const op = el.opacity != null ? Math.max(0.15, Math.min(1, el.opacity)) : 1;
        // Apply opacity strictly to sticky paper & folded corner so note text always stays 100% sharp
        ctx.save();
        ctx.globalAlpha = op;
        ctx.shadowColor = dark ? 'rgba(0,0,0,0.48)' : 'rgba(0,0,0,0.13)';
        ctx.shadowBlur = 16;
        ctx.shadowOffsetY = 6;
        drawRoundedRectPath(ctx, el.x, el.y, el.w, el.h, 12);
        ctx.fillStyle = st.bg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(el.x + el.w - 18, el.y + el.h);
        ctx.lineTo(el.x + el.w, el.y + el.h - 18);
        ctx.lineTo(el.x + el.w - 18, el.y + el.h - 18);
        ctx.closePath();
        ctx.fillStyle = 'rgba(0,0,0,0.08)';
        ctx.fill();
        ctx.restore();
        if (el.text && el.id !== editingId) {
          const stickyInk = dark && op < 0.55 ? '#f5f5f7' : st.text;
          drawWrappedText(ctx, el.text, el.x, el.y, el.w, el.h, 'left', stickyInk, el.fontSize || 13, false);
        }
      } else if (el.type === 'text') {
        if (el.text && el.id !== editingId) {
          drawWrappedText(ctx, el.text, el.x - 10, el.y - 8, el.w || 220, el.h || 32, 'left', col.stroke, el.fontSize || 16, true);
        }
      } else if (el.type === 'pen' && el.points?.length > 1) {
        ctx.strokeStyle = col.stroke;
        ctx.lineWidth = el.strokeWidth || 2.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(el.points[0][0], el.points[0][1]);
        for (let i = 1; i < el.points.length - 1; i++) {
          const mx = (el.points[i][0] + el.points[i + 1][0]) / 2;
          const my = (el.points[i][1] + el.points[i + 1][1]) / 2;
          ctx.quadraticCurveTo(el.points[i][0], el.points[i][1], mx, my);
        }
        const last = el.points[el.points.length - 1];
        ctx.lineTo(last[0], last[1]);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 1. Draw Container / Swimlane Frames behind connectors and nodes
    for (const el of state.elements) {
      if (el.type === 'frame') drawShapeElement(el);
    }

    // 2. Draw connectors (Straight, 90° Elbow, Smooth Bezier Curve)
    for (const el of state.elements) {
      if (el.type !== 'arrow' && el.type !== 'line') continue;
      const path = computeConnectorPath(el, state.elements);
      const col = resolveColor(el.color, dark).stroke;
      const simEdge = state.simActive ? state.simResult?.edges.find((e) => e.el.id === el.id) : null;
      const arrowHead = el.arrowHead || (el.type === 'line' ? 'none' : 'end');

      ctx.save();
      const strokeStyle = simEdge ? (simEdge.active ? (dark ? '#2997ff' : '#0071e3') : 'rgba(148,163,184,0.35)') : col;
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = (el.strokeWidth || 2) + (state.selectedIds.has(el.id) ? 1.4 : 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (el.dashed) ctx.setLineDash([7, 5]);

      if (path.routing === 'curve' && path.bezier) {
        const { c1x, c1y, c2x, c2y } = path.bezier;
        ctx.beginPath();
        ctx.moveTo(path.x1, path.y1);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, path.x2, path.y2);
        ctx.stroke();
      } else if (path.routing === 'elbow' || path.points.length > 2) {
        traceRoundedPolylineCanvas(ctx, path.points, 10);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(path.x1, path.y1);
        ctx.lineTo(path.x2, path.y2);
        ctx.stroke();
      }

      if (arrowHead === 'end' || arrowHead === 'both') {
        drawCanvasArrowhead(path.x2, path.y2, path.endAngle, strokeStyle);
      }
      if (arrowHead === 'both') {
        drawCanvasArrowhead(path.x1, path.y1, path.startAngle + Math.PI, strokeStyle);
      }

      // Edge label pill
      if (el.text && el.id !== editingId) {
        const mx = Math.round(path.mid.x);
        const my = Math.round(path.mid.y);
        ctx.setLineDash([]);
        ctx.font = `500 12px ${FONT_UI}`;
        const tw = Math.ceil(ctx.measureText(el.text).width) + 14;
        drawRoundedRectPath(ctx, mx - tw / 2, my - 10, tw, 20, 10);
        ctx.fillStyle = dark ? '#16161c' : '#ffffff';
        ctx.fill();
        ctx.fillStyle = dark ? '#e4e4e7' : '#3f3f46';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(el.text, mx, my);
      }

      // Animated traffic packets following exact straight/elbow/curve path during Simulate
      if (simEdge && simEdge.active) {
        const speed = 0.00055 + Math.min(0.0008, simEdge.rps / 30000);
        const count = simEdge.rps > 4000 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const t = ((nowTs * speed) + k / count) % 1;
          const pt = sampleConnectorPoint(path, t);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(41,151,255,0.28)';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3.1, 0, Math.PI * 2);
          ctx.fillStyle = '#30d158';
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 3. Draw all non-frame shapes, sticky notes, text, and pen strokes
    for (const el of state.elements) {
      if (el.type === 'arrow' || el.type === 'line' || el.type === 'frame') continue;
      drawShapeElement(el);
    }

    // 3b. Subtle lock badge on individually locked elements (hidden during MP4 recording)
    if (!recSession) {
      for (const el of state.elements) {
        if (!el.locked) continue;
        const b = getElementBox(el);
        const bx = b.x + b.w - 4;
        const by = b.y - 4;
        ctx.save();
        ctx.beginPath();
        ctx.arc(bx, by, 9 / state.zoom, 0, Math.PI * 2);
        ctx.fillStyle = dark ? 'rgba(255,159,10,0.92)' : 'rgba(217,119,6,0.94)';
        ctx.fill();
        ctx.font = `700 ${Math.round(9.5 / state.zoom)}px ${FONT_UI}`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔒', bx, by + 0.5 / state.zoom);
        ctx.restore();
      }
    }

    // 4. Selection bounding box (single or multi-select group), resize handle, connector handles & marquee
    const selList = getSelectedElements();
    const selEl = selList.length === 1 ? selList[0] : null;
    let selConnPath = null;
    if (selList.length > 1) {
      const blue = dark ? '#4da3ff' : '#0071e3';
      ctx.save();
      // Subtle per-element dashed outlines
      ctx.strokeStyle = blue;
      ctx.lineWidth = 1.1 / state.zoom;
      ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);
      ctx.globalAlpha = 0.65;
      for (const el of selList) {
        if (el.type === 'arrow' || el.type === 'line') {
          const cp = computeConnectorPath(el, state.elements);
          if (cp.routing === 'curve' && cp.bezier) {
            ctx.beginPath();
            ctx.moveTo(cp.x1, cp.y1);
            ctx.bezierCurveTo(cp.bezier.c1x, cp.bezier.c1y, cp.bezier.c2x, cp.bezier.c2y, cp.x2, cp.y2);
            ctx.stroke();
          } else if (cp.routing === 'elbow' || cp.points.length > 2) {
            traceRoundedPolylineCanvas(ctx, cp.points, 10);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.moveTo(cp.x1, cp.y1);
            ctx.lineTo(cp.x2, cp.y2);
            ctx.stroke();
          }
        } else {
          const eb = getBounds(el);
          ctx.strokeRect(eb.x - 2, eb.y - 2, eb.w + 4, eb.h + 4);
        }
      }
      // Unified group bounding box with crisp blue corner & edge midpoint dots
      const gb = getGroupBounds(selList);
      if (gb) {
        const pad = 8;
        const gx = gb.x - pad, gy = gb.y - pad, gw = gb.w + pad * 2, gh = gb.h + pad * 2;
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1.5 / state.zoom;
        ctx.setLineDash([5 / state.zoom, 4 / state.zoom]);
        ctx.strokeRect(gx, gy, gw, gh);
        ctx.setLineDash([]);
        const dots = [
          [gx, gy], [gx + gw / 2, gy], [gx + gw, gy],
          [gx, gy + gh / 2], [gx + gw, gy + gh / 2],
          [gx, gy + gh], [gx + gw / 2, gy + gh], [gx + gw, gy + gh],
        ];
        for (const [dx, dy] of dots) {
          ctx.beginPath();
          ctx.arc(dx, dy, 4.6 / state.zoom, 0, Math.PI * 2);
          ctx.fillStyle = blue;
          ctx.fill();
          ctx.lineWidth = 1.5 / state.zoom;
          ctx.strokeStyle = dark ? '#0b0b0e' : '#ffffff';
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (selEl && selEl.type !== 'arrow' && selEl.type !== 'line') {
      const b = getBounds(selEl);
      const locked = isElLocked(selEl);
      const accentCol = locked ? (dark ? '#ff9f0a' : '#d97706') : (dark ? '#2997ff' : '#0071e3');
      ctx.save();
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = 1.5 / state.zoom;
      ctx.setLineDash([4 / state.zoom, 3 / state.zoom]);
      ctx.strokeRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10);
      if (selEl.type !== 'pen' && !locked) {
        ctx.setLineDash([]);
        ctx.fillStyle = dark ? '#16161e' : '#ffffff';
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = 2 / state.zoom;
        const corners = [
          [b.x - 5, b.y - 5],
          [b.x + b.w + 5, b.y - 5],
          [b.x - 5, b.y + b.h + 5],
          [b.x + b.w + 5, b.y + b.h + 5],
        ];
        for (const [cx, cy] of corners) {
          ctx.beginPath();
          ctx.arc(cx, cy, 5.2 / state.zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (selEl && (selEl.type === 'arrow' || selEl.type === 'line') && !state.simActive) {
      selConnPath = computeConnectorPath(selEl, state.elements);
      const blue = dark ? '#4da3ff' : '#0071e3';
      const green = dark ? '#30d158' : '#16a34a';
      ctx.save();
      // Subtle dashed guide highlight along selected connector
      ctx.strokeStyle = blue;
      ctx.lineWidth = 1.6 / state.zoom;
      ctx.setLineDash([4 / state.zoom, 3 / state.zoom]);
      ctx.globalAlpha = 0.72;
      if (selConnPath.routing === 'curve' && selConnPath.bezier) {
        const { c1x, c1y, c2x, c2y } = selConnPath.bezier;
        ctx.beginPath();
        ctx.moveTo(selConnPath.x1, selConnPath.y1);
        ctx.bezierCurveTo(c1x, c1y, c2x, c2y, selConnPath.x2, selConnPath.y2);
        ctx.stroke();
      } else if (selConnPath.routing === 'elbow' || selConnPath.points.length > 2) {
        traceRoundedPolylineCanvas(ctx, selConnPath.points, 10);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(selConnPath.x1, selConnPath.y1);
        ctx.lineTo(selConnPath.x2, selConnPath.y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);

      // Draw bend / segment handles along path
      for (const h of selConnPath.handles || []) {
        const isHot = hoverConnHandle && hoverConnHandle.kind === 'bend' && Math.hypot(hoverConnHandle.x - h.x, hoverConnHandle.y - h.y) < 4;
        const r = (isHot ? 6.8 : h.subtle ? 4.4 : 5.6) / state.zoom;
        ctx.save();
        ctx.globalAlpha = h.subtle && !isHot ? 0.52 : 1;
        ctx.beginPath();
        ctx.arc(h.x, h.y, r, 0, Math.PI * 2);
        ctx.fillStyle = blue;
        ctx.fill();
        ctx.lineWidth = 1.8 / state.zoom;
        ctx.strokeStyle = dark ? '#0b0b0e' : '#ffffff';
        ctx.stroke();
        ctx.restore();
      }

      // Draw Start Endpoint Handle (concentric blue target ring)
      const hotStart = hoverConnHandle?.kind === 'start' || drag?.mode === 'reanchor-start';
      const sr = (hotStart ? 8.2 : 7) / state.zoom;
      ctx.beginPath();
      ctx.arc(selConnPath.x1, selConnPath.y1, sr, 0, Math.PI * 2);
      ctx.fillStyle = dark ? '#16161e' : '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.2 / state.zoom;
      ctx.strokeStyle = blue;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(selConnPath.x1, selConnPath.y1, 3.1 / state.zoom, 0, Math.PI * 2);
      ctx.fillStyle = blue;
      ctx.fill();

      // Draw End Endpoint Handle (green connected badge with subtle × or green dot when free)
      const hotEnd = hoverConnHandle?.kind === 'end' || drag?.mode === 'reanchor-end';
      const er = (hotEnd ? 8.4 : 7.2) / state.zoom;
      ctx.beginPath();
      ctx.arc(selConnPath.x2, selConnPath.y2, er, 0, Math.PI * 2);
      ctx.fillStyle = green;
      ctx.fill();
      ctx.lineWidth = 1.8 / state.zoom;
      ctx.strokeStyle = dark ? '#0b0b0e' : '#ffffff';
      ctx.stroke();
      if (selEl.toId) {
        const cr = 2.7 / state.zoom;
        ctx.beginPath();
        ctx.moveTo(selConnPath.x2 - cr, selConnPath.y2 - cr);
        ctx.lineTo(selConnPath.x2 + cr, selConnPath.y2 + cr);
        ctx.moveTo(selConnPath.x2 + cr, selConnPath.y2 - cr);
        ctx.lineTo(selConnPath.x2 - cr, selConnPath.y2 + cr);
        ctx.strokeStyle = '#0b1b10';
        ctx.lineWidth = 1.6 / state.zoom;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Render subtle draw.io N/S/E/W connection port dots on hovered/selected shape (or target shape during connect/reanchor)
    const isConnDrag = drag?.mode === 'connect' || drag?.mode === 'reanchor-start' || drag?.mode === 'reanchor-end';
    if (!state.simActive && (state.tool === 'select' || state.tool === 'arrow' || state.tool === 'line' || isConnDrag)) {
      const portOwnerIds = new Set();
      if (hoverShapeId) portOwnerIds.add(hoverShapeId);
      if (selEl && CONNECTABLE_TYPES.has(selEl.type) && !drag) portOwnerIds.add(selEl.id);
      if (drag?.mode === 'connect' && drag.el.toId) portOwnerIds.add(drag.el.toId);
      if (drag?.mode === 'reanchor-start' && drag.el.fromId) portOwnerIds.add(drag.el.fromId);
      if (drag?.mode === 'reanchor-end' && drag.el.toId) portOwnerIds.add(drag.el.toId);
      for (const oid of portOwnerIds) {
        const owner = state.elements.find((e) => e.id === oid);
        if (!owner || !CONNECTABLE_TYPES.has(owner.type)) continue;
        const ports = getShapePorts(owner);
        for (const key of ['n', 's', 'e', 'w']) {
          const p = ports[key];
          const isHot = (hoverPort && hoverPort.elId === oid && hoverPort.port === key) ||
            (drag?.mode === 'connect' && drag.el.toId === oid && drag.el.toPort === key) ||
            (drag?.mode === 'reanchor-start' && drag.el.fromId === oid && drag.el.fromPort === key) ||
            (drag?.mode === 'reanchor-end' && drag.el.toId === oid && drag.el.toPort === key);
          ctx.save();
          ctx.beginPath();
          ctx.arc(p.x, p.y, (isHot ? 6.5 : 4.6) / state.zoom, 0, Math.PI * 2);
          ctx.fillStyle = isHot ? (dark ? '#2997ff' : '#0071e3') : (dark ? '#1c1c22' : '#ffffff');
          ctx.fill();
          ctx.lineWidth = 1.8 / state.zoom;
          ctx.strokeStyle = dark ? '#2997ff' : '#0071e3';
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Marquee rubber-band selection rectangle (left-click drag on empty canvas in Select mode)
    if (drag?.mode === 'marquee') {
      const mx = Math.min(drag.x0, drag.x1);
      const my = Math.min(drag.y0, drag.y1);
      const mw = Math.abs(drag.x1 - drag.x0);
      const mh = Math.abs(drag.y1 - drag.y0);
      if (mw > 2 || mh > 2) {
        ctx.save();
        ctx.fillStyle = dark ? 'rgba(41, 151, 255, 0.14)' : 'rgba(0, 113, 227, 0.10)';
        ctx.strokeStyle = dark ? '#4da3ff' : '#0071e3';
        ctx.lineWidth = 1.4 / state.zoom;
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeRect(mx, my, mw, mh);
        ctx.restore();
      }
    }

    // Alignment snap guides
    for (const g of state.snapLines) {
      ctx.save();
      ctx.strokeStyle = '#ff375f';
      ctx.lineWidth = 1 / state.zoom;
      ctx.setLineDash([5 / state.zoom, 4 / state.zoom]);
      ctx.beginPath();
      if (g.axis === 'x') { ctx.moveTo(g.val, g.a); ctx.lineTo(g.val, g.b); }
      else { ctx.moveTo(g.a, g.val); ctx.lineTo(g.b, g.val); }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // world

    // Subtle presentation-ready Simulation status badge burned into canvas ONLY while recording MP4
    if (recSession && state.simActive && state.simResult) {
      const r = state.simResult;
      const downCnt = state.deadIds.size;
      const statusText = r.overloaded.length
        ? `${r.overloaded.length} Overloaded`
        : downCnt
          ? `${downCnt} Node${downCnt > 1 ? 's' : ''} Down · Failover`
          : 'All Healthy';
      const dotCol = r.overloaded.length ? '#ff453a' : downCnt ? '#ff9f0a' : '#30d158';
      const label = `⚡ ${state.simRps.toLocaleString()} RPS  ·  ${statusText}`;
      ctx.save();
      ctx.font = `600 12px ${FONT_UI}`;
      const tw = ctx.measureText(label).width;
      const pw = tw + 34;
      const ph = 30;
      const px = W - pw - 18;
      const py = H - ph - 18;
      drawRoundedRectPath(ctx, px, py, pw, ph, 15);
      ctx.fillStyle = dark ? 'rgba(22,22,28,0.88)' : 'rgba(255,255,255,0.92)';
      ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px + 14, py + ph / 2, 4, 0, Math.PI * 2);
      ctx.fillStyle = dotCol;
      ctx.fill();
      ctx.fillStyle = dark ? '#f5f5f7' : '#1d1d1f';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + 24, py + ph / 2 + 0.5);
      ctx.restore();
    }

    ctx.restore(); // dpr

    syncConnectorBar(selEl, selConnPath);
    renderMinimap(W, H, dark);
  }

  function renderMinimap(viewW, viewH, dark) {
    if (!showMinimap || !minimapCtx || minimapWrap.classList.contains('hidden')) return;
    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    minimapCtx.clearRect(0, 0, mw, mh);

    const vpX = state.camX;
    const vpY = state.camY;
    const vpW = viewW / state.zoom;
    const vpH = viewH / state.zoom;

    let minX = vpX, minY = vpY, maxX = vpX + vpW, maxY = vpY + vpH;
    for (const el of state.elements) {
      const b = getElementBox(el);
      if (b.x < minX) minX = b.x;
      if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w;
      if (b.y + b.h > maxY) maxY = b.y + b.h;
    }
    const pad = 120;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(140, maxY - minY);
    const scale = Math.min((mw - 12) / bw, (mh - 12) / bh);
    const ox = (mw - bw * scale) / 2 - minX * scale;
    const oy = (mh - bh * scale) / 2 - minY * scale;
    minimapTransform = { scale, ox, oy };

    // Draw miniature connectors
    minimapCtx.lineWidth = 1;
    minimapCtx.strokeStyle = dark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.28)';
    for (const el of state.elements) {
      if (el.type !== 'arrow' && el.type !== 'line') continue;
      const p = computeConnectorPath(el, state.elements);
      minimapCtx.beginPath();
      minimapCtx.moveTo(p.x1 * scale + ox, p.y1 * scale + oy);
      minimapCtx.lineTo(p.x2 * scale + ox, p.y2 * scale + oy);
      minimapCtx.stroke();
    }

    // Draw miniature shapes
    for (const el of state.elements) {
      if (el.type === 'arrow' || el.type === 'line') continue;
      const b = getBounds(el);
      const col = el.type === 'sticky' ? resolveSticky(el.stickyColor).border : resolveColor(el.color, dark).stroke;
      minimapCtx.fillStyle = el.type === 'frame'
        ? (dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
        : col;
      minimapCtx.globalAlpha = el.type === 'frame' ? 1 : 0.72;
      minimapCtx.fillRect(b.x * scale + ox, b.y * scale + oy, Math.max(2.5, b.w * scale), Math.max(2, b.h * scale));
    }
    minimapCtx.globalAlpha = 1;

    // Draw live viewport box
    const vx = vpX * scale + ox;
    const vy = vpY * scale + oy;
    const vw = vpW * scale;
    const vh = vpH * scale;
    minimapCtx.fillStyle = dark ? 'rgba(41, 151, 255, 0.16)' : 'rgba(0, 113, 227, 0.14)';
    minimapCtx.strokeStyle = dark ? '#4da3ff' : '#0071e3';
    minimapCtx.lineWidth = 1.4;
    minimapCtx.fillRect(vx, vy, vw, vh);
    minimapCtx.strokeRect(vx, vy, vw, vh);
  }

  function startSimLoop() {
    if (simRaf) return;
    const loop = (ts) => {
      if (!state.simActive && !recSession) { simRaf = null; return; }
      render(ts);
      simRaf = requestAnimationFrame(loop);
    };
    simRaf = requestAnimationFrame(loop);
  }

  function setTool(tool) {
    state.tool = tool;
    document.querySelectorAll('#wb-tool-dock [data-wb-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.wbTool === tool);
    });
    const isExtraShape = SHAPE_BY_ID.has(tool);
    shapesBtn.classList.toggle('active', isExtraShape);
    shapesBtn.textContent = isExtraShape ? `⊞ ${SHAPE_BY_ID.get(tool).name}` : '⊞ Shapes';
    canvas.style.cursor =
      tool === 'pan' ? 'grab' : tool === 'select' ? 'default' : tool === 'eraser' ? 'cell' : 'crosshair';
    syncStickyPanelUi();
  }

  function openInlineEditor(el) {
    if (!el || el.type === 'pen') return;
    editingId = el.id;
    const b = el.type === 'arrow' || el.type === 'line'
      ? (() => { const p = computeConnectorPath(el, state.elements); return { x: p.mid.x - 70, y: p.mid.y - 18, w: 140, h: 36 }; })()
      : getBounds(el);
    const tl = worldToScreen(b.x, b.y);
    inlineEd.value = el.text || '';
    inlineEd.style.left = `${Math.max(8, tl.x)}px`;
    inlineEd.style.top = `${Math.max(8, tl.y)}px`;
    inlineEd.style.width = `${Math.max(110, b.w * state.zoom)}px`;
    inlineEd.style.height = `${Math.max(38, b.h * state.zoom)}px`;
    inlineEd.classList.remove('hidden');
    inlineEd.focus();
    inlineEd.select();
    render();
  }

  function commitInlineEditor() {
    if (!editingId) return;
    const el = state.elements.find((e) => e.id === editingId);
    if (el) {
      el.text = inlineEd.value.trim();
      pushHistory();
    }
    editingId = null;
    inlineEd.classList.add('hidden');
    render();
  }

  inlineEd.addEventListener('blur', commitInlineEditor);
  inlineEd.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      editingId = null;
      inlineEd.classList.add('hidden');
      render();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      commitInlineEditor();
    }
  });

  function pointerWorld(e) {
    const rect = canvas.getBoundingClientRect();
    return screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
  }

  function findTopHit(pt, tol, predicate = null) {
    // Check non-frame elements first (top-down), then frames (top-down) so nodes inside a VPC frame are always clickable
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const el = state.elements[i];
      if (el.type === 'frame') continue;
      if (predicate && !predicate(el)) continue;
      if (hitTest(el, pt.x, pt.y, state.elements, tol)) return el;
    }
    for (let i = state.elements.length - 1; i >= 0; i--) {
      const el = state.elements[i];
      if (el.type !== 'frame') continue;
      if (predicate && !predicate(el)) continue;
      if (hitTest(el, pt.x, pt.y, state.elements, tol)) return el;
    }
    return null;
  }

  function findPortUnderPointer(pt) {
    const candidates = new Set();
    if (hoverShapeId) candidates.add(hoverShapeId);
    if (state.selectedId) candidates.add(state.selectedId);
    const hitR = 11 / state.zoom;
    for (const cid of candidates) {
      const el = state.elements.find((x) => x.id === cid);
      if (!el || !CONNECTABLE_TYPES.has(el.type)) continue;
      const np = nearestPortOnShape(el, pt.x, pt.y);
      if (np && np.dist <= hitR) return { elId: el.id, port: np.port, x: np.x, y: np.y };
    }
    return null;
  }

  function findSelectedConnectorHandle(pt) {
    if (!state.selectedId || state.simActive || state.boardLocked) return null;
    const sel = state.elements.find((x) => x.id === state.selectedId);
    if (!sel || sel.locked || (sel.type !== 'arrow' && sel.type !== 'line')) return null;
    const path = computeConnectorPath(sel, state.elements);
    const hitR = 12 / state.zoom;
    if (Math.hypot(pt.x - path.x1, pt.y - path.y1) <= hitR) {
      return { kind: 'start', el: sel, x: path.x1, y: path.y1 };
    }
    if (Math.hypot(pt.x - path.x2, pt.y - path.y2) <= hitR) {
      return { kind: 'end', el: sel, x: path.x2, y: path.y2 };
    }
    for (const h of path.handles || []) {
      if (Math.hypot(pt.x - h.x, pt.y - h.y) <= hitR) {
        return { ...h, el: sel };
      }
    }
    return null;
  }

  function applyBendDrag(el, handle, pt) {
    const px = snapVal(pt.x);
    const py = snapVal(pt.y);
    const routing = el.routing || 'straight';
    if (routing === 'curve') {
      const bm = handle.baseMid || computeConnectorPath({ ...el, bend: null }, state.elements).mid;
      el.bend = { dx: px - bm.x, dy: py - bm.y };
      return;
    }
    if (routing === 'straight') {
      el.bend = { x: px, y: py };
      return;
    }
    // Elbow orthogonal segment bend (keeps both endpoints firmly attached!)
    const b = { ...(el.bend || {}) };
    if (handle.axis === 'x') {
      b[handle.key] = px;
    } else if (handle.axis === 'y') {
      b[handle.key] = py;
    }
    el.bend = b;
  }

  function findShapeResizeCorner(pt) {
    if (!state.selectedId || state.boardLocked) return null;
    const sel = state.elements.find((x) => x.id === state.selectedId);
    if (!sel || sel.locked || sel.type === 'pen' || sel.type === 'arrow' || sel.type === 'line') return null;
    const b = getBounds(sel);
    const hitR = 11 / state.zoom;
    const corners = [
      { corner: 'nw', x: b.x - 5, y: b.y - 5, cursor: 'nwse-resize' },
      { corner: 'ne', x: b.x + b.w + 5, y: b.y - 5, cursor: 'nesw-resize' },
      { corner: 'sw', x: b.x - 5, y: b.y + b.h + 5, cursor: 'nesw-resize' },
      { corner: 'se', x: b.x + b.w + 5, y: b.y + b.h + 5, cursor: 'nwse-resize' },
    ];
    for (const c of corners) {
      if (Math.hypot(pt.x - c.x, pt.y - c.y) <= hitR) return { ...c, el: sel };
    }
    return null;
  }

  function hideContextMenu() {
    ctxMenu.classList.add('hidden');
  }

  let downClientX = 0;
  let downClientY = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) return; // Handled by contextmenu
    downClientX = e.clientX;
    downClientY = e.clientY;
    if (editingId) commitInlineEditor();
    tplPop.classList.add('hidden');
    shapesPop.classList.add('hidden');
    hideContextMenu();
    canvas.setPointerCapture(e.pointerId);
    const pt = pointerWorld(e);

    // Middle mouse or Space or Pan tool
    if (e.button === 1 || spaceDown || state.tool === 'pan') {
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx0: state.camX, cy0: state.camY };
      canvas.style.cursor = 'grabbing';
      return;
    }

    // During Simulate mode, clicking any service node kills/revives it
    if (state.simActive && state.tool === 'select') {
      const hit = findTopHit(pt, 10 / state.zoom, (el) => SIM_NODE_TYPES.has(el.type) && !el.dashed);
      if (hit) {
        if (state.deadIds.has(hit.id)) state.deadIds.delete(hit.id);
        else state.deadIds.add(hit.id);
        recomputeSim();
        render();
        return;
      }
    }

    // When entire diagram is locked, left-click drag smoothly pans (presentation/read-only mode)
    if (state.boardLocked) {
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, cx0: state.camX, cy0: state.camY };
      canvas.style.cursor = 'grabbing';
      return;
    }

    if (state.tool === 'eraser') {
      const hit = findTopHit(pt, 14 / state.zoom, (el) => !el.locked);
      if (hit) {
        const idx = state.elements.indexOf(hit);
        if (idx >= 0) {
          const remId = hit.id;
          state.elements.splice(idx, 1);
          if (state.selectedIds.has(remId)) {
            state.selectedIds.delete(remId);
            state.selectedId = state.selectedIds.size === 1 ? [...state.selectedIds][0] : null;
          }
          syncSelectionUi();
          pushHistory();
          render();
        }
      }
      drag = { mode: 'erase' };
      return;
    }

    if (state.tool === 'select') {
      // 1a. Check selected connector handles FIRST (start/end re-anchor & multi-directional bend handles!)
      const connHandle = findSelectedConnectorHandle(pt);
      if (connHandle) {
        if (connHandle.kind === 'start') {
          drag = { mode: 'reanchor-start', el: connHandle.el, moved: false };
          canvas.style.cursor = 'grabbing';
        } else if (connHandle.kind === 'end') {
          drag = { mode: 'reanchor-end', el: connHandle.el, moved: false };
          canvas.style.cursor = 'grabbing';
        } else {
          drag = { mode: 'bend', el: connHandle.el, handle: connHandle, moved: false };
          canvas.style.cursor = connHandle.axis === 'x' ? 'ew-resize' : connHandle.axis === 'y' ? 'ns-resize' : 'move';
        }
        render();
        return;
      }
      // 1b. Check 4-corner resize handles (NW / NE / SW / SE) on selected shape
      const rc = findShapeResizeCorner(pt);
      if (rc) {
        drag = {
          mode: 'resize',
          corner: rc.corner,
          el: rc.el,
          startX: pt.x,
          startY: pt.y,
          x0: rc.el.x,
          y0: rc.el.y,
          w0: rc.el.w,
          h0: rc.el.h,
        };
        canvas.style.cursor = rc.cursor;
        return;
      }
      // 2. Check draw.io connection port dot (drag straight out of any N/S/E/W port to connect!)
      if (!state.simActive) {
        const portHit = findPortUnderPointer(pt);
        if (portHit) {
          const el = {
            id: uid(),
            type: 'arrow',
            fromId: portHit.elId,
            fromPort: portHit.port,
            toId: null,
            toPort: null,
            x1: portHit.x,
            y1: portHit.y,
            x2: portHit.x + 1,
            y2: portHit.y + 1,
            text: '',
            color: state.color,
            strokeWidth: state.strokeWidth,
            dashed: state.dashed,
            routing: state.routing,
            arrowHead: state.arrowHead,
          };
          state.elements.push(el);
          selectSingle(el.id);
          drag = { mode: 'connect', el, fromPortDrag: true, sx: portHit.x, sy: portHit.y };
          render();
          return;
        }
      }
      // 3. Multi-select (Shift+Click / Group drag / Marquee rubber-band on empty canvas!)
      const hit = findTopHit(pt, 10 / state.zoom);

      if (e.shiftKey && hit) {
        // Shift+Click toggles element in/out of selection
        const next = new Set(state.selectedIds);
        if (next.has(hit.id)) next.delete(hit.id);
        else next.add(hit.id);
        setSelection(next);
        syncSelectionUi();
        render();
        return;
      }

      // Helper to start moving a group of selected elements together (skipping locked items!)
      const startGroupMove = (elsToMove) => {
        const movable = elsToMove.filter((el) => !el.locked);
        if (!movable.length) {
          showToast('Selection is locked — click 🔓 or press Ctrl+L to unlock');
          return;
        }
        const snapshots = movable.map((el) => ({
          el,
          x0: el.x,
          y0: el.y,
          x10: el.x1,
          y10: el.y1,
          x20: el.x2,
          y20: el.y2,
          pts0: el.points ? el.points.map((p) => [...p]) : null,
          bend0: el.bend ? { ...el.bend } : null,
        }));
        drag = { mode: 'group-move', snapshots, startX: pt.x, startY: pt.y, moved: false };
      };

      // If multiple items are selected and user clicks on one of them OR inside their group bounding box -> drag entire group!
      if (state.selectedIds.size > 1) {
        const selEls = getSelectedElements();
        const gb = getGroupBounds(selEls);
        const insideGroup = gb && pt.x >= gb.x - 8 && pt.x <= gb.x + gb.w + 8 && pt.y >= gb.y - 8 && pt.y <= gb.y + gb.h + 8;
        if ((hit && state.selectedIds.has(hit.id)) || (!hit && insideGroup)) {
          startGroupMove(selEls);
          render();
          return;
        }
      }

      if (hit) {
        selectSingle(hit.id);
        syncSelectionUi();
        if (hit.locked) {
          render();
          return;
        }
        if ((hit.type === 'arrow' || hit.type === 'line') && (hit.fromId || hit.toId)) {
          const path = computeConnectorPath(hit, state.elements);
          let nearest = path.handles?.[0] || null;
          let bestD = Infinity;
          for (const h of path.handles || []) {
            const d = Math.hypot(pt.x - h.x, pt.y - h.y);
            if (d < bestD) { bestD = d; nearest = h; }
          }
          drag = { mode: 'bend', el: hit, handle: nearest, startX: pt.x, startY: pt.y, moved: false, requireDrag: true };
        } else {
          drag = {
            mode: 'move',
            el: hit,
            startX: pt.x,
            startY: pt.y,
            x0: hit.x,
            y0: hit.y,
            x10: hit.x1,
            y10: hit.y1,
            x20: hit.x2,
            y20: hit.y2,
            pts0: hit.points ? hit.points.map((p) => [...p]) : null,
            moved: false,
          };
        }
      } else {
        // Left-click drag on empty canvas in Select mode draws a marquee rubber-band selection box!
        const baseIds = e.shiftKey ? new Set(state.selectedIds) : new Set();
        if (!e.shiftKey) {
          clearSelection();
          syncSelectionUi();
        }
        drag = { mode: 'marquee', x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, baseIds };
      }
      render();
      return;
    }

    if (state.tool === 'pen') {
      const el = { id: uid(), type: 'pen', points: [[pt.x, pt.y]], color: state.color, strokeWidth: state.strokeWidth };
      state.elements.push(el);
      drag = { mode: 'pen', el };
      render();
      return;
    }

    if (state.tool === 'text') {
      const el = { id: uid(), type: 'text', x: snapVal(pt.x), y: snapVal(pt.y), w: 180, h: 34, text: 'Label', color: state.color };
      state.elements.push(el);
      selectSingle(el.id);
      syncSelectionUi();
      pushHistory();
      setTool('select');
      openInlineEditor(el);
      return;
    }

    if (state.tool === 'sticky') {
      const el = {
        id: uid(),
        type: 'sticky',
        x: snapVal(pt.x - 95),
        y: snapVal(pt.y - 60),
        w: 195,
        h: 120,
        text: 'Sticky note…',
        stickyColor: state.stickyColor,
        fontSize: state.stickyFontSize,
        opacity: state.stickyOpacity,
        color: 'ink',
        filled: true,
      };
      state.elements.push(el);
      selectSingle(el.id);
      syncSelectionUi();
      pushHistory();
      setTool('select');
      openInlineEditor(el);
      return;
    }

    if (state.tool === 'arrow' || state.tool === 'line') {
      const fromHit = findTopHit(pt, 10 / state.zoom, (el) => CONNECTABLE_TYPES.has(el.type));
      const np = fromHit ? nearestPortOnShape(fromHit, pt.x, pt.y) : null;
      const el = {
        id: uid(),
        type: state.tool,
        fromId: fromHit ? fromHit.id : null,
        fromPort: fromHit && np && np.dist < 26 / state.zoom ? np.port : null,
        toId: null,
        toPort: null,
        x1: pt.x,
        y1: pt.y,
        x2: pt.x + 1,
        y2: pt.y + 1,
        text: '',
        color: state.color,
        strokeWidth: state.strokeWidth,
        dashed: state.dashed,
        routing: state.routing,
        arrowHead: state.tool === 'line' ? 'none' : state.arrowHead,
      };
      state.elements.push(el);
      selectSingle(el.id);
      drag = { mode: 'connect', el, sx: pt.x, sy: pt.y };
      render();
      return;
    }

    // Shapes: rect, ellipse, diamond, plus all 8 draw.io shapes
    const meta = SHAPE_BY_ID.get(state.tool);
    const sx = snapVal(pt.x);
    const sy = snapVal(pt.y);
    const el = {
      id: uid(),
      type: state.tool,
      x: sx,
      y: sy,
      w: 10,
      h: 10,
      text: meta ? meta.defaultText : '',
      color: meta ? meta.defaultColor : state.color,
      strokeWidth: state.strokeWidth,
      dashed: state.tool === 'frame' ? true : state.dashed,
      filled: state.filled,
    };
    if (state.tool === 'frame') state.elements.unshift(el);
    else state.elements.push(el);
    selectSingle(el.id);
    drag = { mode: 'draw', el, x0: sx, y0: sy };
    render();
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = pointerWorld(e);
    if (!drag) {
      // Hover detection for selected connector handles & draw.io N/S/E/W connection ports
      if (!state.simActive && (state.tool === 'select' || state.tool === 'arrow' || state.tool === 'line')) {
        const prevShape = hoverShapeId;
        const prevPort = hoverPort ? `${hoverPort.elId}:${hoverPort.port}` : '';
        const prevHandle = hoverConnHandle ? `${hoverConnHandle.kind}:${hoverConnHandle.key || ''}:${Math.round(hoverConnHandle.x)}` : '';

        const ch = state.tool === 'select' ? findSelectedConnectorHandle(pt) : null;
        const rc = state.tool === 'select' && !ch ? findShapeResizeCorner(pt) : null;
        if (ch) {
          hoverConnHandle = ch;
          hoverPort = null;
          canvas.style.cursor = ch.kind === 'bend'
            ? (ch.axis === 'x' ? 'ew-resize' : ch.axis === 'y' ? 'ns-resize' : 'move')
            : 'grab';
        } else if (rc) {
          hoverConnHandle = null;
          hoverPort = null;
          canvas.style.cursor = rc.cursor;
        } else {
          hoverConnHandle = null;
          const portHit = findPortUnderPointer(pt);
          if (portHit) {
            hoverShapeId = portHit.elId;
            hoverPort = portHit;
            canvas.style.cursor = 'crosshair';
          } else {
            hoverPort = null;
            const hovered = findTopHit(pt, 12 / state.zoom, (el) => CONNECTABLE_TYPES.has(el.type));
            hoverShapeId = hovered ? hovered.id : null;
            canvas.style.cursor = state.tool === 'select' ? 'default' : 'crosshair';
          }
        }
        const curPort = hoverPort ? `${hoverPort.elId}:${hoverPort.port}` : '';
        const curHandle = hoverConnHandle ? `${hoverConnHandle.kind}:${hoverConnHandle.key || ''}:${Math.round(hoverConnHandle.x)}` : '';
        if (prevShape !== hoverShapeId || prevPort !== curPort || prevHandle !== curHandle) render();
      }
      return;
    }
    // Gently fade floating overlays out of the way while actively drawing or dragging
    if (!drag._chromeDimmed) {
      const movedPx = Math.hypot(e.clientX - downClientX, e.clientY - downClientY);
      if (drag.mode === 'pen' || drag.mode === 'draw' || drag.mode === 'connect' || drag.mode === 'marquee' || movedPx >= 6) {
        drag._chromeDimmed = true;
        stage.classList.add('wb-drawing');
      }
    }
    if (drag.mode === 'reanchor-start' || drag.mode === 'reanchor-end') {
      const isStart = drag.mode === 'reanchor-start';
      const el = drag.el;
      const otherId = isStart ? el.toId : el.fromId;
      drag.moved = true;
      const hit = findTopHit(pt, 18 / state.zoom, (s) => s.id !== otherId && CONNECTABLE_TYPES.has(s.type));
      if (hit) {
        const np = nearestPortOnShape(hit, pt.x, pt.y);
        if (isStart) {
          if (el.fromId !== hit.id || el.fromPort !== np.port) el.bend = null;
          el.fromId = hit.id;
          el.fromPort = np.port;
          el.x1 = np.x;
          el.y1 = np.y;
        } else {
          if (el.toId !== hit.id || el.toPort !== np.port) el.bend = null;
          el.toId = hit.id;
          el.toPort = np.port;
          el.x2 = np.x;
          el.y2 = np.y;
        }
        hoverShapeId = hit.id;
      } else {
        if (isStart) {
          el.fromId = null;
          el.fromPort = null;
          el.x1 = snapVal(pt.x);
          el.y1 = snapVal(pt.y);
        } else {
          el.toId = null;
          el.toPort = null;
          el.x2 = snapVal(pt.x);
          el.y2 = snapVal(pt.y);
        }
        hoverShapeId = null;
      }
      render();
      return;
    }
    if (drag.mode === 'bend') {
      if (drag.requireDrag && Math.hypot(pt.x - drag.startX, pt.y - drag.startY) < 5 / state.zoom) return;
      if (drag.handle) {
        drag.moved = true;
        applyBendDrag(drag.el, drag.handle, pt);
        render();
      }
      return;
    }
    if (drag.mode === 'marquee') {
      drag.x1 = pt.x;
      drag.y1 = pt.y;
      const rx1 = Math.min(drag.x0, drag.x1);
      const ry1 = Math.min(drag.y0, drag.y1);
      const rx2 = Math.max(drag.x0, drag.x1);
      const ry2 = Math.max(drag.y0, drag.y1);
      const next = new Set(drag.baseIds);
      if (rx2 - rx1 > 3 || ry2 - ry1 > 3) {
        for (const el of state.elements) {
          const b = getElementBox(el);
          const intersects = b.x <= rx2 && b.x + b.w >= rx1 && b.y <= ry2 && b.y + b.h >= ry1;
          if (intersects) next.add(el.id);
        }
      }
      setSelection(next);
      syncSelectionUi();
      render();
      return;
    }
    if (drag.mode === 'group-move') {
      const rawDx = pt.x - drag.startX;
      const rawDy = pt.y - drag.startY;
      const dx = state.snapToGrid ? Math.round(rawDx / GRID_SNAP) * GRID_SNAP : rawDx;
      const dy = state.snapToGrid ? Math.round(rawDy / GRID_SNAP) * GRID_SNAP : rawDy;
      drag.moved = true;
      for (const s of drag.snapshots) {
        const el = s.el;
        if (el.type === 'pen') {
          el.points = s.pts0.map(([px, py]) => [px + dx, py + dy]);
        } else if (el.type === 'arrow' || el.type === 'line') {
          // Keep bound connectors attached to shapes; translate unbound endpoints & custom bends in lockstep!
          if (!el.fromId) { el.x1 = s.x10 + dx; el.y1 = s.y10 + dy; }
          if (!el.toId) { el.x2 = s.x20 + dx; el.y2 = s.y20 + dy; }
          if (s.bend0) {
            const b = { ...s.bend0 };
            if (Number.isFinite(b.x)) b.x += dx;
            if (Number.isFinite(b.y)) b.y += dy;
            if (Number.isFinite(b.mx)) b.mx += dx;
            if (Number.isFinite(b.my)) b.my += dy;
            if (Number.isFinite(b.sx)) b.sx += dx;
            if (Number.isFinite(b.sy)) b.sy += dy;
            if (Number.isFinite(b.ex)) b.ex += dx;
            if (Number.isFinite(b.ey)) b.ey += dy;
            el.bend = b;
          }
        } else {
          el.x = s.x0 + dx;
          el.y = s.y0 + dy;
        }
      }
      render();
      return;
    }
    if (drag.mode === 'pan') {
      isFitted = false;
      state.camX = drag.cx0 - (e.clientX - drag.sx) / state.zoom;
      state.camY = drag.cy0 - (e.clientY - drag.sy) / state.zoom;
      render();
      return;
    }
    if (drag.mode === 'erase') {
      const hit = findTopHit(pt, 14 / state.zoom, (el) => !el.locked);
      if (hit) {
        const idx = state.elements.indexOf(hit);
        if (idx >= 0) {
          state.elements.splice(idx, 1);
          pushHistory();
          render();
        }
      }
      return;
    }
    if (drag.mode === 'pen') {
      drag.el.points.push([pt.x, pt.y]);
      render();
      return;
    }
    if (drag.mode === 'draw') {
      const px = snapVal(pt.x);
      const py = snapVal(pt.y);
      drag.el.x = Math.min(drag.x0, px);
      drag.el.y = Math.min(drag.y0, py);
      drag.el.w = Math.max(12, Math.abs(px - drag.x0));
      drag.el.h = Math.max(12, Math.abs(py - drag.y0));
      render();
      return;
    }
    if (drag.mode === 'connect') {
      drag.el.x2 = pt.x;
      drag.el.y2 = pt.y;
      const toHit = findTopHit(pt, 14 / state.zoom, (el) => el.id !== drag.el.fromId && CONNECTABLE_TYPES.has(el.type));
      if (toHit) {
        drag.el.toId = toHit.id;
        const np = nearestPortOnShape(toHit, pt.x, pt.y);
        drag.el.toPort = np && np.dist < 32 / state.zoom ? np.port : null;
      } else {
        drag.el.toId = null;
        drag.el.toPort = null;
      }
      render();
      return;
    }
    if (drag.mode === 'resize') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      const corner = drag.corner || 'se';
      const minW = 44;
      const minH = 32;
      if (corner.includes('e')) {
        drag.el.w = Math.max(minW, snapVal(drag.w0 + dx));
      }
      if (corner.includes('s')) {
        drag.el.h = Math.max(minH, snapVal(drag.h0 + dy));
      }
      if (corner.includes('w')) {
        const right = drag.x0 + drag.w0;
        const nx = Math.min(right - minW, snapVal(drag.x0 + dx));
        drag.el.x = nx;
        drag.el.w = right - nx;
      }
      if (corner.includes('n')) {
        const bottom = drag.y0 + drag.h0;
        const ny = Math.min(bottom - minH, snapVal(drag.y0 + dy));
        drag.el.y = ny;
        drag.el.h = bottom - ny;
      }
      render();
      return;
    }
    if (drag.mode === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      drag.moved = true;
      const el = drag.el;
      if (el.type === 'pen') {
        el.points = drag.pts0.map(([px, py]) => [px + dx, py + dy]);
      } else if (el.type === 'arrow' || el.type === 'line') {
        el.fromId = null;
        el.fromPort = null;
        el.toId = null;
        el.toPort = null;
        el.x1 = drag.x10 + dx;
        el.y1 = drag.y10 + dy;
        el.x2 = drag.x20 + dx;
        el.y2 = drag.y20 + dy;
      } else {
        let nx = snapVal(drag.x0 + dx);
        let ny = snapVal(drag.y0 + dy);
        // Marquee rubber-band selection rectangle (left-click drag on empty canvas in Select mode)
    if (drag?.mode === 'marquee') {
      const mx = Math.min(drag.x0, drag.x1);
      const my = Math.min(drag.y0, drag.y1);
      const mw = Math.abs(drag.x1 - drag.x0);
      const mh = Math.abs(drag.y1 - drag.y0);
      if (mw > 2 || mh > 2) {
        ctx.save();
        ctx.fillStyle = dark ? 'rgba(41, 151, 255, 0.14)' : 'rgba(0, 113, 227, 0.10)';
        ctx.strokeStyle = dark ? '#4da3ff' : '#0071e3';
        ctx.lineWidth = 1.4 / state.zoom;
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeRect(mx, my, mw, mh);
        ctx.restore();
      }
    }

    // Alignment snap guides against other shapes
        const snaps = [];
        const cx = nx + (el.w || 0) / 2;
        const cy = ny + (el.h || 0) / 2;
        for (const other of state.elements) {
          if (other.id === el.id || other.type === 'pen' || other.type === 'arrow' || other.type === 'line') continue;
          const ob = getBounds(other);
          const ocx = ob.x + ob.w / 2;
          const ocy = ob.y + ob.h / 2;
          if (Math.abs(cx - ocx) < 7) {
            nx = ocx - (el.w || 0) / 2;
            snaps.push({ axis: 'x', val: ocx, a: Math.min(ny, ob.y) - 24, b: Math.max(ny + el.h, ob.y + ob.h) + 24 });
          }
          if (Math.abs(cy - ocy) < 7) {
            ny = ocy - (el.h || 0) / 2;
            snaps.push({ axis: 'y', val: ocy, a: Math.min(nx, ob.x) - 24, b: Math.max(nx + el.w, ob.x + ob.w) + 24 });
          }
        }
        el.x = nx;
        el.y = ny;
        state.snapLines = snaps.slice(0, 2);
      }
      render();
    }
  });

  canvas.addEventListener('pointercancel', () => {
    stage.classList.remove('wb-drawing');
    drag = null;
  });

  canvas.addEventListener('pointerup', () => {
    stage.classList.remove('wb-drawing');
    if (!drag) return;
    const d = drag;
    drag = null;
    state.snapLines = [];
    canvas.style.cursor = state.tool === 'pan' ? 'grab' : state.tool === 'select' ? 'default' : 'crosshair';

    if (d.mode === 'draw') {
      if (d.el.w < 24 && d.el.h < 24) {
        const meta = SHAPE_BY_ID.get(d.el.type);
        d.el.w = meta ? meta.defaultW : 150;
        d.el.h = meta ? meta.defaultH : 74;
        d.el.x = snapVal(d.el.x - d.el.w / 2);
        d.el.y = snapVal(d.el.y - d.el.h / 2);
      }
      pushHistory();
      syncSelectionUi();
      setTool('select');
    } else if (d.mode === 'connect') {
      // Cancel accidental tiny click on a port without dragging
      const len = Math.hypot((d.el.x2 || 0) - (d.sx ?? d.el.x1 ?? 0), (d.el.y2 || 0) - (d.sy ?? d.el.y1 ?? 0));
      if (!d.el.toId && len < 14) {
        const idx = state.elements.indexOf(d.el);
        if (idx >= 0) state.elements.splice(idx, 1);
        clearSelection();
        syncSelectionUi();
      } else {
        pushHistory();
        syncSelectionUi();
      }
      setTool('select');
    } else if (d.mode === 'marquee') {
      syncSelectionUi();
    } else if (
      d.mode === 'pen' ||
      d.mode === 'resize' ||
      ((d.mode === 'move' || d.mode === 'group-move' || d.mode === 'bend' || d.mode === 'reanchor-start' || d.mode === 'reanchor-end') && d.moved)
    ) {
      pushHistory();
      syncSelectionUi();
    }
    render();
  });

  canvas.addEventListener('pointerleave', () => {
    if (!drag && (hoverShapeId || hoverPort || hoverConnHandle)) {
      hoverShapeId = null;
      hoverPort = null;
      hoverConnHandle = null;
      render();
    }
  });

  canvas.addEventListener('dblclick', (e) => {
    if (state.boardLocked) {
      showToast('Diagram is locked — click 🔒 in top-right to unlock');
      return;
    }
    const pt = pointerWorld(e);
    // Double-clicking a bend handle cleanly resets custom waypoints back to auto-routing
    const ch = findSelectedConnectorHandle(pt);
    if (ch && ch.kind === 'bend' && ch.el.bend) {
      ch.el.bend = null;
      pushHistory();
      syncSelectionUi();
      render();
      showToast('Reset connector routing');
      return;
    }
    const hit = findTopHit(pt, 10 / state.zoom, (el) => el.type !== 'pen');
    if (hit) {
      selectSingle(hit.id);
      syncSelectionUi();
      if (hit.locked) {
        showToast('Locked — click 🔓 or press Ctrl+L to unlock');
        return;
      }
      openInlineEditor(hit);
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 50) {
        const before = screenToWorld(sx, sy);
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        state.zoom = Math.max(0.2, Math.min(3.5, state.zoom * factor));
        state.camX = before.x - sx / state.zoom;
        state.camY = before.y - sy / state.zoom;
        isFitted = false;
        zoomResetBtn.textContent = `${Math.round(state.zoom * 100)}%`;
      } else {
        isFitted = false;
        state.camX += e.deltaX / state.zoom;
        state.camY += e.deltaY / state.zoom;
      }
      render();
    },
    { passive: false }
  );

  // Build swatches
  const swHost = document.getElementById('wb-swatches');
  WB_COLORS.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `wb-swatch${c.id === state.color ? ' active' : ''}`;
    b.style.background = c.light;
    b.title = c.label;
    b.dataset.wbColor = c.id;
    b.addEventListener('click', () => {
      state.color = c.id;
      swHost.querySelectorAll('.wb-swatch').forEach((x) => x.classList.toggle('active', x === b));
      const stickyFallbackMap = { ink: 'cloud', blue: 'sky', indigo: 'lavender', green: 'mint', orange: 'yellow', red: 'peach', pink: 'peach' };
      const selEls = getSelectedElements();
      if (selEls.length) {
        selEls.forEach((el) => {
          el.color = c.id;
          if (el.type === 'sticky') {
            el.stickyColor = stickyFallbackMap[c.id] || 'yellow';
            state.stickyColor = el.stickyColor;
          }
        });
        syncStickyPanelUi();
        pushHistory();
        render();
      }
    });
    swHost.appendChild(b);
  });

  // Build Sticky Note Inspector controls (6 Pastel Colours, 4 Text Sizes, Opacity)
  STICKY_COLORS.forEach((sc) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `wb-sticky-swatch${sc.id === state.stickyColor ? ' active' : ''}`;
    b.style.background = sc.bg;
    b.style.borderColor = sc.border;
    b.title = sc.label || sc.id;
    b.dataset.wbStickyColor = sc.id;
    b.addEventListener('click', () => {
      state.stickyColor = sc.id;
      const selStickies = getSelectedElements().filter((e) => e.type === 'sticky');
      if (selStickies.length) {
        selStickies.forEach((el) => { el.stickyColor = sc.id; });
        pushHistory();
        render();
      }
      syncStickyPanelUi();
    });
    stickySwatchesHost.appendChild(b);
  });

  stickyPanel.querySelectorAll('[data-wb-sfs]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fs = Number(btn.dataset.wbSfs) || 14;
      const targets = getInspectorTargets().filter((e) => !e.locked);
      if (state.tool === 'sticky' || targets.some((e) => e.type === 'sticky')) {
        state.stickyFontSize = fs;
      }
      if (targets.length) {
        targets.forEach((el) => { el.fontSize = fs; });
        pushHistory();
        render();
      }
      syncStickyPanelUi();
    });
  });

  stickyOpacityInput.addEventListener('input', () => {
    const pct = Number(stickyOpacityInput.value) || 100;
    const op = Math.max(0.15, Math.min(1, pct / 100));
    const targets = getInspectorTargets().filter((e) => !e.locked && (e.type === 'sticky' || ALL_SHAPE_TYPES.has(e.type)));
    if (state.tool === 'sticky' || targets.some((e) => e.type === 'sticky')) {
      state.stickyOpacity = op;
    }
    stickyOpacityVal.textContent = `${pct}%`;
    if (targets.length) {
      targets.forEach((el) => { el.opacity = op; });
      render();
    }
  });
  stickyOpacityInput.addEventListener('change', () => {
    const targets = getInspectorTargets().filter((e) => !e.locked && (e.type === 'sticky' || ALL_SHAPE_TYPES.has(e.type)));
    if (targets.length) pushHistory();
  });

  // Tool dock buttons
  document.querySelectorAll('#wb-tool-dock [data-wb-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.wbTool));
  });

  // Style buttons (apply to single or all multi-selected elements)
  document.querySelectorAll('#wb-style-bar [data-wb-sw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.strokeWidth = Number(btn.dataset.wbSw) || 2;
      document.querySelectorAll('#wb-style-bar [data-wb-sw]').forEach((b) => b.classList.toggle('active', b === btn));
      const selEls = getSelectedElements();
      if (selEls.length) { selEls.forEach((e) => { e.strokeWidth = state.strokeWidth; }); pushHistory(); render(); }
    });
  });
  document.getElementById('wb-dash-btn').addEventListener('click', (e) => {
    state.dashed = !state.dashed;
    e.currentTarget.classList.toggle('active', state.dashed);
    const selEls = getSelectedElements();
    if (selEls.length) { selEls.forEach((x) => { x.dashed = state.dashed; }); pushHistory(); render(); }
  });
  document.getElementById('wb-fill-btn').addEventListener('click', (e) => {
    state.filled = !state.filled;
    e.currentTarget.classList.toggle('active', state.filled);
    const selEls = getSelectedElements();
    if (selEls.length) { selEls.forEach((x) => { x.filled = state.filled; }); pushHistory(); render(); }
  });

  // Connector routing (Straight / 90° Elbow / Smooth Curve) & Arrowhead cycler (→ / ↔ / —)
  function applyConnectorRouting(nextRoute) {
    state.routing = nextRoute;
    document.querySelectorAll('#wb-style-bar [data-wb-route]').forEach((b) => b.classList.toggle('active', b.dataset.wbRoute === nextRoute));
    const conns = getSelectedElements().filter((e) => e.type === 'arrow' || e.type === 'line');
    if (conns.length) {
      conns.forEach((c) => { c.routing = nextRoute; c.bend = null; });
      pushHistory();
      render();
    }
  }

  document.querySelectorAll('#wb-style-bar [data-wb-route]').forEach((btn) => {
    btn.addEventListener('click', () => applyConnectorRouting(btn.dataset.wbRoute));
  });

  function cycleArrowHead() {
    const order = ['end', 'both', 'none'];
    const conns = getSelectedElements().filter((e) => e.type === 'arrow' || e.type === 'line');
    const first = conns[0];
    const cur = first ? (first.arrowHead || (first.type === 'line' ? 'none' : 'end')) : state.arrowHead;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    state.arrowHead = next;
    arrowHeadBtn.textContent = arrowHeadGlyph(next);
    if (conns.length) {
      conns.forEach((c) => {
        c.arrowHead = next;
        c.type = next === 'none' ? 'line' : 'arrow';
      });
      pushHistory();
      render();
    }
  }

  arrowHeadBtn.addEventListener('click', cycleArrowHead);

  // Floating Connector Quick-Bar actions
  cbDash.addEventListener('click', () => {
    const sel = state.elements.find((e) => e.id === state.selectedId && (e.type === 'arrow' || e.type === 'line'));
    if (!sel) return;
    sel.dashed = !sel.dashed;
    state.dashed = sel.dashed;
    document.getElementById('wb-dash-btn').classList.toggle('active', state.dashed);
    pushHistory();
    render();
  });
  cbHead.addEventListener('click', cycleArrowHead);
  cbRoute.addEventListener('click', () => {
    const sel = state.elements.find((e) => e.id === state.selectedId && (e.type === 'arrow' || e.type === 'line'));
    const order = ['straight', 'elbow', 'curve'];
    const cur = sel ? (sel.routing || 'straight') : state.routing;
    applyConnectorRouting(order[(order.indexOf(cur) + 1) % order.length]);
  });
  cbLabel.addEventListener('click', () => {
    const sel = state.elements.find((e) => e.id === state.selectedId && (e.type === 'arrow' || e.type === 'line'));
    if (sel) openInlineEditor(sel);
  });
  cbReset.addEventListener('click', () => {
    const sel = state.elements.find((e) => e.id === state.selectedId && (e.type === 'arrow' || e.type === 'line'));
    if (!sel) return;
    sel.bend = null;
    pushHistory();
    render();
    showToast('Reset connector routing');
  });

  function bringToFront() {
    if (!state.selectedIds.size) return;
    const moving = state.elements.filter((e) => state.selectedIds.has(e.id));
    const rest = state.elements.filter((e) => !state.selectedIds.has(e.id));
    state.elements = [...rest, ...moving];
    pushHistory();
    render();
  }

  function sendToBack() {
    if (!state.selectedIds.size) return;
    const moving = state.elements.filter((e) => state.selectedIds.has(e.id));
    const rest = state.elements.filter((e) => !state.selectedIds.has(e.id));
    state.elements = [...moving, ...rest];
    pushHistory();
    render();
  }

  frontBtn.addEventListener('click', bringToFront);
  backBtn.addEventListener('click', sendToBack);

  function toggleLockSelected() {
    const selEls = getSelectedElements();
    if (!selEls.length) return;
    const shouldUnlock = selEls.some((e) => e.locked);
    selEls.forEach((e) => { e.locked = !shouldUnlock; });
    syncSelectionUi();
    pushHistory();
    render();
    showToast(shouldUnlock ? `Unlocked ${selEls.length} item${selEls.length > 1 ? 's' : ''}` : `Locked ${selEls.length} item${selEls.length > 1 ? 's' : ''}`);
  }

  function unlockAllElements() {
    let changed = false;
    state.elements.forEach((e) => {
      if (e.locked) { e.locked = false; changed = true; }
    });
    if (state.boardLocked) {
      toggleBoardLock(false);
    }
    if (changed) {
      syncSelectionUi();
      pushHistory();
      render();
      showToast('Unlocked all diagram elements');
    }
  }

  function toggleBoardLock(forceVal) {
    state.boardLocked = typeof forceVal === 'boolean' ? forceVal : !state.boardLocked;
    boardLockBtn.textContent = state.boardLocked ? '🔒' : '🔓';
    boardLockBtn.classList.toggle('wb-locked-active', state.boardLocked);
    boardLockBtn.title = state.boardLocked ? 'Unlock Diagram (Currently Locked)' : 'Lock Entire Diagram (Read-Only / Present Mode)';
    stage.classList.toggle('wb-board-locked', state.boardLocked);
    if (state.boardLocked) {
      if (editingId) commitInlineEditor();
      clearSelection();
      syncSelectionUi();
      canvas.style.cursor = 'grab';
      showToast('Diagram locked — pan, zoom & Simulate active (click 🔒 to unlock)');
    } else {
      setTool(state.tool);
      showToast('Diagram unlocked — editing enabled');
    }
    render();
  }

  lockBtn.addEventListener('click', toggleLockSelected);
  boardLockBtn.addEventListener('click', () => toggleBoardLock());

  function deleteSelected() {
    if (state.boardLocked || !state.selectedIds.size) return;
    const selEls = getSelectedElements();
    const deletableIds = new Set(selEls.filter((e) => !e.locked).map((e) => e.id));
    if (!deletableIds.size) {
      showToast('Selection is locked — unlock first (Ctrl+L)');
      return;
    }
    state.elements = state.elements.filter(
      (e) => !deletableIds.has(e.id) && !(e.fromId && deletableIds.has(e.fromId)) && !(e.toId && deletableIds.has(e.toId))
    );
    setSelection([...state.selectedIds].filter((id) => !deletableIds.has(id)));
    syncSelectionUi();
    pushHistory();
    render();
  }

  function duplicateSelected() {
    if (state.boardLocked) {
      showToast('Diagram is locked — click 🔒 to unlock');
      return;
    }
    const selEls = getSelectedElements();
    if (!selEls.length) return;
    const idMap = new Map();
    const clones = selEls.map((el) => {
      const clone = JSON.parse(JSON.stringify(el));
      clone.id = uid();
      delete clone.locked;
      idMap.set(el.id, clone.id);
      return clone;
    });
    for (const clone of clones) {
      if (clone.type === 'pen') {
        clone.points = clone.points.map(([x, y]) => [x + 28, y + 28]);
      } else if (clone.type === 'arrow' || clone.type === 'line') {
        // Remap internal links when duplicating a multi-selected subgraph!
        clone.fromId = clone.fromId && idMap.has(clone.fromId) ? idMap.get(clone.fromId) : null;
        clone.toId = clone.toId && idMap.has(clone.toId) ? idMap.get(clone.toId) : null;
        if (!clone.fromId) { clone.fromPort = null; clone.x1 += 28; clone.y1 += 28; }
        if (!clone.toId) { clone.toPort = null; clone.x2 += 28; clone.y2 += 28; }
        if (clone.bend) {
          for (const k of ['x', 'mx', 'sx', 'ex']) if (Number.isFinite(clone.bend[k])) clone.bend[k] += 28;
          for (const k of ['y', 'my', 'sy', 'ey']) if (Number.isFinite(clone.bend[k])) clone.bend[k] += 28;
        }
      } else {
        clone.x += 28;
        clone.y += 28;
      }
      state.elements.push(clone);
    }
    setSelection(clones.map((c) => c.id));
    syncSelectionUi();
    pushHistory();
    render();
  }

  delBtn.addEventListener('click', deleteSelected);
  dupBtn.addEventListener('click', duplicateSelected);

  // Undo / Redo
  function undo() {
    if (state.boardLocked) {
      showToast('Diagram is locked — click 🔒 to unlock');
      return;
    }
    if (!state.history.length) return;
    state.future.push(JSON.stringify(state.elements));
    state.elements = JSON.parse(state.history.pop());
    clearSelection();
    syncUndoUi();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
  }
  function redo() {
    if (state.boardLocked) {
      showToast('Diagram is locked — click 🔒 to unlock');
      return;
    }
    if (!state.future.length) return;
    state.history.push(JSON.stringify(state.elements));
    state.elements = JSON.parse(state.future.pop());
    clearSelection();
    syncUndoUi();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
  }
  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);

  // Visual Template Gallery Modal (System Design, LLD, Playbook, Ask Yourself, Cloud / AWS)
  const galleryBody = document.getElementById('wb-gallery-body');
  const galleryBlurb = document.getElementById('wb-gallery-blurb');
  const galleryModeWrap = document.getElementById('wb-gallery-mode');
  const previewCache = new Map();
  let galleryTab = 'system';
  let galleryMode = 'replace'; // 'replace' | 'insert' for full templates

  const GALLERY_BLURBS = {
    system: 'Pick a visual architecture template — click to load or toggle Insert to combine with your board.',
    lld: 'ER schemas, OOP class diagrams, sequence flows, state machines, and CI/CD pipelines.',
    playbook: 'Start from the bottleneck you have. Clicking any pattern drops it cleanly onto your board.',
    ask: 'The high-leverage system design questions to answer before drawing — add individual or full packs as sticky notes.',
    aws: 'Click any cloud service chip to drop a color-coded, shape-matched node onto the board.',
  };

  function getPreviewSvgUri(cacheId, buildFn) {
    const dark = isDarkTheme();
    const key = `${cacheId}:${dark ? 'd' : 'l'}`;
    if (!previewCache.has(key)) {
      const svg = exportBoardToSvg(buildFn(), dark);
      previewCache.set(key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
    }
    return previewCache.get(key);
  }

  function applyElementsFromGallery(rawEls, replaceBoard, toastMsg, eventMeta = null) {
    if (replaceBoard) {
      state.history.push(JSON.stringify(state.elements));
      if (state.history.length > 50) state.history.shift();
      state.future = [];
      state.elements = rawEls;
      state.deadIds.clear();
      clearSelection();
      syncUndoUi();
      syncSelectionUi();
      persist();
      if (state.simActive) recomputeSim();
      tplPop.classList.add('hidden');
      zoomToFit();
    } else {
      // Remap IDs so multiple inserted patterns never collide, and center at viewport
      const idMap = new Map();
      const clones = rawEls.map((el) => {
        const c = JSON.parse(JSON.stringify(el));
        c.id = uid();
        idMap.set(el.id, c.id);
        return c;
      });
      for (const c of clones) {
        if (c.fromId && idMap.has(c.fromId)) c.fromId = idMap.get(c.fromId);
        if (c.toId && idMap.has(c.toId)) c.toId = idMap.get(c.toId);
      }
      // Compute bounding box of inserted group & shift to current viewport center
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const c of clones) {
        if (c.type === 'arrow' || c.type === 'line') {
          if (!c.fromId && !c.toId) {
            minX = Math.min(minX, c.x1, c.x2); minY = Math.min(minY, c.y1, c.y2);
            maxX = Math.max(maxX, c.x1, c.x2); maxY = Math.max(maxY, c.y1, c.y2);
          }
        } else {
          const b = getBounds(c);
          minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
        }
      }
      const rect = stage.getBoundingClientRect();
      const center = screenToWorld(rect.width / 2, rect.height / 2);
      const jitter = (Math.random() - 0.5) * 28;
      const dx = Number.isFinite(minX) ? snapVal(center.x - (minX + maxX) / 2 + jitter) : 0;
      const dy = Number.isFinite(minY) ? snapVal(center.y - (minY + maxY) / 2 + jitter) : 0;
      for (const c of clones) {
        if (c.type === 'arrow' || c.type === 'line') {
          if (!c.fromId) { c.x1 += dx; c.y1 += dy; }
          if (!c.toId) { c.x2 += dx; c.y2 += dy; }
        } else if (c.type === 'pen' && c.points) {
          c.points = c.points.map(([px, py]) => [px + dx, py + dy]);
        } else {
          c.x += dx; c.y += dy;
        }
        if (c.type === 'frame') state.elements.unshift(c);
        else state.elements.push(c);
      }
      setSelection(clones.map((c) => c.id));
      pushHistory();
      syncSelectionUi();
      tplPop.classList.add('hidden');
      render();
    }
    if (toastMsg) showToast(toastMsg);
    if (eventMeta) trackEvent('whiteboard_template', eventMeta);
  }

  function renderGallery() {
    galleryBlurb.textContent = GALLERY_BLURBS[galleryTab] || '';
    const isFullTplTab = galleryTab === 'system' || galleryTab === 'lld';
    galleryModeWrap.style.display = isFullTplTab ? '' : 'none';
    galleryBody.innerHTML = '';

    if (isFullTplTab) {
      const grid = document.createElement('div');
      grid.className = 'wb-gallery-grid';
      const list = BOARD_TEMPLATES.filter((t) => t.category === galleryTab);
      list.forEach((tpl) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'wb-tpl-card';
        card.dataset.wbTpl = tpl.id;
        card.innerHTML =
          `<span class="wb-tpl-thumb"><img src="${getPreviewSvgUri(tpl.id, tpl.build)}" alt="${escXml(tpl.name)} preview" loading="lazy" /></span>` +
          `<span class="wb-tpl-meta"><strong>${tpl.name}</strong><span>${tpl.desc}</span></span>`;
        card.addEventListener('click', () => {
          const replace = galleryMode === 'replace';
          applyElementsFromGallery(
            tpl.build(),
            replace,
            replace ? `Loaded "${tpl.name}"` : `Inserted "${tpl.name}" onto board`,
            { id: tpl.id, mode: galleryMode }
          );
        });
        grid.appendChild(card);
      });
      galleryBody.appendChild(grid);
      return;
    }

    if (galleryTab === 'playbook') {
      PLAYBOOK_GROUPS.forEach((grp) => {
        const sec = document.createElement('section');
        sec.className = 'wb-gallery-sec';
        sec.innerHTML = `<div class="wb-gallery-sec-head"><strong>${grp.label}</strong><span>${grp.hint}</span></div>`;
        const grid = document.createElement('div');
        grid.className = 'wb-gallery-grid wb-playbook-grid';
        grp.items.forEach((item) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'wb-tpl-card wb-pb-card';
          card.dataset.wbPlaybook = item.id;
          card.innerHTML =
            `<span class="wb-tpl-thumb wb-pb-thumb"><img src="${getPreviewSvgUri(item.id, item.build)}" alt="${escXml(item.name)} preview" loading="lazy" /></span>` +
            `<span class="wb-tpl-meta"><strong>${item.name}</strong><span>${item.desc}</span></span>`;
          card.addEventListener('click', () => {
            applyElementsFromGallery(item.build(), false, `Inserted "${item.name}" pattern`, { id: item.id, tab: 'playbook' });
          });
          grid.appendChild(card);
        });
        sec.appendChild(grid);
        galleryBody.appendChild(sec);
      });
      return;
    }

    if (galleryTab === 'ask') {
      ASK_GROUPS.forEach((grp) => {
        const sec = document.createElement('section');
        sec.className = 'wb-gallery-sec';
        const head = document.createElement('div');
        head.className = 'wb-gallery-sec-head wb-ask-head';
        head.innerHTML =
          `<div><strong><i class="wb-ask-dot" style="background:${grp.color}"></i>${grp.label}</strong><span>${grp.hint}</span></div>` +
          `<button type="button" class="wb-mini-pill wb-ask-all">+ Add all ${grp.questions.length}</button>`;
        head.querySelector('.wb-ask-all').addEventListener('click', () => {
          const notes = grp.questions.map((q, i) => ({
            id: `ask_${i}`,
            type: 'sticky',
            x: i * 260,
            y: 0,
            w: 242,
            h: 132,
            text: `${q.title}\n${q.body}`,
            stickyColor: grp.sticky,
            color: 'ink',
            filled: true,
          }));
          applyElementsFromGallery(notes, false, `Added ${notes.length} "${grp.label}" sticky notes`);
        });
        sec.appendChild(head);

        const grid = document.createElement('div');
        grid.className = 'wb-ask-grid';
        grp.questions.forEach((q) => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'wb-ask-card';
          card.innerHTML =
            `<strong>${q.title}</strong>` +
            `<p>${q.body.replace(/\n/g, '<br/>')}</p>` +
            `<span class="wb-ask-add">+ Add as sticky note</span>`;
          card.addEventListener('click', () => {
            applyElementsFromGallery([{
              id: 'ask_one',
              type: 'sticky',
              x: 0,
              y: 0,
              w: 245,
              h: 132,
              text: `${q.title}\n${q.body}`,
              stickyColor: grp.sticky,
              color: 'ink',
              filled: true,
            }], false, `Added "${q.title}" sticky note`);
          });
          grid.appendChild(card);
        });
        sec.appendChild(grid);
        galleryBody.appendChild(sec);
      });
      return;
    }

    if (galleryTab === 'aws') {
      const dark = isDarkTheme();
      CLOUD_GROUPS.forEach((grp) => {
        const col = resolveColor(grp.color, dark);
        const sec = document.createElement('section');
        sec.className = 'wb-gallery-sec';
        sec.innerHTML = `<div class="wb-gallery-sec-head"><strong><i class="wb-ask-dot" style="background:${col.stroke}"></i>${grp.label}</strong><span>Click any service to drop a styled node</span></div>`;
        const row = document.createElement('div');
        row.className = 'wb-cloud-chips';
        grp.items.forEach((svc) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'wb-cloud-chip';
          chip.style.borderColor = col.stroke;
          chip.style.background = col.fill;
          chip.textContent = svc.name;
          chip.title = `Drop ${svc.name} (${svc.shape})`;
          chip.addEventListener('click', () => {
            const isFrame = svc.shape === 'frame';
            const meta = SHAPE_BY_ID.get(svc.shape);
            const node = {
              id: 'svc_1',
              type: svc.shape,
              x: 0,
              y: 0,
              w: isFrame ? 320 : (meta ? meta.defaultW : 158),
              h: isFrame ? 220 : (meta ? meta.defaultH : 74),
              text: svc.name,
              color: grp.color,
              strokeWidth: state.strokeWidth,
              dashed: isFrame,
              filled: true,
            };
            applyElementsFromGallery([node], false, `Added ${svc.name}`);
          });
          row.appendChild(chip);
        });
        sec.appendChild(row);
        galleryBody.appendChild(sec);
      });
    }
  }

  document.getElementById('wb-tpl-btn').addEventListener('click', () => {
    shapesPop.classList.add('hidden');
    hideContextMenu();
    const opening = tplPop.classList.contains('hidden');
    tplPop.classList.toggle('hidden');
    if (opening) renderGallery();
  });
  document.getElementById('wb-tpl-close').addEventListener('click', () => tplPop.classList.add('hidden'));
  tplPop.addEventListener('click', (e) => {
    if (e.target === tplPop) tplPop.classList.add('hidden');
  });
  document.querySelectorAll('.wb-gallery-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      galleryTab = tab.dataset.wbGtab;
      document.querySelectorAll('.wb-gallery-tab').forEach((b) => b.classList.toggle('active', b === tab));
      renderGallery();
    });
  });
  document.querySelectorAll('.wb-gmode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      galleryMode = btn.dataset.wbGmode;
      document.querySelectorAll('.wb-gmode-btn').forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  // Build Draw.io Essential Shapes Popover
  const shapesGrid = document.getElementById('wb-shapes-grid');
  function dropShapeAtCenter(shape) {
    const rect = stage.getBoundingClientRect();
    const center = screenToWorld(rect.width / 2, rect.height / 2);
    const jitter = (Math.random() - 0.5) * 32;
    const el = {
      id: uid(),
      type: shape.id,
      x: snapVal(center.x - shape.defaultW / 2 + jitter),
      y: snapVal(center.y - shape.defaultH / 2 + jitter),
      w: shape.defaultW,
      h: shape.defaultH,
      text: shape.defaultText,
      color: shape.defaultColor,
      strokeWidth: state.strokeWidth,
      dashed: Boolean(shape.isContainer),
      filled: true,
    };
    if (shape.isContainer) state.elements.unshift(el);
    else state.elements.push(el);
    selectSingle(el.id);
    pushHistory();
    syncSelectionUi();
    shapesPop.classList.add('hidden');
    setTool('select');
    render();
    showToast(`Added ${shape.name}`);
  }

  DRAWIO_SHAPES.forEach((shape) => {
    const card = document.createElement('div');
    card.className = 'wb-shape-card';
    card.dataset.wbShape = shape.id;
    card.innerHTML =
      `<button type="button" class="wb-shape-pick" title="Draw ${shape.name}: ${shape.desc}">` +
        `<span class="wb-shape-ico">${shape.iconSvg}</span>` +
        `<span class="wb-shape-meta"><strong>${shape.name}</strong><small>${shape.desc}</small></span>` +
      `</button>` +
      `<button type="button" class="wb-shape-drop" title="Drop ${shape.name} at center">+</button>`;
    card.querySelector('.wb-shape-pick').addEventListener('click', () => {
      setTool(shape.id);
      shapesPop.classList.add('hidden');
      showToast(`${shape.name} tool active — click or drag on canvas`);
    });
    card.querySelector('.wb-shape-drop').addEventListener('click', (ev) => {
      ev.stopPropagation();
      dropShapeAtCenter(shape);
    });
    shapesGrid.appendChild(card);
  });

  shapesBtn.addEventListener('click', () => {
    tplPop.classList.add('hidden');
    shapesPop.classList.toggle('hidden');
  });

  // Traffic Simulation controls
  const simBtn = document.getElementById('wb-sim-btn');
  function toggleSim(forceVal) {
    state.simActive = typeof forceVal === 'boolean' ? forceVal : !state.simActive;
    simBtn.classList.toggle('active', state.simActive);
    simHud.classList.toggle('hidden', !state.simActive);
    if (state.simActive) {
      recomputeSim();
      startSimLoop();
      trackEvent('whiteboard_simulate');
    } else {
      state.deadIds.clear();
      render();
    }
  }
  simBtn.addEventListener('click', () => toggleSim());
  simRpsInput.addEventListener('input', () => {
    state.simRps = Number(simRpsInput.value) || 1000;
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-10x').addEventListener('click', () => {
    state.simRps = Math.min(50000, state.simRps * 10);
    simRpsInput.value = String(state.simRps);
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-div10').addEventListener('click', () => {
    state.simRps = Math.max(100, Math.round(state.simRps / 10));
    simRpsInput.value = String(state.simRps);
    simRpsVal.textContent = `${state.simRps.toLocaleString()} RPS`;
    recomputeSim();
  });
  document.getElementById('wb-sim-heal').addEventListener('click', () => {
    state.deadIds.clear();
    recomputeSim();
    render();
  });

  // Grid, Snap-to-Grid, Zoom, Fullscreen, Clear
  document.getElementById('wb-grid-btn').addEventListener('click', (e) => {
    state.showGrid = !state.showGrid;
    e.currentTarget.classList.toggle('active', state.showGrid);
    render();
  });
  document.getElementById('wb-snap-btn').addEventListener('click', (e) => {
    state.snapToGrid = !state.snapToGrid;
    e.currentTarget.classList.toggle('active', state.snapToGrid);
    showToast(state.snapToGrid ? 'Snap-to-Grid enabled (20px)' : 'Snap-to-Grid off');
  });
  document.getElementById('wb-zoom-in').addEventListener('click', () => zoomAroundCenter(state.zoom * 1.2));
  document.getElementById('wb-zoom-out').addEventListener('click', () => zoomAroundCenter(state.zoom / 1.2));
  zoomResetBtn.addEventListener('click', () => zoomAroundCenter(1));
  document.getElementById('wb-zoom-fit').addEventListener('click', zoomToFit);

  const zenBtn = document.getElementById('wb-zen-btn');
  const zenExitBtn = document.getElementById('wb-zen-exit');

  function setZenMode(active) {
    const next = typeof active === 'boolean' ? active : !stage.classList.contains('wb-zen');
    stage.classList.toggle('wb-zen', next);
    zenBtn?.classList.toggle('active', next);
    zenExitBtn?.classList.toggle('hidden', !next);
    if (next) {
      closeExportMenu();
      shapesPop.classList.add('hidden');
      hideContextMenu();
      showToast('Focus Mode — press Alt+Z or Esc to restore toolbars');
    }
    requestAnimationFrame(() => resizeCanvas());
  }

  zenBtn?.addEventListener('click', () => setZenMode());
  zenExitBtn?.addEventListener('click', () => setZenMode(false));

  document.getElementById('wb-fs-btn').addEventListener('click', () => {
    stage.classList.toggle('wb-fullscreen');
    requestAnimationFrame(() => resizeCanvas());
  });

  document.getElementById('wb-clear-btn').addEventListener('click', () => {
    if (!state.elements.length) return;
    pushHistory();
    state.elements = [];
    clearSelection();
    state.deadIds.clear();
    syncSelectionUi();
    persist();
    if (state.simActive) recomputeSim();
    render();
    showToast('Cleared whiteboard (Ctrl+Z to undo)');
  });

  // Exports: 2x PNG, Vector SVG, JSON Save/Open, -> LaTeX IDE
  async function boardToPngBlob(dark = false) {
    const svg = exportBoardToSvg(state.elements, dark);
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = url;
      });
      const c = document.createElement('canvas');
      c.width = Math.max(200, Math.round(img.naturalWidth * 2));
      c.height = Math.max(150, Math.round(img.naturalHeight * 2));
      const g = c.getContext('2d');
      g.fillStyle = dark ? '#0b0b0e' : '#ffffff';
      g.fillRect(0, 0, c.width, c.height);
      g.scale(2, 2);
      g.drawImage(img, 0, 0);
      return await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  // Direct 1-click Copy 2x PNG to Clipboard (paste straight into Teams, Slack, Word, Notion, etc.)
  const copyPngBtn = document.getElementById('wb-copy-png');
  const exportBtn = document.getElementById('wb-export-btn');
  const exportMenu = document.getElementById('wb-export-menu');

  function closeExportMenu() {
    exportMenu.classList.add('hidden');
    exportBtn.setAttribute('aria-expanded', 'false');
  }

  exportBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (recSession) {
      stopMp4Recording();
      return;
    }
    const willOpen = exportMenu.classList.contains('hidden');
    hideContextMenu();
    shapesPop.classList.add('hidden');
    exportMenu.classList.toggle('hidden', !willOpen);
    exportBtn.setAttribute('aria-expanded', String(willOpen));
  });

  exportMenu.addEventListener('click', (e) => {
    if (e.target.closest('.wb-export-item')) closeExportMenu();
  });

  document.addEventListener('click', (e) => {
    if (!exportMenu.classList.contains('hidden') && !e.target.closest('#wb-export-menu') && !e.target.closest('#wb-export-btn')) {
      closeExportMenu();
    }
  });

  async function copyBoardAsPng() {
    if (!state.elements.length) {
      showToast('Canvas is empty — add a shape or template first');
      return;
    }
    const dark = isDarkTheme();
    try {
      if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof window.ClipboardItem === 'function') {
        try {
          // Pass Promise<Blob> directly to preserve synchronous user activation in Safari & Chrome
          const item = new window.ClipboardItem({
            'image/png': boardToPngBlob(dark).then((b) => {
              if (!b) throw new Error('PNG render failed');
              return b;
            }),
          });
          await navigator.clipboard.write([item]);
        } catch {
          const blob = await boardToPngBlob(dark);
          if (!blob) throw new Error('PNG render failed');
          await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]);
        }
        copyPngBtn.textContent = '✓ Copied';
        copyPngBtn.classList.add('wb-copy-ok');
        showToast('Copied 2× PNG — paste directly into Teams, Slack, or Docs');
        trackEvent('whiteboard_copy_png');
        setTimeout(() => {
          copyPngBtn.textContent = '📋 Copy';
          copyPngBtn.classList.remove('wb-copy-ok');
        }, 1800);
        return;
      }
      throw new Error('Clipboard image write unsupported');
    } catch {
      const blob = await boardToPngBlob(dark);
      if (blob) {
        downloadBlob(blob, 'sac-norad-whiteboard-2x.png');
        showToast('Clipboard blocked in this browser — downloaded 2× PNG instead');
      }
    }
  }

  copyPngBtn.addEventListener('click', copyBoardAsPng);

  document.getElementById('wb-export-png').addEventListener('click', async () => {
    const blob = await boardToPngBlob(isDarkTheme());
    if (blob) {
      downloadBlob(blob, 'sac-norad-whiteboard-2x.png');
      trackEvent('whiteboard_export_png');
    }
  });

  document.getElementById('wb-export-svg').addEventListener('click', () => {
    const svg = exportBoardToSvg(state.elements, isDarkTheme());
    downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'sac-norad-whiteboard.svg');
    trackEvent('whiteboard_export_svg');
  });

  document.getElementById('wb-export-drawio').addEventListener('click', () => {
    const xml = exportBoardToDrawioXml(state.elements, isDarkTheme());
    downloadBlob(new Blob([xml], { type: 'application/xml;charset=utf-8' }), 'sac-norad-whiteboard.drawio');
    showToast('Exported .drawio XML — opens directly in app.diagrams.net');
    trackEvent('whiteboard_export_drawio');
  });

  // 60fps MP4 Simulation Video Recorder (100% browser-local via Canvas MediaRecorder)
  function pickBestVideoMime() {
    const candidates = [
      { mime: 'video/mp4;codecs=avc1.640028', ext: 'mp4', label: 'MP4 (H.264)' },
      { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4', label: 'MP4 (H.264)' },
      { mime: 'video/mp4', ext: 'mp4', label: 'MP4' },
      { mime: 'video/webm;codecs=vp9', ext: 'webm', label: 'WebM (VP9)' },
      { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM' },
      { mime: 'video/webm', ext: 'webm', label: 'WebM' },
    ];
    if (typeof window.MediaRecorder === 'function') {
      for (const c of candidates) {
        try {
          if (MediaRecorder.isTypeSupported(c.mime)) return c;
        } catch {}
      }
    }
    return { mime: '', ext: 'webm', label: 'Video' };
  }

  function updateRecButtons() {
    if (!recSession) {
      exportMp4Btn.classList.remove('recording');
      exportMp4Btn.innerHTML = '<span>🎬 Record MP4</span><span class="wb-export-hint">60fps Sim</span>';
      exportBtn.classList.remove('recording');
      exportBtn.textContent = 'Export ▾';
      exportBtn.title = 'Export PNG, SVG, .drawio, MP4, LaTeX, or Board JSON';
      simRecBtn.classList.remove('recording');
      simRecBtn.textContent = '⏺ Record MP4';
      return;
    }
    const sec = Math.max(0, Math.floor((performance.now() - recSession.startedAt) / 1000));
    const mm = Math.floor(sec / 60);
    const ss = String(sec % 60).padStart(2, '0');
    exportMp4Btn.classList.add('recording');
    exportMp4Btn.innerHTML = `<span>⏹ Stop MP4</span><span class="wb-export-hint">${mm}:${ss}</span>`;
    exportBtn.classList.add('recording');
    exportBtn.textContent = `⏹ ${mm}:${ss}`;
    exportBtn.title = 'Stop recording & download MP4 video';
    simRecBtn.classList.add('recording');
    simRecBtn.textContent = `⏹ Stop & Save (${mm}:${ss})`;
  }

  function stopMp4Recording() {
    if (!recSession) return;
    const sess = recSession;
    clearInterval(sess.timer);
    clearTimeout(sess.maxTimer);
    clearTimeout(sess.fallbackTimer);
    if (sess.recorder && sess.recorder.state !== 'inactive') {
      try {
        if (sess.recorder.state === 'recording') sess.recorder.requestData();
      } catch {}
      try { sess.recorder.stop(); } catch {}
    } else {
      recSession = null;
      updateRecButtons();
    }
  }

  function toggleMp4Recording() {
    if (recSession) {
      stopMp4Recording();
      return;
    }
    if (typeof canvas.captureStream !== 'function' || typeof window.MediaRecorder !== 'function') {
      showToast('Canvas video recording is not supported in this browser');
      return;
    }
    // Auto-start Live Traffic Simulation so traffic packets & metrics animate cleanly
    if (!state.simActive) toggleSim(true);
    clearSelection();
    syncSelectionUi();

    const fmt = pickBestVideoMime();

    const startWithMime = (mimeInfo, allowFallback) => {
      const stream = canvas.captureStream(60);
      const opts = { videoBitsPerSecond: 6000000 };
      if (mimeInfo.mime) opts.mimeType = mimeInfo.mime;

      let recorder;
      try {
        recorder = new MediaRecorder(stream, opts);
      } catch {
        try {
          recorder = new MediaRecorder(stream);
        } catch {
          try { stream.getTracks().forEach((t) => t.stop()); } catch {}
          showToast('Could not start local video recorder');
          return null;
        }
      }

      const chunks = [];
      let switched = false;
      let paintKick = null;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      const fallbackToSoftware = () => {
        if (switched || !allowFallback || !recSession || recSession.recorder !== recorder) return;
        const vp8 = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? { mime: 'video/webm;codecs=vp8', ext: 'webm', label: 'WebM (VP8)' }
          : { mime: 'video/webm', ext: 'webm', label: 'WebM' };
        switched = true;
        if (paintKick) { clearInterval(paintKick); paintKick = null; }
        try { if (recorder.state !== 'inactive') recorder.stop(); } catch {}
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        const nextRec = startWithMime(vp8, false);
        if (nextRec && recSession) {
          recSession.recorder = nextRec;
        }
      };
      recorder.onerror = () => fallbackToSoftware();
      recorder.onstop = () => {
        if (paintKick) { clearInterval(paintKick); paintKick = null; }
        if (switched) return;
        try { stream.getTracks().forEach((t) => t.stop()); } catch {}
        const blobType = recorder.mimeType || mimeInfo.mime || 'video/mp4';
        const outExt = blobType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type: blobType });
        if (recSession && recSession.recorder === recorder) {
          clearInterval(recSession.timer);
          clearTimeout(recSession.maxTimer);
          clearTimeout(recSession.fallbackTimer);
          recSession = null;
        }
        updateRecButtons();
        render();
        if (blob.size > 0) {
          downloadBlob(blob, `sac-norad-simulation.${outExt}`);
          showToast(`Saved ${outExt.toUpperCase()} simulation video (${(blob.size / 1024 / 1024).toFixed(2)} MB)`);
          trackEvent('whiteboard_export_mp4', { ext: outExt });
        } else {
          showToast('Video encoder returned empty recording — try recording for at least 1 second');
        }
      };

      recorder.start(150);
      render();
      // Keep frames flowing into captureStream even if rAF is throttled
      paintKick = setInterval(() => {
        if (recorder.state !== 'recording') {
          clearInterval(paintKick);
          paintKick = null;
          return;
        }
        render();
      }, 80);
      if (allowFallback && mimeInfo.mime && !mimeInfo.mime.includes('vp8')) {
        const fbTimer = setTimeout(() => {
          if (!switched && chunks.length === 0 && recSession && recSession.recorder === recorder) {
            try { if (recorder.state === 'recording') recorder.requestData(); } catch {}
            setTimeout(() => {
              if (!switched && chunks.length === 0 && recSession && recSession.recorder === recorder) {
                fallbackToSoftware();
              }
            }, 60);
          }
        }, 260);
        if (recSession) recSession.fallbackTimer = fbTimer;
        else recorder._pendingFbTimer = fbTimer;
      }
      return recorder;
    };

    const initialRec = startWithMime(fmt, true);
    if (!initialRec) return;

    recSession = {
      recorder: initialRec,
      startedAt: performance.now(),
      fallbackTimer: initialRec._pendingFbTimer || null,
      timer: setInterval(updateRecButtons, 300),
      maxTimer: setTimeout(() => {
        if (recSession) {
          showToast('60s recording limit reached — saving video');
          stopMp4Recording();
        }
      }, 60000),
    };

    startSimLoop();
    updateRecButtons();
    showToast(`Recording 60fps ${fmt.label} — adjust RPS or kill nodes, then click ⏹ to save`);
  }

  exportMp4Btn.addEventListener('click', toggleMp4Recording);
  simRecBtn.addEventListener('click', toggleMp4Recording);

  document.getElementById('wb-to-latex').addEventListener('click', async () => {
    if (!onSendToLatex) return;
    const png = await boardToPngBlob(false);
    if (!png) return;
    const dataUrl = await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.readAsDataURL(png);
    });
    onSendToLatex('whiteboard.png', dataUrl);
    trackEvent('whiteboard_chain_latex');
  });

  document.getElementById('wb-save-json').addEventListener('click', () => {
    const payload = JSON.stringify({ app: 'Sac-Norad Whiteboard', version: 1, elements: state.elements }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), 'sac-norad-board.json');
  });

  document.getElementById('wb-handoff-btn').addEventListener('click', () => {
    openDeviceHandoff({
      kind: 'wb',
      label: 'Whiteboard',
      routeHash: 'whiteboard',
      payload: { elements: state.elements },
    });
  });

  window.addEventListener('sac-norad:device-handoff', (e) => {
    const p = e.detail;
    if (!p || p.t !== 'wb' || !Array.isArray(p.elements)) return;
    pushHistory();
    state.elements = p.elements;
    clearSelection();
    state.deadIds.clear();
    syncSelectionUi();
    persist();
    onShow();
    setTimeout(() => zoomToFit(), 80);
    showToast(`Whiteboard loaded from another device (${p.elements.length} items)`);
  });

  const openIn = document.getElementById('wb-open-input');
  document.getElementById('wb-open-json').addEventListener('click', () => openIn.click());
  openIn.addEventListener('change', async () => {
    const f = openIn.files?.[0];
    openIn.value = '';
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const els = Array.isArray(parsed) ? parsed : parsed.elements;
      if (!Array.isArray(els)) throw new Error('Invalid board JSON');
      pushHistory();
      state.elements = els;
      clearSelection();
      state.deadIds.clear();
      syncSelectionUi();
      persist();
      zoomToFit();
      showToast(`Opened ${f.name} (${els.length} items)`);
    } catch {
      showToast('Could not read whiteboard .json file');
    }
  });

  // Align & Distribute (contextual when 2+ / 3+ shapes selected)
  function alignSelected(mode) {
    if (state.boardLocked) return;
    const items = getSelectedElements().filter((e) => !e.locked && e.type !== 'arrow' && e.type !== 'line' && e.type !== 'pen');
    if (items.length < 2) return;
    if (mode === 'left') {
      const minX = Math.min(...items.map((e) => e.x));
      items.forEach((e) => { e.x = minX; });
    } else if (mode === 'centerH') {
      const minX = Math.min(...items.map((e) => e.x));
      const maxX = Math.max(...items.map((e) => e.x + (e.w || 120)));
      const cx = (minX + maxX) / 2;
      items.forEach((e) => { e.x = cx - (e.w || 120) / 2; });
    } else if (mode === 'top') {
      const minY = Math.min(...items.map((e) => e.y));
      items.forEach((e) => { e.y = minY; });
    } else if (mode === 'centerV') {
      const minY = Math.min(...items.map((e) => e.y));
      const maxY = Math.max(...items.map((e) => e.y + (e.h || 60)));
      const cy = (minY + maxY) / 2;
      items.forEach((e) => { e.y = cy - (e.h || 60) / 2; });
    } else if (mode === 'distH' && items.length >= 3) {
      const sorted = [...items].sort((a, b) => a.x - b.x);
      const firstX = sorted[0].x;
      const lastRight = sorted[sorted.length - 1].x + (sorted[sorted.length - 1].w || 120);
      const totalW = sorted.reduce((acc, e) => acc + (e.w || 120), 0);
      const gap = (lastRight - firstX - totalW) / (sorted.length - 1);
      let cursor = firstX;
      sorted.forEach((e) => { e.x = cursor; cursor += (e.w || 120) + gap; });
    } else if (mode === 'distV' && items.length >= 3) {
      const sorted = [...items].sort((a, b) => a.y - b.y);
      const firstY = sorted[0].y;
      const lastBot = sorted[sorted.length - 1].y + (sorted[sorted.length - 1].h || 60);
      const totalH = sorted.reduce((acc, e) => acc + (e.h || 60), 0);
      const gap = (lastBot - firstY - totalH) / (sorted.length - 1);
      let cursor = firstY;
      sorted.forEach((e) => { e.y = cursor; cursor += (e.h || 60) + gap; });
    }
    pushHistory();
    render();
  }

  document.querySelectorAll('#wb-align-group [data-wb-align]').forEach((btn) => {
    btn.addEventListener('click', () => alignSelected(btn.dataset.wbAlign));
  });

  // Copy / Paste (Ctrl+C / Ctrl+V) & Arrow-Key Nudging
  function copySelected() {
    const selEls = getSelectedElements();
    if (!selEls.length) return;
    clipboard = JSON.parse(JSON.stringify(selEls));
    pasteSerial = 0;
    showToast(`Copied ${clipboard.length} item${clipboard.length > 1 ? 's' : ''}`);
  }

  function pasteClipboard() {
    if (state.boardLocked) {
      showToast('Diagram is locked — click 🔒 to unlock');
      return;
    }
    if (!clipboard.length) return;
    pasteSerial += 1;
    const offset = 28 * pasteSerial;
    const idMap = new Map();
    const clones = clipboard.map((el) => {
      const clone = JSON.parse(JSON.stringify(el));
      clone.id = uid();
      delete clone.locked;
      idMap.set(el.id, clone.id);
      return clone;
    });
    for (const clone of clones) {
      if (clone.type === 'pen') {
        clone.points = clone.points.map(([x, y]) => [x + offset, y + offset]);
      } else if (clone.type === 'arrow' || clone.type === 'line') {
        clone.fromId = clone.fromId && idMap.has(clone.fromId) ? idMap.get(clone.fromId) : null;
        clone.toId = clone.toId && idMap.has(clone.toId) ? idMap.get(clone.toId) : null;
        if (!clone.fromId) { clone.fromPort = null; clone.x1 += offset; clone.y1 += offset; }
        if (!clone.toId) { clone.toPort = null; clone.x2 += offset; clone.y2 += offset; }
        if (clone.bend) {
          for (const k of ['x', 'mx', 'sx', 'ex']) if (Number.isFinite(clone.bend[k])) clone.bend[k] += offset;
          for (const k of ['y', 'my', 'sy', 'ey']) if (Number.isFinite(clone.bend[k])) clone.bend[k] += offset;
        }
      } else {
        clone.x += offset;
        clone.y += offset;
      }
      if (clone.type === 'frame') state.elements.unshift(clone);
      else state.elements.push(clone);
    }
    setSelection(clones.map((c) => c.id));
    syncSelectionUi();
    pushHistory();
    render();
  }

  function nudgeSelected(dx, dy) {
    if (state.boardLocked) return;
    const selEls = getSelectedElements().filter((e) => !e.locked);
    if (!selEls.length) return;
    for (const el of selEls) {
      if (el.type === 'pen') {
        el.points = el.points.map(([px, py]) => [px + dx, py + dy]);
      } else if (el.type === 'arrow' || el.type === 'line') {
        if (!el.fromId) { el.x1 += dx; el.y1 += dy; }
        if (!el.toId) { el.x2 += dx; el.y2 += dy; }
        if (el.bend) {
          for (const k of ['x', 'mx', 'sx', 'ex']) if (Number.isFinite(el.bend[k])) el.bend[k] += dx;
          for (const k of ['y', 'my', 'sy', 'ey']) if (Number.isFinite(el.bend[k])) el.bend[k] += dy;
        }
      } else {
        el.x += dx;
        el.y += dy;
      }
    }
    pushHistory();
    render();
  }

  // Minimap Toggle & Click/Drag Navigation
  function setMinimapVisible(vis) {
    showMinimap = vis;
    minimapWrap.classList.toggle('hidden', !vis);
    minimapToggleBtn.classList.toggle('active', vis);
    if (vis) render();
  }
  minimapToggleBtn.addEventListener('click', () => setMinimapVisible(!showMinimap));
  document.getElementById('wb-minimap-hide').addEventListener('click', () => setMinimapVisible(false));

  let minimapDragging = false;
  function jumpFromMinimap(ev) {
    if (!minimapTransform) return;
    const rect = minimapCanvas.getBoundingClientRect();
    const mx = ((ev.clientX - rect.left) / rect.width) * minimapCanvas.width;
    const my = ((ev.clientY - rect.top) / rect.height) * minimapCanvas.height;
    const wx = (mx - minimapTransform.ox) / minimapTransform.scale;
    const wy = (my - minimapTransform.oy) / minimapTransform.scale;
    const sRect = stage.getBoundingClientRect();
    state.camX = wx - sRect.width / (2 * state.zoom);
    state.camY = wy - sRect.height / (2 * state.zoom);
    isFitted = false;
    render();
  }
  minimapCanvas.addEventListener('pointerdown', (ev) => {
    ev.stopPropagation();
    minimapDragging = true;
    minimapCanvas.setPointerCapture(ev.pointerId);
    jumpFromMinimap(ev);
  });
  minimapCanvas.addEventListener('pointermove', (ev) => {
    if (minimapDragging) jumpFromMinimap(ev);
  });
  minimapCanvas.addEventListener('pointerup', () => { minimapDragging = false; });

  // Frosted Apple-Glass Right-Click Context Menu
  function openContextMenu(clientX, clientY) {
    const sRect = stage.getBoundingClientRect();
    const selEls = getSelectedElements();
    const single = selEls.length === 1 ? selEls[0] : null;
    const isConn = Boolean(single && (single.type === 'arrow' || single.type === 'line'));
    const items = [];

    if (single && single.type !== 'pen' && !isElLocked(single)) {
      items.push({ label: isConn ? 'Edit Label' : 'Edit Text', hint: 'Dbl-click', fn: () => openInlineEditor(single) });
    }
    if (isConn && single.bend && !isElLocked(single)) {
      items.push({ label: 'Reset Connector Bends', hint: '↺', fn: () => { single.bend = null; pushHistory(); render(); } });
    }
    if (selEls.length && !state.boardLocked) {
      const anyLocked = selEls.some((e) => e.locked);
      items.push({ label: anyLocked ? 'Unlock' : 'Lock', hint: 'Ctrl+L', fn: toggleLockSelected });
      items.push({ label: 'Copy', hint: 'Ctrl+C', fn: copySelected });
      items.push({ label: 'Duplicate', hint: 'Ctrl+D', fn: duplicateSelected });
      items.push({ sep: true });
      items.push({ label: 'Bring to Front', hint: '⤒', fn: bringToFront });
      items.push({ label: 'Send to Back', hint: '⤓', fn: sendToBack });
      items.push({ sep: true });
      items.push({ label: selEls.length > 1 ? `Delete (${selEls.length})` : 'Delete', hint: 'Del', danger: true, fn: deleteSelected });
    } else {
      if (clipboard.length && !state.boardLocked) {
        items.push({ label: `Paste (${clipboard.length})`, hint: 'Ctrl+V', fn: pasteClipboard });
      }
      items.push({ label: state.boardLocked ? 'Unlock Diagram' : 'Lock Entire Diagram', hint: state.boardLocked ? '🔓' : '🔒', fn: () => toggleBoardLock() });
      if (state.elements.some((e) => e.locked)) {
        items.push({ label: 'Unlock All Items', hint: '🔓', fn: unlockAllElements });
      }
      if (!state.boardLocked) {
        items.push({ label: 'Select All', hint: 'Ctrl+A', fn: () => { setSelection(state.elements.map((x) => x.id)); syncSelectionUi(); render(); } });
      }
      items.push({ label: 'Zoom to Fit', hint: '⤢', fn: zoomToFit });
    }

    ctxMenu.innerHTML = '';
    items.forEach((it) => {
      if (it.sep) {
        const hr = document.createElement('div');
        hr.className = 'wb-ctx-sep';
        ctxMenu.appendChild(hr);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wb-ctx-item${it.danger ? ' wb-danger' : ''}`;
      btn.innerHTML = `<span>${it.label}</span><kbd>${it.hint || ''}</kbd>`;
      btn.addEventListener('click', () => {
        hideContextMenu();
        it.fn();
      });
      ctxMenu.appendChild(btn);
    });

    ctxMenu.classList.remove('hidden');
    const mw = ctxMenu.offsetWidth || 190;
    const mh = ctxMenu.offsetHeight || 160;
    const lx = Math.max(10, Math.min(sRect.width - mw - 10, clientX - sRect.left));
    const ly = Math.max(10, Math.min(sRect.height - mh - 10, clientY - sRect.top));
    ctxMenu.style.left = `${Math.round(lx)}px`;
    ctxMenu.style.top = `${Math.round(ly)}px`;
  }

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (editingId) commitInlineEditor();
    tplPop.classList.add('hidden');
    shapesPop.classList.add('hidden');
    const pt = pointerWorld(e);
    const hit = findTopHit(pt, 10 / state.zoom);
    if (hit && !state.selectedIds.has(hit.id)) {
      selectSingle(hit.id);
      syncSelectionUi();
      render();
    } else if (!hit) {
      const selEls = getSelectedElements();
      const gb = selEls.length > 1 ? getGroupBounds(selEls) : null;
      const insideGroup = gb && pt.x >= gb.x - 8 && pt.x <= gb.x + gb.w + 8 && pt.y >= gb.y - 8 && pt.y <= gb.y + gb.h + 8;
      if (!insideGroup) {
        clearSelection();
        syncSelectionUi();
        render();
      }
    }
    openContextMenu(e.clientX, e.clientY);
  });

  // Keyboard shortcuts scoped when Whiteboard studio is active
  window.addEventListener('keydown', (e) => {
    const viewEl = document.getElementById('view-whiteboard');
    if (viewEl ? !viewEl.classList.contains('active') : host.classList.contains('hidden')) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    if (e.key === ' ') { spaceDown = true; canvas.style.cursor = 'grab'; return; }
    if ((e.ctrlKey || e.metaKey) && k === 'a') {
      if (state.boardLocked) return;
      e.preventDefault();
      setSelection(state.elements.map((el) => el.id));
      syncSelectionUi();
      render();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'c') { e.preventDefault(); copyBoardAsPng(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'c') { if (state.selectedIds.size) { e.preventDefault(); copySelected(); } return; }
    if ((e.ctrlKey || e.metaKey) && k === 'v') { if (clipboard.length) { e.preventDefault(); pasteClipboard(); } return; }
    if ((e.ctrlKey || e.metaKey) && k === 'l') {
      e.preventDefault();
      if (state.selectedIds.size && !state.boardLocked) toggleLockSelected();
      else toggleBoardLock();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && k === 'z') {
      e.preventDefault();
      setZenMode();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSelected(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { if (state.selectedIds.size) { e.preventDefault(); deleteSelected(); } return; }
    if (state.selectedIds.size && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const step = e.shiftKey ? GRID_SNAP : 2;
      if (e.key === 'ArrowUp') nudgeSelected(0, -step);
      else if (e.key === 'ArrowDown') nudgeSelected(0, step);
      else if (e.key === 'ArrowLeft') nudgeSelected(-step, 0);
      else if (e.key === 'ArrowRight') nudgeSelected(step, 0);
      return;
    }
    if (e.key === 'Escape') {
      if (!exportMenu.classList.contains('hidden')) { closeExportMenu(); return; }
      if (!tplPop.classList.contains('hidden')) { tplPop.classList.add('hidden'); return; }
      if (!shapesPop.classList.contains('hidden')) { shapesPop.classList.add('hidden'); return; }
      if (!ctxMenu.classList.contains('hidden')) { hideContextMenu(); return; }
      if (stage.classList.contains('wb-zen')) { setZenMode(false); return; }
      if (stage.classList.contains('wb-fullscreen')) { stage.classList.remove('wb-fullscreen'); setTimeout(resizeCanvas, 40); return; }
      if (state.selectedIds.size) { clearSelection(); syncSelectionUi(); render(); return; }
    }
    const map = { v: 'select', h: 'pan', p: 'pen', e: 'eraser', r: 'rect', o: 'ellipse', d: 'diamond', l: 'line', a: 'arrow', t: 'text', n: 'sticky' };
    if (!e.ctrlKey && !e.metaKey && !e.altKey && map[k]) setTool(map[k]);
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') { spaceDown = false; setTool(state.tool); }
  });

  // Observe theme changes & stage container size changes (Full Width <-> Standard, Sidebar toggle, Fullscreen)
  new MutationObserver(() => render()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => resizeCanvas()).observe(stage);
  }
  window.addEventListener('resize', resizeCanvas, { passive: true });
  // Repaint crisp canvas labels immediately once Inter Variable webfont finishes loading
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => render());
  }

  loadInitial();

  const onShow = () => {
    setTimeout(() => {
      resizeCanvas();
      if (state.camX === 0 && state.camY === 0 && state.zoom === 1) zoomToFit();
    }, 35);
  };

  window.addEventListener('sac-norad:route', (e) => {
    if (e.detail?.route === 'whiteboard') onShow();
  });

  return {
    onShow,
    toggleSim,
    getState: () => ({ count: state.elements.length, simActive: state.simActive, simResult: state.simResult }),
  };
}
