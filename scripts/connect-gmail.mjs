import { execFileSync } from "node:child_process";
import { chmod, mkdir, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";

function prompt(label, hidden = false) {
  // Never put credentials in process arguments, terminal history or logs.
  const script = `text returned of (display dialog "${label}" default answer ""${hidden ? " with hidden answer" : ""} with title "Game Jam · Gmail bağlantısı")`;
  return execFileSync("/usr/bin/osascript", ["-e", "use scripting additions", "-e", "activate", "-e", script], {encoding:"utf8", stdio:["ignore","pipe","ignore"]}).trim();
}

let failure = "Giriş iptal edildi veya pencere açılamadı.";
try {
  if (process.platform !== "darwin") throw new Error();
  const user = (process.env.COURSE_GMAIL_ADDRESS || prompt("Gönderici Gmail adresi")).trim().toLowerCase();
  if (!/^[a-z0-9.]+@gmail[.]com$/.test(user)) throw new Error();
  const pass = prompt(user + " için Google uygulama şifresini gir (16 karakter). Normal hesap şifreni kullanma. Bağlantı bilgileri bu Mac’te kullanıcı klasöründe saklanacak.", true).replaceAll(" ", "");
  failure = "Google uygulama şifresi 16 karakter olmalı.";
  if (!/^[a-zA-Z0-9]{16}$/.test(pass)) throw new Error();
  const smtp = nodemailer.createTransport({host:"smtp.gmail.com", port:465, secure:true, auth:{user, pass}, connectionTimeout:10000});
  failure = "Gmail bağlantısı doğrulanamadı.";
  await smtp.verify();
  failure = "Bağlantı doğrulandı ancak yerel ayarlar kaydedilemedi.";
  const dir = join(homedir(), "Library", "Application Support", "BAUN-GameJam");
  await mkdir(dir, {recursive:true, mode:0o700});
  await chmod(dir, 0o700);
  const temp = join(dir, randomUUID());
  const url = "smtps://" + encodeURIComponent(user) + ":" + encodeURIComponent(pass) + "@smtp.gmail.com:465";
  await writeFile(temp, "COURSE_SMTP_URL=" + url + "\nCOURSE_SMTP_FROM=" + user + "\n", {mode:0o600, flag:"wx"});
  await rename(temp, join(dir, "course.env"));
  console.log("Gmail bağlantısı doğrulandı. Yerel sunucuyu course.env ile yeniden başlat.");
} catch (error) {
  console.error(error.code === "EAUTH" ? "Gmail uygulama şifresini kabul etmedi." : failure);
  process.exitCode = 1;
}
