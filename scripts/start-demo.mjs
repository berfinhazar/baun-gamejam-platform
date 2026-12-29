import { createHash } from "node:crypto";
import { cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import pg from "pg";

const { APP_ENV, DEMO_ACCESS, DEMO_DATA_SECRET, DATABASE_URL, DEMO_PASSWORD, RENDER_EXTERNAL_URL, RENDER_GIT_COMMIT } = process.env;
if (APP_ENV !== "test" || DEMO_ACCESS !== "true" || !DEMO_DATA_SECRET || !DATABASE_URL ||
    new URL(DATABASE_URL).pathname !== "/gamejam_demo") {
  throw new Error("Bu komut yalnızca ayrılmış gamejam_demo veritabanında çalışır.");
}
if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 12 || DEMO_PASSWORD.length > 128) {
  throw new Error("DEMO_PASSWORD 12–128 karakter olmalıdır.");
}
process.env.BETTER_AUTH_URL ||= RENDER_EXTERNAL_URL;
if (!process.env.BETTER_AUTH_URL?.startsWith("https://")) throw new Error("HTTPS adresi gerekli.");
process.env.APP_DATA_KEY = createHash("sha256").update(DEMO_DATA_SECRET).digest("hex");
// The host's image may not include a font with Turkish letters for certificates.
process.env.CERTIFICATE_FONT_PATH ||= resolve("node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf");
// Shown on the instructor's sign-in page: short enough to type, different on every installation.
process.env.TEACHER_PASSWORD ||= "gamejam-" + createHash("sha256").update("teacher\0" + DEMO_DATA_SECRET).digest("hex").slice(0, 6);
if (process.env.TEACHER_PASSWORD === DEMO_PASSWORD) throw new Error("TEACHER_PASSWORD, DEMO_PASSWORD değerinden farklı olmalıdır.");
process.env.HOSTNAME = "0.0.0.0";
if (process.env.DEMO_RESET) execFileSync(process.execPath, ["--import", "tsx", "scripts/reset-demo.ts"], { stdio: "inherit" });
// A free server restarts after every idle period. The mark on the users table skips the setup when this version already ran it.
const mark = createHash("sha256").update([RENDER_GIT_COMMIT, DEMO_PASSWORD, process.env.TEACHER_PASSWORD, process.env.APP_DATA_KEY].join("\0")).digest("hex");
async function query(text) {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try { return (await client.query(text)).rows; } finally { await client.end(); }
}
const [{ done }] = await query("select obj_description(to_regclass('public.users'), 'pg_class') as done");
if (!RENDER_GIT_COMMIT || done !== mark) {
  for (const task of ["db:migrate", "db:seed"]) execFileSync("npm", ["run", task], { stdio: "inherit" });
  await query(`comment on table public.users is '${mark}'`);
}
cpSync("public", ".next/standalone/public", { recursive: true });
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
await import("../.next/standalone/server.js");
