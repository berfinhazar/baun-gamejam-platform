/** Bütün yanıtlara eklenen, isteğe göre değişmeyen başlıklar. */
export const staticHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

function origin(value?: string) {
  if (!value || !URL.canParse(value)) return "";
  const url = new URL(value);
  return ["https:", "http:"].includes(url.protocol) ? url.origin : "";
}

export function pagePolicy(nonce: string, { gamesOrigin, secure, development }: {
  gamesOrigin?: string; secure: boolean; development: boolean;
}) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // React style nitelikleri ve etkinlik paleti satır içi stil kullanır.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    `connect-src 'self'${development ? " ws:" : ""}`,
    "worker-src 'self' blob:",
    `frame-src 'self' ${origin(gamesOrigin)}`.trim(),
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(secure ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/**
 * Yüklenen HTML5 paketleri opak origin'de çalışır. Sayfa doğrudan açılsa bile
 * oturum çerezine, depolamaya ve API'ye erişemez; bağlantı kendi klasörüyle sınırlıdır.
 */
export function gamePolicy(webOrigin: string, folder: string) {
  const base = `${webOrigin}${folder}`;
  return [
    "sandbox allow-scripts allow-pointer-lock",
    "default-src 'none'",
    `script-src ${base} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:`,
    `style-src ${base} 'unsafe-inline'`,
    `img-src ${base} data: blob:`,
    `media-src ${base} data: blob:`,
    `font-src ${base} data:`,
    `connect-src ${base} data: blob:`,
    "worker-src blob:",
    "base-uri 'none'",
    "form-action 'none'",
    `frame-ancestors ${webOrigin}`,
  ].join("; ");
}
