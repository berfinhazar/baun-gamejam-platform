import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { getDb } from "../../db/client";
import { files, storageQuotas } from "../../db/schema";
import { optimize } from "../community/upload";
import { DomainError } from "../events/service";
import { deletePrivateFile, putObject, scanPrivateFile } from "./storage";

type Transaction = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type Access = typeof files.$inferInsert.access;
export type StoredFile = Pick<typeof files.$inferInsert, "storageKey" | "mimeType" | "bytes" | "sha256" | "originalName">;

const documents = {
  "application/pdf": { extension: "pdf", magic: "%PDF-" },
  "application/zip": { extension: "zip", magic: "PK\u0003\u0004" },
  "application/x-zip-compressed": { extension: "zip", magic: "PK\u0003\u0004" },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { extension: "pptx", magic: "PK\u0003\u0004" },
} as const;

export function pickFile(value: FormDataEntryValue | null) {
  return value instanceof File && value.size > 0 ? value : null;
}

export async function storeBytes(bytes: Buffer, { eventId, folder, extension, mimeType, name }: {
  eventId: string; folder: string; extension: string; mimeType: string; name: string;
}): Promise<StoredFile> {
  if (!await scanPrivateFile(bytes)) throw new DomainError("Dosya güvenlik taramasından geçemedi.");
  // Özgün dosya adı depoya ve yanıtlara taşınmaz.
  const storageKey = `${folder}/${eventId}/${randomUUID()}.${extension}`;
  await putObject(storageKey, bytes, mimeType);
  return { storageKey, mimeType, bytes: BigInt(bytes.length), sha256: createHash("sha256").update(bytes).digest("hex"), originalName: `${name}.${extension}` };
}

/** Görseli yeniden kodlar; EXIF ve konum bilgisi çıktıya geçmez. */
export async function storeImage(file: File, eventId: string, folder: string, name: string) {
  if (file.size > 8 * 1024 * 1024) throw new DomainError("Görsel en fazla 8 MB olabilir.");
  const media = await optimize(Buffer.from(await file.arrayBuffer()), file.type);
  if (!media || media.mimeType !== "image/webp") throw new DomainError("Görsel JPEG, PNG veya WebP olmalı.");
  return storeBytes(media.bytes, { eventId, folder, extension: "webp", mimeType: "image/webp", name });
}

export async function storeDocument(file: File, eventId: string) {
  if (file.size > 10 * 1024 * 1024) throw new DomainError("Dosya en fazla 10 MB olabilir.");
  if (file.type.startsWith("image/")) return storeImage(file, eventId, "material", "materyal");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (file.type === "video/mp4") {
    if (!await optimize(bytes, file.type)) throw new DomainError("Video geçerli bir MP4 olmalı.");
    return storeBytes(bytes, { eventId, folder: "material", extension: "mp4", mimeType: file.type, name: "materyal" });
  }
  const kind = Object.hasOwn(documents, file.type) ? documents[file.type as keyof typeof documents] : null;
  if (!kind || !bytes.subarray(0, kind.magic.length).equals(Buffer.from(kind.magic, "latin1"))) {
    throw new DomainError("PDF, PPTX, ZIP, MP4 veya görsel yükle. İçerik dosya türüyle eşleşmeli.");
  }
  return storeBytes(bytes, { eventId, folder: "material", extension: kind.extension, mimeType: file.type, name: "materyal" });
}

/** Kota artışı ve dosya kaydı aynı işlemdedir. Kota aşımı işlemin tamamını geri alır. */
export async function recordFile(tx: Transaction, stored: StoredFile, eventId: string, ownerId: string, access: Access) {
  const [quota] = await tx.update(storageQuotas).set({ usedBytes: sql`${storageQuotas.usedBytes} + ${stored.bytes}` })
    .where(and(eq(storageQuotas.eventId, eventId), sql`${storageQuotas.usedBytes} + ${stored.bytes} <= ${storageQuotas.maxBytes}`))
    .returning({ id: storageQuotas.id });
  if (!quota) throw new DomainError("Etkinliğin depolama kotası yetersiz.");
  const [row] = await tx.insert(files).values({ ...stored, eventId, ownerId, access, scanState: "clean" }).returning({ id: files.id });
  return row.id;
}

/** Veritabanı işlemi başarısız olursa depoda sahipsiz dosya bırakmaz. */
export async function withStoredFiles<T>(work: (keep: (file: Promise<StoredFile>) => Promise<StoredFile>) => Promise<T>) {
  const stored: string[] = [];
  try {
    return await work(async (file) => {
      const result = await file;
      stored.push(result.storageKey);
      return result;
    });
  } catch (error) {
    await Promise.all(stored.map((key) => deletePrivateFile(key).catch(() => console.error("Depodaki geçici dosya temizlenemedi."))));
    throw error;
  }
}
