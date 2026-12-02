import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  logging: {
    incomingRequests: {
      ignore: [/^\/(?:api\/auth\/)?(?:verify-email|reset-password)(?:[/?]|$)/],
    },
  },
  async redirects() {
    return [{ source: '/dashboard', destination: '/garage', permanent: false }];
  },
  async headers() {
    return ['/reset-password', '/verify-email'].map((source) => ({
      source,
      headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
    }));
  },
};

export default nextConfig;
