"use client";

import {
  ChevronDown,
  Minus,
  Pencil,
  Play,
  Plus,
  Printer,
  Square,
} from "lucide-react";
import posthog from "posthog-js";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { PrintChart } from "@/components/progression/PrintChart";
import { Button } from "@/components/ui/button";
import { type SoloPlayback, useAudioEngine } from "@/hooks/useAudioEngine";
import { toFlatChordIndex, useVoicingData } from "@/hooks/useVoicingData";
import { lateNightStyle } from "@/lib/audio/styles/lateNight";
import { savePractice } from "@/lib/lastPractice";
import {
  buildStudioUrl,
  parsePianoRhythm,
  type StudioExercise,
  type StudioView,
  studioViews,
  type Worksheet,
} from "@/lib/studioUrl";
import { transposeProgression } from "@/lib/theory/transpose";
import type { Progression } from "@/lib/types";
import { useAppStore } from "@/state/useAppStore";
import { ChartEditor } from "./ChartEditor";
import {
  chartPages,
  defaultChart,
  formatChart,
  guideLines,
  readChart,
  studioTitle,
} from "./chart";
import { ShareExercise } from "./ShareExercise";
import { SheetHeader } from "./SheetHeader";
import { SoloTips } from "./SoloTips";
import { StudioFeedback } from "./StudioFeedback";
import {
  type Approach,
  ideaCount,
  type LickNote,
  makeSolo,
  recommendScale,
} from "./solo";
import s from "./studio.module.css";
import {
  makeStudy,
  type StringPair,
  type StudyKey,
  spell,
  studyKeys,
} from "./study";
import { useAudition } from "./useAudition";
import { usePracticeSession } from "./usePracticeSession";
import {
  Fretboard,
  GuideLines,
  Score,
  Shapes,
  Stepper,
  soundShape,
} from "./Views";

const views = Object.keys(studioViews) as StudioView[];
const metronome = {
  enabled: false,
  volume: -12,
  accentDownbeat: true,
  countIn: 0,
} as const;
const noop = () => {};

