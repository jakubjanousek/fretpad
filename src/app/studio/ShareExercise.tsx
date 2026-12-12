import { Check, Link2, Share2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  buildStudioUrl,
  type StudioExercise,
  taskLimit,
  titleLimit,
} from "@/lib/studioUrl";
import type { Theme } from "./SheetHeader";
import s from "./studio.module.css";

export function ShareExercise({
  exercise,
  theme,
  disabled,
  onSave,
  onCopied,
}: {
  exercise: StudioExercise;
  theme?: Theme;
  disabled: boolean;
  onCopied: () => void;
  onSave: (details: { name: string; task: string }) => void;
}) {
  const [name, setName] = useState("");
  const [task, setTask] = useState("");
  const [result, setResult] = useState<{ url: string; copied: boolean }>();
  const details = { name: name.trim(), task: task.trim() };

  async function copy() {
    onSave(details);
    const url = new URL(
      buildStudioUrl({ ...exercise, ...details }),
      window.location.origin,
    ).href;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      setResult({ url, copied: false });
      return;
    }
    setResult({ url, copied: true });
    onCopied();
  }

  return (
    <Dialog.Root
      onOpenChange={(open) => {
        if (open) {
          setName(exercise.name ?? "");
          setTask(exercise.task ?? "");
          setResult(undefined);
        }
      }}
    >
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={s.print}
          disabled={disabled}
          aria-label="Share exercise"
          title="Share exercise"
        >
          <Share2 size={16} /> <span>Share</span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          className={`${s.palette} ${s.share}`}
          data-theme={theme}
        >
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Close sharing">
              <X />
            </Button>
          </Dialog.Close>
          <Dialog.Title>Share exercise</Dialog.Title>
          <Dialog.Description>
            Bookmark this page or send a link to the same chart, tempo, view and
            print settings. Anyone with the link can read your notes.
          </Dialog.Description>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void copy();
            }}
            onChange={() => setResult(undefined)}
          >
            <label htmlFor="exercise-title">
              Exercise title
              <Input
                id="exercise-title"
                placeholder="e.g. Find the thirds"
                maxLength={titleLimit}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label htmlFor="exercise-task">
              Instructions
              <Textarea
                id="exercise-task"
                placeholder="What should the player practise?"
                rows={3}
                maxLength={taskLimit}
                value={task}
                onChange={(event) => setTask(event.target.value)}
              />
            </label>
            {result && !result.copied && (
              <>
                <label htmlFor="exercise-url">
                  Exercise link
                  <Input
                    id="exercise-url"
                    readOnly
                    value={result.url}
                    ref={(field) => {
                      field?.focus();
                      field?.select();
                    }}
                    onFocus={(event) => event.target.select()}
                  />
                </label>
                <small>Copy the selected link manually.</small>
              </>
            )}
            <footer>
              <Dialog.Close asChild>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => onSave(details)}
                >
                  Done
                </Button>
              </Dialog.Close>
              <Button type="submit" aria-live="polite">
                {result?.copied ? (
                  <>
                    <Check />
                    Link copied
                  </>
                ) : (
                  <>
                    <Link2 />
                    Copy link
                  </>
                )}
              </Button>
            </footer>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
