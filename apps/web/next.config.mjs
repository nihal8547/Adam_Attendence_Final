import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  fallbacks: { document: "/offline" },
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
        // Kept on the phone from the first visit, so the app and the QR code open without internet.
        const revision = Date.now().toString();
        for (const url of ["/my-qr", "/login"]) manifest.push({ url, revision, size: 0 });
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
