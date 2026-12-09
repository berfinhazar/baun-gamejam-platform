import { describe, expect, it } from "vitest";
import { criteriaConfig } from "../src/modules/admissions/scoring";

describe("aday seçimi ölçütleri", () => {
  const criterion = { label: "Ölçüt", weight: 100, min: 0, max: 10 };
  it("ağırlığı 100 olan geçerli bir sürümü kabul eder", () => {
    expect(criteriaConfig.safeParse([criterion]).success).toBe(true);
  });
  it("eksik ağırlığı, ters puan aralığını ve yinelenen ölçüt adını reddeder", () => {
    expect(criteriaConfig.safeParse([{ ...criterion, weight: 80 }]).success).toBe(false);
    expect(criteriaConfig.safeParse([{ ...criterion, min: 10 }]).success).toBe(false);
    expect(criteriaConfig.safeParse([{ ...criterion, weight: 50 }, { ...criterion, weight: 50 }]).success).toBe(false);
  });
});
