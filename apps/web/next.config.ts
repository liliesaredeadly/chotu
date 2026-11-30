import type { NextConfig } from 'next';

const apiOrigin = new URL(process.env.API_ORIGIN || 'http://127.0.0.1:4000');
if (!['http:', 'https:'].includes(apiOrigin.protocol) || apiOrigin.username || apiOrigin.password) {
  throw new Error('API_ORIGIN must be an HTTP(S) origin without credentials.');
}
const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@chotu/contracts'],
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiOrigin.origin}/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=()' },
        ],
      },
    ];
  },
};
export default config;
