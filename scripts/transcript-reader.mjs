// Read only stdin. No network assets, file paths, student records or secrets are passed in.
import { getDocumentProxy } from "unpdf";
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
try {
  const doc = await getDocumentProxy(new Uint8Array(Buffer.concat(chunks)), {
    isEvalSupported: false, useWasm: false, disableFontFace: true, useSystemFonts: false,
    stopAtErrors: true, verbosity: 0, enableXfa: false,
  });
  if (doc.numPages < 1 || doc.numPages > 40 || await doc.getJSActions() || await doc.getAttachments()) throw Error();
  const lines = [];
  let length = 0;
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    if (await page.getJSActions()) throw Error();
    const { items } = await page.getTextContent();
    let y, line = "";
    for (const item of items) {
      if (!("str" in item)) continue;
      length += item.str.length + 1;
      if (length > 350000) throw Error();
      if (y !== undefined && Math.abs(item.transform[5] - y) > 3) {
        lines.push(line);
        line = "";
      }
      y = item.transform[5];
      line += " " + item.str;
      if (item.hasEOL) { lines.push(line); line = ""; }
    }
    lines.push(line, "");
    page.cleanup();
  }
  process.stdout.write(JSON.stringify(lines.join("\n")));
} catch {
  process.exitCode = 1;
}
