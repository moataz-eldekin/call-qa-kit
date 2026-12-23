import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The sample calls and the checklists are read from disk at run time.
  outputFileTracingIncludes: { "/**/*": ["./test-data/practice/**/*", "./config/**/*"] },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
