import { unzipSync } from "fflate";

export const maxPackage = 25 * 1024 * 1024;
const maxUnpacked = 80 * 1024 * 1024;
const maxFiles = 600;

const types: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8", json: "application/json; charset=utf-8", txt: "text/plain; charset=utf-8",
  wasm: "application/wasm", data: "application/octet-stream", pck: "application/octet-stream", bin: "application/octet-stream",
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", ico: "image/x-icon",
  mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm",
  ttf: "font/ttf", otf: "font/otf", woff: "font/woff", woff2: "font/woff2", glb: "model/gltf-binary", gltf: "model/gltf+json",
  fnt: "text/plain; charset=utf-8", atlas: "text/plain; charset=utf-8", tmx: "application/xml", xml: "application/xml",
};

export class PackageError extends Error {}

function extension(path: string) {
  return path.slice(path.lastIndexOf(".") + 1).toLowerCase();
}

export function gameContentType(path: string) {
  return types[extension(path)];
}

const ignored = (path: string) => path.endsWith("/") || path.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db)$/.test(path);

/**
 * ZIP dizinini açmadan önce denetler: yol, tür, dosya sayısı ve açılmış boyut.
 * Paket sunucuda çalıştırılmaz; dosyalar yalnızca okunup izole yanıtla sunulur.
 */
export function openPackage(bytes: Uint8Array) {
  if (bytes.length > maxPackage) throw new PackageError("Oyun paketi en fazla 25 MB olabilir.");
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4) throw new PackageError("Oyun paketi geçerli bir ZIP olmalı.");
  let count = 0;
  let total = 0;
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: ({ name, originalSize }) => {
      if (ignored(name)) return false;
      if (name.length > 240 || name.startsWith("/") || /[\\:\0]/.test(name) || name.split("/").some((part) => !part || part === "." || part === "..")) {
        throw new PackageError("Pakette geçersiz dosya yolu var.");
      }
      if (!types[extension(name)]) throw new PackageError(`Pakette izin verilmeyen dosya türü var: ${name.slice(-60)}`);
      count += 1;
      total += originalSize;
      if (count > maxFiles || total > maxUnpacked) throw new PackageError("Paket en fazla 600 dosya ve açıldığında 80 MB olabilir.");
      return true;
    } });
  } catch (error) {
    if (error instanceof PackageError) throw error;
    throw new PackageError("ZIP dosyası açılamadı.");
  }
  // Dizin kaydındaki boyut yanlış bildirilmiş olabilir; açılan veriyi yeniden say.
  if (Object.values(entries).reduce((sum, file) => sum + file.length, 0) > maxUnpacked) throw new PackageError("Paket açıldığında 80 MB sınırını aşıyor.");

  const names = Object.keys(entries);
  const top = names[0]?.split("/")[0];
  const prefix = !entries["index.html"] && top && names.every((name) => name.startsWith(`${top}/`)) ? `${top}/` : "";
  const files = new Map(names.map((name) => [name.slice(prefix.length), entries[name]]));
  if (!files.has("index.html")) throw new PackageError("Paketin kökünde index.html bulunmalı.");
  return files;
}
