import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  experimental: { serverActions: { bodySizeLimit: "11mb" } },
  poweredByHeader: false,
};

export default config;
