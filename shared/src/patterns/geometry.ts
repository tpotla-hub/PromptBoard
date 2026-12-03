// Pattern geometry (pure: no figma.*). Shapes are lists of absolute path
// commands with points, so they can be transformed and measured before being
// written out as Figma path data (only M, L, C and Z, which Figma accepts).

export type Point = readonly [number, number];

export type Command =
  | { readonly c: "M"; readonly p: readonly [Point] }
  | { readonly c: "L"; readonly p: readonly [Point] }
  | { readonly c: "C"; readonly p: readonly [Point, Point, Point] }
  | { readonly c: "Z"; readonly p: readonly [] };

/** One closed shape (it may hold several subpaths, e.g. a ring). */
export type Shape = readonly Command[];

/** Cubic Bézier constant for a quarter circle. */
const K = 0.5523;

export const M = (p: Point): Command => ({ c: "M", p: [p] });
export const L = (p: Point): Command => ({ c: "L", p: [p] });
export const C = (a: Point, b: Point, end: Point): Command => ({ c: "C", p: [a, b, end] });
export const Z: Command = { c: "Z", p: [] };

export function circle(cx: number, cy: number, r: number): Shape {
  return ellipse(cx, cy, r, r);
}

export function ellipse(cx: number, cy: number, rx: number, ry: number): Shape {
  const kx = rx * K;
  const ky = ry * K;
  return [
    M([cx + rx, cy]),
    C([cx + rx, cy + ky], [cx + kx, cy + ry], [cx, cy + ry]),
    C([cx - kx, cy + ry], [cx - rx, cy + ky], [cx - rx, cy]),
    C([cx - rx, cy - ky], [cx - kx, cy - ry], [cx, cy - ry]),
    C([cx + kx, cy - ry], [cx + rx, cy - ky], [cx + rx, cy]),
    Z,
  ];
}

/**
 * A petal pointing at `angle` (radians) from (cx, cy): from radius `inner` out
 * to `outer`, `width` wide. `round` 0 = pointed tip, 1 = round tip.
 */
export function petal(cx: number, cy: number, angle: number, inner: number, outer: number, width: number, round = 0.4): Shape {
  const at = (r: number, side: number): Point => {
    const a = angle + Math.PI / 2;
    return [cx + r * Math.cos(angle) + side * Math.cos(a), cy + r * Math.sin(angle) + side * Math.sin(a)];
  };
  const half = width / 2;
  const tipSide = half * round;
  return [
    M(at(inner, 0)),
    C(at(inner + (outer - inner) * 0.3, half), at(outer - (outer - inner) * 0.15, half), at(outer, tipSide * 0.5)),
    C(at(outer + tipSide * 0.6, tipSide * 0.25), at(outer + tipSide * 0.6, -tipSide * 0.25), at(outer, -tipSide * 0.5)),
    C(at(outer - (outer - inner) * 0.15, -half), at(inner + (outer - inner) * 0.3, -half), at(inner, 0)),
    Z,
  ];
}

/** A flower: `count` petals evenly around (cx, cy), starting at `rotation`. */
export function flower(cx: number, cy: number, count: number, inner: number, outer: number, width: number, rotation = 0, round = 0.4): Shape[] {
  return Array.from({ length: count }, (_, i) => petal(cx, cy, rotation + (i * 2 * Math.PI) / count, inner, outer, width, round));
}

/* Transforms ----------------------------------------------------------- */

export type Transform = (p: Point) => Point;

export function mapShape(shape: Shape, f: Transform): Shape {
  return shape.map((cmd) => ({ c: cmd.c, p: cmd.p.map(f) }) as unknown as Command); // same command, moved points
}

/** Scale (sx, sy; negative mirrors), then rotate (degrees), then move to (tx, ty). */
export function place(tx: number, ty: number, rotationDeg = 0, sx = 1, sy = sx): Transform {
  const a = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return ([x, y]) => {
    const px = x * sx;
    const py = y * sy;
    return [tx + px * cos - py * sin, ty + px * sin + py * cos];
  };
}

/** Scale a shape about a point (for echo outlines inside a motif). */
export function scaleAbout(shape: Shape, cx: number, cy: number, s: number): Shape {
  return mapShape(shape, ([x, y]) => [cx + (x - cx) * s, cy + (y - cy) * s]);
}

/**
 * A single closed subpath drawn in the opposite direction. Used for the inner
 * edge of a band, so the band has a hole under both fill rules (non-zero and even-odd).
 */
