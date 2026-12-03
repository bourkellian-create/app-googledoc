import type { Point, Stroke } from "./shapeRecognizer";

/**
 * Handwriting-to-text in DocWave has two layers, by design:
 *
 * 1. Native OS conversion (the primary path, zero code required here).
 *    Because the editor's text area is a standard `contenteditable`
 *    element, iPadOS Safari's own Scribble engine already converts Apple
 *    Pencil handwriting into typed text the moment the pencil touches any
 *    focused text field — fully on-device, offline, and far more accurate
 *    than anything feasible to hand-roll. No wiring needed beyond letting
 *    the user write directly into the document instead of the ink layer.
 *
 * 2. This local `HandwritingRecognizer` interface, used on the *ink
 *    canvas* layer (annotations, sketches) on platforms without Scribble.
 *    A real general-purpose handwriting model is a multi-month ML effort
 *    (that's what commercial SDKs like MyScript sell); shipping a fake one
 *    would be misleading. What's implemented below is a genuine, fully
 *    offline recognizer limited to digits 0-9 via direction-histogram
 *    nearest-neighbor matching, wired through the same interface so a
 *    stronger on-device model (e.g. a small TensorFlow.js network) can be
 *    swapped in later without touching the ink canvas code.
 */
export interface HandwritingRecognizer {
  recognize(strokes: Stroke[]): Promise<string | null>;
}

function resample(points: Point[], count: number): Point[] {
  if (points.length === 0) return [];
  if (points.length === 1) return Array(count).fill(points[0]);

  const lengths: number[] = [0];
  for (let i = 1; i < points.length; i++) {
    lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
  }
  const total = lengths[lengths.length - 1] || 1;

  const result: Point[] = [];
  for (let i = 0; i < count; i++) {
    const target = (total * i) / (count - 1);
    let seg = 0;
    while (seg < lengths.length - 2 && lengths[seg + 1] < target) seg++;
    const segLen = lengths[seg + 1] - lengths[seg] || 1;
    const t = (target - lengths[seg]) / segLen;
    const a = points[seg];
    const b = points[seg + 1] ?? points[seg];
    result.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  return result;
}

/** 8-bucket direction histogram of the resampled stroke, normalized for scale/position. */
function directionHistogram(points: Point[]): number[] {
  const resampled = resample(points, 32);
  const xs = resampled.map((p) => p.x);
  const ys = resampled.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scale = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY, 1);
  const normalized = resampled.map((p) => ({ x: (p.x - minX) / scale, y: (p.y - minY) / scale }));

  const buckets = new Array(8).fill(0);
  for (let i = 1; i < normalized.length; i++) {
    const dx = normalized[i].x - normalized[i - 1].x;
    const dy = normalized[i].y - normalized[i - 1].y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const angle = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
    const bucket = Math.floor(angle / (Math.PI / 4)) % 8;
    buckets[bucket] += len;
  }
  const sum = buckets.reduce((a, b) => a + b, 0) || 1;
  return buckets.map((b) => b / sum);
}

/** Canonical digit shapes (0-9) as normalized point paths, used as nearest-neighbor templates. */
const DIGIT_TEMPLATES: Record<string, Point[]> = {
  "0": [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }, { x: 0.5, y: 0 }],
  "1": [{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }],
  "2": [{ x: 0, y: 0.1 }, { x: 0.8, y: 0 }, { x: 1, y: 0.4 }, { x: 0, y: 1 }, { x: 1, y: 1 }],
  "3": [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.4, y: 0.5 }, { x: 1, y: 0.5 }, { x: 0, y: 1 } , { x: 1, y: 1 } ],
  "4": [{ x: 0.7, y: 0 }, { x: 0, y: 0.7 }, { x: 1, y: 0.7 }, { x: 0.7, y: 0 }, { x: 0.7, y: 1 }],
  "5": [{ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0.5 }, { x: 1, y: 0.6 }, { x: 0, y: 1 }],
  "6": [{ x: 0.9, y: 0 }, { x: 0.2, y: 0.5 }, { x: 0, y: 1 }, { x: 0.6, y: 1 }, { x: 1, y: 0.6 }, { x: 0.2, y: 0.5 }],
  "7": [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0.3, y: 1 }],
  "8": [{ x: 0.5, y: 0.5 }, { x: 0.2, y: 0 }, { x: 0.8, y: 0 }, { x: 0.5, y: 0.5 }, { x: 0.2, y: 1 }, { x: 0.8, y: 1 }, { x: 0.5, y: 0.5 }],
  "9": [{ x: 0.8, y: 0.5 }, { x: 0.1, y: 0.4 }, { x: 0.3, y: 0 }, { x: 0.9, y: 0 }, { x: 0.1, y: 1 }],
};

const TEMPLATE_HISTOGRAMS: [string, number[]][] = Object.entries(DIGIT_TEMPLATES).map(([digit, points]) => [
  digit,
  directionHistogram(points),
]);

function histogramDistance(a: number[], b: number[]): number {
  return Math.sqrt(a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0));
}

export class LocalDigitRecognizer implements HandwritingRecognizer {
  private readonly confidenceThreshold = 0.35;

  async recognize(strokes: Stroke[]): Promise<string | null> {
    const points = strokes.flatMap((s) => s.points);
    if (points.length < 2) return null;

    const histogram = directionHistogram(points);
    let best: { digit: string; distance: number } | null = null;
    for (const [digit, template] of TEMPLATE_HISTOGRAMS) {
      const distance = histogramDistance(histogram, template);
      if (!best || distance < best.distance) best = { digit, distance };
    }

    if (!best || best.distance > this.confidenceThreshold) return null;
    return best.digit;
  }
}

export function getDefaultRecognizer(): HandwritingRecognizer {
  return new LocalDigitRecognizer();
}
