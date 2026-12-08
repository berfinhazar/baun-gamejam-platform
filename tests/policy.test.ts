import { describe, expect, it } from "vitest";
import { canAccess } from "../src/modules/identity/policy";
import { contrastRatio, parsePalette } from "../src/theme/tokens";

const organizer = {
  userId: "organizer", systemAdmin: true,
  roles: [{ eventId: "a", role: "organizer" as const }],
};

describe("kaynak yetkilendirmesi", () => {
  it("sistem yöneticiliğini etkinlik erişimine dönüştürmez", () => {
    expect(canAccess(organizer, { kind: "application", eventId: "a", ownerId: "student" })).toBe(true);
    expect(canAccess(organizer, { kind: "application", eventId: "b", ownerId: "student" })).toBe(false);
  });

  it("jüri taslağı için aynı etkinlik, sahiplik ve açık durum arar", () => {
    const juror = { userId: "juror", systemAdmin: false, roles: [{ eventId: "a", role: "juror" as const }] };
    const review = { kind: "jury-review" as const, eventId: "a", ownerId: "juror", finalized: false };
    expect(canAccess(juror, review)).toBe(true);
    expect(canAccess(juror, { ...review, ownerId: "another" })).toBe(false);
    expect(canAccess(juror, { ...review, finalized: true })).toBe(false);
  });

  it("takım alanı için aktif üyelik ve katılımcı rolünü birlikte arar", () => {
    const participant = { userId: "member", systemAdmin: false, roles: [{ eventId: "a", role: "participant" as const }] };
    expect(canAccess(participant, { kind: "team", eventId: "a", activeMember: true })).toBe(true);
    expect(canAccess(participant, { kind: "team", eventId: "a", activeMember: false })).toBe(false);
  });
});

describe("tema tokenları", () => {
  it("CSS olarak kullanılamayacak değerleri ve düşük kontrastı reddeder", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21);
    expect(parsePalette({ background: "url(https://example.test)" })).toBeNull();
    expect(parsePalette({
      background: "#101010", surface: "#222222", text: "#232323", accent: "#65F8BE",
      lightBackground: "#FFFFFF", lightText: "#000000",
    })).toBeNull();
  });
});
