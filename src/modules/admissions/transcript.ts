import { execFile } from "node:child_process";
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { DomainError } from "../events/service";

const piece = z.object({ text: z.string(), x: z.number(), y: z.number(), width: z.number() });
type Piece = z.infer<typeof piece>;

const label = "(?:gano|agno|gno|cgpa|genel (?:agirlikli )?(?:akademik )?not ortalamasi|agirlikli genel not ortalamasi|cumulative (?:gpa|grade point average))";
const labels = new RegExp(`\\b${label}\\b`, "g");
const leading = new RegExp(`^(?:[\\s:=()\\-]|\\b${label}\\b)+`);
const value = /^([0-4][.,]\d{1,4})(?![\d.,a-z%])(?: *\/ *4(?:[.,]0{1,4})?)?(?! *[\d,.])(?!\s*[/%])/;

const plain = (text: string) => text.replace(/[İı]/gu, "i").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ");

/** Pieces from left to right. A tab marks a gap between columns. */
function join(pieces: Piece[]) {
  let text = "";
  const starts = pieces.map((item, index) => {
    const previous = pieces[index - 1];
    const gap = previous ? item.x - previous.x - previous.width : 0;
    if (previous) text += gap > 12 ? "\t" : gap > 0.5 || gap < -2 ? " " : "";
    const start = text.length;
    text += item.text;
    return start;
  });
  return { text, starts };
}

/** What follows a label: a grade, nothing usable, or a number that must not be guessed. */
function gradeAfter(text: string) {
  const rest = text.replace(leading, "");
  if (!/^\d/.test(rest)) return undefined;
  const grade = Number(value.exec(rest)?.[1].replace(",", "."));
  return grade <= 4 ? grade : null;
}

/**
 * Only explicit cumulative labels. The value is on the label's row or, as on e-Devlet transcripts,
 * slightly above or below it on the right. Never guess a scale or average semesters.
 */
function gpaOnPages(pages: Piece[][]): string | null {
  const values = new Set<number>();
  let seen = 0;
  for (const page of pages) {
    const rows: Piece[][] = [];
    for (const item of page.map(entry => ({ ...entry, text: plain(entry.text) })).sort((a, b) => b.y - a.y)) {
      const row = rows.at(-1);
      if (row && row[0].y - item.y <= 3) row.push(item);
      else rows.push([item]);
    }
    for (const row of rows) row.sort((a, b) => a.x - b.x);
    for (const row of rows) {
      const { text, starts } = join(row);
      for (const hit of text.matchAll(labels)) {
        // A real transcript has a few dozen. A crafted file must not keep the server busy.
        if (++seen > 200) return null;
        const end = hit.index + hit[0].length;
        let grade = gradeAfter(text.slice(end));
        if (grade === undefined) {
          const last = starts.findLastIndex(start => start < end);
          const right = row[last].x + row[last].width * Math.min(1, (end - starts[last]) / row[last].text.length);
          const near = rows.filter(other => Math.abs(other[0].y - row[0].y) <= 8)
            .flatMap(other => other.filter(item => item.x >= right - 1).map(item => ({ item, other })))
            .sort((a, b) => a.item.x - b.item.x);
          // Another word between the label and the number means that the number belongs to that word.
          const first = near.find(({ item }) => item.text.replace(leading, ""));
          if (!first || !/^[\s:=\-]*\d/.test(first.item.text)) continue;
          const rival = near.some(({ item, other }) => other !== first.other && /^[\s:=\-]*\d/.test(item.text)
            && item.x < first.item.x + first.item.width);
          grade = rival ? null : gradeAfter(join(first.other.slice(first.other.indexOf(first.item))).text);
        }
        if (grade === undefined) continue;
        if (grade === null) return null;
        values.add(grade);
      }
    }
  }
  return values.size === 1 ? String([...values][0]) : null;
}

/** Plain text, one row per line. */
export function transcriptGpa(text: string) {
  return gpaOnPages([text.split(/[\r\n]/).map((line, index) => ({ text: line, x: 0, y: -20 * index, width: line.length }))]);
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
      ], { env: { NODE_ENV: "production" }, timeout: 10000, killSignal: "SIGKILL", maxBuffer: 16_000_000, encoding: "utf8" },
      (error, output) => error ? reject(error) : accept(output));
      child.stdin?.on("error", reject);
      child.stdin?.end(bytes);
    });
    return gpaOnPages(z.array(z.array(piece)).parse(JSON.parse(text)));
  } catch {
    throw new DomainError("PDF okunamadı. Şifresiz, bozulmamış, en fazla 40 sayfalık transkript yükle.");
  } finally {
    running--;
  }
}
