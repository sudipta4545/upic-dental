import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Top-level in Next.js 15+ (was experimental.serverComponentsExternalPackages in v14)
  serverExternalPackages: ['bullmq', 'ioredis', '@prisma/client'],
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
