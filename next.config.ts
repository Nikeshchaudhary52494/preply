import type { NextConfig } from "next";

// cacheComponents is off: every app page is per-user and session-dependent,
// so the classic dynamic model is simpler than wrapping each auth read in <Suspense>.
const nextConfig: NextConfig = {
  // Dev-only Next.js badge: keep it clear of the sidebar's Sign out button.
  devIndicators: { position: "bottom-right" },
  // Question imports post up to 200 questions as JSON.
  experimental: { serverActions: { bodySizeLimit: "2mb" } },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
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
