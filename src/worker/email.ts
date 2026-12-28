import "dotenv/config";
import { getDb } from "../db/client";
import { createMailer } from "../modules/delivery/mailer";
import { startOutboxWorker } from "../modules/delivery/outbox";
import { startScheduler } from "../modules/notifications/jobs";

const mailer = createMailer();
if (!mailer) throw new Error("SMTP_FROM ile birlikte SMTP_URL veya BREVO_API_KEY gerekli.");
const stop = new AbortController();
process.on("SIGTERM", () => stop.abort());
process.on("SIGINT", () => stop.abort());

await Promise.all([startOutboxWorker(mailer, stop.signal), startScheduler(stop.signal)]);
mailer.close();
await getDb().$client.end();
