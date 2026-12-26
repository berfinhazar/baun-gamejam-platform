import { expect, it } from "vitest";
import sharp from "sharp";
import { optimize } from "../src/modules/community/upload";
import { counts, validators, visible } from "../src/modules/community/rules";
import type { Principal } from "../src/modules/identity/policy";

const participant: Principal = { userId: "1", systemAdmin: false, roles: [
  { eventId: "a", role: "participant" }, { eventId: "b", role: "organizer" }, { eventId: "c", role: "applicant" },
] };

it("yalnızca ilgili organizatör gizli veya bekleyen medyayı okuyabilir", () => {
  for (const state of ["hidden", "pending"] as const) {
    const row = { eventId: "a", state, visibility: "public" as const };
    expect(visible(null, row)).toBe(false);
    expect(visible(participant, row)).toBe(false);
    expect(visible(participant, { ...row, eventId: "b" })).toBe(true);
  }
});

it("etkinliğe özel gönderiler başvuranlara ve ziyaretçilere kapalıdır", () => {
  const row = { eventId: "a", state: "published", visibility: "event" } as const;
  expect(visible(null, row)).toBe(false);
  expect(visible(participant, row)).toBe(true);
  expect(visible(participant, { ...row, eventId: "c" })).toBe(false);
  expect(visible(null, { ...row, visibility: "public" })).toBe(true);
});

it("boş form yapılandırmasını ve hatalı yaratıcı girdileri reddeder", () => {
  expect(counts.safeParse({ concept: 0, color: 0, sentence: 0 }).success).toBe(false);
  expect(counts.safeParse({ concept: "2", color: "2", sentence: "1" }).success).toBe(true);
  expect(validators.color.safeParse("#ff0088").success).toBe(true);
  expect(validators.color.safeParse("#ff0088;").success).toBe(false);
  expect(validators.concept.safeParse("   ").success).toBe(false);
});

it("dosya türünü doğrular ve fotoğrafları 1600 piksele indirir", async () => {
  const png = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: "red" } }).png().toBuffer();
  expect(await optimize(png, "video/mp4")).toBeNull();
  expect(await optimize(png, "image/jpeg")).toBeNull();
  const result = await optimize(png, "image/png");
  expect(await sharp(result!.bytes).metadata()).toMatchObject({ format: "webp", width: 1600, height: 800 });
});
