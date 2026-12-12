// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PrintChart } from "@/components/progression/PrintChart";
import { parseProgression } from "@/lib/theory/progression";
import { useAppStore } from "@/state/useAppStore";

afterEach(cleanup);
it.each([
  4, 12, 32, 64,
])("prints all %i bars in order with split bars and repeats", (count) => {
  const progression = parseProgression(
    [...Array(count - 1).fill("Dbmaj7"), "Dm7 G7/B"].join("|"),
    { name: "Night train" },
  );
  if (!progression) throw Error();
  useAppStore.getState().setProgression(progression);
  render(<PrintChart open onClose={() => {}} />);
  expect(screen.getAllByText("Dbmaj7")).toHaveLength(count - 1);
  expect(screen.getByText("G7/B")).toBeTruthy();
  expect(screen.getByText("Night train")).toBeTruthy();
  expect(screen.getAllByRole("listitem")).toHaveLength(count);
  window.print = vi.fn();
  fireEvent.click(screen.getByText("Print / Save PDF"));
  expect(window.print).toHaveBeenCalledOnce();
});
it("offers chord diagrams and a compact fretboard worksheet", () => {
  const p = parseProgression("Dm7|G7|Cmaj7|Cmaj7");
  if (!p) throw Error();
  useAppStore.getState().setProgression(p);
  render(<PrintChart open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "voicings" },
  });
  expect(screen.getAllByRole("figure")).toHaveLength(4);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  fireEvent.click(screen.getByLabelText("Group repeated chords"));
  expect(screen.getAllByRole("figure")).toHaveLength(3);
  expect(screen.getByText("3, 4")).toBeTruthy();
});
it("prints one neck per chord occurrence with split-bar positions and written flats", () => {
  const p = parseProgression("Bb7 Eb7|Bb7|Fm7 Bb7");
  if (!p) throw Error();
  useAppStore.getState().setProgression(p);
  render(<PrintChart open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  expect(screen.getAllByRole("figure")).toHaveLength(5);
  expect(screen.getAllByLabelText("Bb7 fretboard")).toHaveLength(3);
  expect(screen.getByText("1a")).toBeTruthy();
  expect(screen.getByText("3b")).toBeTruthy();
  expect(screen.queryByText("A#")).toBeNull();
  expect(screen.getAllByText("Bb").length).toBeGreaterThan(1);
});
it("changes fretboard content for the printout without altering practice", () => {
  const p = parseProgression("Cmaj7|G7");
  if (!p) throw Error();
  useAppStore.getState().setProgression(p);
  render(<PrintChart open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  fireEvent.change(screen.getByLabelText("Frets"), { target: { value: "17" } });
  fireEvent.change(screen.getByLabelText("Show"), {
    target: { value: "root" },
  });
  for (const diagram of screen.getAllByRole("figure"))
    expect(within(diagram).getByText("17")).toBeTruthy();
  expect(
    within(screen.getByLabelText("G7 fretboard")).queryByText("F"),
  ).toBeNull();
  expect(useAppStore.getState().maxFrets).toBe(12);
});
it("switches from names to chord-relative numbers and shows fret position dots", () => {
  const p = parseProgression("Dm7|Bb7");
  if (!p) throw Error();
  useAppStore.getState().setProgression(p);
  render(<PrintChart open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  expect(screen.getAllByText("Bb").length).toBeGreaterThan(0);
  const choice = screen.getByRole("option", {
    name: /numbers/i,
  }) as HTMLOptionElement;
  fireEvent.change(screen.getByLabelText("Labels"), {
    target: { value: choice.value },
  });
  expect(screen.queryByText("Bb")).toBeNull();
  expect(screen.getAllByText("♭3").length).toBeGreaterThan(0);
  expect(screen.getAllByText("♭7").length).toBeGreaterThan(0);
  expect(screen.getAllByLabelText("Double dot at fret 12")).toHaveLength(2);
  expect(screen.queryByLabelText("Dot at fret 15")).toBeNull();
  fireEvent.change(screen.getByLabelText("Frets"), { target: { value: "17" } });
  for (const fret of [3, 5, 7, 9, 15, 17])
    expect(screen.getAllByLabelText(`Dot at fret ${fret}`)).toHaveLength(2);
});
it("keeps a spelled chord key beside every neck in either label mode", () => {
  const p = parseProgression("Dm7 G7/B|Bb9|Edim7");
  if (!p) throw Error();
  useAppStore.getState().setProgression(p);
  render(<PrintChart open onClose={() => {}} />);
  fireEvent.change(screen.getByLabelText("Layout"), {
    target: { value: "neck" },
  });
  for (const value of ["notes", "intervals"]) {
    fireEvent.change(screen.getByLabelText("Labels"), { target: { value } });
    expect(screen.getAllByRole("definition").map((n) => n.textContent)).toEqual(
      [
        "1",
        "♭3",
        "5",
        "♭7",
        "1",
        "3",
        "5",
        "♭7",
        "1",
        "3",
        "5",
        "♭7",
        "9",
        "1",
        "♭3",
        "♭5",
        "♭♭7",
      ],
    );
    expect(screen.getAllByRole("term").map((n) => n.textContent)).toEqual([
      "D",
      "F",
      "A",
      "C",
      "G",
      "B",
      "D",
      "F",
      "B♭",
      "D",
      "F",
      "A♭",
      "C",
      "E",
      "G",
      "B♭",
      "D♭",
    ]);
  }
});
