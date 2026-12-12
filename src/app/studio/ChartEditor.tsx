import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { titleLimit } from "@/lib/studioUrl";
import type { Progression } from "@/lib/types";
import { defaultChart, readChart } from "./chart";
import s from "./studio.module.css";

export function ChartEditor({
  initial,
  initialName,
  onCancel,
  onApply,
}: {
  initial: string;
  initialName: string;
  onCancel: () => void;
  onApply: (progression: Progression | null, name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initial);
  const [reset, setReset] = useState(false);
  const [error, setError] = useState(() => readChart(initial).error ?? "");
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
        onApply(reset ? null : result.progression, name.trim());
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
    >
      <label htmlFor="studio-title">Title</label>
      <Input
        id="studio-title"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={titleLimit}
        placeholder="Optional"
      />
      <label htmlFor="studio-chords">Chord progression</label>
      <Textarea
        ref={input}
        id="studio-chords"
        value={draft}
        aria-describedby="studio-format"
        aria-invalid={Boolean(error)}
        onChange={(e) => {
          setReset(false);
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
            setReset(true);
            setDraft(defaultChart.split("|").join(" | "));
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
