"use client";

import { track } from "@vercel/analytics";
import {
  ArrowRight,
  ArrowUpRight,
  Pencil,
  RotateCcw,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import posthog from "posthog-js";
import { useEffect, useState } from "react";
import { SheetHeader, type Theme } from "@/app/studio/SheetHeader";
import s from "@/app/studio/studio.module.css";
import { makeStudy } from "@/app/studio/study";
import { useAudition } from "@/app/studio/useAudition";
import { GuideLines, Score, soundShape } from "@/app/studio/Views";
import { useVoicingData } from "@/hooks/useVoicingData";
import { forgetPractice, lastPractice } from "@/lib/lastPractice";
import h from "./landing.module.css";

const study = makeStudy("C");
const labels = ["1", "2", "3", "4"];
const views = [
  {
    mode: "studio-fretboard",
    name: "Fretboard",
    href: "/studio?view=fretboard",
    detail: "Find chord tones across the neck and see where to land next.",
  },
  {
    mode: "studio",
    name: "Two Voices",
    href: "/studio?view=guide-lines",
    detail:
      "Follow two notes from chord to chord and hear how they fit together.",
  },
  {
    mode: "studio-chords",
    name: "Chords",
    href: "/studio?view=chords",
    detail: "Try different voicings and print the shapes you want to practice.",
  },
];

function trackEntry(mode: string) {
  track("cta_click", { mode });
  posthog.capture("landing_cta_clicked", { mode });
}

function ContinuePractice() {
  const [last, setLast] = useState<ReturnType<typeof lastPractice>>(null);
  useEffect(() => {
    function refresh() {
      setLast(lastPractice());
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  if (!last) return null;
  return (
    <div className={h.resume}>
      <Link
        href={last.href}
        prefetch={false}
        onClick={() => posthog.capture("studio_resume_clicked")}
      >
        <RotateCcw size={19} />
        <span>
          Continue practising
          <small>
            {last.view} · {last.tempo} BPM · Saved on this device
          </small>
        </span>
      </Link>
      <button
        type="button"
        aria-label="Forget last practice"
        title="Forget last practice"
        onClick={() => {
          forgetPractice();
          setLast(null);
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

function Example() {
  const { chords, path } = useVoicingData(study.progression);
  const audition = useAudition();
  const [bar, setBar] = useState(0);
  const [voice, setVoice] = useState<0 | 1>(0);
  return (
    <section
      className={`${s.demo} ${h.example}`}
      data-voice={voice}
      aria-label="Interactive example"
    >
      <div className={h.caption}>
        <h2>{study.progression.name}</h2>
        <span>
          <Volume2 size={16} /> Tap a chord or note
        </span>
      </div>
      <Score
        chords={chords}
        labels={labels}
        bar={bar}
        select={(i) => {
          setBar(i);
          const shape = path[i];
          if (shape) audition(soundShape(shape));
        }}
      >
        <GuideLines
          lines={study.lines}
          chords={chords}
          labels={labels}
          start={0}
          bar={bar}
          voice={voice}
          onPick={(v, i) => {
            setBar(i);
            setVoice(v);
            const note = study.lines[v][i];
            if (note) audition([note.midi]);
          }}
        />
      </Score>
    </section>
  );
}

export function LandingPage({ initialTheme }: { initialTheme?: Theme }) {
  const [theme, setTheme] = useState(initialTheme);
  return (
    <div className={`${s.studio} ${h.home}`} data-theme={theme}>
      <SheetHeader theme={theme} onTheme={setTheme}>
        <Link
          href="/studio?edit=1&view=fretboard"
          className={h.edit}
          onClick={() => trackEntry("studio-edit")}
        >
          <Pencil size={15} /> Edit progression
        </Link>
      </SheetHeader>
      <main>
        <div className={h.hero}>
          <div className={h.copy}>
            <div className={h.kicker}>Jazz guitar practice</div>
            <h1>
              Play through
              <br />
              <em>the changes.</em>
            </h1>
            <p>
              Bring your own progression or start with a ii–V–I. Find a melody
              on the fretboard and play along with piano, bass and drums.
            </p>
            <Link
              className={h.start}
              href="/studio?view=fretboard"
              onClick={() => trackEntry("studio-fretboard")}
            >
              Start improvising <ArrowRight size={18} />
            </Link>
            <ContinuePractice />
          </div>
          <Example />
        </div>
        <nav className={h.views} aria-label="Practice views">
          {views.map(({ mode, name, href, detail }, i) => (
            <Link
              key={name}
              href={href}
              aria-label={name}
              onClick={() => trackEntry(mode)}
            >
              <span>0{i + 1}</span>
              <h2>
                {name} <ArrowUpRight size={20} />
              </h2>
              <p>{detail}</p>
            </Link>
          ))}
        </nav>
      </main>
      <footer>
        <span>
          Free to use. No account needed.
          <strong>Keep swingin’, cat.</strong>
        </span>
        <Link href="/exercises/jazz-blues-in-bb">Jazz blues in B♭</Link>
        <Link
          href="/practice/outline-chord-changes"
          title="Practice with mic scoring"
        >
          Legacy view
        </Link>
      </footer>
    </div>
  );
}
