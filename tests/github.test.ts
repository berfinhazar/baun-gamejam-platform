import { expect, it, vi, afterEach } from "vitest";
import { githubProfile } from "../src/modules/admissions/github";

afterEach(() => vi.unstubAllGlobals());
it("GitHub dışındaki bağlantıları sorgulamaz", async () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  expect(await githubProfile("https://github.com.example.test/demo")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
it("GitHub kesintisinde bir kez yeniden dener ve incelemeyi engellemez", async () => {
  const request = vi.fn().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", request);
  expect(await githubProfile("https://github.com/demo")).toBeNull();
  expect(request).toHaveBeenCalledTimes(2);
});
