import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The shared activity screens are TypeScript source (#575).
  transpilePackages: ['@kalantar-bahai/activity-ui'],
};

export default nextConfig;
