import { createReadStream } from "node:fs";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const maxTranscript = 10 * 1024 * 1024;

export function storage() {
  const { PRIVATE_BUCKET: bucket, S3_ENDPOINT: endpoint, S3_REGION: region } = process.env;
  if (!bucket || !region) throw new Error("Özel dosya deposu yapılandırılmadı.");
  return { bucket, client: new S3Client({ endpoint, region, forcePathStyle: Boolean(endpoint) }) };
}

/**
 * S3 tanımlı değilse yalnızca geliştirme ve test ortamında yerel klasör kullanılır.
 * Üretimde yapılandırılmamış depo hata verir.
 */
function localRoot() {
  if (process.env.PRIVATE_BUCKET || !["development", "test"].includes(process.env.APP_ENV ?? "")) return null;
  return resolve(process.env.STORAGE_DIR || join(tmpdir(), "gamejam-dosyalar"));
}

function localPath(root: string, key: string) {
  const path = resolve(root, key);
  if (!path.startsWith(root + sep)) throw new Error("Dosya anahtarı geçersiz.");
  return path;
}

export async function putObject(key: string, bytes: Buffer, contentType: string) {
  const root = localRoot();
  if (root) {
    const path = localPath(root, key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: "wx" });
    return;
  }
  const { bucket, client } = storage();
  await client.send(new PutObjectCommand({
    Bucket: bucket, Key: key, Body: bytes, ContentType: contentType, CacheControl: "private, no-store",
  }), { abortSignal: AbortSignal.timeout(30_000) });
}

export async function getObject(key: string) {
  const root = localRoot();
  if (root) return readFile(localPath(root, key));
  const { bucket, client } = storage();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(30_000) });
  if (!result.Body) throw new Error("Dosya boş.");
  return Buffer.from(await result.Body.transformToByteArray());
}

/** Tarayıcıya akış olarak verilen dosya. Aralık isteği `bytes=0-` biçiminde doğrulanmış olmalıdır. */
export async function streamObject(key: string, range?: string) {
  const root = localRoot();
  if (root) {
    const path = localPath(root, key);
    const { size } = await stat(path);
    const [, first, last] = range?.match(/^bytes=(\d+)-(\d*)$/) ?? [];
    const start = first ? Number(first) : 0;
    const end = last ? Math.min(Number(last), size - 1) : size - 1;
    if (start > end) return null;
    return {
      body: Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>,
      length: end - start + 1, contentRange: range ? `bytes ${start}-${end}/${size}` : undefined,
    };
  }
  const { client, bucket } = storage();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: range }));
  if (!result.Body) return null;
  return { body: result.Body.transformToWebStream(), length: result.ContentLength, contentRange: result.ContentRange };
}

export async function verifyPdf(file: File) {
  if (file.type !== "application/pdf" || file.size < 8 || file.size > maxTranscript) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  return bytes.subarray(0, 5).equals(Buffer.from("%PDF-")) ? bytes : null;
}

// Antivirüslerin tanıdığı zararsız EICAR deneme imzası. Kaynakta bütün hâliyle durmaz.
const testSignature = Buffer.from(["X5O!P%@AP[4\\PZX54(P^)7CC)7}$", "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"].join(""));
const executables = [Buffer.from("MZ"), Buffer.from([0x7f, 0x45, 0x4c, 0x46]), Buffer.from("#!")];

export async function scanPrivateFile(bytes: Buffer) {
  const host = process.env.CLAMD_HOST;
  const port = Number(process.env.CLAMD_PORT ?? 3310);
  // ClamAV olmayan geliştirme ve test ortamında yalnız temel imza denetimi yapılır.
  if (!host && localRoot()) {
    return !bytes.includes(testSignature) && !executables.some((magic) => bytes.subarray(0, magic.length).equals(magic));
  }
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
  const root = localRoot();
  if (root) return rm(localPath(root, key), { force: true });
  const { bucket, client } = storage();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(12_000) });
}

export async function privateDownload(key: string) {
  const { bucket, client } = storage();
  return getSignedUrl(client, new GetObjectCommand({
    Bucket: bucket, Key: key, ResponseContentDisposition: "attachment", ResponseCacheControl: "private, no-store",
  }), { expiresIn: 60 });
}
