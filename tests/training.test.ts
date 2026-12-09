import { describe, expect, it } from "vitest";
import { calculatePayout } from "../src/modules/training/rules";

describe("hakediş", () => {
  it("dakika üzerinden kuruş hassasiyetinde yuvarlar", () => {
    expect(calculatePayout(100_00n, 90)).toBe(150_00n);
    expect(calculatePayout(1n, 30)).toBe(1n);
    expect(calculatePayout(1n, 29)).toBe(0n);
    expect(calculatePayout(350_00n, 0)).toBe(0n);
  });

  it("geçersiz süre ve tarifeyi reddeder", () => {
    expect(() => calculatePayout(-1n, 60)).toThrow(RangeError);
    expect(() => calculatePayout(100n, 0.5)).toThrow(RangeError);
  });
});
