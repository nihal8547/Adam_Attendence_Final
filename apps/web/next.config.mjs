import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  workboxOptions: {
    exclude: [
      /dynamic-css-manifest\.json$/,
      /_buildManifest\.js$/,
      /_ssgManifest\.js$/,
      /\.map$/,
      /^manifest.*\.js$/,
    ],
    manifestTransforms: [
      async (manifestEntries) => {
        const manifest = manifestEntries.filter(
          (entry) =>
            !entry.url.includes("dynamic-css-manifest") &&
            !entry.url.includes("middleware-manifest")
        );
        return { manifest, warnings: [] };
      },
    ],
  },
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.API_INTERNAL_URL || "http://localhost:4000"}/api/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${process.env.API_INTERNAL_URL || "http://localhost:4000"}/uploads/:path*`,
      },
    ];
  },
};

export default withPWA(nextConfig);
