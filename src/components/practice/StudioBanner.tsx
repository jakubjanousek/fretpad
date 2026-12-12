"use client";

import { ArrowRight, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatChart } from "@/app/studio/chart";
import { Button } from "@/components/ui/button";
import { buildStudioUrl } from "@/lib/studioUrl";
import type { PracticeModeId } from "@/lib/types";
import { useAppStore } from "@/state/useAppStore";

export function StudioBanner({ modeId }: { modeId: PracticeModeId }) {
  const [dismissed, setDismissed] = useState(false);
  const modeReady = useAppStore((s) => s.activeMode === modeId);
  const isPlaying = useAppStore((s) => s.isPlaying);
  const progression = useAppStore((s) => s.progression);
  const tempo = useAppStore((s) => s.tempo);

  // Wait for practice setup to apply the bookmark before offering a link.
  if (!modeReady || isPlaying || dismissed) return null;

  const href = buildStudioUrl({
    view: modeId === "comp-with-voicings" ? "chords" : "fretboard",
    chords: formatChart(progression),
    name: progression.name,
    tempo,
  });

  return (
    <aside
      aria-label="FretPad Studio"
      className="flex items-center gap-2 rounded-xl border border-orange-400/25 bg-orange-400/5 py-2 pl-4 pr-2 text-sm print:hidden"
    >
      <div className="flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-stone-300">
          <strong className="font-medium text-orange-300">
            You’re in the legacy view.
          </strong>{" "}
          Take your progression and tempo to Studio.
        </p>
        <Button
          asChild
          size="sm"
          className="bg-orange-300 text-stone-950 hover:bg-orange-200"
        >
          <Link href={href} prefetch={false}>
            Open in Studio <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="self-start text-muted-foreground"
        aria-label="Dismiss Studio banner"
        onClick={() => setDismissed(true)}
      >
        <X />
      </Button>
    </aside>
  );
}
