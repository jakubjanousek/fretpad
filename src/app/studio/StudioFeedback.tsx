import { ThumbsDown, ThumbsUp, X } from "lucide-react";
import posthog from "posthog-js";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import s from "./feedback.module.css";
import { deferFeedback, type SessionStats } from "./usePracticeSession";

type Rating = "up" | "down";

export function StudioFeedback({
  stats,
  prompt,
  loops,
}: {
  stats: SessionStats;
  prompt: boolean;
  loops: number;
}) {
  const panel = useRef<HTMLElement>(null);
  const [source, setSource] = useState<"auto" | "manual" | null>(
    prompt ? "auto" : null,
  );
  const automatic = source === "auto";
  const [vote, setVote] = useState<{ rating: Rating; id: string }>();
  const [status, setStatus] = useState<"ready" | "sending" | "error" | "sent">(
    "ready",
  );
  const [comment, setComment] = useState("");
  const busy = status === "sending";
  const sent = status === "sent";
  useEffect(() => {
    const element = panel.current;
    if (!source || sent || !element) return;
    const smooth =
      source === "auto" &&
      !vote &&
      !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView?.({
      block: "nearest",
      behavior: smooth ? "smooth" : "instant",
    });
    if (vote || typeof IntersectionObserver === "undefined") return;
    // Allow a pixel of rounding, but never count a clipped row of buttons.
    const threshold = 0.99;
    const observer = new IntersectionObserver(
      (entries) => {
        if (
          document.visibilityState !== "visible" ||
          !entries.some((entry) => entry.intersectionRatio >= threshold)
        )
          return;
        disconnect();
        if (source === "auto") deferFeedback("seen");
        posthog.capture("studio_feedback_shown", {
          question: "useful",
          automatic: source === "auto",
        });
      },
      { threshold },
    );
    const observe = () => {
      observer.disconnect();
      if (document.visibilityState === "visible") observer.observe(element);
    };
    function disconnect() {
      document.removeEventListener("visibilitychange", observe);
      observer.disconnect();
    }
    document.addEventListener("visibilitychange", observe);
    observe();
    return disconnect;
  }, [source, vote, sent]);

  async function submit(rating?: Rating) {
    if (busy) return;
    const body = vote
      ? { feedbackId: vote.id, comment: comment.trim() }
      : {
          rating,
          question: "useful",
          mode: `studio-${stats.view}`,
          tempo: stats.tempo,
          loopCount: loops,
        };
    setStatus("sending");
    try {
      const response = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        keepalive: true,
      });
      if (!response.ok) throw new Error();
      if (rating) {
        deferFeedback("answered");
        const { feedbackId } = await response.json();
        if (feedbackId) {
          setVote({ rating, id: feedbackId });
          setStatus("ready");
        } else setStatus("sent");
      } else {
        setComment("");
        setStatus("sent");
      }
    } catch {
      setStatus("error");
      return;
    }
    if (rating)
      posthog.capture("studio_feedback_submitted", {
        ...stats,
        automatic,
        rating,
        question: "useful",
      });
  }
  function dismiss() {
    if (!vote) deferFeedback("dismissed");
    setComment("");
    setStatus(vote ? "sent" : "ready");
    setSource(null);
  }
  return (
    <aside ref={panel} aria-label="Studio feedback" className={s.feedback}>
      {status === "sent" ? (
        <p role="status">Thanks for the feedback.</p>
      ) : !source ? (
        <button
          type="button"
          className={s.link}
          onClick={() => setSource("manual")}
        >
          Give feedback
        </button>
      ) : (
        <div className={s.panel}>
          {!vote ? (
            <div className={s.row}>
              <p className={s.title}>Was this useful for your practice?</p>
              <div className={s.votes}>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Thumbs up"
                  disabled={busy}
                  onClick={() => submit("up")}
                >
                  <ThumbsUp className="size-5" />
                  Yes
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label="Thumbs down"
                  disabled={busy}
                  onClick={() => submit("down")}
                >
                  <ThumbsDown className="size-5" />
                  No
                </Button>
              </div>
              <button
                type="button"
                className={s.close}
                aria-label="Dismiss feedback"
                disabled={busy}
                onClick={dismiss}
              >
                <X size={18} />
              </button>
            </div>
          ) : (
            <>
              <p role="status">Thanks, your rating is saved.</p>
              <label htmlFor="studio-comment" className={s.title}>
                {vote.rating === "up"
                  ? "What worked well?"
                  : "What could we improve or add?"}
              </label>
              <Textarea
                id="studio-comment"
                className={s.comment}
                placeholder="Optional. Leave out personal details."
                maxLength={1000}
                value={comment}
                disabled={busy}
                onChange={(event) => setComment(event.target.value)}
              />
              <div className={s.actions}>
                <Button
                  type="button"
                  className={s.send}
                  disabled={busy || !comment.trim()}
                  onClick={() => submit()}
                >
                  Send comment
                </Button>
                <button
                  type="button"
                  className={s.link}
                  disabled={busy}
                  onClick={dismiss}
                >
                  Skip
                </button>
              </div>
            </>
          )}
          {status === "error" && <p role="alert">Couldn’t send. Try again.</p>}
        </div>
      )}
    </aside>
  );
}
