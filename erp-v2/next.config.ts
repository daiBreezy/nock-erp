import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // npm run line builds the parents' server into its own folders (.next-line-a / -b, swapped on each rebuild) so a
  // rebuild never touches the running copy or the staff dev server (owner 2026-10-19: Rich Menu was slow on dev)
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  // the dev badge overlaps the sidebar's demo controls
  devIndicators: false,
  // pin the project root to erp-v2 — otherwise Next picks up a stray package-lock.json in the home folder (warning at startup)
  turbopack: { root: process.cwd() },
  // dev testing goes through a cloudflared tunnel (real LINE OA webhook + LIFF form need a public HTTPS
  // URL) — without this, Next.js dev blocks the JS chunk requests coming from that origin and pages hang
  allowedDevOrigins: ["*.trycloudflare.com"],
  // owner 2026-12-14: Catalog opened through the tunnel was slow — every picture was fetched again on each visit (max-age=0, ~0.4 s each over the tunnel).
  // These pictures never change under the same name, so the phone keeps them for a week.
  async headers() {
    const week = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }]
    return ["/thumbs/:path*", "/avatars/:path*", "/brand/:path*"].map((source) => ({ source, headers: week }))
  },
};

export default nextConfig;
