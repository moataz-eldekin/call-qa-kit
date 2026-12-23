import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The sample calls and the checklists are read from disk at run time.
  outputFileTracingIncludes: { "/**/*": ["./test-data/practice/**/*", "./config/**/*"] },
  // The login gate (proxy.ts) sees every request. Without this, Next.js cuts uploads at 10 MB.
  experimental: { proxyClientMaxBodySize: "55mb" },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
