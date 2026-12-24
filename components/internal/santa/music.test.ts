import { describe, expect, it } from "vitest";
import { CHORDS, MELODY, pitch } from "@/components/internal/santa/music";

describe("the Secret Santa tune", () => {
  it("has four beats and a chord in every bar", () => {
    const beats = MELODY.map((bar) => bar.reduce((sum, note) => sum + note.beats, 0));
    expect(beats).toEqual(Array(32).fill(4));
    expect(CHORDS).toHaveLength(MELODY.length);
  });

  it("is in tune", () => {
    expect(pitch("A4")).toBeCloseTo(440);
    expect(pitch("C5")).toBeCloseTo(523.25, 1);
    expect(MELODY.flat().every((note) => Number.isFinite(pitch(note.name)))).toBe(true);
  });
});
