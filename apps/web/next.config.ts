import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  distDir:
    process.env.NEXT_DIST_DIR ??
    (process.env.NODE_ENV === "development" ? ".next-dev" : ".next"),
  async redirects() {
    return [
      {
        source: "/landing",
        destination: "/",
        permanent: false,
      },
      {
        source: "/landing/index.html",
        destination: "/",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
