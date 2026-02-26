import { createRequire } from 'module';

const require = createRequire(import.meta.url);

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',

  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },

  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
        os: false,
      };

      const pglitePath = require.resolve('@electric-sql/pglite');
      const pgliteEsmPath = pglitePath.replace(/\.cjs$/, '.js');

      config.resolve.alias = {
        ...config.resolve.alias,
        '@electric-sql/pglite': pgliteEsmPath,
      };
    }
    return config;
  },
};

export default nextConfig;

