import {
  buildStudioUrl,
  parseStudioUrl,
  type StudioExercise,
  studioViews,
} from "@/lib/studioUrl";

const storageKey = "fretpad-last-practice";

function practiceUrl(exercise: StudioExercise) {
  return buildStudioUrl({
    ...exercise,
    name: undefined,
    task: undefined,
    sheet: undefined,
  });
}

export function savePractice(exercise: StudioExercise) {
  try {
    localStorage.setItem(storageKey, practiceUrl(exercise));
  } catch {
    /* Storage is optional. */
  }
}

export function forgetPractice() {
  try {
    localStorage.removeItem(storageKey);
  } catch {
    /* Storage is optional. */
  }
}

export function lastPractice() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved?.startsWith("/studio?")) return null;
    const url = new URL(saved, location.origin);
    const exercise = parseStudioUrl(Object.fromEntries(url.searchParams));
    // Accept only canonical links created locally, never a stored destination.
    const path = practiceUrl(exercise);
    if (saved !== path) return null;
    return {
      href: path + "&resume=1",
      view: studioViews[exercise.view],
      tempo: exercise.tempo,
    };
  } catch {
    return null;
  }
}
