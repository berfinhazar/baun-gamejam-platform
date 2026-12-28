// Read only stdin. No network assets, file paths, student records or secrets are passed in.
import { getDocumentProxy } from "unpdf";
const round = value => Math.round(value * 100) / 100;
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
try {
  const doc = await getDocumentProxy(new Uint8Array(Buffer.concat(chunks)), {
    isEvalSupported: false, useWasm: false, disableFontFace: true, useSystemFonts: false,
    stopAtErrors: true, verbosity: 0, enableXfa: false,
  });
  if (doc.numPages < 1 || doc.numPages > 40 || await doc.getJSActions() || await doc.getAttachments()) throw Error();
  const pages = [];
  let length = 0;
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    if (await page.getJSActions()) throw Error();
    const { items } = await page.getTextContent();
    const pieces = [];
    for (const item of items) {
      if (!("str" in item) || !item.str.trim()) continue;
      length += item.str.length + 1;
      if (length > 350000) throw Error();
      pieces.push({ text: item.str, x: round(item.transform[4]), y: round(item.transform[5]), width: round(item.width) });
    }
    pages.push(pieces);
    page.cleanup();
  }
  process.stdout.write(JSON.stringify(pages));
} catch {
  process.exitCode = 1;
}
