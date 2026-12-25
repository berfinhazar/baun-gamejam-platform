import { createConnection } from "node:net";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const maxTranscript = 10 * 1024 * 1024;

export function storage() {
  const { PRIVATE_BUCKET: bucket, S3_ENDPOINT: endpoint, S3_REGION: region } = process.env;
  if (!bucket || !region) throw new Error("Özel dosya deposu yapılandırılmadı.");
  return { bucket, client: new S3Client({ endpoint, region, forcePathStyle: Boolean(endpoint) }) };
}

export async function verifyPdf(file: File) {
  if (file.type !== "application/pdf" || file.size < 8 || file.size > maxTranscript) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  return bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) ? bytes : null;
}

export function scanPrivateFile(bytes: Buffer) {
  const host = process.env.CLAMD_HOST;
  const port = Number(process.env.CLAMD_PORT ?? 3310);
  if (!host) throw new Error("Dosya tarayıcısı yapılandırılmadı.");

  return new Promise<boolean>((resolve, reject) => {
    const connection = createConnection({ host, port });
    let response = "";
    connection.setTimeout(12_000, () => connection.destroy(new Error("Dosya taraması zaman aşımına uğradı.")));
    connection.once("error", reject);
    connection.once("connect", () => {
      connection.write("zINSTREAM\0");
      for (let offset = 0; offset < bytes.length; offset += 64 * 1024) {
        const chunk = bytes.subarray(offset, offset + 64 * 1024);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        connection.write(size);
        connection.write(chunk);
      }
      connection.write(Buffer.alloc(4));
    });
    connection.on("data", (data: Buffer) => {
      response += data.toString("utf8");
      if (response.length > 4096) connection.destroy(new Error("Tarama yanıtı geçersiz."));
      if (response.includes("\0")) connection.end();
    });
    connection.once("end", () => {
      if (response === "stream: OK\0") resolve(true);
      else if (/ FOUND\0$/.test(response)) resolve(false);
      else reject(new Error("Dosya taraması tamamlanamadı."));
    });
  });
}

export async function putPrivatePdf(key: string, bytes: Buffer) {
  const { bucket, client } = storage();
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: key, Body: bytes, ContentType: "application/pdf", ContentDisposition: "attachment",
    CacheControl: "private, no-store",
  }), { abortSignal: AbortSignal.timeout(12_000) });
}

export async function deletePrivateFile(key: string) {
  const { bucket, client } = storage();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(12_000) });
}

export async function privateDownload(key: string) {
  const { bucket, client } = storage();
  return getSignedUrl(client, new GetObjectCommand({
    Bucket: bucket, Key: key, ResponseContentDisposition: "attachment", ResponseCacheControl: "private, no-store",
  }), { expiresIn: 60 });
}
