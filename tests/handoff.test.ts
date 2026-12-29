import { describe, expect, it } from "vitest";
import { handoffAt, vortexAt } from "../src/components/portal/handoff";

describe("girdaptan O harfiyle çıkış", () => {
  it("önce girdabın içine girilir, harf ancak en derin noktadan sonra görünür", () => {
    expect(vortexAt(0)).toEqual({ at: 0, deepest: 0, back: 0 });
    expect(vortexAt(0.58)).toEqual({ at: 1, deepest: 1, back: 0 });
    expect(handoffAt(0.58)).toEqual({ out: 0, settle: 0 });
  });

  it("kaydırma sürerken girdap geri açılır, merkezi ortada kalır", () => {
    const steps = [0.6, 0.66, 0.72, 0.8, 0.88].map(vortexAt);
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index].at).toBeLessThan(steps[index - 1].at);
      expect(steps[index].back).toBeGreaterThan(steps[index - 1].back);
      expect(steps[index].deepest).toBe(1);
    }
  });

  it("harf ortada beklemeden yerine kayar, sahne bitmeden oturur", () => {
    expect(handoffAt(0.75).settle).toBe(0);
    expect(handoffAt(0.79).settle).toBeGreaterThan(0);
    expect(handoffAt(0.89)).toEqual({ out: 1, settle: 1 });
    expect(handoffAt(1)).toEqual({ out: 1, settle: 1 });
  });
});
