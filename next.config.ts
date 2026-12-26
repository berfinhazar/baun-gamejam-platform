import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: { "/*": ["./scripts/transcript-reader.mjs", "./node_modules/unpdf/**/*"] },
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  poweredByHeader: false,
  devIndicators: false,
};

export default config;
