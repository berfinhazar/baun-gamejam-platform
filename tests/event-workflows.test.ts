import { describe, expect, it } from "vitest";
import { customAnswer } from "../src/modules/admissions/form";
import { eventInput } from "../src/modules/events/service";
import { allocateTeams } from "../src/modules/operations/service";

describe("etkinlik kuralları", () => {
  it("yetersiz dağılımı reddeder ve yeterli havuzda her takıma dengeli ve benzersiz üyeler verir", () => {
    const programmers = Array.from({ length: 4 }, (_, index) => ({ id: `p${index}`, categoryId: "p" }));
    const designers = Array.from({ length: 2 }, (_, index) => ({ id: `d${index}`, categoryId: "d" }));
    const rules = [{ categoryId: "p", quantity: 2 }, { categoryId: "d", quantity: 1 }];
    expect(() => allocateTeams([...programmers, designers[0]], 2, rules)).toThrow("yeterli katılımcı");
    const groups = allocateTeams([...programmers, ...designers], 2, rules);
    expect(groups.map((group) => group.map(({ categoryId }) => categoryId).sort())).toEqual([["d", "p", "p"], ["d", "p", "p"]]);
    expect(new Set(groups.flat().map(({ id }) => id)).size).toBe(6);
  });
  it("dinamik URL cevabında etkin içerik şemalarını engeller", () => {
    expect(customAnswer("url", "javascript:alert(1)")?.success).toBe(false);
    expect(customAnswer("url", "https://example.test/portfolio")?.success).toBe(true);
  });
  it("bozuk zaman dilimi ve eksik etkinlik konfigürasyonunu reddeder", () => {
    expect(eventInput.safeParse({ title: "Demo", timezone: "Somewhere" }).success).toBe(false);
  });
});
