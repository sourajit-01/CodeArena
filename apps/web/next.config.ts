import type { NextConfig } from "next";

const config: NextConfig = {
  output: process.env.ARENA_STANDALONE === "true" ? "standalone" : undefined,
  poweredByHeader: false,
  async rewrites() {
    const origin =
      process.env.ARENA_API_ORIGIN ||
      (process.env.VERCEL ? undefined : "http://127.0.0.1:8080");
    return {
      beforeFiles: origin
        ? [{ source: "/api/v1/:path*", destination: origin + "/api/v1/:path*" }]
        : [],
    };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default config;
