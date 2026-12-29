import { describe, expect, it } from "vitest";
import { handoffAt, vortexProgress } from "../src/components/portal/handoff";

describe("girdabın içinden başlığa geçiş", () => {
  it("girdap dönerken yuvarlak kapalıdır, sahne sonunda her şey yerindedir", () => {
    expect(handoffAt(0.4)).toEqual({ hole: 0, rim: 0, title: 0, settle: 0 });
    expect(handoffAt(1)).toEqual({ hole: 1, rim: 1, title: 1, settle: 1 });
    expect(vortexProgress(1)).toBe(1);
  });

  it("yuvarlak kaydırdıkça hep büyür, başlık ancak o açıldıktan sonra yerine kayar", () => {
    const steps = Array.from({ length: 50 }, (_, index) => handoffAt(0.47 + index * 0.0075));
    for (let index = 1; index < steps.length; index += 1) {
      expect(steps[index].hole).toBeGreaterThan(steps[index - 1].hole);
    }
    expect(handoffAt(0.8)).toMatchObject({ title: 1, settle: 0 });
  });
});
