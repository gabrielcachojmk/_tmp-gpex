import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: [],
  allowedDevOrigins: ["*.trycloudflare.com"],
};

export default nextConfig;
