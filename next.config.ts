import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg-boss', '@prisma/client'],
  experimental: {
    optimizePackageImports: ['socket.io-client'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: process.env.R2_PUBLIC_HOSTNAME ?? 'photos.upic.com',
        pathname: '/photos/**',
      },
    ],
  },
}

export default nextConfig
