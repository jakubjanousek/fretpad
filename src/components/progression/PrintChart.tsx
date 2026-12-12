"use client";

import { Printer, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Interval, Note, Chord as TonalChord } from "tonal";
import type { Theme } from "@/app/studio/SheetHeader";
import s from "@/app/studio/studio.module.css";
import { Button } from "@/components/ui/button";
import {
  ChordDiagram,
  type DiagramLabelMode,
} from "@/components/voicing/ChordDiagram";
import { useVoicingData } from "@/hooks/useVoicingData";
import {
  DOUBLE_MARKER_FRETS,
  FRET_MARKERS,
  getFretNotesForChord,
} from "@/lib/fretboard";
import { titleLimit, type Worksheet } from "@/lib/studioUrl";
import { parseChordSymbol } from "@/lib/theory/chords";
import { getTargetNotes } from "@/lib/theory/targetNotes";
import type {
  Chord,
  GuitarVoicing,
  MaxFrets,
  Progression,
  TargetNoteMode,
} from "@/lib/types";
import { STANDARD_TUNING } from "@/lib/types";
import { useAppStore } from "@/state/useAppStore";
import "./print.css";

type Layout = NonNullable<Worksheet["layout"]>;
interface ChartProps {
  tempo: number;
  title: string;
  task?: string;
  progression: Progression;
  layout: Layout;
  columns: number;
  labels: DiagramLabelMode;
  notes: boolean;
  group: boolean;
  frets: MaxFrets;
  show: TargetNoteMode;
  path?: (GuitarVoicing | undefined)[];
}

function chordKey(chord: Chord) {
  // Strip only a slash bass so extensions (including 6/9) retain their number.
  const symbol = chord.bassNote
    ? chord.symbol.slice(0, chord.symbol.lastIndexOf("/"))
    : chord.symbol;
  const intervals = TonalChord.get(symbol).intervals;
  return chord.notes.map((note, i) => {
    const { num, alt } = Interval.get(intervals[i] ?? "");
    const degree =
      (alt < 0 ? "♭" : "♯").repeat(Math.abs(alt ?? 0)) + (num ?? "");
    return { note, degree };
  });
}

