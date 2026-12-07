// Caffalyst-style trace: drag each sip up for intensity and across for timing as the cup cools.
// Pointer drag (mouse and touch), Esc cancels a drag, and each sip is a keyboard slider:
// Up/Down (PageUp/PageDown for bigger steps) intensity, Left/Right timing, Home/End none/full.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Trace } from "../calc.ts";

const X0 = 34, X1 = 306, Y0 = 130, Y1 = 22; // plot box in view-box units
const px = (t: number) => X0 + t * (X1 - X0);
const py = (v: number) => Y0 - v * (Y0 - Y1);
const NAMES = ["First sip", "Mid sip", "Last sip"];
const r2 = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 100) / 100;

export default function SipTrace({ trace, onChange }: { trace: Trace; onChange: (t: Trace) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; id: number; from: Trace } | null>(null);
  const [focus, setFocus] = useState<number | null>(null);
  const s = trace.sips;

  // A sip keeps its place in time: never before the one before it or after the one after it.
  const move = (i: number, t: number, v: number) => {
    const lo = i ? s[i - 1].t : 0, hi = i < 2 ? s[i + 1].t : 1;
    onChange({ ...trace, sips: s.map((x, j) => (j === i ? { t: r2(Math.max(lo, Math.min(hi, t))), v: r2(v) } : x)) });
  };
  const at = (e: PointerEvent) => {
    const m = svg.current?.getScreenCTM();
    return m ? new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()) : null;
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current, p = at(e);
    if (!d || d.id !== e.pointerId || !p) return;
    move(d.i, (p.x - X0) / (X1 - X0), (Y0 - p.y) / (Y0 - Y1));
  };
  const end = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== e.pointerId) return;
    if (e.type === "pointercancel") onChange(drag.current.from); // the system took the touch: put the sip back
    drag.current = null;
  };
  const key = (i: number) => (e: KeyboardEvent) => {
    if (e.key === "Escape" && drag.current) { e.stopPropagation(); onChange(drag.current.from); drag.current = null; return; }
    const d = { ArrowUp: [0, 0.05], ArrowDown: [0, -0.05], ArrowRight: [0.05, 0], ArrowLeft: [-0.05, 0], PageUp: [0, 0.2], PageDown: [0, -0.2] }[e.key];
    if (e.key === "Home" || e.key === "End") { e.preventDefault(); return move(i, s[i].t, e.key === "End" ? 1 : 0); }
    if (!d) return;
    e.preventDefault();
    move(i, s[i].t + d[0], s[i].v + d[1]);
  };

  // Curve through the sips, flat before the first and after the last, as a smooth cubic.
  const pts = [[X0, py(s[0].v)], ...s.map((x) => [px(x.t), py(x.v)]), [X1, py(s[2].v)]];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const mx = (a[0] + b[0]) / 2;
    d += `C${mx},${a[1]} ${mx},${b[1]} ${b[0]},${b[1]}`;
  }

  return (
    <svg ref={svg} viewBox="0 0 320 162" role="group" aria-label="Sip trace" style={{ width: "100%", height: "auto", display: "block", touchAction: "none", userSelect: "none", fontFamily: "var(--mono)" }}
      onPointerMove={onMove} onPointerUp={end} onPointerCancel={end}>
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <line x1={X0} x2={X1} y1={py(v)} y2={py(v)} stroke="var(--border-soft)" />
          <text x={X0 - 6} y={py(v) + 3} textAnchor="end" fontSize={8} fill="var(--text)">{v * 100}%</text>
        </g>
      ))}
      <path d={`${d}L${X1},${Y0}L${X0},${Y0}Z`} fill="var(--text)" opacity={0.08} />
      <path d={d} fill="none" stroke="var(--text-strong)" strokeWidth={1.5} />
      {["Hot", "Warm", "Cool"].map((t, i) => <text key={t} x={px(i / 2)} y={Y0 + 14} textAnchor="middle" fontSize={8} fill="var(--text)">{t}</text>)}
      <text x={(X0 + X1) / 2} y={Y0 + 28} textAnchor="middle" fontSize={8} fill="var(--text)">Time</text>
      {s.map((x, i) => (
        <g key={i} tabIndex={0} role="slider" aria-label={`${NAMES[i]} intensity`} aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={Math.round(x.v * 100)} aria-valuetext={`${Math.round(x.v * 100)}%, ${Math.round(x.t * 100)}% of the way to cool`}
          style={{ cursor: "grab", outline: "none" }} onKeyDown={key(i)} onFocus={() => setFocus(i)} onBlur={() => setFocus((f) => (f === i ? null : f))}
          onPointerDown={(e) => {
            (e.currentTarget as SVGGElement).focus();
            svg.current?.setPointerCapture(e.pointerId);
            drag.current = { i, id: e.pointerId, from: trace };
          }}>
          <circle cx={px(x.t)} cy={py(x.v)} r={22} fill="transparent" />
          <circle cx={px(x.t)} cy={py(x.v)} r={7} fill="var(--bg)" stroke="var(--text-strong)" strokeWidth={1.5} />
          <text x={px(x.t)} y={py(x.v) - 11} textAnchor="middle" fontSize={8} fill="var(--text-strong)">{Math.round(x.v * 100)}%</text>
          {focus === i && <rect x={px(x.t) - 11} y={py(x.v) - 11} width={22} height={22} fill="none" stroke="var(--focus)" strokeWidth={2} />}
        </g>
      ))}
    </svg>
  );
}
