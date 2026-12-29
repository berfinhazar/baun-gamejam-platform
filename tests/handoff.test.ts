import { describe, expect, it } from "vitest";
import { handoffAt, ribbon, vortexProgress } from "../src/components/portal/handoff";

describe("girdaptan başlığa geçiş", () => {
  it("girdap dönerken halka görünmez, sahne sonunda her şey yerindedir", () => {
    expect(handoffAt(0.5)).toEqual({ grow: 0, fly: 0, open: 0, lines: [0, 0] });
    expect(handoffAt(1)).toEqual({ grow: 1, fly: 1, open: 1, lines: [1, 1] });
    expect(vortexProgress(1)).toBe(1);
  });

  it("harfler halkadan sırayla çıkar ve kendi yerine oturur", () => {
    expect(ribbon(40, 200, 0, 20)).toEqual({ offset: 0, shown: 0 });
    expect(ribbon(200, 200, 0.5, 20)).toEqual({ offset: 100, shown: 1 });
    expect(ribbon(40, 200, 0.5, 20)).toEqual({ offset: 0, shown: 0 });
    expect(ribbon(0, 200, 1, 20)).toEqual({ offset: 0, shown: 1 });
  });
});
