import type { NextConfig } from "next";

// Cache Components is off on purpose: single-user local app, every page reads
// fresh data from SQLite on each request. Pages opt into dynamic rendering by
// calling `await connection()` (see src/app/(dashboard)/layout.tsx).
const nextConfig: NextConfig = {
  // pdf-parse loads pdf.js and its worker at runtime; bundling breaks that.
  serverExternalPackages: ["better-sqlite3", "pdf-parse"],
  // Lab sandbox workers (Pyodide, DuckDB) take their CSP from their own script
  // response. No 'unsafe-eval': lab code cannot compile JS, so it cannot reach
  // import() and send cookie-bearing requests; no off-site connections either.
  async headers() {
    return [
      {
        source: "/:path*",
        has: [{ type: "header", key: "sec-fetch-dest", value: "worker" }],
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'" }],
      },
    ];
  },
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
