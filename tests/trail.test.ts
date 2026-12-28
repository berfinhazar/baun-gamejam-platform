import { describe, expect, it } from "vitest";
import { trailDepth, trailLine, trailPosition, trailSteps } from "../src/components/trail";

describe("navbar yolu", () => {
  const stops = [{ scroll: 400, x: 0.4 }, { scroll: 800, x: 0.5 }];

  it("ışığı bölüme gelindiğinde bağlantısının altına getirir", () => {
    expect(trailPosition(0, 1000, stops)).toBe(0);
    expect(trailPosition(200, 1000, stops)).toBeCloseTo(0.2);
    expect(trailPosition(400, 1000, stops)).toBeCloseTo(0.4);
    expect(trailPosition(800, 1000, stops)).toBeCloseTo(0.5);
    expect(trailPosition(1000, 1000, stops)).toBe(1);
  });

  it("kaydırma sınırlarını ve kaymayan sayfayı güvenle işler", () => {
    expect(trailPosition(-50, 1000)).toBe(0);
    expect(trailPosition(1200, 1000)).toBe(1);
    expect(trailPosition(0, 0, stops)).toBe(0);
    expect(trailPosition(100, 200, stops)).toBeCloseTo(0.5);
  });

  it("çizgi ile ışığın derinliğini aynı basamaklardan üretir", () => {
    expect(trailDepth(0)).toBe(trailSteps[0][1]);
    expect(trailDepth(1)).toBe(trailSteps.at(-1)![1]);
    expect(trailLine()).toMatch(/^M0 2H50V7H90/);
    expect(trailLine()).toMatch(/H1000$/);
  });
});
