// Tasting notes plus the editable radar, in three steps like Caffalyst's cup log: Notes (one layer each),
// Cup (sliders for the cup-wide axes every note shares), Shape (sliders per note). The chart above is the live
// preview and its points still drag. An AI bag fill (Beans) may hand in a starting chart and colours.
import { useEffect, useRef, useState } from "react";
import { ArrowRight, PencilSimple, Plus, Shuffle, Trash } from "@phosphor-icons/react";
import { DEFAULT_TRACE, cleanLayers, splitNotes, type AxisDef, type Flavour, type Layer, type Trace, type Values } from "../calc.ts";
import { ink, noteColour } from "../palette.ts";
import { useApp } from "../ctx.ts";
import { Button, IconButton, Segmented } from "../ui.tsx";
import AxesEditor from "./AxesEditor.tsx";
import Aura from "./Aura.tsx";
import SipTrace from "./SipTrace.tsx";
import ColourPicker from "./ColourPicker.tsx";
import NoteChips from "./NoteChips.tsx";
import Radar from "./Radar.tsx";

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const low = (s: string) => s.trim().toLowerCase();

/** Starter layer: 5 on an axis whose label matches the note, 2 elsewhere; no match = 3 everywhere. */
function starter(note: string, axes: AxisDef[], first?: Layer): Layer {
  const nw = words(note);
  const hit = axes.find((a) => words(a.label).some((w) => nw.some((x) => x.includes(w) || w.includes(x))));
  const v: Values = {};
  for (const a of axes) v[a.key] = hit ? (a === hit ? 5 : 2) : 3;
  // Shared (cup-wide) axes start where the other notes already are.
  if (first) for (const a of axes) if (a.shared) v[a.key] = first.v[a.key] ?? v[a.key];
  return { note: note.slice(0, 40), color: noteColour(note), v };
}

/** One layer per note in the text, keeping the values and colour of notes that already had a layer. */
export function syncLayers(text: string, layers: Layer[], axes: AxisDef[]): Layer[] {
  const have = new Map(layers.map((l) => [low(l.note), l]));
  return splitNotes(text).reduce<Layer[]>((acc, n) => [...acc, have.get(low(n)) ?? starter(n, axes, acc[0] ?? layers[0])], []);
}

type Step = "notes" | "cup" | "shape" | "trace";
const STEPS: [Step, string][] = [["notes", "1 Notes"], ["cup", "2 Cup"], ["shape", "3 Shape"], ["trace", "4 Trace"]];
const NEXT: Partial<Record<Step, [Step, string]>> = { notes: ["cup", "Set the cup"], cup: ["shape", "Shape each note"], shape: ["trace", "Trace the sip"] };
// Caffalyst's words for the two trace sliders.
const word = (v: number, w: string[]) => w[v < 0.25 ? 0 : v < 0.6 ? 1 : v < 0.85 ? 2 : 3];
const AFTER = ["Short", "Present", "Lingering", "Endless"];
const FUNK = ["Tame", "Playful", "Funky", "Feral"];

