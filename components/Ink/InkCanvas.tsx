"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getStroke } from "perfect-freehand";
import type { Editor } from "@tiptap/react";
import * as Y from "yjs";

import { recognizeStroke, recognizeGrid, type Point, type Stroke, type RecognizedShape } from "./shapeRecognizer";
import { getDefaultRecognizer } from "./handwriting";

type InkPoint = [number, number, number]; // x, y, pressure

interface InkStroke {
  id: string;
  points: InkPoint[];
  color: string;
}

const STROKE_OPTIONS = {
  size: 3,
  thinning: 0.6,
  smoothing: 0.5,
  streamline: 0.5,
};

function toSvgPath(stroke: number[][]): string {
  if (!stroke.length) return "";
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...stroke[0], "Q"] as (string | number)[]
  );
  return d.join(" ") + " Z";
}

function shapeToSvg(shape: RecognizedShape, strokeColor: string): string | null {
  const stroke = `stroke="${strokeColor}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  switch (shape.kind) {
    case "line":
      return `<line x1="${shape.from.x}" y1="${shape.from.y}" x2="${shape.to.x}" y2="${shape.to.y}" ${stroke}/>`;
    case "arrow": {
      const angle = Math.atan2(shape.to.y - shape.from.y, shape.to.x - shape.from.x);
      const headLen = 14;
      const a1 = angle + Math.PI - 0.4;
      const a2 = angle + Math.PI + 0.4;
      const hx1 = shape.to.x + headLen * Math.cos(a1);
      const hy1 = shape.to.y + headLen * Math.sin(a1);
      const hx2 = shape.to.x + headLen * Math.cos(a2);
      const hy2 = shape.to.y + headLen * Math.sin(a2);
      return `<line x1="${shape.from.x}" y1="${shape.from.y}" x2="${shape.to.x}" y2="${shape.to.y}" ${stroke}/>
        <line x1="${shape.to.x}" y1="${shape.to.y}" x2="${hx1}" y2="${hy1}" ${stroke}/>
        <line x1="${shape.to.x}" y1="${shape.to.y}" x2="${hx2}" y2="${hy2}" ${stroke}/>`;
    }
    case "rectangle":
      return `<rect x="${shape.x}" y="${shape.y}" width="${shape.width}" height="${shape.height}" rx="2" ${stroke}/>`;
    case "ellipse":
      return `<ellipse cx="${shape.cx}" cy="${shape.cy}" rx="${shape.rx}" ry="${shape.ry}" ${stroke}/>`;
    case "triangle":
      return `<polygon points="${shape.points.map((p) => `${p.x},${p.y}`).join(" ")}" ${stroke}/>`;
    default:
      return null;
  }
}

export interface InkCanvasProps {
  doc: Y.Doc;
  editor: Editor | null;
  visible: boolean;
}

export function InkCanvas({ doc, editor, visible }: InkCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [currentPoints, setCurrentPoints] = useState<InkPoint[]>([]);
  const drawingId = useRef<string | null>(null);
  const [status, setStatus] = useState<string>("");

  const yStrokes = doc.getArray<InkStroke>("ink-strokes");

  useEffect(() => {
    const sync = () => setStrokes(yStrokes.toArray());
    sync();
    yStrokes.observe(sync);
    return () => yStrokes.unobserve(sync);
  }, [yStrokes]);

  const handlePointerDown = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (!visible) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    drawingId.current = crypto.randomUUID();
    const rect = svgRef.current!.getBoundingClientRect();
    setCurrentPoints([[e.clientX - rect.left, e.clientY - rect.top, e.pressure || 0.5]]);
  }, [visible]);

  const handlePointerMove = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    if (!drawingId.current) return;
    const rect = svgRef.current!.getBoundingClientRect();
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    setCurrentPoints((prev) => [
      ...prev,
      ...events.map((ev) => [ev.clientX - rect.left, ev.clientY - rect.top, ev.pressure || 0.5] as InkPoint),
    ]);
  }, []);

  const handlePointerUp = useCallback(() => {
    if (!drawingId.current || currentPoints.length < 2) {
      drawingId.current = null;
      setCurrentPoints([]);
      return;
    }
    const stroke: InkStroke = { id: drawingId.current, points: currentPoints, color: "#202124" };
    yStrokes.push([stroke]);
    drawingId.current = null;
    setCurrentPoints([]);
  }, [currentPoints, yStrokes]);

  const clear = useCallback(() => {
    doc.transact(() => {
      yStrokes.delete(0, yStrokes.length);
    });
  }, [doc, yStrokes]);

  const recentStrokesAsInput = useCallback(
    (count: number): Stroke[] =>
      strokes.slice(-count).map((s) => ({ points: s.points.map(([x, y]) => ({ x, y } as Point)) })),
    [strokes]
  );

  const recognizeAndInsertShape = useCallback(() => {
    if (strokes.length === 0) return;

    // Try a multi-stroke table/grid first (several recent lines forming a grid).
    const grid = recognizeGrid(recentStrokesAsInput(Math.min(8, strokes.length)));
    if (grid && grid.kind === "table") {
      editor?.chain().focus().insertTable({ rows: grid.rows, cols: grid.cols, withHeaderRow: false }).run();
      clear();
      setStatus(`Tableau ${grid.rows}×${grid.cols} inséré depuis le croquis.`);
      return;
    }

    const last = strokes[strokes.length - 1];
    const shape = recognizeStroke({ points: last.points.map(([x, y]) => ({ x, y })) });
    const svgInner = shapeToSvg(shape, last.color);
    if (!svgInner) {
      setStatus("Forme non reconnue — réessayez un trait plus net.");
      return;
    }

    const bbox = { width: 300, height: 200 };
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bbox.width}" height="${bbox.height}" viewBox="0 0 ${bbox.width} ${bbox.height}">${svgInner}</svg>`;
    const dataUrl = `data:image/svg+xml;base64,${btoa(svg)}`;
    editor?.chain().focus().setImage({ src: dataUrl, alt: `forme: ${shape.kind}` }).run();

    doc.transact(() => {
      yStrokes.delete(yStrokes.length - 1, 1);
    });
    setStatus(`Forme "${shape.kind}" nettoyée et insérée dans le document.`);
  }, [strokes, recentStrokesAsInput, editor, doc, yStrokes]);

  const convertHandwritingToText = useCallback(async () => {
    if (strokes.length === 0) return;
    const recognizer = getDefaultRecognizer();
    const last = strokes[strokes.length - 1];
    const text = await recognizer.recognize([{ points: last.points.map(([x, y]) => ({ x, y })) }]);
    if (!text) {
      setStatus("Écriture non reconnue par le moteur local (chiffres uniquement). Sur iPad/Safari, écrivez directement dans le texte : Scribble convertit nativement.");
      return;
    }
    editor?.chain().focus().insertContent(text).run();
    doc.transact(() => {
      yStrokes.delete(yStrokes.length - 1, 1);
    });
    setStatus(`"${text}" reconnu et inséré.`);
  }, [strokes, editor, doc, yStrokes]);

  if (!visible) return null;

  return (
    <div className="absolute inset-0 z-20 flex flex-col">
      <div className="flex items-center gap-2 bg-white/95 px-3 py-1.5 text-xs shadow-sm">
        <span className="font-medium text-gray-700">Mode encre (Apple Pencil)</span>
        <button className="rounded border px-2 py-1 hover:bg-gray-100" onClick={recognizeAndInsertShape}>
          Reconnaître la forme / tableau
        </button>
        <button className="rounded border px-2 py-1 hover:bg-gray-100" onClick={convertHandwritingToText}>
          Convertir en texte (local)
        </button>
        <button className="rounded border px-2 py-1 hover:bg-gray-100" onClick={clear}>
          Effacer
        </button>
        {status && <span className="text-gray-500">{status}</span>}
      </div>
      <svg
        ref={svgRef}
        className="flex-1 touch-none bg-transparent"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ cursor: "crosshair" }}
      >
        {strokes.map((s) => (
          <path key={s.id} d={toSvgPath(getStroke(s.points, STROKE_OPTIONS))} fill={s.color} />
        ))}
        {currentPoints.length > 1 && (
          <path d={toSvgPath(getStroke(currentPoints, STROKE_OPTIONS))} fill="#202124" />
        )}
      </svg>
    </div>
  );
}
