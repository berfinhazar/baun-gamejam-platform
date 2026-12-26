import { afterEach, expect, it, vi } from "vitest";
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
  vi.stubEnv("APP_ENV", "production");
  expect(demoEnabled()).toBe(false);
});
