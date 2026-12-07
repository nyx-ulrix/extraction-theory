// Aura: the cup drawn the way Caffalyst draws it. Notes become glowing rings from the core (first note) to the rim
// (last note), each as wide as its share of the cup. The cup's own axes set the rest: bitterness darkens the core,
// sweetness lightens the ring around it, body sets the size, acidity ripples the edge and clarity sharpens the rings.
// The outline follows the spider chart's profile, bent by the trace (sips, aftertaste, funkiness).
import { useId } from "react";
import { profile, traceBend, type AxisDef, type Layer, type Trace } from "../calc.ts";
import { ink } from "../palette.ts";
import { smooth, type Pt } from "./shape.ts";
import { useGrow } from "./grow.ts";

const N = 120; // outline samples
const R = 40; // rim radius in the 100-unit view box, before body and bends

/** 0 to 1 for the first axis whose key or label matches, else the fallback. */
function role(axes: AxisDef[], v: Record<string, number>, re: RegExp, fallback: number) {
  const a = axes.find((x) => re.test(`${x.key} ${x.label}`));
  return a ? (v[a.key] ?? 0) / 10 : fallback;
}
const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, "0")).join("")}`;
};

/** Profile radius at angle `a`: values eased between neighbouring axes, so the outline is soft, not a polygon. */
function profileAt(a: number, axes: AxisDef[], v: Record<string, number>) {
  const n = axes.length;
  const pos = ((a / (Math.PI * 2)) * n + n) % n;
  const i = Math.floor(pos), f = pos - i;
  const e = (1 - Math.cos(f * Math.PI)) / 2;
  const at = (k: number) => (v[axes[k % n].key] ?? 0) / 10;
  return at(i) * (1 - e) + at(i + 1) * e;
}

export default function Aura({ axes, layers, trace, size = 280, animate = true }: {
  axes: AxisDef[]; layers: Layer[]; trace?: Trace; size?: number; animate?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  const grow = useGrow(animate)(0, 0);
  if (!layers.length) return null;
  const v = profile(layers, axes);
  const bitter = role(axes, v, /bitter|roast/i, 0.3);
  const sweet = role(axes, v, /sweet/i, 0.5);
  const body = role(axes, v, /body|mouthfeel|weight/i, 0.5);
  const acid = role(axes, v, /acid|bright/i, 0.5);
  const clarity = role(axes, v, /clar|clean/i, 0.5);

  const scale = (0.72 + 0.28 * body) * grow;
  const ripple = 0.015 + 0.06 * acid;
  // Ripple and trace bends belong to the rim; inner rings soften towards a calm core, as in Caffalyst.
  const polar = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    return { a, base: R * scale * (0.62 + 0.38 * profileAt(a, axes, v)), wave: ripple * Math.sin(10 * a), bend: traceBend(a, trace) };
  });
  // Strong traces can stretch the outline to over twice its size: shrink the whole aura so the rim stays in the box.
  const fit = Math.min(1, 56 / Math.max(...polar.map(({ base, wave, bend }) => base * (1 + wave) * bend)));
  const ring = (k: number) => smooth(polar.map(({ a, base, wave, bend }) => {
    const r = base * fit * k * (1 + wave * k ** 4) * bend ** (k * k);
    return [Math.sin(a) * r, -Math.cos(a) * r] as Pt;
  }));

  // Each note's share: its own strength against the others, so a bold note gets a wider ring.
  const weight = layers.map((l) => Math.max(0.5, axes.reduce((s, a) => s + (l.v[a.key] ?? 0), 0)));
  const total = weight.reduce((s, w) => s + w, 0);
  const CORE = 0.3; // the core and sweetness ring sit inside the first note
  let cum = CORE;
  const outer = weight.map((w) => (cum += ((1 - CORE) * w) / total));
  const blur = 0.8 + (1 - clarity) * 3; // clean cups get crisp bands, muddy ones melt together
  const rim = ink(layers[layers.length - 1].color);

  return (
    <svg viewBox="-60 -60 120 120" width={size} height={size} aria-hidden style={{ display: "block", flex: "none", maxWidth: "100%", height: "auto", overflow: "visible" }}>
      <defs>
        <filter id={`${id}b`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={blur} /></filter>
        <clipPath id={`${id}c`}><path d={ring(1)} /></clipPath>
      </defs>
      {/* Blur only inside: the bands blend into each other, but the outline stays crisp, as in Caffalyst.
          The rim is drawn sharp underneath so the blur never fades the edge. */}
      <path d={ring(1)} fill={rim} />
      <g clipPath={`url(#${id}c)`}><g filter={`url(#${id}b)`}>
        {layers.map((l, i) => ({ l, i })).reverse().map(({ l, i }) => <path key={i} d={ring(outer[i])} fill={ink(l.color)} />)}
        <path d={ring(CORE)} fill={mix("#D98C5A", "#F5EDE4", sweet)} />
        <circle r={R * scale * fit * 0.13} fill={mix("#E0B85A", "#2E211A", bitter)} />
      </g></g>
    </svg>
  );
}
