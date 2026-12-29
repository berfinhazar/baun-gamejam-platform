import { Pool } from "pg";

/**
 * Empties the demo database once when DEMO_RESET holds a later moment than the last setup.
 * The value can stay in the host's settings: restarts after the reset change nothing.
 */
const { APP_ENV, DEMO_ACCESS, DATABASE_URL, DEMO_RESET } = process.env;
if (APP_ENV !== "test" || DEMO_ACCESS !== "true" || !DATABASE_URL || new URL(DATABASE_URL).pathname !== "/gamejam_demo") {
  throw new Error("Yalnızca ayrılmış gamejam_demo veritabanı sıfırlanabilir.");
}
// Written as Turkish local time, for example 2027-01-05 14:30.
const match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(DEMO_RESET?.trim() ?? "");
const moment = match ? new Date(`${match[1]}T${match[2]}:00+03:00`) : null;
if (!moment || Number.isNaN(moment.getTime())) throw new Error("DEMO_RESET biçimi: 2027-01-05 14:30");

const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });
try {
  const { rows: [{ ready }] } = await pool.query("select to_regclass('public.users') is not null as ready");
  const { rows: [setup] } = ready ? await pool.query<{ at: Date | null }>(
    "select created_at as at from users where email = 'administrator@gamejam.example.test'") : { rows: [] };
  if (moment <= new Date() && setup?.at && setup.at < moment) {
    await pool.query("begin; drop schema public cascade; drop schema if exists drizzle cascade; create schema public; commit");
    console.log("Demo verileri sıfırlandı.");
  } else console.log("DEMO_RESET zamanı daha önce uygulanmış veya henüz gelmemiş. Veriler korundu.");
} finally {
  await pool.end();
}
