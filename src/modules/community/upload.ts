import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { putObject, scanPrivateFile } from "../delivery/storage";

export async function optimize(bytes: Buffer, mimeType: string) {
  if (mimeType === "video/mp4") {
    if (bytes.length < 24 || bytes.toString("ascii", 4, 8) !== "ftyp" ||
        !["isom", "iso2", "mp41", "mp42", "avc1", "M4V "].includes(bytes.toString("ascii", 8, 12))) return null;
    return { bytes, mimeType, extension: "mp4" };
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return null;
  const image = sharp(bytes, { limitInputPixels: 32000000 });
  const metadata = await image.metadata().catch(() => null);
  if (!metadata || "image/" + metadata.format !== mimeType) return null;
  const webp = await image.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 }).toBuffer().catch(() => null);
  return webp ? { bytes: webp, mimeType: "image/webp", extension: "webp" } : null;
}

export async function upload(file: FormDataEntryValue | null, eventId: string, folder = "media") {
  if (!(file instanceof File) || !file.size || file.size > 10 * 1024 ** 2) return null;
  const source = Buffer.from(await file.arrayBuffer());
  if (!await scanPrivateFile(source)) return null;
  const media = await optimize(source, file.type);
  if (!media) return null;
  const storageKey = folder + "/" + eventId + "/" + randomUUID() + "." + media.extension;
  await putObject(storageKey, media.bytes, media.mimeType);
  return { storageKey, mimeType: media.mimeType, bytes: BigInt(media.bytes.length), originalName: "jam." + media.extension,
    sha256: createHash("sha256").update(media.bytes).digest("hex") };
}
