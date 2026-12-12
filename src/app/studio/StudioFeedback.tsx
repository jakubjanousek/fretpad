import posthog from "posthog-js";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { SessionStats } from "./usePracticeSession";

export function StudioFeedback({
  stats,
  prompt,
  loops,
}: {
  stats: SessionStats;
  prompt: boolean;
  loops: number;
}) {
  const [open, setOpen] = useState(prompt);
  const [rating, setRating] = useState<"up" | "down">();
  const [status, setStatus] = useState<"ready" | "sending" | "error" | "sent">(
    "ready",
  );
  const [comment, setComment] = useState("");
  const busy = status === "sending";
  async function submit() {
    if (!rating || busy) return;
    setStatus("sending");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          mode: `studio-${stats.view}`,
          tempo: stats.tempo,
          loopCount: loops,
          comment: comment.trim() || undefined,
        }),
      });
      if (!response.ok) throw new Error();
    } catch {
      setStatus("error");
      return;
    }
    setStatus("sent");
    setComment("");
    posthog.capture("studio_feedback_submitted", { ...stats, rating });
  }
  return (
    <aside
      aria-label="Studio feedback"
      className="mx-auto mt-5 max-w-lg text-center text-sm text-[var(--muted)] print:hidden"
    >
      {status === "sent" ? (
        <p role="status">Thanks for the feedback.</p>
      ) : !open ? (
        <button
          type="button"
          className="underline underline-offset-4"
          onClick={() => setOpen(true)}
        >
          Give feedback
        </button>
      ) : (
        <div className="space-y-3 rounded-lg bg-[var(--wash)] p-4">
          <p className="font-semibold">Did you play along?</p>
          <div className="flex items-center justify-center gap-3">
            {(["up", "down"] as const).map((value) => (
              <Button
                type="button"
                variant="ghost"
                key={value}
                disabled={busy}
                className="border border-current aria-pressed:bg-[var(--accent)] aria-pressed:text-[var(--paper)]"
                aria-pressed={rating === value}
                onClick={() => setRating(value)}
              >
                {value === "up" ? "Yes" : "No"}
              </Button>
            ))}
            <button
              type="button"
              disabled={busy}
              aria-label="Dismiss feedback"
              onClick={() => {
                setOpen(false);
                setRating(undefined);
                setComment("");
                setStatus("ready");
              }}
            >
              Dismiss
            </button>
          </div>
          {rating && (
            <>
              <label className="block" htmlFor="studio-comment">
                What helped or got in the way?
                <Textarea
                  id="studio-comment"
                  className="mt-2 border-current"
                  placeholder="Optional. Leave out personal details."
                  maxLength={1000}
                  value={comment}
                  disabled={busy}
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
              {status === "error" && (
                <p role="alert">Couldn’t send. Try again.</p>
              )}
              <Button type="button" disabled={busy} onClick={submit}>
                Send feedback
              </Button>
            </>
          )}
        </div>
      )}
    </aside>
  );
}
