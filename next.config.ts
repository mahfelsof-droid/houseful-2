import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  // Ship the SQL migrations with every server function (needed on serverless hosts such as Vercel).
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*"] },
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb", // profile photos are resized client-side to ~256px
      // Forwarding proxies (GitHub Codespaces, Gitpod) present a different host than the browser's
      // origin; trust those preview domains so form actions aren't rejected.
      allowedOrigins: ["localhost:3000", "*.app.github.dev", "*.github.dev", "*.gitpod.io"],
    },
  },
};

export default nextConfig;
