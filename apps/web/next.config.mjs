/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  transpilePackages: ['@muslim-cave/types'],
  images: {
    dangerouslyAllowSVG: true,
    contentDispositionType: 'attachment',
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '4000',
        pathname: '/**',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(brand|artwork)/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/(favicon.*|android-chrome.*|apple-touch-icon.*|site.webmanifest|manifest.json|manifest.webmanifest|og-image-.*|twitter-card-.*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/search',
        destination: '/explore',
        permanent: false,
      },
    ];
  },
  async rewrites() {
    const host = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL;
    const apiBase = host && /^https?:\/\//.test(host)
      ? host.replace(/\/(api\/?)?$/, '')
      : 'http://localhost:4000';
    return [
      {
        source: '/api/:path*',
        destination: `${apiBase}/api/:path*`,
      },
      {
        source: '/images/:path*',
        destination: `${apiBase}/images/:path*`,
      },
    ];
  },
};

export default nextConfig;
