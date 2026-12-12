"use client";

import {
  ChevronDown,
  Minus,
  Moon,
  Pencil,
  Play,
  Plus,
  Square,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useAudioEngine } from "@/hooks/useAudioEngine";
import { toFlatChordIndex, useVoicingData } from "@/hooks/useVoicingData";
import { jazzSwingStyle } from "@/lib/audio/styles";
import { transposeProgression } from "@/lib/theory/transpose";
import type { Progression } from "@/lib/types";
import { useAppStore } from "@/state/useAppStore";
import { ChartEditor } from "./ChartEditor";
import { chartPages, formatChart, guideLines, readChart } from "./chart";
import s from "./studio.module.css";
import { makeStudy, type StudyKey, spell, studyKeys } from "./study";
import { useAudition } from "./useAudition";
import { Fretboard, GuideLines, Shapes, Stepper, soundShape } from "./Views";

const modes = ["Guide Lines", "Fretboard", "Chords"] as const;
const metronome = {
  enabled: false,
  volume: -12,
  accentDownbeat: true,
  countIn: 0,
} as const;
const noop = () => {};

function SymbolName({ name }: { name: string }) {
  if (!name.endsWith("7")) return <>{spell(name)}</>;
  return (
    <>
      {spell(name.slice(0, -1))}
      <sup>7</sup>
    </>
  );
}

