import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { DomainError } from "../events/service";

// Only explicit cumulative labels on the same row. Never guess a scale or average semesters.
export function transcriptGpa(text: string): string | null {
  const normalized = text.replace(/[İı]/gu, "i").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const labels = /\b(?:gano|agno|gno|cgpa|genel (?:agirlikli )?(?:akademik )?not ortalamasi|agirlikli genel not ortalamasi|cumulative (?:gpa|grade point average))\b/g;
  const values = new Set<number>();
  for (const line of normalized.split(/[\r\n]/)) {
    const row = line.replace(/\s+/g, " ");
    const hits = [...row.matchAll(labels)];
    for (const hit of hits) {
      const rest = row.slice(hit.index! + hit[0].length);
      if (/^ *\((gano|agno|gno|cgpa)\)/.test(rest)) continue;
      const match = /^ *\)? *(?:[:=\-] *)?([0-4][.,]\d{1,4})(?![\d.,a-z%])(?: *\/ *4(?:[.,]0{1,4})?)?(?! *[\d/%,.])/.exec(rest);
      if (!match || Number(match[1].replace(",", ".")) > 4) return null;
      values.add(Number(match[1].replace(",", ".")));
    }
  }
  return values.size === 1 ? String([...values][0]) : null;
}

let running = 0;

export async function extractGpa(bytes: Buffer) {
  if (running >= 2) throw new DomainError("Belge okuyucu meşgul. Biraz sonra tekrar dene.");
  running++;
  try {
    const script = realpathSync(resolve("scripts/transcript-reader.mjs"));
    const library = realpathSync(resolve("node_modules/unpdf"));
    const text = await new Promise<string>((accept, reject) => {
      const child = execFile(process.execPath, [
        "--max-old-space-size=128", "--experimental-permission",
        "--allow-fs-read=" + script, "--allow-fs-read=" + library, script,
      ], { env: { NODE_ENV: "production" }, timeout: 10000, killSignal: "SIGKILL", maxBuffer: 1500000, encoding: "utf8" },
      (error, output) => error ? reject(error) : accept(output));
      child.stdin?.on("error", reject);
      child.stdin?.end(bytes);
    });
    const parsed = JSON.parse(text);
    if (typeof parsed !== "string") throw Error();
    return transcriptGpa(parsed);
  } catch {
    throw new DomainError("PDF okunamadı. Şifresiz, bozulmamış, en fazla 40 sayfalık transkript yükle.");
  } finally {
    running--;
  }
}
