import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  outputFileTracingIncludes: {
    "/api/proposal-pdf/print": ["./public/fonts/inter/*.ttf"],
    "/api/projects/*/mockup/text-composition": ["./public/fonts/**/*.ttf"],
    "/api/projects/*/mockup/generation": ["./public/fonts/**/*.ttf"],
  },
  distDir:
    process.env.NEXT_DIST_DIR ??
    (process.env.NODE_ENV === "development" ? ".next-dev" : ".next"),
  async redirects() {
    return [
      { source: "/blog", destination: "/guides", permanent: true },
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
