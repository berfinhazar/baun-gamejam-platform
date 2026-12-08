import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

// Drizzle reads every metadata file. Stage only source files and portable migration metadata.
const project = process.cwd();
const stage = mkdtempSync(join(tmpdir(), "gamejam-drizzle-"));
const filter = (source: string) => !basename(source).startsWith("._");

try {
  for (const path of ["drizzle.config.ts", "src/db/schema", "drizzle"]) {
    cpSync(resolve(project, path), join(stage, path), { recursive: true, filter });
  }
  symlinkSync(resolve(project, "node_modules"), join(stage, "node_modules"), "junction");

  const result = spawnSync(process.execPath, [
    resolve(project, "node_modules/drizzle-kit/bin.cjs"), "generate", ...process.argv.slice(2),
  ], { cwd: stage, stdio: "inherit" });

  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
  else cpSync(join(stage, "drizzle"), resolve(project, "drizzle"), { recursive: true, filter });
} finally {
  rmSync(stage, { recursive: true, force: true });
}
