import { execFileSync } from "node:child_process";
import { chmod, mkdir, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

function prompt(label, hidden = false) {
  // Never put credentials in process arguments, terminal history or logs.
  const script = `text returned of (display dialog "${label}" with title "Game Jam · Gmail bağlantısı" default answer ""${hidden ? " with hidden answer" : ""})`;
  return execFileSync("/usr/bin/osascript", ["-e", script], {encoding:"utf8", stdio:["ignore","pipe","ignore"]}).trim();
}

try {
  if (process.platform !== "darwin") throw new Error();
  const user = prompt("Gönderici Gmail adresi").toLowerCase();
  if (!/^[a-z0-9.]+@gmail[.]com$/.test(user)) throw new Error();
  const pass = prompt("Google hesabında oluşturduğun 16 karakterli uygulama şifresini gir. Normal hesap şifreni kullanma.", true).replaceAll(" ", "");
  if (!/^[a-zA-Z0-9]{16}$/.test(pass)) throw new Error();
  const smtp = nodemailer.createTransport({host:"smtp.gmail.com", port:465, secure:true, auth:{user, pass}, connectionTimeout:10000});
  await smtp.verify();
  const dir = join(homedir(), "Library", "Application Support", "BAUN-GameJam");
  await mkdir(dir, {recursive:true, mode:0o700});
  await chmod(dir, 0o700);
  const temp = join(dir, randomUUID());
  const url = "smtps://" + encodeURIComponent(user) + ":" + encodeURIComponent(pass) + "@smtp.gmail.com:465";
  await writeFile(temp, "COURSE_SMTP_URL=" + url + "\nCOURSE_SMTP_FROM=" + user + "\n", {mode:0o600, flag:"wx"});
  await rename(temp, join(dir, "course.env"));
  console.log("Gmail bağlantısı doğrulandı. Yerel sunucuyu course.env ile yeniden başlat.");
} catch {
  console.error("Bağlantı iptal edildi veya doğrulanamadı. Gmail adresini ve uygulama şifresini kontrol et.");
  process.exitCode = 1;
}
