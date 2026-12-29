const escapes: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text: string) => text.replace(/[&<>"']/g, (char) => escapes[char]);

/** Only pages of this site become buttons. A link written by a person stays plain text. */
function buttonLabel(link: string) {
  const origin = process.env.BETTER_AUTH_URL;
  if (!origin || !URL.canParse(link) || !URL.canParse(origin)) return null;
  const url = new URL(link);
  if (url.origin !== new URL(origin).origin) return null;
  if (url.pathname === "/panel/davetler") return "Giriş yap ve katılımını onayla";
  if (url.pathname === "/baglanti") return url.searchParams.get("purpose") === "activate" ? "Parolanı oluştur" : "Parolanı yenile";
  return null;
}

function paragraph(text: string) {
  const buttons: string[] = [];
  const rest = text.replace(/https?:\/\/[^\s<>"]+/g, (link) => {
    const label = buttonLabel(link);
    if (!label) return link;
    const href = escape(link);
    buttons.push(`<p style="margin:0 0 8px"><a href="${href}" style="display:inline-block;padding:14px 22px;background:#e9b765;color:#0b1218;font-weight:700;text-decoration:none">${label}</a></p>`
      + `<p style="margin:0 0 24px;font-size:12px;line-height:1.5;color:#56626d;word-break:break-all">Düğme açılmazsa bu adresi kopyala: ${href}</p>`);
    return "";
  }).trim();
  return (rest && `<p style="margin:0 0 16px">${escape(rest).replace(/\n/g, "<br>")}</p>`) + buttons.join("");
}

/** Builds the HTML part from the plain text, so both parts always say the same thing. */
export function mailHtml(text: string) {
  return `<!doctype html><html lang="tr"><body style="margin:0;padding:24px 12px;background:#eef2f5">`
    + `<div style="max-width:560px;margin:0 auto;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:#17212a">`
    + `<div style="padding:20px 28px;background:#0b1218;color:#ffffff;font-weight:700;letter-spacing:1px">BAÜN <span style="color:#e9b765">GAME JAM</span></div>`
    + `<div style="padding:28px 28px 12px">${text.split(/\n{2,}/).map(paragraph).join("")}</div></div></body></html>`;
}
