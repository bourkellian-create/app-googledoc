export interface Point {
  x: number;
  y: number;
}

export interface Stroke {
  points: Point[];
}

export type RecognizedShape =
  | { kind: "line"; from: Point; to: Point }
  | { kind: "arrow"; from: Point; to: Point }
  | { kind: "rectangle"; x: number; y: number; width: number; height: number }
  | { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number }
  | { kind: "triangle"; points: [Point, Point, Point] }
  | { kind: "table"; x: number; y: number; width: number; height: number; rows: number; cols: number }
  | { kind: "unrecognized" };

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function boundingBox(points: Point[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  return { x, y, width, height };
}

/** Ramer-Douglas-Peucker simplification to collapse hand-drawn wobble into straight corners. */
function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;

  const perpendicularDistance = (p: Point, a: Point, b: Point) => {
    const num = Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const den = dist(a, b) || 1;
    return num / den;
  };

  let maxDist = 0;
  let index = 0;
  const [first, last] = [points[0], points[points.length - 1]];
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpendicularDistance(points[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplify(points.slice(0, index + 1), epsilon);
    const right = simplify(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

function isClosedLoop(points: Point[], bbox: { width: number; height: number }): boolean {
  const closingGap = dist(points[0], points[points.length - 1]);
  const scale = Math.max(bbox.width, bbox.height, 1);
  return closingGap / scale < 0.18;
}

function angleAt(a: Point, b: Point, c: Point): number {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const dot = v1.x * v2.x + v1.y * v2.y;
  const mag = (dist(a, b) || 1) * (dist(c, b) || 1);
  return Math.acos(Math.max(-1, Math.min(1, dot / mag))) * (180 / Math.PI);
}

/** Classifies a single freehand stroke as a clean geometric primitive. */
export function recognizeStroke(stroke: Stroke): RecognizedShape {
  const points = stroke.points;
  if (points.length < 2) return { kind: "unrecognized" };

  const bbox = boundingBox(points);
  const scale = Math.max(bbox.width, bbox.height, 1);
  const epsilon = scale * 0.035;
  const simplified = simplify(points, epsilon);
  const closed = isClosedLoop(points, bbox);

  // Collapse near-duplicate corners that RDP sometimes leaves behind.
  const corners: Point[] = [];
  for (const p of simplified) {
    const last = corners[corners.length - 1];
    if (!last || dist(last, p) > scale * 0.06) corners.push(p);
  }
  const cornerCount = closed ? corners.length - 1 : corners.length;

  if (!closed && cornerCount <= 2) {
    const from = points[0];
    const to = points[points.length - 1];
    // Arrowhead heuristic: the stroke doubles back sharply near the end.
    const tail = points.slice(-Math.max(5, Math.floor(points.length * 0.15)));
    const tailBackAngle = tail.length >= 3 ? angleAt(tail[0], tail[tail.length - 2], tail[tail.length - 1]) : 180;
    return tailBackAngle < 140 ? { kind: "arrow", from, to } : { kind: "line", from, to };
  }

  if (closed && cornerCount === 3) {
    return {
      kind: "triangle",
      points: [corners[0], corners[1], corners[2]] as [Point, Point, Point],
    };
  }

  if (closed && cornerCount === 4) {
    const rightAngles = [0, 1, 2, 3].every((i) => {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      const c = corners[(i + 2) % 4];
      const angle = angleAt(a, b, c);
      return angle > 65 && angle < 115;
    });
    if (rightAngles) {
      return { kind: "rectangle", x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height };
    }
  }

  if (closed && cornerCount >= 7) {
    // Roughly circular/elliptical: check radius variance from the centroid.
    const cx = bbox.x + bbox.width / 2;
    const cy = bbox.y + bbox.height / 2;
    const radii = points.map((p) => dist(p, { x: cx, y: cy }));
    const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
    const variance = radii.reduce((a, r) => a + (r - mean) ** 2, 0) / radii.length;
    const stdDev = Math.sqrt(variance);
    if (stdDev / mean < 0.3) {
      return { kind: "ellipse", cx, cy, rx: bbox.width / 2, ry: bbox.height / 2 };
    }
  }

  if (closed && cornerCount === 4) {
    // Closed-but-irregular quadrilateral: still snap to its bounding rectangle.
    return { kind: "rectangle", x: bbox.x, y: bbox.y, width: bbox.width, height: bbox.height };
  }

  return { kind: "unrecognized" };
}

/**
 * Looks across several strokes drawn close together for an intentional
 * grid (a hand-drawn table) and returns clean row/column counts snapped to
 * the overall bounding box, instead of classifying each line separately.
 */
export function recognizeGrid(strokes: Stroke[]): RecognizedShape | null {
  if (strokes.length < 3) return null;

  const allPoints = strokes.flatMap((s) => s.points);
  const bbox = boundingBox(allPoints);
  const scale = Math.max(bbox.width, bbox.height, 1);

  const horizontals: number[] = [];
  const verticals: number[] = [];

  for (const stroke of strokes) {
    const { points } = stroke;
    if (points.length < 2) continue;
    const a = points[0];
    const b = points[points.length - 1];
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const length = Math.hypot(dx, dy);
    if (length < scale * 0.3) continue; // too short to be a grid line

    if (dy / length < 0.15) horizontals.push((a.y + b.y) / 2);
    else if (dx / length < 0.15) verticals.push((a.x + b.x) / 2);
  }

  if (horizontals.length < 1 || verticals.length < 1) return null;

  const rows = horizontals.length + 1;
  const cols = verticals.length + 1;
  if (rows < 2 || cols < 2) return null;

  return {
    kind: "table",
    x: bbox.x,
    y: bbox.y,
    width: bbox.width,
    height: bbox.height,
    rows,
    cols,
  };
}
