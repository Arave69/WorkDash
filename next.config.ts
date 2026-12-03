import type { NextConfig } from "next";

// Cache Components is off on purpose: single-user local app, every page reads
// fresh data from SQLite on each request. Pages opt into dynamic rendering by
// calling `await connection()` (see src/app/(dashboard)/layout.tsx).
const nextConfig: NextConfig = {
  // pdf-parse loads pdf.js and its worker at runtime; bundling breaks that.
  serverExternalPackages: ["better-sqlite3", "pdf-parse"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
