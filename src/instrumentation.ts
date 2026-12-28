/** Render's free plan has no background workers, so the shared demo sends its queue from the web process. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { demoEnabled } = await import("./modules/identity/demo");
  if (!demoEnabled()) return;
  const [{ createMailer }, { startOutboxWorker }] = await Promise.all([
    import("./modules/delivery/mailer"), import("./modules/delivery/outbox"),
  ]);
  const mailer = createMailer();
  if (!mailer) console.warn("E-posta göndericisi tanımlı değil. İletiler kuyrukta bekleyecek.");
  void startOutboxWorker(mailer);
  const { startScheduler } = await import("./modules/notifications/jobs");
  void startScheduler();
}