export function Studio({
  initialMode = "Guide Lines",
  initialTheme,
  initialChords,
  initialShift = 0,
}: {
  initialMode?: (typeof modes)[number];
  initialTheme?: "light" | "dark";
  initialChords?: string;
  initialShift?: number;
}) {
  const [original, setOriginal] = useState(() =>
    initialChords ? (readChart(initialChords).progression ?? null) : null,
  );
  const [shift, setShift] = useState(
    Number.isInteger(initialShift) && Math.abs(initialShift) <= 6
      ? initialShift
      : 0,
  );
  const [editing, setEditing] = useState(Boolean(initialChords && !original));
  const [draft, setDraft] = useState(initialChords ?? "");
  const [theme, setTheme] = useState(initialTheme);
  const [systemDark, setSystemDark] = useState(false);
  useEffect(() => {
    if (theme || !window.matchMedia) return;
    const preference = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, [theme]);
  const dark = theme ? theme === "dark" : systemDark;
  const nextTheme = dark ? "light" : "dark";
  const themeLabel = `Switch to ${nextTheme} mode`;
  const [mode, setMode] = useState(initialMode);
  const [key, setKey] = useState<StudyKey>("C");
  const [voice, setVoice] = useState<0 | 1>(0);
  const [degrees, setDegrees] = useState(false);
  const [tempo, setTempo] = useState(120);
  const [playing, setPlaying] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(false);
  const [hearLine, setHearLine] = useState(false);
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState<Record<number, number>>({});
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
  const { chords, path, voicingsPerChord } = useVoicingData(progression);
  const lines = useMemo(
    () => (original ? guideLines(chords) : study.lines),
    [chords, original, study],
  );
  const pages = useMemo(() => chartPages(progression), [progression]);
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
  const defaults = useAppStore.getInitialState();
  const { isReady, start, stop, fallback } = useAudioEngine({
    progression,
    tempo,
    metronome,
    style: jazzSwingStyle,
    backingTrack: defaults.backingTrack,
    tempoRamp: defaults.tempoRamp,
    onChordChange: onChange,
    onLoop: noop,
    onStop: noop,
  });
  const upcoming = (index + 1) % chords.length;
  const chord = chords[index];
  const next = chords[upcoming];
  const target = lines[voice][index];
  const following = lines[voice][upcoming];
  const shape = shapes[index];
  const options = voicingsPerChord[index] ?? [];
  const shapeIndex = shape ? options.indexOf(shape) : -1;
  const guide = mode === "Guide Lines";
  const comp = mode === "Chords";
  const playButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        event.code !== "Space" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof Element &&
          event.target.closest(
            "button,select,input,textarea,[contenteditable]",
          ))
      )
        return;
      event.preventDefault();
      if (!event.repeat) playButton.current?.click();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    // Re-articulate held notes at each new bar, even across repeated chords.
    const note = lines[voice][index];
    if (playing && guide && hearLine && note) audition([note.midi]);
  }, [playing, guide, hearLine, lines, voice, index, audition]);

  async function togglePlay() {
    if (playing) {
      stop();
      setPlaying(false);
      return;
    }
    if (!isReady || starting || editing) return;
    setStarting(true);
    setError(false);
    try {
      await start();
      setPlaying(true);
    } catch {
      setError(true);
    } finally {
      setStarting(false);
    }
  }

  function select(index: number) {
    if (!playing) setIndex(index);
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
  function changeChart(chart: Progression | null, delta = 0) {
    setOriginal(chart);
    setShift(delta);
    setIndex(0);
    setChoices({});
    setEditing(false);
    const url = new URL(window.location.href);
    if (chart) url.searchParams.set("chords", formatChart(chart));
    else {
      url.searchParams.delete("chords");
      setKey("C");
    }
    if (delta) url.searchParams.set("shift", String(delta));
    else url.searchParams.delete("shift");
    window.history.replaceState(null, "", url);
  }
  if (!chord || !next || !target || !following || !page) return null;
  const place = target.string === "E" ? "high E" : "B";
  const location = target.fret
    ? `Fret ${target.fret} on the ${place} string`
    : `Open ${place} string`;
  const distance = Math.abs(target.fret - following.fret);
  const movement =
    target.fret === following.fret
      ? `Hold ${spell(target.note)}`
      : `Move ${target.fret > following.fret ? "down" : "up"} ${distance === 1 ? "one fret" : `${distance} frets`} to ${spell(following.note)}`;
  const details = (
    <div className={s.details}>
      {comp ? (
        <>
          <div>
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
      ) : (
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
      )}
      {!guide && (
        <button
          type="button"
          className={s.labelToggle}
          onClick={() => setDegrees(!degrees)}
        >
          {degrees ? "Show notes" : "Show degrees"}
        </button>
      )}
      {guide && (
        <div className={s.mini} aria-hidden="true">
          {["E", "B"].map((string) => (
            <div key={string}>
              {string}
              {[0, 1, 2, 3].map((offset) => {
                const f = Math.max(0, target.fret - 2) + offset;
                return (
                  <span key={f} data-nut={f === 0}>
                    {string === target.string && target.fret === f ? (
                      <b>{spell(target.note)}</b>
                    ) : null}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  const transport = (
    <div className={s.transport}>
      <Button
        ref={playButton}
        className={s.play}
        onClick={togglePlay}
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
      {guide && (
        <Button
          variant="ghost"
          className={s.listen}
          aria-pressed={hearLine}
          title="Play the selected line over the backing track"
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
    </div>
  );
  return (
    <main className={s.studio} data-voice={voice} data-theme={theme}>
      <header className={s.header}>
        <a href="/" className={s.brand}>
          <i />
          FretPad
        </a>
        <button
          type="button"
          className={s.edit}
          aria-label="Edit progression"
          aria-expanded={editing}
          disabled={starting}
          onClick={() => {
            if (!editing) {
              if (playing) {
                stop();
                setPlaying(false);
              }
              setDraft(formatChart(progression).replaceAll("|", " | ").trim());
            }
            setEditing(!editing);
          }}
        >
          <Pencil size={15} /> Edit <span>progression</span>
        </button>
        <Button
          type="button"
          className={s.theme}
          variant="ghost"
          size="icon"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={() => {
            setTheme(nextTheme);
            // Write synchronously so an immediate reload renders the chosen palette before hydration.
            // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store is asynchronous and unavailable in older browsers.
            document.cookie = `fretpad-studio-theme=${nextTheme}; Path=/studio; Max-Age=31536000; SameSite=Lax`;
          }}
        >
          {dark ? (
            <Sun className="size-[18px]" />
          ) : (
            <Moon className="size-[18px]" />
          )}
        </Button>
      </header>
      {editing && (
        <ChartEditor
          initial={draft}
          onCancel={() => setEditing(false)}
          onApply={(chart) => {
            if (chart && formatChart(chart) === formatChart(progression)) {
              setEditing(false);
              return;
            }
            changeChart(chart);
          }}
        />
      )}
      <div className={s.workspace}>
        <div className={s.heading}>
          <h1>
            {original ? (
              <>
                {progression.bars.length}{" "}
                {progression.bars.length === 1 ? "bar" : "bars"}{" "}
                <label className={s.transpose}>
                  {shift === 0
                    ? "Transpose"
                    : `${shift > 0 ? "+" : ""}${shift} st`}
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
              </>
            ) : (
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
            )}
          </h1>
          <span>
            Medium swing <i /> 4/4
          </span>
        </div>
        <nav aria-label="Practice view" className={s.tabs}>
          {modes.map((m) => (
            <button
              type="button"
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
            >
              {m}
            </button>
          ))}
        </nav>
        <div
          className={s.score}
          data-board={mode === "Fretboard"}
          style={{ "--count": visible.length } as React.CSSProperties}
        >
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
                <span>
                  {page.first === page.last
                    ? `Bar ${page.first}`
                    : `Bars ${page.first}–${page.last}`}{" "}
                  of {progression.bars.length}
                </span>
              </Stepper>
            </div>
          )}
          <div className={s.bars}>
            {visible.map((c, i) => (
              <button
                type="button"
                key={i}
                aria-label={`Bar ${page.labels[i]}, ${c.symbol}`}
                data-long={c.symbol.length > 5}
                aria-pressed={i === withinPage}
                onClick={() => select(startIndex + i)}
              >
                <small>{page.labels[i]?.padStart(2, "0")}</small>
                <span>
                  <SymbolName name={c.symbol} />
                </span>
              </button>
            ))}
          </div>
          <div className={s.view}>
            {mode !== "Fretboard" && (
              <div aria-hidden="true" className={s.columns}>
                {visible.map((_, i) => (
                  <i key={i} data-active={withinPage === i} />
                ))}
              </div>
            )}
            {guide ? (
              <GuideLines
                chords={visible}
                labels={page.labels}
                start={startIndex}
                lines={lines}
                bar={withinPage}
                voice={voice}
                onPick={(v, i) => {
                  setVoice(v);
                  if (!playing) setIndex(startIndex + i);
                  const picked = lines[v][startIndex + i];
                  if (picked && (!playing || !hearLine || v === voice))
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
                degrees={degrees}
                chord={chord}
                target={target}
                audition={audition}
              />
            )}
          </div>
          {details}
        </div>
        {transport}
      </div>
    </main>
  );
}
