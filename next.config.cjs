/**
 * NEXT CONFIG
 * Location: next.config.js
 * Authority: ADR 014 (PGlite + OPFS)
 * Logic: Enables COOP/COEP headers for WASM SharedArrayBuffer support.
 */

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

      // Force @electric-sql/pglite to resolve to its ESM dist entry
      // We use require.resolve('@electric-sql/pglite') which returns the main entry (usually .cjs in Node context)
      // then replace extension to .js to get the ESM build for the browser.
      // This bypasses the 'exports' map restriction that prevents requiring 'dist/index.js' directly.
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

module.exports = nextConfig;
