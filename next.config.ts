import type { NextConfig } from "next";

// Chrome's WebMCP origin trial token, registered for the production origin.
const originTrial = process.env.WEBMCP_ORIGIN_TRIAL_TOKEN?.trim();

const nextConfig: NextConfig = {
  // 90 is for the portrait, which the intro shows large.
  images: { qualities: [75, 90] },
  async headers() {
    return originTrial ? [{ source: "/:path*", headers: [{ key: "Origin-Trial", value: originTrial }] }] : [];
  },
};

export default nextConfig;
