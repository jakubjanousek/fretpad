import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Progression } from "@/lib/types";
import { formatChart, readChart } from "./chart";
import s from "./studio.module.css";
import { makeStudy } from "./study";

export function ChartEditor({
  initial,
  onCancel,
  onApply,
}: {
  initial: string;
  onCancel: () => void;
  onApply: (progression: Progression | null) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState(() => readChart(initial).error ?? "");
  const [reset] = useState(() => formatChart(makeStudy("C").progression));
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  return (
    <form
      className={s.editor}
      aria-label="Edit progression"
      onSubmit={(event) => {
        event.preventDefault();
        const result = readChart(draft);
        if (!result.progression) {
          setError(result.error);
          return;
        }
        onApply(
          formatChart(result.progression) === reset ? null : result.progression,
        );
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <label htmlFor="studio-chords">Chord progression</label>
      <Textarea
        ref={input}
        id="studio-chords"
        value={draft}
        aria-describedby="studio-format"
        aria-invalid={Boolean(error)}
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
        placeholder="Gm7 C7 | Fmaj7 | Am7 D7 | Gm7"
      />
      {error && <p role="alert">{error}</p>}
      <p id="studio-format">
        Separate bars with | or a new line. Two chords in one bar share the four
        beats equally.
      </p>
      <div>
        <button
          type="button"
          onClick={() => {
            setDraft(reset.split("|").join(" | "));
            setError("");
          }}
        >
          Reset to ii–V–I
        </button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">Apply progression</Button>
      </div>
    </form>
  );
}
