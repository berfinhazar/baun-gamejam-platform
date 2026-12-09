import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const assets = new Map(await Promise.all(["kayip-sinyal", "kristal-hafiza"].map(async (slug) =>
  [`/${slug}/index.html`, await readFile(new URL(`../game-assets/${slug}/index.html`, import.meta.url))])));
const webOrigin = "http://127.0.0.1:3318";
createServer((request, response) => {
  const asset = assets.get(request.url);
  if (request.method !== "GET" || !asset) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors ${webOrigin}; base-uri 'none'; form-action 'none'`,
  }).end(asset);
}).listen(3319, "localhost");
