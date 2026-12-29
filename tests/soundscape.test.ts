import { describe, expect, it } from "vitest";
import { scaleIndex } from "../src/components/soundscape";

describe("kaydırma sesleri", () => {
  it("dizi aşağı inerken yükselip alçalır, hiçbir yerde taşmaz", () => {
    expect([0, 1, 3, 4, 5, 6, 7].map((place) => scaleIndex(place, 4))).toEqual([0, 1, 3, 2, 1, 0, 1]);
    expect(scaleIndex(-1, 4)).toBe(1);
  });
});
