import type { NextConfig } from "next";
import { staticHeaders } from "./src/modules/identity/headers";

const config: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/*": ["./scripts/transcript-reader.mjs", "./node_modules/unpdf/**/*", "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSerifCondensed*.ttf"] },
  experimental: { serverActions: { bodySizeLimit: "11mb" }, proxyClientMaxBodySize: "12mb" },
  poweredByHeader: false,
  devIndicators: false,
  headers: async () => [
    { source: "/:path*", headers: staticHeaders },
    // Oyun dosyaları yalnızca kendi sitemizin çerçevesinde açılır (frame-ancestors route'ta).
    { source: "/((?!oyun-dosyasi/).*)", headers: [{ key: "X-Frame-Options", value: "DENY" }] },
    { source: "/baglanti", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "Cache-Control", value: "no-store" }] },
  ],
};

export default config;
