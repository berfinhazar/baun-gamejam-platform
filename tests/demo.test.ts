import { afterEach, expect, it, vi } from "vitest";
import { courseForm } from "../src/modules/admissions/window";
import { demoEnabled } from "../src/modules/identity/demo";

afterEach(() => vi.unstubAllEnvs());

it("ortak hesapları yalnızca ayrılmış demo veritabanında açar", () => {
  vi.stubEnv("APP_ENV", "test").stubEnv("DEMO_ACCESS", "true").stubEnv("DEMO_PASSWORD", "fixture");
  for (const value of ["", "invalid", "postgres://localhost/real"]) {
    vi.stubEnv("DATABASE_URL", value);
    expect(demoEnabled()).toBe(false);
  }
  vi.stubEnv("DATABASE_URL", "postgres://localhost/gamejam_demo?sslmode=require");
  expect(demoEnabled()).toBe(true);
  const event = { id: "c0de0000-0000-4000-8000-000000000100", slug: "demo-basvuru" };
  expect(courseForm(event)).toBe(true);
  expect(courseForm({ ...event, id: "other" })).toBe(false);
  expect(courseForm({ ...event, slug: "other" })).toBe(false);
  vi.stubEnv("APP_ENV", "production");
  expect(courseForm(event)).toBe(false);
  expect(demoEnabled()).toBe(false);
});