export function reversed(shape: Shape): Shape {
  const start = shape[0];
  if (start?.c !== "M") throw new Error("reversed() needs a shape that starts with M");
  // Walk the segments backwards: each C's control points swap and it ends at the previous point.
  const segments: { from: Point; cmd: Command }[] = [];
  let current = start.p[0];
  for (const cmd of shape.slice(1)) {
    if (cmd.c === "Z" || cmd.c === "M") continue;
    segments.push({ from: current, cmd });
    current = cmd.c === "C" ? cmd.p[2] : cmd.p[0];
  }
  const out: Command[] = [M(current)];
  for (let i = segments.length - 1; i >= 0; i--) {
    const { from, cmd } = segments[i];
    out.push(cmd.c === "C" ? C(cmd.p[1], cmd.p[0], from) : L(from));
  }
  out.push(Z);
  return out;
}

/** A band (outer minus inner) as one shape: the inner edge runs the other way, so it's a hole. */
export function band(outer: Shape, inner: Shape): Shape {
  return [...outer, ...reversed(inner)];
}

/* Measuring ------------------------------------------------------------ */

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Bounds of all points (control points included: a safe outer box). */
export function boundsOf(shape: Shape): Box {
  const pts = shape.flatMap((cmd) => cmd.p);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function cubicAt(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

/** Points along the first subpath of a shape (dense polyline: for dots along an edge, and tests). */
export function outlinePoints(shape: Shape, perSegment = 24): Point[] {
  const out: Point[] = [];
  let current: Point = [0, 0];
  for (const cmd of shape) {
    if (cmd.c === "M") {
      if (out.length > 0) break; // first subpath only
      current = cmd.p[0];
      out.push(current);
    } else if (cmd.c === "L") {
      current = cmd.p[0];
      out.push(current);
    } else if (cmd.c === "C") {
      for (let i = 1; i <= perSegment; i++) out.push(cubicAt(current, cmd.p[0], cmd.p[1], cmd.p[2], i / perSegment));
      current = cmd.p[2];
    }
  }
  return out;
}

/** Signed area of a closed polyline (sign = winding direction). */
export function signedArea(pts: readonly Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

/** Whether a point is inside a closed polyline (ray casting). */
export function insidePolygon(p: Point, pts: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Evenly spaced points just outside (offset > 0) or inside (offset < 0) a
 * shape's outline, `spacing` apart along it. For dot borders.
 */
export function pointsAlong(shape: Shape, spacing: number, offset: number): Point[] {
  const pts = outlinePoints(shape, 48);
  // Normal (dy, −dx) points outward for a positive signed area (y points down, as in Figma).
  const outwardSign = signedArea(pts) > 0 ? 1 : -1;
  const lengths = [0];
  for (let i = 1; i < pts.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = lengths[lengths.length - 1];
  const count = Math.max(1, Math.floor(total / spacing));
  const out: Point[] = [];
  let j = 1;
  for (let k = 0; k < count; k++) {
    const target = (k * total) / count;
    while (j < lengths.length - 1 && lengths[j] < target) j++;
    const [x0, y0] = pts[j - 1];
    const [x1, y1] = pts[j];
    const segment = lengths[j] - lengths[j - 1] || 1;
    const t = (target - lengths[j - 1]) / segment;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (outwardSign * (y1 - y0)) / len;
    const ny = (outwardSign * -(x1 - x0)) / len;
    out.push([x + nx * offset, y + ny * offset]);
  }
  return out;
}

/* Tiling --------------------------------------------------------------- */

/**
 * Copies of a shape so a tile repeats seamlessly: wherever the shape crosses a
 * tile edge, a copy is added one tile over on the opposite side. The tile
 * frame clips the overflow.
 */
export function wrapInTile(shape: Shape, width: number, height: number): Shape[] {
  const out: Shape[] = [];
  for (const dx of [-width, 0, width]) {
    for (const dy of [-height, 0, height]) {
      const b = boundsOf(shape);
      const inside = b.maxX + dx > 0 && b.minX + dx < width && b.maxY + dy > 0 && b.minY + dy < height;
      if (inside) out.push(dx === 0 && dy === 0 ? shape : mapShape(shape, ([x, y]) => [x + dx, y + dy]));
    }
  }
  return out;
}

/* Output --------------------------------------------------------------- */

const num = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

/** Figma path data: "M x y C … Z", absolute coordinates, 2 decimals. */
export function toPathData(shapes: readonly Shape[]): string {
  return shapes
    .flatMap((shape) => shape.map((cmd) => [cmd.c, ...cmd.p.flatMap(([x, y]) => [num(x), num(y)])].join(" ")))
    .join(" ");
}

/** A small deterministic random generator (same seed → same pattern). */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
