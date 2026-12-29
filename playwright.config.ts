import { defineConfig } from "@playwright/test";

const origin = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:3321");
if (!["127.0.0.1", "localhost"].includes(origin.hostname) || origin.protocol !== "http:") {
  throw new Error("Smoke taraması yalnızca yerel sentetik ortamı kabul eder.");
}

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  // Kurulu tarayıcı Playwright'ın kendi sürümü değilse yolu E2E_BROWSER_PATH ile verilir.
  use: { baseURL: origin.origin, ...(process.env.E2E_BROWSER_PATH ? { launchOptions: { executablePath: process.env.E2E_BROWSER_PATH } }
    : { channel: process.env.E2E_BROWSER_CHANNEL ?? "chrome" }) },
});
