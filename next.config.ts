import type { NextConfig } from "next";

// GitHub Codespaces serves the app from https://<name>-3000.app.github.dev.
// Only trust that domain when actually running inside a Codespace.
const codespaceOrigins = process.env.CODESPACES ? ["*.app.github.dev"] : [];

const nextConfig: NextConfig = {
  /* config options here */
  // Let other devices on the network use the dev server (live reload, dev assets).
  allowedDevOrigins: ["192.168.1.47", "10.147.20.9", ...codespaceOrigins],
  experimental: {
    serverActions: { allowedOrigins: codespaceOrigins },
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
