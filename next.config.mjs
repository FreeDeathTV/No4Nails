/** @type {import('next').NextConfig} */
const nextConfig = {
  // Plain files, no server: the app can be hosted anywhere and runs on the device.
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },

  webpack: (config, { isServer }) => {
    if (!isServer) {
      // PGlite only uses these when it runs under Node.
      config.resolve.fallback = { ...config.resolve.fallback, fs: false, path: false, crypto: false, os: false };
    }
    return config;
  },
};

export default nextConfig;