export function Studio({
  initialExercise: initial = { view: "guide-lines" },
  initialTheme,
  initialEdit = false,
  resumed = false,
  initialChords = initial.chords,
}: {
  initialExercise?: StudioExercise;
  initialEdit?: boolean;
  resumed?: boolean;
  initialTheme?: "light" | "dark";
  initialChords?: string;
}) {
  const [original, setOriginal] = useState(() =>
    initialChords ? (readChart(initialChords).progression ?? null) : null,
  );
  const [shift, setShift] = useState(original ? (initial.shift ?? 0) : 0);
  const [details, setDetails] = useState({
    name: initial.name ?? "",
    task: initial.task ?? "",
  });
  const [sheet, setSheet] = useState<Worksheet>(initial.sheet ?? {});
  const [printOpen, setPrintOpen] = useState(false);
  const [editing, setEditing] = useState(
    initialEdit || (initialChords !== undefined && !original),
  );
  const [draft, setDraft] = useState(initialChords);
  const [theme, setTheme] = useState(initialTheme);
  const [view, setView] = useState(initial.view);
  const mode = studioViews[view];
  const [key, setKey] = useState<StudyKey>(initial.key ?? "C");
  const [voice, setVoice] = useState<0 | 1>(initial.voice ?? 0);
  const [pair, setPair] = useState<StringPair>(initial.pair ?? "EB");
  const [high, setHigh] = useState(initial.high ?? false);
  const [both, setBoth] = useState(initial.both ?? false);
  const [landing, setLanding] = useState(
    initial.landing ?? initial.view === "guide-lines",
  );
  const [comping, setComping] = useState(parsePianoRhythm(initial.comping));
  const [pianoMuted, setPianoMuted] = useState(initial.pianoMuted ?? false);
  const [approach, choose] = useState<Approach>("Melodic");
  const [idea, setIdea] = useState(0);
  const [run, setRun] = useState<"Listen" | "Practice">();
  const [responding, setResponding] = useState(false);
  const activeSolo = useRef<SoloPlayback | undefined>(undefined);
  const [tips, setTips] = useState(false);
  const [degrees, setDegrees] = useState(initial.degrees ?? false);
  const [tempo, setTempo] = useState(initial.tempo ?? 120);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);
  const [hearLine, setHearLine] = useState(initial.melody ?? false);
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<number, number>>(
    initial.choices ?? {},
  );
  const study = useMemo(() => makeStudy(key), [key]);
  const progression = useMemo(
    () =>
      original
        ? shift
          ? transposeProgression(original, shift)
          : original
        : study.progression,
    [original, shift, study],
  );
  // Keep the original symbols separate from the shift so reopening never transposes twice.
  const source = useMemo(
    () => (original ? formatChart(original) : undefined),
    [original],
  );
  const exercise = useMemo(
    () => ({
      ...details,
      view,
      key,
      chords: source,
      shift,
      tempo,
      degrees,
      voice,
      pair,
      high,
      both,
      landing,
      comping,
      pianoMuted,
      melody: hearLine,
      choices,
      sheet,
    }),
    [
      details,
      view,
      key,
      source,
      shift,
      tempo,
      degrees,
      voice,
      pair,
      high,
      both,
      landing,
      comping,
      pianoMuted,
      hearLine,
      choices,
      sheet,
    ],
  );
  useEffect(() => {
    if (editing) return;
    const url = buildStudioUrl(exercise);
    if (window.location.pathname + window.location.search !== url) {
      window.history.replaceState(null, "", url);
    }
    document.title = studioTitle(progression, details.name, tempo);
  }, [editing, exercise, progression, details.name, tempo]);

  useEffect(() => {
    if (playing && run !== "Listen") savePractice(exercise);
  }, [playing, run, exercise]);

  const { chords, path, voicingsPerChord } = useVoicingData(progression);
  const lines = useMemo(
    () => guideLines(chords, pair, high),
    [chords, pair, high],
  );
  const pages = useMemo(() => chartPages(progression), [progression]);
  const barCount = progression.bars.length;
  const pagerWidth = `Bars ${barCount}–${barCount} of ${barCount}`.length;
  const pageNumber = pages.findIndex(
    (p) => p.start <= index && index < p.start + p.labels.length,
  );
  const page = pages[pageNumber];
  const startIndex = page?.start ?? 0;
  const withinPage = index - startIndex;
  const visible = chords.slice(
    startIndex,
    startIndex + (page?.labels.length ?? 0),
  );
  const onChange = useCallback(
    (bar: number, slot: number) => {
      setIndex(toFlatChordIndex(progression, bar, slot));
    },
    [progression],
  );
  const shapes = chords.map(
    (_, i) => voicingsPerChord[i]?.[choices[i] ?? -1] ?? path[i],
  );
  const audition = useAudition();
  const stats = {
    resumed,
    view,
    bars: barCount,
    tempo,
    chart: original ? "custom" : "built_in",
  };
  const defaults = useAppStore.getInitialState();
  const { isReady, start, stop, fallback, audioContextState } = useAudioEngine({
    progression,
    tempo,
    metronome,
    style: lateNightStyle,
    backingTrack: { ...defaults.backingTrack, comping, chordMuted: pianoMuted },
    tempoRamp: defaults.tempoRamp,
    onChordChange: onChange,
    onLoop: () => {
      session.loop();
      if (activeSolo.current) setResponding((turn) => !turn);
    },
    onStop: noop,
  });
  const session = usePracticeSession(
    playing && (!audioContextState || audioContextState === "running"),
  );
  const [lastLoops, setLastLoops] = useState(0);
  function stopSession(ask = false) {
    if (activeSolo.current) {
      activeSolo.current = undefined;
      audition([]);
      highlight(undefined);
      setRun(undefined);
      setResponding(false);
    }
    setLastLoops(session.loops);
    session.end(ask);
    stop();
    setPlaying(false);
  }
  const upcoming = (index + 1) % chords.length;
  const chord = chords[index];
  const next = chords[upcoming];
  const [sounding, highlight] = useState<LickNote>();
  const scale = useMemo(
    () =>
      tips && !editing && view === "fretboard" && chord
        ? recommendScale(chord, chords)
        : undefined,
    [tips, editing, view, chord, chords],
  );
  const target = lines[voice][index];
  const following = lines[voice][upcoming];
  // Keep the same 13-fret window for the whole line whenever possible.
  const lastFret = landing
    ? lines[voice].reduce((max, n) => Math.max(max, n.fret), 12)
    : 12;
  const firstFret = run ? 4 : Math.min(target?.fret ?? 0, lastFret - 12);

  const shape = shapes[index];
  const options = voicingsPerChord[index] ?? [];
  const shapeIndex = shape ? options.indexOf(shape) : -1;
  const guide = view === "guide-lines";
  const comp = mode === "Chords";
  const printLayout = guide ? "chart" : comp ? "voicings" : "neck";
  const reportPrint = useEffectEvent(() => {
    posthog.capture("studio_print_requested", {
      ...stats,
      layout: sheet.layout ?? printLayout,
    });
  });
  // The preview remounts when opened. Observe the native dialog once here.
  useEffect(() => {
    let requested = false;
    const before = () => {
      if (!requested) reportPrint();
      requested = true;
    };
    const after = () => {
      requested = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const playButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        printOpen ||
        event.code !== "Space" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof Element &&
          event.target.closest(
            'button,select,input,textarea,[contenteditable],[role="dialog"]',
          ))
      )
        return;
      event.preventDefault();
      if (!event.repeat) playButton.current?.click();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [printOpen]);

  const hearPair = useCallback(
    (i: number) => {
      const top = lines[0][i],
        bottom = lines[1][i];
      if (top && bottom) audition([bottom.midi, top.midi]);
    },
    [lines, audition],
  );

  useEffect(() => {
    // Re-articulate held notes at each new bar, even across repeated chords.
    const note = lines[voice][index];
    if (playing && guide && hearLine && note) {
      if (both) hearPair(index);
      else audition([note.midi]);
    }
  }, [playing, guide, hearLine, lines, voice, index, audition, both, hearPair]);

  async function togglePlay(mode?: "Listen" | "Practice") {
    if (playing) {
      stopSession(true);
      return;
    }
    if (!isReady || starting || editing) return;
    setStarting(true);
    setError(false);
    try {
      if (mode) {
        const solo: SoloPlayback = {
          once: mode === "Listen",
          events: makeSolo(progression, approach, idea).flatMap((note) => [
            {
              beat: note.beat,
              audio: (time) => audition([note.midi], time, note.velocity),
              draw: () => {
                if (activeSolo.current === solo) highlight(note);
              },
            },
            {
              beat: note.beat + note.duration,
              audio: (time) => audition([], time),
              draw: () => {
                if (activeSolo.current === solo) highlight(undefined);
              },
            },
          ]),
          onEnd: () => {
            if (activeSolo.current === solo) stopSession();
          },
        };
        activeSolo.current = solo;
        setRun(mode);
        await start(solo);
      } else await start();
      setPlaying(true);
    } catch {
      if (activeSolo.current) stopSession();
      setError(true);
      posthog.capture("studio_start_failed", stats);
      return;
    } finally {
      setStarting(false);
    }
    session.begin({
      ...stats,
      playback:
        mode === "Practice"
          ? "trade"
          : mode === "Listen"
            ? "listen"
            : "backing",
      ...(mode ? { approach } : {}),
      comping,
      melody: guide && hearLine,
    });
  }

  function select(index: number) {
    if (!playing) setIndex(index);
    if (guide) return hearPair(index);
    const selected = shapes[index];
    if (selected) audition(soundShape(selected));
  }
  function chooseShape(delta: number) {
    const i = (shapeIndex + delta + options.length) % options.length;
    const voicing = options[i];
    if (voicing) {
      setChoices((prev) => ({ ...prev, [index]: i }));
      audition(soundShape(voicing));
    }
  }
  function closeEditor() {
    setEditing(false);
  }
  function changeChart(chart: Progression | null, delta = 0) {
    setOriginal(chart);
    setShift(delta);
    setIndex(0);
    setChoices({});
    setEditing(false);
    if (!chart) setKey("C");
  }
  if (!chord || !next || !target || !following || !page) return null;
  const place = target.string === "E" ? "high E" : target.string;
  const location = target.fret
    ? `Fret ${target.fret} on the ${place} string`
    : `Open ${place} string`;
  const distance = Math.abs(target.fret - following.fret);
  const movement =
    target.fret === following.fret
      ? `Hold ${spell(target.note)}`
      : `Move ${target.fret > following.fret ? "down" : "up"} ${distance === 1 ? "one fret" : `${distance} frets`} to ${spell(following.note)}`;
  const pairMovement = lines
    .map((line) => {
      const from = line[index],
        to = line[upcoming];
      if (!from || !to) return "";
      return from.fret === to.fret
        ? `Hold ${spell(from.note)}`
        : `${spell(from.note)} → ${spell(to.note)}`;
    })
    .join(" · ");
  const chordDetails = (
    <div className={s.details}>
      {comp ? (
        <>
          <div className={s.shapeInfo}>
            <strong>
              {spell(chord.symbol)} · {shape?.type}
            </strong>
            <p>
              {shape?.positions
                .toSorted((a, b) => b.string - a.string)
                .map((p) => (p.fret < 0 ? "×" : p.fret))
                .join("　")}
            </p>
          </div>
          {options.length > 1 && (
            <Stepper label="voicing" change={chooseShape}>
              <span>
                Shape {shapeIndex + 1} of {options.length}
              </span>
            </Stepper>
          )}
        </>
      ) : guide && both ? (
        <button
          type="button"
          className={s.pairCue}
          aria-label="Hear both notes"
          onClick={() => hearPair(index)}
        >
          <strong>
            {spell(chord.symbol)} → {spell(next.symbol)}
          </strong>
          <p>{pairMovement}</p>
        </button>
      ) : guide || landing ? (
        <>
          <button
            type="button"
            className={s.pitch}
            onClick={() => audition([target.midi])}
            aria-label={`Hear ${target.note}`}
          >
            {spell(target.note)}
          </button>
          <div>
            <strong>{location}</strong>
            <p>
              {movement} for {spell(next.symbol)}.
            </p>
          </div>
        </>
      ) : null}
      {view === "fretboard" && (
        <button
          className={s.assist}
          type="button"
          aria-pressed={landing}
          onClick={() => setLanding(!landing)}
        >
          One Landing
        </button>
      )}
      {!guide && (
        <button
          type="button"
          className={s.labelToggle}
          onClick={() => {
            setDegrees(!degrees);
            setSheet({ ...sheet, labels: undefined });
          }}
        >
          {degrees ? "Show notes" : "Show degrees"}
        </button>
      )}
      {guide && (
        <div className={s.voiceControls}>
          <label>
            String pair
            <select
              value={pair}
              onChange={(e) => setPair(e.target.value as StringPair)}
            >
              <option value="EB">High E + B</option>
              <option value="BG">B + G</option>
              <option value="GD">G + D</option>
            </select>
          </label>
          <label>
            Position
            <select
              value={high ? "high" : "low"}
              onChange={(e) => setHigh(e.target.value === "high")}
            >
              <option value="low">Lower</option>
              <option value="high">Higher</option>
            </select>
          </label>
          <label>
            Hear
            <select
              value={both ? "both" : String(voice)}
              onChange={(e) => {
                setBoth(e.target.value === "both");
                if (e.target.value !== "both")
                  setVoice(e.target.value === "1" ? 1 : 0);
              }}
            >
              <option value="0">Upper</option>
              <option value="1">Lower</option>
              <option value="both">Both</option>
            </select>
          </label>
        </div>
      )}
    </div>
  );

  const studyHeading = (
    <>
      ii–V–I in{" "}
      <label>
        {spell(key)}
        <ChevronDown />
        <select
          aria-label="Key"
          value={key}
          disabled={playing || starting || editing}
          onChange={(event) => {
            setKey(event.currentTarget.value as StudyKey);
            setChoices({});
            setIndex(0);
          }}
        >
          {studyKeys.map((k) => (
            <option key={k} value={k}>
              {spell(k)}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const transport = (
    <section className={s.transport} aria-label="Playback">
      <Button
        ref={playButton}
        className={s.play}
        onClick={() => togglePlay()}
        disabled={!isReady || starting || editing}
        aria-label={playing ? "Stop" : "Play"}
      >
        {playing ? (
          <Square fill="currentColor" />
        ) : (
          <Play fill="currentColor" />
        )}
        {starting || !isReady ? "Loading" : playing ? "Stop" : "Play"}
      </Button>
      <div className={s.tempo}>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Decrease tempo"
          onClick={() => setTempo(Math.max(40, tempo - 1))}
          disabled={tempo <= 40}
        >
          <Minus />
        </Button>
        <b>{tempo}</b>
        <small>BPM</small>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Increase tempo"
          onClick={() => setTempo(Math.min(200, tempo + 1))}
          disabled={tempo >= 200}
        >
          <Plus />
        </Button>
      </div>
      <span className={s.rhythm}>
        Swing · {progression.timeSignature.numerator}/
        {progression.timeSignature.denominator}
      </span>
      <div className={s.piano}>
        <Button
          variant="ghost"
          className={s.listen}
          aria-pressed={!pianoMuted}
          onClick={() => setPianoMuted(!pianoMuted)}
        >
          Piano <span aria-hidden="true" />
        </Button>
        <label
          className={s.comping}
          title="Alternating keeps each feel for at least 16 seconds and switches between loops"
        >
          <select
            aria-label="Piano rhythm"
            disabled={pianoMuted}
            value={comping}
            onChange={(event) =>
              setComping(parsePianoRhythm(event.target.value))
            }
          >
            <option value="steady">Steady</option>
            <option value="spacious">Spacious</option>
            <option value="alternating">Alternating</option>
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </div>
      {guide && (
        <Button
          variant="ghost"
          className={s.listen}
          aria-pressed={hearLine}
          title="Play the selected voice or both over the backing track"
          onClick={() => setHearLine(!hearLine)}
        >
          Play melody <span aria-hidden="true" />
        </Button>
      )}
      {error ? (
        <span role="alert">Couldn’t start audio. Try Play again.</span>
      ) : fallback ? (
        <span className={s.fallback}>Synth backing</span>
      ) : null}
    </section>
  );
  return (
    <main className={s.studio} data-voice={voice} data-theme={theme}>
      <SheetHeader theme={theme} onTheme={setTheme}>
        <ShareExercise
          exercise={exercise}
          onCopied={() => posthog.capture("studio_share_copied", stats)}
          onSave={setDetails}
          theme={theme}
          disabled={editing || starting}
        />
        <button
          className={s.print}
          type="button"
          title="Print chart"
          aria-label="Print chart"
          disabled={editing || starting}
          onClick={() => {
            if (playing) {
              stopSession();
            }
            setPrintOpen(true);
          }}
        >
          <Printer size={16} /> <span>Print</span>
        </button>
      </SheetHeader>
      <PrintChart
        key={String(printOpen)}
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        path={shapes}
        initialLabels={degrees ? "intervals" : "notes"}
        studio={{
          progression,
          name: details.name,
          task: details.task,
          sheet,
          onSheet: setSheet,
          onName: (name) => setDetails({ ...details, name }),
          tempo,
          theme,
          layout: printLayout,
        }}
      />
      <div className={s.workspace}>
        <section className={s.heading} aria-label="Progression controls">
          <h1>{details.name || (original ? "Progression" : studyHeading)}</h1>
          <div className={s.actions}>
            {!original && details.name && (
              <span className={s.studyKey}>{studyHeading}</span>
            )}
            <button
              type="button"
              className={s.edit}
              aria-label="Edit progression"
              aria-expanded={editing}
              disabled={starting}
              onClick={() => {
                if (editing) return closeEditor();
                if (playing) {
                  stopSession();
                }
                setDraft(
                  formatChart(progression).replaceAll("|", " | ").trim(),
                );
                setEditing(true);
              }}
            >
              <Pencil size={15} /> Edit
            </button>
            {original && (
              <label>
                Transpose{shift !== 0 && ` ${shift > 0 ? "+" : ""}${shift}`}
                <ChevronDown size={16} />
                <select
                  aria-label="Transpose"
                  disabled={playing || starting || editing}
                  value={shift}
                  onChange={(e) =>
                    changeChart(original, Number(e.target.value))
                  }
                >
                  {Array.from({ length: 13 }, (_, i) => i - 6).map((n) => (
                    <option key={n} value={n}>
                      {n === 0
                        ? "As written"
                        : `${n > 0 ? "+" : ""}${n} semitone${Math.abs(n) === 1 ? "" : "s"}`}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {view === "fretboard" && (
              <button
                type="button"
                className={s.edit}
                aria-expanded={tips && !editing}
                disabled={editing || starting}
                onClick={() => {
                  if (run) stopSession();
                  if (!tips) posthog.capture("studio_solo_tips_opened", stats);
                  setTips(!tips);
                }}
              >
                Solo tips <ChevronDown size={16} />
              </button>
            )}
          </div>
          {details.task && <p className={s.instructions}>{details.task}</p>}
        </section>
        <nav aria-label="Practice view" className={s.tabs}>
          {views.map((m) => (
            <button
              type="button"
              key={m}
              disabled={starting && !!run}
              aria-pressed={view === m}
              onClick={() => {
                if (view !== m) {
                  if (run) stopSession();
                  posthog.capture("studio_view_selected", {
                    ...stats,
                    view: m,
                  });
                  setView(m);
                  setSheet({ ...sheet, layout: undefined, columns: undefined });
                }
              }}
            >
              {studioViews[m]}
            </button>
          ))}
        </nav>
        <div className={s.score}>
          {editing && (
            <ChartEditor
              initial={draft ?? formatChart(progression).replaceAll("|", " | ")}
              initialName={details.name}
              onCancel={closeEditor}
              onApply={(chart, name) => {
                setDetails({ ...details, name });
                const symbols = chart && formatChart(chart);
                if (symbols === formatChart(progression)) {
                  closeEditor();
                  return;
                }
                if (chart && symbols !== defaultChart)
                  posthog.capture("studio_progression_applied", {
                    ...stats,
                    bars: chart.bars.length,
                    chart: "custom",
                  });
                changeChart(symbols === defaultChart ? null : chart);
              }}
            />
          )}
          {scale && (
            <SoloTips
              approach={approach}
              choose={(a) => {
                choose(a);
                setIdea(0);
              }}
              idea={idea}
              another={() => setIdea((idea + 1) % ideaCount)}
              run={run}
              responding={responding}
              toggle={togglePlay}
              disabled={!isReady || starting || (playing && !run)}
              scale={scale}
              chord={chord}
              next={next}
              firstFret={firstFret}
            />
          )}
          {pages.length > 1 && (
            <div className={s.pager}>
              <Stepper
                label="bars"
                change={(dir) => {
                  const dest =
                    pages[(pageNumber + dir + pages.length) % pages.length];
                  if (dest && !playing) setIndex(dest.start);
                }}
                disabled={playing || starting}
              >
                <span style={{ width: `${pagerWidth}ch` }}>
                  {page.first === page.last
                    ? `Bar ${page.first}`
                    : `Bars ${page.first}–${page.last}`}{" "}
                  of {barCount}
                </span>
              </Stepper>
            </div>
          )}
          <Score
            chords={visible}
            labels={page.labels}
            bar={withinPage}
            columns={mode !== "Fretboard"}
            select={(i) => select(startIndex + i)}
          >
            {guide ? (
              <GuideLines
                both={both}
                showFrets
                chords={visible}
                labels={page.labels}
                start={startIndex}
                lines={lines}
                bar={withinPage}
                voice={voice}
                onPick={(v, i) => {
                  if (!both) setVoice(v);
                  if (!playing) setIndex(startIndex + i);
                  const picked = lines[v][startIndex + i];
                  if (picked && (!playing || !hearLine || both || v === voice))
                    audition([picked.midi]);
                }}
              />
            ) : comp ? (
              <Shapes
                bar={withinPage}
                labels={page.labels}
                chords={visible}
                shapes={shapes.slice(startIndex, startIndex + visible.length)}
                degrees={degrees}
                pick={(i) => select(startIndex + i)}
              />
            ) : (
              <Fretboard
                scale={scale?.notes}
                sounding={sounding}
                degrees={degrees}
                chord={chord}
                firstFret={firstFret}
                target={landing && !run ? target : undefined}
                audition={audition}
              />
            )}
          </Score>
          {chordDetails}
        </div>
        {transport}
      </div>
      {!playing && (
        <div hidden={editing}>
          <StudioFeedback
            key={String(session.prompt)}
            stats={stats}
            loops={lastLoops}
            prompt={session.prompt}
          />
        </div>
      )}
    </main>
  );
}
