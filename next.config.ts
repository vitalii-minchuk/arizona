import type { NextConfig } from "next";

// Base URL of the backend API, from .env (see .env.example).
// Server-side only (not NEXT_PUBLIC_*), so it never reaches the browser bundle.
const apiBaseUrl = process.env.API_BASE_URL?.replace(/\/$/, "");
if (!apiBaseUrl) {
  throw new Error("API_BASE_URL is not set. Copy .env.example to .env and fill it in.");
}

const nextConfig: NextConfig = {
  // Browser calls same-origin /api/*, which is proxied to the backend (no CORS).
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${apiBaseUrl}/:path*`,
      },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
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