function Neck({
  chord,
  labels,
  tones,
  frets: max,
  show: mode,
}: { chord: Chord; tones: ReturnType<typeof chordKey> } & Pick<
  ChartProps,
  "labels" | "frets" | "show"
>) {
  const frets = getFretNotesForChord(chord, {
    numFrets: max,
    includeScale: mode === "all",
    scaleName: chord.suggestedScales[0],
  });
  const targets = mode === "none" ? frets : getTargetNotes(mode, frets);
  const spelling = new Map(tones.map((t) => [Note.chroma(t.note), t]));
  // Keep the six strings and labels the same physical size for all ranges.
  const width = 576;
  const spacing = width / (max + 1);
  const center = (fret: number) => (fret + 0.5) * spacing;
  return (
    <svg
      viewBox={`-18 15 ${width + 19} 195`}
      className="print-neck"
      aria-label={`${chord.symbol} fretboard`}
    >
      <title>{chord.symbol} fretboard</title>
      {STANDARD_TUNING.map((name, i) => (
        <text key={6 - i} x={-15} y={(i + 1) * 30 + 4} fontSize={12}>
          {name}
        </text>
      ))}
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <path
          key={n}
          d={`M${center(0)} ${n * 30}H${width}`}
          stroke="#666"
          strokeWidth={0.45 + n * 0.1}
        />
      ))}
      {Array.from({ length: max + 1 }, (_, fret) => (
        <g key={fret}>
          <path
            d={`M${(fret + 1) * spacing} 30V180`}
            stroke="#777"
            strokeWidth={fret === 0 ? 3 : 0.6}
          />
          <text x={center(fret)} y={205} textAnchor="middle" fontSize="12">
            {fret}
          </text>
        </g>
      ))}
      {FRET_MARKERS.filter((fret) => fret <= max).map((fret) => {
        const double = DOUBLE_MARKER_FRETS.includes(fret);
        return (
          <g
            key={fret}
            aria-label={`${double ? "Double dot" : "Dot"} at fret ${fret}`}
            fill="#d0d0d0"
          >
            {(double ? [2.5, 4.5] : [3.5]).map((row) => (
              <circle key={row} cx={center(fret)} cy={row * 30} r={3.5} />
            ))}
          </g>
        );
      })}
      {targets.map((n) => {
        const tone = spelling.get(Note.chroma(n.note));
        const label =
          labels === "notes"
            ? (tone?.note ?? n.note)
            : (tone?.degree ?? n.interval.replace("b", "♭").replace("#", "♯"));
        return (
          <g
            key={`${n.string}-${n.fret}`}
            transform={`translate(${center(n.fret)} ${n.string * 30})`}
          >
            <circle
              r="11.5"
              stroke="black"
              fill={n.isRoot ? "black" : "white"}
            />
            <text
              fontSize={label.length > 2 ? 10.5 : 14}
              fontWeight="bold"
              textAnchor="middle"
              y={label.length > 2 ? 4 : 5}
              fill={n.isRoot ? "white" : "black"}
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function spellShape(shape: GuitarVoicing, chord: Chord): GuitarVoicing {
  const spelling = new Map(
    chord.notes.map((note) => [Note.chroma(note), note]),
  );
  return {
    ...shape,
    positions: shape.positions.map((p) => ({
      ...p,
      note: p.note ? (spelling.get(Note.chroma(p.note)) ?? p.note) : p.note,
    })),
  };
}

function rows<T>(items: T[], columns: number) {
  return Array.from({ length: Math.ceil(items.length / columns) }, (_, i) =>
    items.slice(i * columns, (i + 1) * columns),
  );
}

function Chart({
  tempo,
  title,
  task,
  progression,
  layout,
  columns,
  labels,
  notes,
  group,
  show,
  frets,
  path,
}: ChartProps) {
  const { bars, timeSignature } = progression;
  let index = 0;
  const measures = bars.map((bar, i) => ({
    number: i + 1,
    slots: bar.chords.map((c, j) => ({
      ...c,
      index: index++,
      position:
        bar.chords.length === 1
          ? String(i + 1)
          : `${i + 1}${String.fromCharCode(97 + j)}`,
    })),
  }));
  const occurrences = new Map<string, string[]>();
  const diagrams =
    layout === "neck"
      ? measures
          .flatMap((m) => m.slots)
          .filter((slot) => {
            const positions = occurrences.get(slot.chord) ?? [];
            positions.push(slot.position);
            occurrences.set(slot.chord, positions);
            return !group || positions.length === 1;
          })
      : [];
  return (
    <article className={`chart-paper ${notes ? "with-notes" : ""}`}>
      <header>
        <div>
          <small>
            FRETPAD　/　
            {layout === "chart"
              ? "CHORD CHART"
              : layout === "neck"
                ? "FRETBOARD"
                : "VOICINGS"}
          </small>
          <h2>{title || "Chord progression"}</h2>
        </div>
        <div>
          {tempo} BPM · {timeSignature.numerator}/{timeSignature.denominator}
          <br />
          {bars.length} {bars.length === 1 ? "bar" : "bars"}
        </div>
      </header>
      {task && <p className="worksheet-task">{task}</p>}
      {layout === "neck"
        ? diagrams.map((d) => {
            const chord = parseChordSymbol(d.chord);
            const tones = chord ? chordKey(chord) : [];
            return (
              <figure className="neck-row" key={d.index}>
                <figcaption>
                  <small>
                    {group ? occurrences.get(d.chord)?.join(", ") : d.position}
                  </small>
                  <strong>{d.chord}</strong>
                  <dl className="chord-key">
                    {tones.map(({ note, degree }) => (
                      <div key={degree}>
                        <dt>
                          {note.replaceAll("b", "♭").replaceAll("#", "♯")}
                        </dt>
                        <dd>{degree}</dd>
                      </div>
                    ))}
                  </dl>
                </figcaption>
                {chord && (
                  <Neck
                    chord={chord}
                    tones={tones}
                    labels={labels}
                    frets={frets}
                    show={show}
                  />
                )}
              </figure>
            );
          })
        : rows(measures, columns).map((row) => (
            <ol
              key={row[0]?.number}
              className="music-row"
              style={{
                gridTemplateColumns: `repeat(${columns},minmax(0,1fr))`,
              }}
            >
              {row.map((m) => (
                <li key={m.number}>
                  <small>{m.number}</small>
                  <div
                    className="measure"
                    style={{
                      gridTemplateColumns: m.slots
                        .map((s) => `${s.beats}fr`)
                        .join(" "),
                    }}
                  >
                    {m.slots.map((slot) => {
                      const shape = path?.[slot.index];
                      const chord =
                        layout === "voicings"
                          ? parseChordSymbol(slot.chord)
                          : null;
                      return (
                        <div key={slot.index} className="symbol">
                          <span
                            style={{
                              fontSize: `min(1.65rem,${Math.min(44, 150 / slot.chord.length)}cqw)`,
                            }}
                          >
                            {slot.chord}
                          </span>
                          {layout === "voicings" && (
                            <figure>
                              {shape && chord ? (
                                <ChordDiagram
                                  voicing={spellShape(shape, chord)}
                                  guideTones={chord.guideTones}
                                  root={chord.root}
                                  labelMode={labels}
                                />
                              ) : (
                                <small>No shape</small>
                              )}
                            </figure>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </li>
              ))}
            </ol>
          ))}
    </article>
  );
}

function AutomaticVoicings(props: ChartProps) {
  const { path } = useVoicingData(props.progression);
  return <Chart {...props} path={path} />;
}

export interface PrintProps {
  open: boolean;
  onClose: () => void;
  path?: (GuitarVoicing | undefined)[];
  initialLabels?: DiagramLabelMode;
  studio?: {
    progression: Progression;
    tempo: number;
    layout: Layout;
    theme?: Theme;
    name: string;
    onName: (name: string) => void;
    task: string;
    sheet: Worksheet;
    onSheet: (sheet: Worksheet) => void;
  };
}
export function PrintChart({
  open,
  onClose,
  path,
  initialLabels = "notes",
  studio,
}: PrintProps) {
  const progression = useAppStore((s) => studio?.progression ?? s.progression);
  const tempo = useAppStore((s) => studio?.tempo ?? s.tempo);
  const defaultTitle = studio?.name || progression.name;
  const [localTitle, setTitle] = useState(defaultTitle);
  const title = open ? localTitle : defaultTitle;
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // The browser snapshots the DOM as soon as beforeprint returns.
    if (open) return;
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, [open]);
  const defaultLayout = studio?.layout ?? (path ? "voicings" : "chart");
  const [localSheet, setLocalSheet] = useState<Worksheet>({});
  const sheet = studio?.sheet ?? (open ? localSheet : {});
  const update = (patch: Worksheet) =>
    (studio?.onSheet ?? setLocalSheet)({ ...sheet, ...patch });
  const {
    layout = defaultLayout,
    columns = layout === "chart" ? 4 : 2,
    labels = initialLabels,
    notes = false,
    group = false,
    frets: range,
    show: override,
  } = sheet;
  const practiceFrets = useAppStore((s) => (studio ? 12 : s.maxFrets));
  const target = useAppStore((s) => s.targetNoteMode);
  const scales = useAppStore((s) => s.showScaleTones);

  const show =
    override ??
    (studio
      ? "chord-tones"
      : target === "root" || target === "root-and-guides"
        ? target
        : scales && (target === "none" || target === "all")
          ? "all"
          : "chord-tones");
  const props = {
    title,
    task: studio?.task,
    tempo,
    progression,
    layout,
    columns,
    labels,
    notes,
    group,
    path,
    frets: range ?? practiceFrets,
    show,
  };
  if (!open && !printing) return null;
  if (!open)
    return createPortal(
      <div className="print-only">
        <Chart {...props} />
      </div>,
      document.body,
    );
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          className={`print-preview ${s.palette}`}
          data-theme={studio ? studio.theme : "dark"}
          aria-describedby={undefined}
        >
          <section className="print-options">
            <div className="flex items-center justify-between">
              <Dialog.Title className="font-semibold text-lg">
                Print chart
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Close preview"
                >
                  <X />
                </Button>
              </Dialog.Close>
            </div>
            <label>
              Title
              <input
                type="text"
                value={title}
                maxLength={studio ? titleLimit : undefined}
                onChange={(e) => {
                  setTitle(e.target.value);
                  studio?.onName(e.target.value.trim());
                }}
                placeholder="Chord progression"
              />
            </label>
            <label>
              Layout
              <select
                aria-label="Layout"
                value={layout}
                onChange={(e) => {
                  const value = e.target.value as Layout;
                  update({ layout: value, columns: undefined });
                }}
              >
                <option value="chart">Chord chart</option>
                <option value="voicings">Guitar voicings</option>
                <option value="neck">Fretboard</option>
              </select>
            </label>
            {layout !== "neck" && (
              <label>
                Bars per row
                <select
                  value={columns}
                  onChange={(e) =>
                    update({ columns: e.target.value === "4" ? 4 : 2 })
                  }
                >
                  <option>2</option>
                  <option>4</option>
                </select>
              </label>
            )}
            {layout !== "chart" && (
              <label>
                Labels
                <select
                  value={labels}
                  onChange={(e) =>
                    update({ labels: e.target.value as DiagramLabelMode })
                  }
                >
                  <option value="notes">Notes</option>
                  <option value="intervals">
                    {layout === "neck" ? "Interval numbers" : "Intervals"}
                  </option>
                </select>
              </label>
            )}
            {layout === "neck" && (
              <>
                <label>
                  Show
                  <select
                    value={show}
                    onChange={(e) =>
                      update({ show: e.target.value as Worksheet["show"] })
                    }
                  >
                    <option value="chord-tones">Chord tones</option>
                    <option value="root-and-guides">Roots &amp; guides</option>
                    <option value="root">Roots only</option>
                    <option value="all">Chord + scale</option>
                  </select>
                </label>
                <label>
                  Frets
                  <select
                    value={range ?? practiceFrets}
                    onChange={(e) =>
                      update({ frets: Number(e.target.value) as MaxFrets })
                    }
                  >
                    <option>12</option>
                    <option>15</option>
                    <option>17</option>
                  </select>
                </label>
              </>
            )}
            {layout === "neck" && (
              <label>
                <input
                  type="checkbox"
                  checked={group}
                  onChange={(e) => update({ group: e.target.checked })}
                />{" "}
                Group repeated chords
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={notes}
                onChange={(e) => update({ notes: e.target.checked })}
              />{" "}
              Space for notes
            </label>
            <Button onClick={() => window.print()} className="print-submit">
              <Printer />
              Print / Save PDF
            </Button>
            <p>Choose A4 or Letter in the print dialog.</p>
          </section>
          <div className="paper-scroll">
            {layout === "voicings" && !path ? (
              <AutomaticVoicings {...props} />
            ) : (
              <Chart {...props} />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