/** One axis as a 0 to 10 slider in half steps, tinted with the axis colour. Native range: arrows, Home, End, PageUp/Down. */
function AxisSlider({ axis, value, onChange, disabled }: { axis: AxisDef; value: number; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <label className="axis-slider">
      <span className="row" style={{ justifyContent: "space-between" }}>
        <span className="row" style={{ gap: 6 }}><span className="swatch" style={{ background: ink(axis.color) }} />{axis.label}</span>
        <span className="num muted">{value}</span>
      </span>
      <input type="range" min={0} max={10} step={0.5} value={value} disabled={disabled} aria-label={axis.label}
        style={{ accentColor: ink(axis.color) }} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

export default function FlavourEditor({ notes, onNotes, value, onChange, template, label = "Tasting notes", start }: {
  notes: string; onNotes: (s: string) => void;
  value: Flavour; onChange: (f: Flavour) => void;
  template: AxisDef[];
  label?: string;
  /** Opened from the coffee page's chart: "add" opens the Notes step ready to type, "edit" the Shape step on the first note. */
  start?: "add" | "edit";
}) {
  const { notify } = useApp();
  const [editAxes, setEditAxes] = useState(false);
  const { axes, layers } = value;
  const [step, setStep] = useState<Step>(start === "edit" && layers.length ? "shape" : "notes");
  const [sel, setSel] = useState<number | null>(start === "edit" && layers.length ? 0 : null);
  const cur = sel != null ? layers[sel] : undefined;
  const shared = axes.filter((a) => a.shared);
  const own = axes.filter((a) => !a.shared);

  const setLayers = (next: Layer[]) => onChange({ ...value, layers: next });
  const setAxes = (next: AxisDef[]) => {
    // An axis just linked takes the first note's value on every note, so the layers agree.
    const linked = next.filter((a) => a.shared && !axes.find((b) => b.key === a.key)?.shared).map((a) => a.key);
    const base = cleanLayers(layers, next);
    if (!linked.length || !base.length) return onChange({ ...value, axes: next, layers: base });
    onChange({ ...value, axes: next, layers: base.map((l) => ({ ...l, v: { ...l.v, ...Object.fromEntries(linked.map((k) => [k, base[0].v[k]])) } })) });
  };
  // Notes are kept as layers; the plain-text notes column is derived from them.
  const commit = (next: Layer[]) => {
    onNotes(next.map((l) => l.note.trim()).filter(Boolean).join(", "));
    onChange({ ...value, layers: next });
  };

  // Older records stored notes as text only: turn them into layers once.
  useEffect(() => {
    if (!layers.length && notes.trim()) onChange({ ...value, layers: syncLayers(notes, [], axes) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (start) root.current?.scrollIntoView({ block: "start" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = (s: Step) => {
    setStep(s);
    if (s === "shape" && (sel == null || !layers[sel]) && layers.length) setSel(0);
  };

  const [draft, setDraft] = useState("");
  const addDraft = () => {
    const have = new Set(layers.map((l) => low(l.note)));
    const fresh = splitNotes(draft).filter((n) => !have.has(low(n)) && have.add(low(n)));
    setDraft("");
    if (!fresh.length) return;
    const next = fresh.reduce((acc, n) => [...acc, starter(n, axes, acc[0])], layers).slice(0, 12);
    if (layers.length + fresh.length > 12) notify("Up to 12 notes per coffee.", "info");
    commit(next);
  };
  const patch = (at: number, p: Partial<Layer>) => {
    const next = layers.map((l, i) => (i === at ? { ...l, ...p } : l));
    if (p.note != null) commit(next); else setLayers(next);
  };
  const remove = (at: number) => {
    commit(layers.filter((_, i) => i !== at));
    setSel(null);
  };
  // Cup-wide axes move every note together.
  const setShared = (key: string, v: number) => setLayers(layers.map((l) => ({ ...l, v: { ...l.v, [key]: v } })));
  const setOwn = (key: string, v: number) => sel != null && patch(sel, { v: { ...layers[sel].v, [key]: v } });

  const trace = value.trace ?? DEFAULT_TRACE;
  const setTrace = (t: Trace) => onChange({ ...value, trace: t });
  const next = NEXT[step];
  return (
    <div className="stack" ref={root}>
      <span className="label">{label}</span>
      {/* The trace bends the Aura, so that step previews the Aura; the others show the spider chart being built. */}
      {step === "trace" && layers.length
        ? <div style={{ display: "grid", placeItems: "center" }} role="img" aria-label={`${label} aura`}><Aura axes={axes} layers={layers} trace={value.trace} size={300} animate={false} /></div>
        : <Radar axes={axes} layers={layers} onChange={setLayers} selected={step === "shape" && cur ? sel : null}
          onSelect={(i) => { setSel(i); if (i != null) setStep("shape"); }} title={`${label} radar`} legend={false} emptyText="" />}
      <Segmented label="Steps" value={step} options={STEPS} onChange={go} full />

      {step === "notes" && <>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>Type each note you taste. Each one becomes its own layer on the chart, up to 12.</p>
        <div className="inline">
          <input
            className="input" value={draft} aria-label="New note" autoFocus={start === "add"} maxLength={200}
            placeholder={layers.length ? "Another note" : "For example blueberry, jasmine"} disabled={layers.length >= 12}
            onChange={(e) => setDraft(e.target.value)}
            // Leaving the box adds what was typed, so tapping Next or Save never loses a note.
            onBlur={() => { if (draft.trim()) addDraft(); }}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); addDraft(); }
              if (e.key === "Escape" && draft) { e.stopPropagation(); setDraft(""); }
            }}
          />
          <IconButton icon={Plus} label="Add note" tipAlign="end" disabled={!draft.trim() || layers.length >= 12} onClick={addDraft} />
        </div>
        {layers.map((l, i) => (
          <div className="note-row" key={i}>
            <ColourPicker value={l.color} label={`${l.note || "Note"} colour`} onChange={(color) => patch(i, { color })} />
            <input className="input" value={l.note} maxLength={40} aria-label={`Note ${i + 1} name`}
              onChange={(e) => patch(i, { note: e.target.value.slice(0, 40) })} />
            <IconButton icon={Trash} label={`Remove ${l.note || "note"}`} tipAlign="end" onClick={() => remove(i)} />
          </div>
        ))}
      </>}

      {step === "cup" && <>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          {!layers.length ? "Add a note first." : shared.length ? "These describe the whole cup, so every note shares them."
            : "No cup-wide axes yet. Link one in Edit axes to set it once for every note."}
        </p>
        {shared.map((a) => <AxisSlider key={a.key} axis={a} value={layers[0]?.v[a.key] ?? 0} disabled={!layers.length} onChange={(v) => setShared(a.key, v)} />)}
      </>}

      {step === "shape" && <>
        {!layers.length ? <p className="muted" style={{ fontSize: 13, margin: 0 }}>Add a note first.</p> : <>
          <NoteChips layers={layers} active={cur ? sel : null} onTap={(i) => setSel(i ?? sel)} />
          {cur && <>
            <p className="muted" style={{ fontSize: 13, margin: 0 }}>Slide, or drag the points on the chart, to show which way {cur.note || "this note"} leans.</p>
            {own.map((a) => <AxisSlider key={a.key} axis={a} value={cur.v[a.key] ?? 0} onChange={(v) => setOwn(a.key, v)} />)}
          </>}
        </>}
      </>}

      {step === "trace" && <>
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>
          Drag each sip, up for intensity and across for timing, by how the flavour changes as it cools. The trace bends the Aura's outline.
        </p>
        <SipTrace trace={trace} onChange={setTrace} />
        <label className="axis-slider">
          <span className="row" style={{ justifyContent: "space-between" }}><span>Aftertaste <span className="muted">pulls the base down</span></span><span className="muted">{word(trace.after, AFTER)}</span></span>
          <input type="range" min={0} max={1} step={0.05} value={trace.after} aria-label="Aftertaste" aria-valuetext={word(trace.after, AFTER)}
            onChange={(e) => setTrace({ ...trace, after: Number(e.target.value) })} />
        </label>
        <label className="axis-slider">
          <span className="row" style={{ justifyContent: "space-between" }}><span>Funkiness <span className="muted">changes the silhouette</span></span><span className="muted">{word(trace.funk, FUNK)}</span></span>
          <input type="range" min={0} max={1} step={0.05} value={trace.funk} aria-label="Funkiness" aria-valuetext={word(trace.funk, FUNK)}
            onChange={(e) => setTrace({ ...trace, funk: Number(e.target.value) })} />
        </label>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <Button ghost icon={Shuffle} onClick={() => setTrace({ ...trace, seed: 1 + Math.floor(Math.random() * 9999) })}>Randomize</Button>
        </div>
      </>}

      <div className="row" style={{ justifyContent: "space-between" }}>
        <Button ghost icon={PencilSimple} onClick={() => setEditAxes(!editAxes)}>{editAxes ? "Hide axes" : "Edit axes"}</Button>
        {next && <Button onClick={() => go(next[0])}>{next[1]} <ArrowRight size={18} aria-hidden /></Button>}
      </div>
      {editAxes && <AxesEditor axes={axes} onChange={setAxes} template={template} />}
    </div>
  );
}
